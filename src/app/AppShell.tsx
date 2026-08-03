import React, {useCallback, useEffect, useState} from 'react';
import {BackHandler, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {HeadlessYoutubeCore, useYoutubeSession} from '@/core/youtube';
import {AccountSheet} from '@/features/auth/components/AccountSheet';
import {SignInOverlay} from '@/features/auth/components/SignInOverlay';
import {LibraryScreen} from '@/features/library/screens/LibraryScreen';
import {PlaylistDetailScreen} from '@/features/library/screens/PlaylistDetailScreen';
import {PlayerScreen} from '@/features/player/screens/PlayerScreen';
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
  const insets = useSafeAreaInsets();
  const {state, actions, coreProps} = useYoutubeSession();

  const [tab, setTab] = useState<AppTab>('PLAYER');
  /** 보관함 안에서 열어 본 재생목록. null 이면 목록 화면을 보여 준다. */
  const [openedPlaylist, setOpenedPlaylist] = useState<Playlist | null>(null);
  const [isAccountOpen, setAccountOpen] = useState(false);

  /* 계정 전환은 팝업을 닫고 로그인 화면으로 넘긴다. 둘이 겹쳐 뜨면 안 된다. */
  const handleSwitchAccount = useCallback(() => {
    setAccountOpen(false);
    actions.openSignIn();
  }, [actions]);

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

  /** 우측 재생 버튼 탭 — 첫 곡부터 재생하고 플레이어로 넘어간다. */
  const handlePlayPlaylist = useCallback(
    (playlist: Playlist) => {
      actions.playPlaylist(playlist.id);
      setTab('PLAYER');
    },
    [actions],
  );

  const handleSelectTrack = useCallback(
    (track: PlaylistTrack) => {
      if (!openedPlaylist) {
        return;
      }
      actions.playTrack(track.videoId, openedPlaylist.id);
      setTab('PLAYER');
    },
    [actions, openedPlaylist],
  );

  /*
   * 안드로이드 뒤로가기.
   *
   * 다른 앱과 같은 감각을 주려면 "한 단계씩 되돌아가기" 여야 한다.
   * 아무 데서나 앱이 꺼지면 재생 중이던 음악까지 같이 죽는다.
   *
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
      if (tab === 'LIBRARY') {
        setTab('PLAYER');
        return true;
      }
      return false;
    });

    return () => subscription.remove();
  }, [state.isSignInVisible, isAccountOpen, tab, openedPlaylist, actions]);

  const handlePlayAll = useCallback(() => {
    if (!openedPlaylist) {
      return;
    }
    actions.playPlaylist(openedPlaylist.id);
    setTab('PLAYER');
  }, [actions, openedPlaylist]);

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
        playlists={state.playlists}
        isLoading={state.isLibraryLoading}
        isLoggedIn={state.profile.isLoggedIn}
        diagnostics={state.diagnostics}
        onOpen={handleOpenPlaylist}
        onPlay={handlePlayPlaylist}
        onRefresh={actions.refreshLibrary}
      />
    );
  };

  return (
    <View className="flex-1 bg-canvas" style={{paddingTop: insets.top}}>
      <AppHeader
        profile={state.profile}
        adsBlocked={state.adsBlocked}
        onProfilePress={() => setAccountOpen(true)}
        onSignInPress={actions.openSignIn}
      />

      {tab === 'PLAYER' ? (
        <PlayerScreen
          track={state.track}
          onToggle={actions.toggle}
          onNext={actions.next}
          onPrev={actions.prev}
          onSeek={actions.seek}
        />
      ) : (
        renderLibraryTab()
      )}

      <TabBar current={tab} bottomInset={insets.bottom} onSelect={handleTabSelect} />

      {/*
        재생 엔진. 항상 마운트된 상태를 유지해야 하므로 조건부 렌더링하지 않고
        스타일만 바꿔 로그인 시 전면으로 끌어올린다(언마운트하면 세션이 날아간다).
      */}
      <HeadlessYoutubeCore
        {...coreProps}
        visibleTopInset={insets.top + SIGN_IN_HEADER_HEIGHT}
      />

      {state.isSignInVisible ? (
        <SignInOverlay topInset={insets.top} onClose={actions.closeSignIn} />
      ) : null}

      <AccountSheet
        visible={isAccountOpen}
        profile={state.profile}
        adsBlocked={state.adsBlocked}
        onClose={() => setAccountOpen(false)}
        onSwitchAccount={handleSwitchAccount}
      />
    </View>
  );
};
