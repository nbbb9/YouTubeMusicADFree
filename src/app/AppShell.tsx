import React, {useCallback, useEffect, useState} from 'react';
import {Alert, BackHandler, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {HeadlessYoutubeCore, useYoutubeSession} from '@/core/youtube';
import {MINI_PLAYER_HEIGHT, Reveal, ScreenTransition, TAB_BAR_HEIGHT} from '@/design';
import {AccountSheet} from '@/features/auth/components/AccountSheet';
import {SignInOverlay} from '@/features/auth/components/SignInOverlay';
import {SignInScreen} from '@/features/auth/screens/SignInScreen';
import {SplashScreen} from '@/features/auth/screens/SplashScreen';
import {profileForSession} from '@/features/auth/sessionPolicy';
import {useSessionGate} from '@/features/auth/useSessionGate';
import {PlaylistVisibilitySheet} from '@/features/library/components/PlaylistVisibilitySheet';
import {useHiddenPlaylists} from '@/features/library/useHiddenPlaylists';
import {LibraryScreen} from '@/features/library/screens/LibraryScreen';
import {PlaylistDetailScreen} from '@/features/library/screens/PlaylistDetailScreen';
import {MiniPlayer} from '@/features/player/components/MiniPlayer';
import {PlaylistQueueSheet} from '@/features/player/components/PlaylistQueueSheet';
import {SleepTimerSheet} from '@/features/player/components/SleepTimerSheet';
import {useSleepTimer} from '@/features/player/useSleepTimer';
import {PlayerScreen} from '@/features/player/screens/PlayerScreen';
import {SettingsScreen} from '@/features/settings/screens/SettingsScreen';
import {useTranslate} from '@/i18n';
import type {AppTab, Playlist, PlaylistTrack} from '@/types';

import {AppHeader} from './components/AppHeader';
import {TabBar} from './components/TabBar';

/** 로그인 오버레이 헤더가 차지하는 높이. WebView 를 그만큼 아래로 민다. */
const SIGN_IN_HEADER_HEIGHT = 56;

/**
 * 화면 조립만 담당한다.
 *
 * 재생 엔진과의 대화는 전부 useYoutubeSession 안에 있고, 여기서는
 * "어떤 탭에 무엇을 그릴지"만 결정한다.
 *
 * 화면이 더 늘어나면 react-navigation 을 넣을 자리지만, 지금은 탭 두 개와
 * 그 안의 상세 화면 하나뿐이라 지역 상태로 충분하다.
 */
export const AppShell = () => {
  const t = useTranslate();
  const insets = useSafeAreaInsets();
  const {state, actions, coreProps} = useYoutubeSession();
  /* 어느 화면을 그릴지는 여기서만 정한다. 판단 규칙은 sessionPolicy 가 갖고 있다. */
  const sessionStatus = useSessionGate(state.sessionVerdict);
  /* 화면은 판정을 따른다. 계정 이름이 늦게 와도 로그인 여부가 흔들리지 않는다. */
  const profile = profileForSession(state.profile, sessionStatus);

  const [tab, setTab] = useState<AppTab>('PLAYER');
  /** 보관함 안에서 열어 본 재생목록. null 이면 목록 화면을 보여 준다. */
  const [openedPlaylist, setOpenedPlaylist] = useState<Playlist | null>(null);
  const [isAccountOpen, setAccountOpen] = useState(false);
  const [isQueueOpen, setQueueOpen] = useState(false);
  const [isVisibilityOpen, setVisibilityOpen] = useState(false);
  const [isSleepOpen, setSleepOpen] = useState(false);

  /*
   * 잠자기 타이머. 세는 일과 음량 계산은 서비스가 하고, 여기서는 재생 조작만 빌려준다.
   */
  const sleep = useSleepTimer({
    setVolume: actions.setVolume,
    pausePlayback: actions.pausePlayback,
    /* 광고·버퍼링이 빠진 "진짜 소리". 이때부터 시간을 센다. */
    isAudible: state.track.isPlaying && !state.track.isLoading,
  });

  /** 잠자기 모드는 고른 목록을 틀고 나서 시간을 재기 시작한다. */
  const handleSleepStart = useCallback(() => {
    actions.playPlaylist(sleep.settings.playlistId);
    sleep.start();
    setSleepOpen(false);
  }, [actions, sleep]);

  /*
   * 어떤 목록을 감출지는 이 기기의 보기 방식이다. 세션이 받아 온 원본 목록은
   * 손대지 않고, 화면에 넘길 때만 걸러 낸다 —— 편집 화면은 전체를 봐야 한다.
   */
  const hidden = useHiddenPlaylists();

  /* 계정 전환은 팝업을 닫고 로그인 화면으로 넘긴다. 둘이 겹쳐 뜨면 안 된다. */
  const handleSwitchAccount = useCallback(() => {
    setAccountOpen(false);
    actions.openSignIn();
  }, [actions]);

  /*
   * 로그아웃은 되돌릴 수 없다 —— 다시 들으려면 2단계 인증까지 포함한 구글 로그인을
   * 처음부터 해야 한다. 잘못 눌러서 그렇게 되는 일이 없도록 여기서 한 번 묻는다.
   * 시트는 이 사정을 모른 채 "눌렸다"만 알려 준다.
   */
  const handleSignOut = useCallback(() => {
    Alert.alert(t('account.signOutTitle'), t('account.signOutBody'), [
      {text: t('common.cancel'), style: 'cancel'},
      {
        text: t('account.signOut'),
        style: 'destructive',
        onPress: () => {
          setAccountOpen(false);
          actions.signOut();
        },
      },
    ]);
  }, [actions, t]);

  const handleTabSelect = useCallback(
    (next: AppTab) => {
      setTab(next);
      if (next === 'LIBRARY') {
        // 보관함으로 올 때는 항상 목록부터. 이전에 열어 둔 상세는 닫는다.
        setOpenedPlaylist(null);
        actions.refreshLibrary();
      }
    },
    [actions],
  );

  /** 행 본문 탭 — 곡 목록만 연다. 재생 중인 음악은 그대로 둔다. */
  const handleOpenPlaylist = useCallback(
    (playlist: Playlist) => {
      setOpenedPlaylist(playlist);
      actions.openPlaylist(playlist);
    },
    [actions],
  );

  /*
   * 재생을 걸어도 화면을 옮기지 않는다.
   *
   * 듣고 싶은 곡을 고른 것이지 화면을 바꾸고 싶었던 게 아니다. 보던 목록에
   * 그대로 남아 이어서 고를 수 있어야 하고, 재생 상태는 아래 미니 플레이어가
   * 계속 보여 준다.
   */
  const handlePlayPlaylist = useCallback(
    (playlist: Playlist) => actions.playPlaylist(playlist.id),
    [actions],
  );

  const handleSelectTrack = useCallback(
    (track: PlaylistTrack) => {
      if (!openedPlaylist) {
        return;
      }
      actions.playTrack(track.videoId, openedPlaylist.id);
    },
    [actions, openedPlaylist],
  );

  /**
   * 재생목록 시트에서 곡을 고르면 그 목록 안에서 이어 재생하고 시트를 닫는다.
   * 고르는 순간 볼일이 끝났는데 목록이 남아 있으면 한 번 더 닫아야 한다.
   */
  const handleSelectQueueTrack = useCallback(
    (track: PlaylistTrack) => {
      setQueueOpen(false);
      actions.playTrack(track.videoId, state.playlistTracks?.playlistId ?? '');
    },
    [actions, state.playlistTracks],
  );

  /*
   * 안드로이드 뒤로가기.
   *
   * 다른 앱과 같은 감각을 주려면 "한 단계씩 되돌아가기" 여야 한다.
   * 아무 데서나 앱이 꺼지면 재생 중이던 음악까지 같이 죽는다.
   *
   *   잠자기 시트      -> 닫기
   *   표시 편집 시트   -> 닫기
   *   재생목록 시트    -> 닫기
   *   계정 팝업        -> 닫기
   *   로그인 오버레이  -> 닫기
   *   재생목록 상세    -> 목록으로
   *   보관함 탭        -> 플레이어 탭
   *   플레이어 탭      -> 앱 종료 (기본 동작에 맡긴다)
   *
   * true 를 돌려주면 우리가 처리했다는 뜻이라 앱이 꺼지지 않는다.
   */
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isSleepOpen) {
        setSleepOpen(false);
        return true;
      }
      if (isVisibilityOpen) {
        setVisibilityOpen(false);
        return true;
      }
      if (isQueueOpen) {
        setQueueOpen(false);
        return true;
      }
      if (isAccountOpen) {
        setAccountOpen(false);
        return true;
      }
      if (state.isSignInVisible) {
        actions.closeSignIn();
        return true;
      }
      if (tab === 'LIBRARY' && openedPlaylist) {
        setOpenedPlaylist(null);
        return true;
      }
      if (tab !== 'PLAYER') {
        setTab('PLAYER');
        return true;
      }
      return false;
    });

    return () => subscription.remove();
  }, [
    state.isSignInVisible,
    isAccountOpen,
    isQueueOpen,
    isVisibilityOpen,
    isSleepOpen,
    tab,
    openedPlaylist,
    actions,
  ]);

  const handlePlayAll = useCallback(() => {
    if (!openedPlaylist) {
      return;
    }
    actions.playPlaylist(openedPlaylist.id);
    setTab('PLAYER');
  }, [actions, openedPlaylist]);

  /*
   * 무언가를 고른 뒤부터 보인다. 아무것도 튼 적이 없으면 보여 줄 것이 없다.
   * 플레이어 탭에서는 같은 내용이 크게 떠 있으므로 감춘다.
   */
  const showMiniPlayer = tab !== 'PLAYER' && !!state.track.videoId;

  const renderLibraryTab = () => {
    if (openedPlaylist) {
      return (
        <PlaylistDetailScreen
          playlist={openedPlaylist}
          data={state.playlistTracks}
          isLoading={state.isPlaylistLoading}
          currentVideoId={state.track.videoId}
          onBack={() => setOpenedPlaylist(null)}
          onPlayAll={handlePlayAll}
          onSelectTrack={handleSelectTrack}
        />
      );
    }

    return (
      <LibraryScreen
        playlists={hidden.visible(state.playlists)}
        isLoading={state.isLibraryLoading}
        isLoggedIn={profile.isLoggedIn}
        diagnostics={state.diagnostics}
        onOpen={handleOpenPlaylist}
        onPlay={handlePlayPlaylist}
        onRefresh={actions.refreshLibrary}
        onEditVisibility={() => setVisibilityOpen(true)}
      />
    );
  };

  /*
   * 세션 확인이 끝나기 전에는 본 화면을 그리지 않는다.
   *
   * 재생 엔진(HeadlessYoutubeCore)만은 어느 상태에서나 붙어 있어야 한다 ——
   * 세션을 확인하는 주체가 그 웹뷰이고, 언마운트하면 확인 자체가 시작되지 않는다.
   * 그래서 아래 세 갈래가 모두 같은 엔진을 껴안고 있다.
   */
  const engine = (
    <>
      <HeadlessYoutubeCore {...coreProps} visibleTopInset={insets.top + SIGN_IN_HEADER_HEIGHT} />
      {state.isSignInVisible ? (
        <SignInOverlay topInset={insets.top} onClose={actions.closeSignIn} />
      ) : null}
    </>
  );

  if (sessionStatus === 'checking') {
    return (
      <View className="flex-1 bg-canvas">
        <SplashScreen />
        {engine}
      </View>
    );
  }

  if (sessionStatus === 'signedOut') {
    return (
      <View className="flex-1 bg-canvas" style={{paddingTop: insets.top}}>
        {/* 로그인 화면이 떠 있는 동안 로그인 웹뷰가 그 위로 올라온다. */}
        {state.isSignInVisible ? null : <SignInScreen onSignIn={actions.openSignIn} />}
        {engine}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-canvas" style={{paddingTop: insets.top}}>
      <AppHeader
        profile={profile}
        adsBlocked={state.adsBlocked}
        onProfilePress={() => {
          setAccountOpen(true);
          actions.refreshAccounts();
        }}
        onSignInPress={actions.openSignIn}
        onSleepPress={() => setSleepOpen(true)}
        isSleepTimerRunning={sleep.status.isRunning || sleep.status.isWaitingForPlayback}
      />

      {/* 미니 플레이어는 absolute 로 떠 있으므로 그만큼 자리를 비워 준다. */}
      <View className="flex-1" style={showMiniPlayer ? styles.withMiniPlayer : undefined}>
        <ScreenTransition id={openedPlaylist ? `${tab}:${openedPlaylist.id}` : tab}>
          {tab === 'PLAYER' ? (
            <PlayerScreen
              track={state.track}
              onToggle={actions.toggle}
              onNext={actions.next}
              onPrev={actions.prev}
              onSeek={actions.seek}
              onSwipeUp={() => setQueueOpen(true)}
              onOpenLibrary={() => handleTabSelect('LIBRARY')}
            />
          ) : tab === 'SETTINGS' ? (
            <SettingsScreen />
          ) : (
            renderLibraryTab()
          )}
        </ScreenTransition>
      </View>

      {/*
        미니 플레이어. 전체 플레이어와 같은 track 하나를 읽으므로 두 화면이
        어긋날 수 없다. 플레이어 탭에서는 같은 내용이 크게 떠 있으므로 감춘다.
      */}
      <View
        className="absolute left-0 right-0"
        pointerEvents="box-none"
        style={{bottom: insets.bottom + TAB_BAR_HEIGHT}}>
        <Reveal visible={showMiniPlayer}>
          <MiniPlayer
            track={state.track}
            onExpand={() => setTab('PLAYER')}
            onToggle={actions.toggle}
            onNext={actions.next}
            onPrev={actions.prev}
          />
        </Reveal>
      </View>

      <TabBar current={tab} bottomInset={insets.bottom} onSelect={handleTabSelect} />

      {engine}

      <PlaylistQueueSheet
        visible={isQueueOpen}
        tracks={state.playlistTracks?.tracks ?? []}
        currentVideoId={state.track.videoId}
        onClose={() => setQueueOpen(false)}
        onSelectTrack={handleSelectQueueTrack}
      />

      <PlaylistVisibilitySheet
        visible={isVisibilityOpen}
        playlists={state.playlists}
        hiddenIds={hidden.hiddenIds}
        onClose={() => setVisibilityOpen(false)}
        onConfirm={ids => {
          hidden.replace(ids);
          setVisibilityOpen(false);
        }}
      />

      <SleepTimerSheet
        visible={isSleepOpen}
        playlists={hidden.visible(state.playlists)}
        settings={sleep.settings}
        status={sleep.status}
        onClose={() => setSleepOpen(false)}
        onChange={sleep.update}
        onStart={handleSleepStart}
        onStop={sleep.stop}
      />

      <AccountSheet
        visible={isAccountOpen}
        profile={profile}
        adsBlocked={state.adsBlocked}
        onClose={() => setAccountOpen(false)}
        accounts={state.accounts}
        onSwitchAccount={handleSwitchAccount}
        onSelectAccount={account => {
          setAccountOpen(false);
          actions.switchAccount(account);
        }}
        onSignOut={handleSignOut}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  withMiniPlayer: {paddingBottom: MINI_PLAYER_HEIGHT},
});
