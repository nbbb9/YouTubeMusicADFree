import React, {useCallback, useState} from 'react';
import {View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {HeadlessYoutubeCore, useYoutubeSession} from '@/core/youtube';
import {SignInOverlay} from '@/features/auth/components/SignInOverlay';
import {LibraryScreen} from '@/features/library/screens/LibraryScreen';
import {PlayerScreen} from '@/features/player/screens/PlayerScreen';
import type {AppTab, Playlist} from '@/types';

import {AppHeader} from './components/AppHeader';
import {TabBar} from './components/TabBar';

/** 로그인 오버레이 헤더가 차지하는 높이. WebView 를 그만큼 아래로 민다. */
const SIGN_IN_HEADER_HEIGHT = 56;

/**
 * 화면 조립만 담당한다.
 *
 * 재생 엔진과의 대화는 전부 useYoutubeSession 안에 있고, 여기서는
 * "어떤 탭에 무엇을 그릴지"만 결정한다.
 */
export const AppShell = () => {
  const insets = useSafeAreaInsets();
  const {state, actions, coreProps} = useYoutubeSession();
  const [tab, setTab] = useState<AppTab>('PLAYER');

  const handleTabSelect = useCallback(
    (next: AppTab) => {
      setTab(next);
      if (next === 'LIBRARY') {
        actions.refreshLibrary();
      }
    },
    [actions],
  );

  const handleSelectPlaylist = useCallback(
    (playlist: Playlist) => {
      actions.playPlaylist(playlist.id);
      setTab('PLAYER');
    },
    [actions],
  );

  return (
    <View className="flex-1 bg-canvas" style={{paddingTop: insets.top}}>
      <AppHeader
        profile={state.profile}
        adsBlocked={state.adsBlocked}
        onSignInPress={actions.openSignIn}
      />

      {tab === 'PLAYER' ? (
        <PlayerScreen
          track={state.track}
          onToggle={actions.toggle}
          onNext={actions.next}
          onPrev={actions.prev}
        />
      ) : (
        <LibraryScreen
          playlists={state.playlists}
          isLoading={state.isLibraryLoading}
          isLoggedIn={state.profile.isLoggedIn}
          diagnostics={state.diagnostics}
          onSelect={handleSelectPlaylist}
          onRefresh={actions.refreshLibrary}
        />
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
    </View>
  );
};
