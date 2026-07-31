import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {EMPTY_PROFILE, EMPTY_TRACK, LIBRARY_TIMEOUT_MS, YT_MUSIC_ORIGIN} from '@/config';
import type {Diagnostics, Playlist, TrackState, UserProfile, YoutubeController} from '@/types';

import type {HeadlessYoutubeCoreProps} from './HeadlessYoutubeCore';

/** 화면이 읽기만 하는 세션 상태. */
export interface YoutubeSessionState {
  track: TrackState;
  profile: UserProfile;
  playlists: Playlist[];
  isLibraryLoading: boolean;
  isSignInVisible: boolean;
  adsBlocked: number;
  diagnostics: Diagnostics | null;
}

/** 화면이 호출하는 동작. 어느 것도 WebView 를 직접 알지 못한다. */
export interface YoutubeSessionActions {
  toggle(): void;
  next(): void;
  prev(): void;
  playPlaylist(playlistId: string): void;
  refreshLibrary(): void;
  openSignIn(): void;
  closeSignIn(): void;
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

  /* 웹뷰 콜백은 렌더 사이클 밖에서 오므로 최신 값을 ref 로 따로 들고 있는다. */
  const signInVisibleRef = useRef(false);
  const lastUrlRef = useRef('');

  const [track, setTrack] = useState<TrackState>(EMPTY_TRACK);
  const [profile, setProfile] = useState<UserProfile>(EMPTY_PROFILE);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [isLibraryLoading, setLibraryLoading] = useState(false);
  const [isSignInVisible, setSignInVisible] = useState(false);
  const [adsBlocked, setAdsBlocked] = useState(0);
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);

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
    if (signInVisibleRef.current && url.startsWith(YT_MUSIC_ORIGIN)) {
      signInVisibleRef.current = false;
      setSignInVisible(false);
    }
  }, []);

  const handleReady = useCallback(() => {
    controllerRef.current?.resync();
  }, []);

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
    if (!lastUrlRef.current.startsWith(YT_MUSIC_ORIGIN)) {
      controllerRef.current?.goHome();
    }
  }, [isSignInVisible]);

  const actions = useMemo<YoutubeSessionActions>(
    () => ({
      toggle: () => controllerRef.current?.toggle(),
      next: () => controllerRef.current?.next(),
      prev: () => controllerRef.current?.prev(),
      playPlaylist: playlistId => controllerRef.current?.playPlaylist(playlistId),
      refreshLibrary,
      openSignIn,
      closeSignIn,
    }),
    [refreshLibrary, openSignIn, closeSignIn],
  );

  const state = useMemo<YoutubeSessionState>(
    () => ({
      track,
      profile,
      playlists,
      isLibraryLoading,
      isSignInVisible,
      adsBlocked,
      diagnostics,
    }),
    [track, profile, playlists, isLibraryLoading, isSignInVisible, adsBlocked, diagnostics],
  );

  const coreProps = useMemo(
    () => ({
      ref: controllerRef,
      visible: isSignInVisible,
      onTrack: setTrack,
      onProfile: handleProfile,
      onLibrary: handleLibrary,
      onAdBlocked: setAdsBlocked,
      onDiagnostics: setDiagnostics,
      onNavigate: handleNavigate,
      onReady: handleReady,
    }),
    [isSignInVisible, handleProfile, handleLibrary, handleNavigate, handleReady],
  );

  return {state, actions, coreProps};
}
