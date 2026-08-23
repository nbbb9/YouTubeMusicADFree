import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {
  EMPTY_PROFILE,
  EMPTY_TRACK,
  LIBRARY_TIMEOUT_MS,
  PLAYBACK_NUDGE_MS,
  PLAYBACK_START_GRACE_MS,
  YT_ORIGIN,
} from '@/config';
import type {
  AccountOption,
  Diagnostics,
  Playlist,
  PlaylistTracksPayload,
  SessionVerdict,
  TrackState,
  UserProfile,
  YoutubeController,
} from '@/types';

import type {HeadlessYoutubeCoreProps} from './HeadlessYoutubeCore';
import {sessionStore} from './sessionStore';
import {AdStrategyPolicy} from './adPolicy';
import {PlaybackStartupProfiler, formatStartupProfile} from './playbackTelemetry';
import {AD_BLOCK_FIRST_PLAY_STRATEGY, AD_BLOCK_MANIFEST_STRATEGY} from '@/config';
import type {AdManifestStrategy} from './scriptlets';
import {
  ensureNotificationPermission,
  stopPlaybackService,
  subscribeToPlaybackCommands,
  updatePlaybackNotification,
} from './playbackService';
import {resumeWebViews} from './nativeWebView';

/** 화면이 읽기만 하는 세션 상태. */
export interface YoutubeSessionState {
  track: TrackState;
  profile: UserProfile;
  /** 이 기기에 로그인된 계정들. 요청하기 전에는 빈 배열. */
  accounts: AccountOption[];
  /**
   * 웹뷰가 내린 세션 판정. null 은 "아직 확정 전"이다.
   *
   * profile.isLoggedIn 과 다르다. 저쪽은 확정 전에도 false 를 들고 있으므로
   * 화면을 가를 근거로 쓰면 안 된다.
   */
  sessionVerdict: SessionVerdict | null;
  playlists: Playlist[];
  isLibraryLoading: boolean;
  isSignInVisible: boolean;
  adsBlocked: number;
  diagnostics: Diagnostics | null;
  /** 열어 본 재생목록의 곡 목록. 아직 안 열었으면 null. */
  playlistTracks: PlaylistTracksPayload | null;
  isPlaylistLoading: boolean;
}

/** 화면이 호출하는 동작. 어느 것도 WebView 를 직접 알지 못한다. */
export interface YoutubeSessionActions {
  toggle(): void;
  next(): void;
  prev(): void;
  /** 재생 위치를 옮긴다(초). 재생/정지 상태는 그대로 둔다. */
  seek(seconds: number): void;
  /** 음량. 0~1. 잠자기 타이머의 페이드아웃이 쓴다. */
  setVolume(level: number): void;
  /** 재생 중이면 멈춘다. 이미 멈춰 있으면 아무 일도 하지 않는다. */
  pausePlayback(): void;
  /** 재생목록을 처음 곡부터 재생한다(행 우측 재생 버튼). */
  playPlaylist(playlistId: string): void;
  /** 재생목록 안을 들여다본다. 재생 중인 곡은 건드리지 않는다(행 본문 탭). */
  openPlaylist(playlist: Playlist): void;
  /** 재생목록 상세에서 곡 하나를 골라 재생한다. */
  playTrack(videoId: string, playlistId: string): void;
  refreshLibrary(): void;
  openSignIn(): void;
  closeSignIn(): void;
  /** 로그아웃 —— 세션 쿠키를 지우고 웹뷰를 처음 상태로 되돌린다. */
  signOut(): void;
  /** 계정 목록을 다시 읽는다(계정 팝업을 열 때). */
  refreshAccounts(): void;
  /** 다른 계정으로 바꾼다. 이미 활성인 계정이면 아무 일도 하지 않는다. */
  switchAccount(account: AccountOption): void;
}

