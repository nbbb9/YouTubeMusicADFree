import './global.css';

import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Image, StatusBar, Text, TouchableOpacity, View} from 'react-native';
import {SafeAreaProvider, useSafeAreaInsets} from 'react-native-safe-area-context';

import {HeadlessYoutubeCore, type YoutubeController} from './src/components/HeadlessYoutubeCore';
import {
  EMPTY_TRACK,
  type Diagnostics,
  type Playlist,
  type TrackState,
  type UserProfile,
} from './src/core/bridge/BridgeTypes';
import {YT_MUSIC_ORIGIN} from './src/core/config/AppConfig';
import {LibraryScreen} from './src/screens/LibraryScreen';
import {PlayerScreen} from './src/screens/PlayerScreen';

type Tab = 'PLAYER' | 'LIBRARY';

const NO_PROFILE: UserProfile = {isLoggedIn: false, name: '', avatarUrl: ''};

/** 보관함 로딩 스피너가 영원히 도는 것을 막는다. */
const LIBRARY_TIMEOUT_MS = 10000;

const MainContent = () => {
  const insets = useSafeAreaInsets();
  const controllerRef = useRef<YoutubeController>(null);
  const libraryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 웹뷰 콜백은 렌더 사이클 밖에서 오므로 최신 값을 ref 로 따로 들고 있는다. */
  const signInVisibleRef = useRef(false);
  const lastUrlRef = useRef('');

  const [tab, setTab] = useState<Tab>('PLAYER');
  const [track, setTrack] = useState<TrackState>(EMPTY_TRACK);
  const [profile, setProfile] = useState<UserProfile>(NO_PROFILE);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [signInVisible, setSignInVisible] = useState(false);
  const [adsBlocked, setAdsBlocked] = useState(0);
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);

  useEffect(
    () => () => {
      if (libraryTimer.current) {
        clearTimeout(libraryTimer.current);
      }
    },
    [],
  );

  const stopLibraryTimer = useCallback(() => {
    if (libraryTimer.current) {
      clearTimeout(libraryTimer.current);
      libraryTimer.current = null;
    }
  }, []);

  const requestLibrary = useCallback(() => {
    controllerRef.current?.openLibrary();
    setLibraryLoading(true);
    stopLibraryTimer();
    libraryTimer.current = setTimeout(() => setLibraryLoading(false), LIBRARY_TIMEOUT_MS);
  }, [stopLibraryTimer]);

  const handleLibrary = useCallback(
    (next: Playlist[]) => {
      stopLibraryTimer();
      setLibraryLoading(false);
      setPlaylists(next);
    },
    [stopLibraryTimer],
  );

  const handleProfile = useCallback((next: UserProfile) => {
    setProfile(next);
    // 로그인이 끝나면 오버레이를 닫는다. 실제 이동은 아래 effect 가 맡는다.
    if (signInVisibleRef.current && next.isLoggedIn) {
      signInVisibleRef.current = false;
      setSignInVisible(false);
    }
  }, []);

  const handleReady = useCallback(() => {
    controllerRef.current?.resync();
  }, []);

  /*
   * 구글 로그인 플로우가 끝나면 continue 파라미터를 따라 YTM 으로 되돌아온다.
   * 그 시점이 오버레이를 닫아야 할 순간이다. 로그인 성공 여부와 무관하게
   * "구글 도메인을 벗어났다"는 사실만으로 판단하므로 놓칠 일이 없다.
   */
  const handleNavigate = useCallback((url: string) => {
    lastUrlRef.current = url;

    /*
     * /musicpremium 업셀에 갇혔을 때 여기서 다시 이동시키면 안 된다.
     * 서버는 전체 로드를 무조건 업셀로 되돌리므로 즉시 무한 리로드가 된다.
     * 탈출은 웹뷰 안에서 클라이언트 라우팅으로만 가능하다(BridgeScriptlet 참고).
     */
    if (signInVisibleRef.current && url.startsWith(YT_MUSIC_ORIGIN)) {
      signInVisibleRef.current = false;
      setSignInVisible(false);
    }
  }, []);

  const handleSelectPlaylist = useCallback((playlist: Playlist) => {
    controllerRef.current?.playPlaylist(playlist.id);
    setTab('PLAYER');
  }, []);

  const openTab = useCallback(
    (next: Tab) => {
      setTab(next);
      if (next === 'LIBRARY') {
        requestLibrary();
      }
    },
    [requestLibrary],
  );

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
    if (signInVisible) {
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
  }, [signInVisible]);

  return (
    <View className="flex-1 bg-zinc-950" style={{paddingTop: insets.top}}>
      {/* ── 헤더 ─────────────────────────────────────────── */}
      <View className="flex-row justify-between items-center px-5 py-3">
        <View className="flex-row items-center flex-1 mr-3">
          {profile.avatarUrl ? (
            <Image
              source={{uri: profile.avatarUrl}}
              className="w-9 h-9 rounded-full mr-3 bg-zinc-800"
            />
          ) : null}
          <View className="flex-1">
            <Text className="text-white font-semibold" numberOfLines={1}>
              {profile.isLoggedIn ? `${profile.name}님` : '로그인이 필요합니다'}
            </Text>
            {adsBlocked > 0 ? (
              <Text className="text-emerald-500 text-xs mt-0.5">광고 {adsBlocked}건 차단됨</Text>
            ) : null}
          </View>
        </View>

        <TouchableOpacity onPress={openSignIn} className="px-4 py-2 bg-white rounded-full">
          <Text className="text-black font-bold text-xs">
            {profile.isLoggedIn ? '계정 전환' : '로그인'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ── 본문 ─────────────────────────────────────────── */}
      {tab === 'PLAYER' ? (
        <PlayerScreen
          track={track}
          onToggle={() => controllerRef.current?.toggle()}
          onNext={() => controllerRef.current?.next()}
          onPrev={() => controllerRef.current?.prev()}
        />
      ) : (
        <LibraryScreen
          playlists={playlists}
          isLoading={libraryLoading}
          isLoggedIn={profile.isLoggedIn}
          diagnostics={diagnostics}
          onSelect={handleSelectPlaylist}
          onRefresh={requestLibrary}
        />
      )}

      {/* ── 하단 탭 ──────────────────────────────────────── */}
      <View
        className="absolute bottom-0 w-full flex-row justify-around items-center pt-4 bg-zinc-900 border-t border-zinc-800"
        style={{paddingBottom: insets.bottom + 16}}>
        <TouchableOpacity onPress={() => openTab('PLAYER')} className="px-6 py-1">
          <Text className={tab === 'PLAYER' ? 'text-white font-bold' : 'text-zinc-500'}>
            플레이어
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => openTab('LIBRARY')} className="px-6 py-1">
          <Text className={tab === 'LIBRARY' ? 'text-white font-bold' : 'text-zinc-500'}>
            보관함
          </Text>
        </TouchableOpacity>
      </View>

      {/*
        재생 엔진. 항상 마운트된 상태를 유지해야 하므로 조건부 렌더링하지 않고
        스타일만 바꿔 로그인 시 전면으로 끌어올린다.
      */}
      <HeadlessYoutubeCore
        ref={controllerRef}
        visible={signInVisible}
        visibleTopInset={insets.top + 56}
        onTrack={setTrack}
        onProfile={handleProfile}
        onLibrary={handleLibrary}
        onAdBlocked={setAdsBlocked}
        onDiagnostics={setDiagnostics}
        onNavigate={handleNavigate}
        onReady={handleReady}
      />

      {signInVisible ? (
        <View
          className="absolute top-0 left-0 right-0 flex-row items-center justify-between px-4 py-3 bg-zinc-950"
          style={{paddingTop: insets.top + 12}}>
          <Text className="text-white font-semibold">구글 로그인</Text>
          <TouchableOpacity onPress={closeSignIn} className="px-4 py-2 bg-zinc-800 rounded-full">
            <Text className="text-white text-xs font-bold">닫기</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor="#09090b" />
      <MainContent />
    </SafeAreaProvider>
  );
}
