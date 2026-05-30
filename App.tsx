import './global.css';
import React, {useState, useRef} from 'react';
import {StatusBar, View, Text, TouchableOpacity, Image, Modal, ScrollView} from 'react-native';
import {SafeAreaProvider, useSafeAreaInsets} from 'react-native-safe-area-context';
import {WebView} from 'react-native-webview';
import {HeadlessYoutubeCore, YoutubeController} from './src/components/HeadlessYoutubeCore';
import {UserProfile, Playlist} from './src/core/bridge/BridgeTypes';
import {GoogleAuthUserAgentProvider} from './src/core/webview/UserAgentProvider';

// --- 화면 컴포넌트 1: 홈 플레이어 ---
const PlayerScreen = ({title, artist, isPlaying, controller}: any) => (
  <View className="flex-1 items-center justify-center">
    <View className="w-64 h-64 bg-zinc-800 rounded-3xl mb-8 shadow-2xl items-center justify-center">
      <Text className="text-zinc-600">Album Art</Text>
    </View>
    <Text className="text-white text-3xl font-bold text-center mb-2">{title}</Text>
    <Text className="text-zinc-400 text-lg text-center mb-16">{artist}</Text>

    <View className="flex-row items-center space-x-8">
      <TouchableOpacity
        onPress={() => controller?.prevTrack()}
        className="w-16 h-16 bg-zinc-800 rounded-full items-center justify-center">
        <Text className="text-white text-xl">{'<'}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => controller?.playPause()}
        className="w-20 h-20 bg-white rounded-full items-center justify-center">
        <Text className="text-black font-bold text-lg">{isPlaying ? 'PAUSE' : 'PLAY'}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => controller?.nextTrack()}
        className="w-16 h-16 bg-zinc-800 rounded-full items-center justify-center">
        <Text className="text-white text-xl">{'>'}</Text>
      </TouchableOpacity>
    </View>
  </View>
);

// --- 화면 컴포넌트 2: 보관함 (재생목록) ---
const LibraryScreen = ({playlists, controller}: any) => (
  <ScrollView className="flex-1 px-4 pt-4 mb-24">
    <Text className="text-white text-2xl font-bold mb-6">내 보관함</Text>
    {playlists.length === 0 && (
      <Text className="text-zinc-500 text-center mt-10">재생목록을 불러오는 중...</Text>
    )}
    {playlists.map((playlist: Playlist, index: number) => (
      <View
        key={index}
        className="flex-row items-center justify-between mb-4 p-3 bg-zinc-900 rounded-2xl">
        <View className="flex-row items-center flex-1">
          <Image
            source={{uri: playlist.thumbnailUrl}}
            className="w-16 h-16 rounded-lg mr-4 bg-zinc-800"
          />
          <Text className="text-white text-lg font-semibold flex-1" numberOfLines={1}>
            {playlist.title}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => controller?.playPlaylist(playlist.id)}
          className="w-12 h-12 bg-white rounded-full items-center justify-center ml-2">
          <Text className="text-black font-bold">▶</Text>
        </TouchableOpacity>
      </View>
    ))}
  </ScrollView>
);