export interface YoutubeSession {
  state: YoutubeSessionState;
  actions: YoutubeSessionActions;
  /** HeadlessYoutubeCore 에 그대로 펼쳐 넣는다. visibleTopInset 만 따로 준다. */
  coreProps: Omit<HeadlessYoutubeCoreProps, 'visibleTopInset'> & {
    ref: React.RefObject<YoutubeController | null>;
  };
}

/**
 * WebView 재생 엔진과 앱 상태를 잇는 단일 지점.
 *
 * 화면 컴포넌트는 여기서 나온 state/actions 만 쓰면 되고, WebView·주입 스크립트·
 * 로그인 리다이렉트 같은 사정은 전부 이 안에 갇힌다.
 */
export function useYoutubeSession(): YoutubeSession {
  const controllerRef = useRef<YoutubeController | null>(null);
  const libraryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startGraceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* 웹뷰 콜백은 렌더 사이클 밖에서 오므로 최신 값을 ref 로 따로 들고 있는다. */
  const signInVisibleRef = useRef(false);
  const lastUrlRef = useRef('');

  /*
   * 알림 버튼 구독은 한 번만 등록한다. 그 콜백이 늘 최신 actions 를 보도록
   * ref 로 건네준다 —— 구독을 actions 에 의존시키면 렌더마다 재구독하게 된다.
   */
  const actionsRef = useRef<YoutubeSessionActions | null>(null);

  const [track, setTrack] = useState<TrackState>(EMPTY_TRACK);
  /* 콜백이 만들어진 시점의 값에 갇히지 않도록 최신 트랙을 따로 들고 있는다. */
  const trackRef = useRef<TrackState>(EMPTY_TRACK);
  trackRef.current = track;

  /*
   * 시작 구간 계측. 관찰만 하고 재생에는 일절 손대지 않는다.
   * 웹뷰가 아니라 앱 쪽에 두는 이유는 playbackTelemetry.ts 주석 참고.
   */
  /*
   * 광고 편성 방식. 첫 곡에만 막고 그 뒤로는 푼다(근거는 adPolicy.ts).
   * 방식이 바뀌면 주입 내용이 새로 만들어져야 하므로 상태로 들고 있는다.
   */
  const adPolicyRef = useRef(
    new AdStrategyPolicy(AD_BLOCK_FIRST_PLAY_STRATEGY, AD_BLOCK_MANIFEST_STRATEGY),
  );
  const [adManifestStrategy, setAdManifestStrategy] = useState<AdManifestStrategy>(
    adPolicyRef.current.current(),
  );

  const profilerRef = useRef(
    new PlaybackStartupProfiler(startup => {
      if (__DEV__) {
        console.log(`[YTM] ${formatStartupProfile(startup)}`);
      }
    }),
  );

  /** 곡을 새로 고르는 모든 갈래가 거친다. 계측의 시작점. */
  const beginStartupProfile = useCallback((expectedVideoId: string) => {
    profilerRef.current.start(expectedVideoId, trackRef.current.videoId);
  }, []);
  const [profile, setProfile] = useState<UserProfile>(EMPTY_PROFILE);
  /** 이 기기에 로그인된 계정들. 계정 팝업을 열 때만 채운다. */
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [sessionVerdict, setSessionVerdict] = useState<SessionVerdict | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [isLibraryLoading, setLibraryLoading] = useState(false);
  const [isSignInVisible, setSignInVisible] = useState(false);
  const [adsBlocked, setAdsBlocked] = useState(0);
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<PlaylistTracksPayload | null>(null);
  const [isPlaylistLoading, setPlaylistLoading] = useState(false);

  /*
   * 재생을 누른 직후의 공백을 메우는 화면 쪽 표시.
   *
   * 실제 준비 상태는 웹뷰(track.isLoading)가 알지만 그건 1초 감시 틱을 타고
   * 오므로, 누른 순간부터 그때까지 화면이 조용해진다. 스스로 시한이 있어
   * 웹뷰가 침묵해도 표시가 남지 않는다.
   */
  const [isStarting, setStarting] = useState(false);

  const endStartGrace = useCallback(() => {
    setStarting(false);
    if (startGraceTimer.current) {
      clearTimeout(startGraceTimer.current);
      startGraceTimer.current = null;
    }
  }, []);

  const beginStartGrace = useCallback(() => {
    setStarting(true);
    if (startGraceTimer.current) {
      clearTimeout(startGraceTimer.current);
    }
    startGraceTimer.current = setTimeout(() => setStarting(false), PLAYBACK_START_GRACE_MS);
  }, []);

  /*
   * 소리가 실제로 나기 시작하면 그때 표시를 걷는다.
   *
   * 시간만 보고 걷으면 안 된다. 페이지가 통째로 다시 로드되는 경우(전체 로드,
   * 안드로이드의 렌더러 회수) 웹뷰 안의 준비 상태가 통째로 사라져 isLoading 이
   * false 로 돌아오는데, 그 순간 표시를 걷으면 아직 조용한 화면에 정지 상태만
   * 남는다 —— 그게 "로딩은 끝났는데 재생이 안 된다"로 보인다.
   */
  useEffect(() => {
    /* 계측은 트랙 상태 변화를 그대로 받아 스스로 관문을 판정한다. */
    profilerRef.current.observe(track);

    if (adPolicyRef.current.observe(track)) {
      setAdManifestStrategy(adPolicyRef.current.current());
    }

    if (track.isPlaying) {
      endStartGrace();
    }
  }, [track, endStartGrace]);

  useEffect(
    () => () => {
      if (startGraceTimer.current) {
        clearTimeout(startGraceTimer.current);
      }
    },
    [],
  );

  /*
   * "사용자가 재생을 원하는가"는 앱이 들고 있어야 한다. 웹뷰가 보고하는 isPlaying 은
   * 백그라운드에서 갱신이 멈추고, 페이지가 다시 로드되면 아예 초기화된다.
   */
  const wantsPlaybackRef = useRef(false);

  const clearLibraryTimer = useCallback(() => {
    if (libraryTimer.current) {
      clearTimeout(libraryTimer.current);
      libraryTimer.current = null;
    }
  }, []);

  useEffect(() => clearLibraryTimer, [clearLibraryTimer]);

  /* ── 엔진 -> 앱 ──────────────────────────────────────────── */

  const handleLibrary = useCallback(
    (next: Playlist[]) => {
      clearLibraryTimer();
      setLibraryLoading(false);
      setPlaylists(next);
    },
    [clearLibraryTimer],
  );

  const handleSession = useCallback((verdict: SessionVerdict) => {
    setSessionVerdict(verdict);
  }, []);

  const handleAccounts = useCallback((next: AccountOption[]) => {
    setAccounts(next);
  }, []);

  const handleProfile = useCallback((next: UserProfile) => {
    setProfile(next);
    // 로그인이 끝나면 오버레이를 닫는다. 실제 페이지 이동은 아래 effect 가 맡는다.
    if (signInVisibleRef.current && next.isLoggedIn) {
      signInVisibleRef.current = false;
      setSignInVisible(false);
    }
  }, []);

  /*
   * 구글 로그인 플로우가 끝나면 continue 파라미터를 따라 YTM 으로 되돌아온다.
   * 그 시점이 오버레이를 닫아야 할 순간이다. 로그인 성공 여부와 무관하게
   * "구글 도메인을 벗어났다"는 사실만으로 판단하므로 놓칠 일이 없다.
   */
  const handleNavigate = useCallback((url: string) => {
    lastUrlRef.current = url;
    if (signInVisibleRef.current && url.startsWith(YT_ORIGIN)) {
      signInVisibleRef.current = false;
      setSignInVisible(false);
    }
  }, []);

  const handlePlaylistTracks = useCallback((payload: PlaylistTracksPayload) => {
    setPlaylistLoading(false);
    setPlaylistTracks(payload);
  }, []);

  const handleReady = useCallback(() => {
    controllerRef.current?.resync();
    /* 브릿지가 새로 떴다 = 문서를 다시 받았다. 계측에 그 사실을 남긴다. */
    profilerRef.current.noteReload();

    /*
     * 페이지가 통째로 다시 로드되면 웹뷰 안의 "재생하고 싶다"는 의도가 초기화된다.
     * 재생 의도는 앱이 들고 있으므로 여기서 곧바로 다시 알려 준다 ——
     * 주기적인 nudge 를 기다리면 최대 4초를 그냥 흘려보낸다.
     */
    if (wantsPlaybackRef.current) {
      controllerRef.current?.nudge();
    }
  }, []);

  /*
   * 재생 알림.
   *
   * 소리는 WebView 가 내지만, 화면을 끄거나 홈으로 나가면 OS 가 프로세스를
   * 회수하면서 WebView 째로 죽여 버린다. 포그라운드 서비스가 떠 있으면 빠진다.
   *
   * 일시정지해도 알림을 내리지 않는다. 음악 앱은 멈춘 상태에서도 알림에 남아 있어야
   * 거기서 다시 재생할 수 있다 —— 내려 버리면 앱을 열어야만 재개할 수 있다.
   * 정리는 앱이 종료될 때 한 번만 한다.
   */
  useEffect(() => {
    /* 아직 아무것도 고르지 않았으면 알림을 띄울 이유가 없다. */
    if (!track.videoId) {
      return;
    }
    updatePlaybackNotification({
      title: track.title,
      artist: track.artist,
      artworkUrl: track.coverUrl,
      isPlaying: track.isPlaying,
    });
  }, [track.videoId, track.isPlaying, track.title, track.artist, track.coverUrl]);

  /*
   * 백그라운드 재생 유지.
   *
   * 앱이 뒤로 가면 크로미움이 웹뷰의 setInterval 을 얼려 버린다. 그래서 유튜브가
   * 건 일시정지를 웹뷰 스스로는 풀지 못한다(실기기 로그: 홈으로 나간 뒤 t=161 에서
   * 멈춘 채 복구 없음). RN 타이머는 얼지 않으므로 여기서 대신 찔러 준다.
   *
   * "사용자가 재생을 원하는가"는 앱이 들고 있어야 한다. 웹뷰가 보고하는
   * isPlaying 은 백그라운드에서 갱신이 멈추므로 판단 근거가 될 수 없다.
   */
  useEffect(() => {
    const timer = setInterval(() => {
      if (!wantsPlaybackRef.current) {
        return;
      }
      /* 순서가 중요하다: 먼저 네이티브로 파이프라인을 깨우고, 그 다음 play() 를 건다. */
      resumeWebViews();
      controllerRef.current?.nudge();
    }, PLAYBACK_NUDGE_MS);

    return () => clearInterval(timer);
  }, []);

  /*
   * 알림·잠금화면·이어폰의 재생 버튼.
   *
   * 네이티브는 소리를 직접 다루지 않으므로(소리는 WebView 가 낸다) 버튼이 눌리면
   * 이벤트로 넘어오고, 여기서 화면의 버튼과 똑같은 동작으로 이어 준다.
   * actions 를 그대로 쓰기 때문에 재생 의도(wantsPlaybackRef)도 함께 갱신된다.
   */
  useEffect(() => {
    return subscribeToPlaybackCommands(command => {
      const current = actionsRef.current;
      if (!current) {
        return;
      }
      if (command === 'toggle') {
        current.toggle();
      } else if (command === 'next') {
        current.next();
      } else if (command === 'prev') {
        current.prev();
      }
    });
  }, []);

  /* 알림 권한은 첫 렌더에 한 번만 물어본다. 거부해도 재생 자체는 된다. */
  useEffect(() => {
    ensureNotificationPermission().catch(() => {});
  }, []);

  /* 앱이 완전히 종료될 때 알림이 남지 않도록 정리한다. */
  useEffect(() => stopPlaybackService, []);

  /* ── 앱 -> 엔진 ──────────────────────────────────────────── */

  const refreshLibrary = useCallback(() => {
    controllerRef.current?.openLibrary();
    setLibraryLoading(true);
    clearLibraryTimer();
    libraryTimer.current = setTimeout(() => setLibraryLoading(false), LIBRARY_TIMEOUT_MS);
  }, [clearLibraryTimer]);

  const openSignIn = useCallback(() => {
    signInVisibleRef.current = true;
    setSignInVisible(true);
  }, []);

  const closeSignIn = useCallback(() => {
    signInVisibleRef.current = false;
    setSignInVisible(false);
  }, []);

  /*
   * 로그아웃.
   *
   * 쿠키를 지우는 일은 저장소가, 페이지를 다시 세우는 일은 엔진이 맡는다.
   * 여기서는 순서만 정한다 —— 쿠키가 지워지기 전에 새로고침하면 그 요청이
   * 아직 살아 있는 세션으로 나가 로그인 상태가 그대로 되돌아온다.
   */
  const refreshAccounts = useCallback(() => {
    controllerRef.current?.requestAccounts();
  }, []);

  /*
   * 이미 활성인 계정을 다시 고르면 아무 일도 하지 않는다. 서버 왕복을 한 번
   * 돌고 제자리로 오는 동안 재생이 끊기는데, 얻는 것이 없다.
   */
  const switchAccount = useCallback((account: AccountOption) => {
    if (account.isSelected) {
      return;
    }
    setAccounts([]);
    controllerRef.current?.switchAccount(account.signinUrl);
  }, []);

  const signOut = useCallback(async () => {
    await sessionStore.clearSession();
    setProfile(EMPTY_PROFILE);
    setAccounts([]);
    /* 페이지를 다시 받으면 브릿지가 새 판정을 보낸다. 그때까지는 모르는 상태다. */
    setSessionVerdict(null);
    setPlaylists([]);
    setPlaylistTracks(null);
    controllerRef.current?.reload();
  }, []);

  /*
   * 페이지 이동은 반드시 렌더가 커밋된 "다음"에 해야 한다.
   * 로그인 여부에 따라 WebView 의 User-Agent 가 달라지는데, prop 이 적용되기 전에
   * 이동해 버리면 이전 UA 로 요청이 나가 구글에 차단당한다.
   */
  const didMount = useRef(false);
  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }

    if (isSignInVisible) {
      controllerRef.current?.openSignIn();
      return;
    }

    /*
     * 로그인이 정상적으로 끝났다면 구글의 continue 리다이렉트가 이미 YTM 으로
     * 데려다 놓은 상태다. 여기서 또 이동시키면 마지막 Set-Cookie 가 오기 전에
     * 페이지를 갈아엎어 세션이 날아갈 수 있다. 아직 구글에 남아 있을 때만 되돌린다.
     */
    if (!lastUrlRef.current.startsWith(YT_ORIGIN)) {
      controllerRef.current?.goHome();
    }
  }, [isSignInVisible]);

  const openPlaylist = useCallback((playlist: Playlist) => {
    /* 이전 목록을 지워 두어야 다른 재생목록의 곡이 잠깐 보이는 일이 없다. */
    setPlaylistTracks(null);
    setPlaylistLoading(true);
    controllerRef.current?.openPlaylist(playlist.id);
  }, []);

  const actions = useMemo<YoutubeSessionActions>(
    () => ({
      /* 재생/정지 의도는 여기서만 바뀐다. 백그라운드 복구가 이 값을 본다. */
      toggle: () => {
        wantsPlaybackRef.current = !wantsPlaybackRef.current;
        /* 사용자가 직접 멈추거나 재개했다. 시작 대기 표시는 더 이상 의미가 없다. */
        endStartGrace();
        controllerRef.current?.toggle();
      },
      /*
       * 이전/다음도 곡을 새로 시작하는 행위다. 재생목록에서 고를 때와 똑같이
       * 준비 표시를 열어 준다 —— 누른 즉시 화면이 반응해야 멈춘 것처럼 보이지 않는다.
       */
      next: () => {
        wantsPlaybackRef.current = true;
        beginStartGrace();
        beginStartupProfile('');
        controllerRef.current?.next();
      },
      prev: () => {
        wantsPlaybackRef.current = true;
        beginStartGrace();
        beginStartupProfile('');
        controllerRef.current?.prev();
      },
      /*
       * 재생 의도(wantsPlaybackRef)를 건드리지 않는다. 멈춰 둔 곡의 위치만
       * 옮기려던 사람이 손을 떼자마자 소리가 나기 시작하면 안 된다.
       */
      seek: seconds => controllerRef.current?.seek(seconds),
      setVolume: level => controllerRef.current?.setVolume(level),
      /*
       * toggle 과 다르다. toggle 은 멈춰 있으면 다시 틀어 버린다 ——
       * 잠자기 타이머는 "멈춰라"만 필요하다.
       */
      pausePlayback: () => {
        wantsPlaybackRef.current = false;
        endStartGrace();
        controllerRef.current?.pause();
      },
      playPlaylist: playlistId => {
        wantsPlaybackRef.current = true;
        beginStartGrace();
        beginStartupProfile('');
        controllerRef.current?.playPlaylist(playlistId);
      },
      openPlaylist,
      playTrack: (videoId, playlistId) => {
        wantsPlaybackRef.current = true;
        beginStartGrace();
        beginStartupProfile(videoId);
        controllerRef.current?.playTrack(videoId, playlistId);
      },
      refreshLibrary,
      openSignIn,
      closeSignIn,
      /* 화면은 끝날 때를 기다리지 않는다. 실패해도 앱이 멈추면 안 된다. */
      signOut: () => {
        signOut().catch(() => {});
      },
      refreshAccounts,
      switchAccount,
    }),
    [
      beginStartGrace,
      endStartGrace,
      beginStartupProfile,
      openPlaylist,
      refreshLibrary,
      openSignIn,
      closeSignIn,
      signOut,
      refreshAccounts,
      switchAccount,
    ],
  );

  actionsRef.current = actions;

  const state = useMemo<YoutubeSessionState>(
    () => ({
      track: isStarting && !track.isLoading ? {...track, isLoading: true} : track,
      profile,
      playlists,
      isLibraryLoading,
      isSignInVisible,
      adsBlocked,
      diagnostics,
      playlistTracks,
      isPlaylistLoading,
      accounts,
      sessionVerdict,
    }),
    [
      track,
      isStarting,
      profile,
      accounts,
      sessionVerdict,
      playlists,
      isLibraryLoading,
      isSignInVisible,
      adsBlocked,
      diagnostics,
      playlistTracks,
      isPlaylistLoading,
    ],
  );

  const coreProps = useMemo(
    () => ({
      ref: controllerRef,
      visible: isSignInVisible,
      onTrack: setTrack,
      onProfile: handleProfile,
      onAccounts: handleAccounts,
      onSession: handleSession,
      onLibrary: handleLibrary,
      onPlaylistTracks: handlePlaylistTracks,
      onAdBlocked: setAdsBlocked,
      onDiagnostics: setDiagnostics,
      onNavigate: handleNavigate,
      onReady: handleReady,
      adManifestStrategy,
    }),
    [
      isSignInVisible,
      handleProfile,
      handleAccounts,
      handleSession,
      handleLibrary,
      handlePlaylistTracks,
      handleNavigate,
      handleReady,
      adManifestStrategy,
    ],
  );

  return {state, actions, coreProps};
}