const MainContent = () => {
  const [currentTab, setCurrentTab] = useState<'HOME' | 'LIBRARY'>('HOME');
  const [showLoginModal, setShowLoginModal] = useState(false);

  const [trackTitle, setTrackTitle] = useState('재생 대기 중');
  const [trackArtist, setTrackArtist] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  const controllerRef = useRef<YoutubeController>(null);
  const insets = useSafeAreaInsets();
  const userAgentProvider = new GoogleAuthUserAgentProvider();

  // App.tsx 컴포넌트 내부 상수 확인
  const YTM_URL = ['https://', 'music.', 'youtube.', 'com'].join('');

  return (
    <View className="flex-1 bg-zinc-950" style={{paddingTop: insets.top}}>
      {/* 💡 1. 상단 프로필 바 (동기화 버튼 추가됨) */}
      <View className="flex-row justify-between items-center px-6 py-4 bg-zinc-900/50">
        <View className="flex-row items-center">
          {profile ? (
            <>
              <Image source={{uri: profile.avatarUrl}} className="w-10 h-10 rounded-full mr-3" />
              <Text className="text-white font-semibold text-lg">{profile.name}님</Text>
            </>
          ) : (
            <Text className="text-zinc-400 font-semibold text-lg">로그인이 필요합니다</Text>
          )}
        </View>
        <View className="flex-row space-x-3">
          {/* 수동 새로고침(동기화) 버튼 */}
          <TouchableOpacity
            onPress={() => controllerRef.current?.reload()}
            className="px-3 py-2 bg-zinc-800 rounded-full items-center justify-center">
            <Text className="text-white text-sm font-bold">🔄 동기화</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setShowLoginModal(true)}
            className="px-4 py-2 bg-white rounded-full items-center justify-center">
            <Text className="text-black text-sm font-bold">{profile ? '계정 전환' : '로그인'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <HeadlessYoutubeCore
        ref={controllerRef}
        onTrackUpdate={(t, a, p) => {
          setTrackTitle(t);
          setTrackArtist(a);
          setIsPlaying(p);
        }}
        onProfileUpdate={p => setProfile(p)}
        onLibraryUpdate={pList => {
          setPlaylists(prev => (pList.length > prev.length ? pList : prev));
        }}
      />

      {currentTab === 'HOME' ? (
        <PlayerScreen
          title={trackTitle}
          artist={trackArtist}
          isPlaying={isPlaying}
          controller={controllerRef.current}
        />
      ) : (
        <LibraryScreen
          playlists={playlists}
          controller={{
            ...controllerRef.current,
            playPlaylist: id => {
              controllerRef.current?.playPlaylist(id);
              setCurrentTab('HOME'); // 👈 자동으로 플레이어 화면으로 전환!
            },
          }}
        />
      )}

      <View className="absolute bottom-0 w-full h-24 bg-zinc-900 flex-row justify-around items-center pb-6 rounded-t-3xl border-t border-zinc-800">
        <TouchableOpacity onPress={() => setCurrentTab('HOME')} className="items-center p-4">
          <Text className={currentTab === 'HOME' ? 'text-white font-bold' : 'text-zinc-500'}>
            플레이어
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            setCurrentTab('LIBRARY');
            // 💡 보관함 진입 시, 컨트롤러에 주입된 일반 유튜브 보관함 강제 리다이렉트 실행
            controllerRef.current?.navigateToLibrary();
          }}
          className="items-center p-4">
          <Text className={currentTab === 'LIBRARY' ? 'text-white font-bold' : 'text-zinc-500'}>
            보관함
          </Text>
        </TouchableOpacity>
      </View>

      {/* 구글 로그인 모달 */}
      <Modal visible={showLoginModal} animationType="slide" presentationStyle="pageSheet">
        <View className="flex-1 bg-zinc-950">
          <View className="flex-row justify-between p-4 bg-zinc-900 mt-10">
            <Text className="text-white font-bold text-lg">Google 계정 로그인</Text>
            <TouchableOpacity
              onPress={() => {
                setShowLoginModal(false);
                // 💡 1. 안드로이드가 로그인 쿠키를 시스템에 완전히 저장할 시간을 줍니다 (2초 딜레이)
                setTimeout(() => {
                  controllerRef.current?.reload();
                }, 2000);
              }}>
              <Text className="text-white text-lg">닫기</Text>
            </TouchableOpacity>
          </View>

          <WebView
            source={{uri: YTM_URL}}
            // 💡 2. 가장 중요한 수정: 모달창도 무조건 백그라운드와 동일하게 '데스크톱' 환경으로 엽니다!
            // 그래야 구글이 동일한 접속 기기로 인식하여 로그인을 풀지 않습니다.
            userAgent={userAgentProvider.getDesktopUserAgent()}
            sharedCookiesEnabled={true}
          />
        </View>
      </Modal>
    </View>
  );
};

// --- 최상단 진입점: 오직 Provider만 제공합니다 ---
export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor="#09090b" />
      <MainContent />
    </SafeAreaProvider>
  );
}
