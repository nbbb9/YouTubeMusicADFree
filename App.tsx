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

// --- 💡 여기서부터 수정됨: 메인 로직을 자식 컴포넌트로 분리 ---
const MainContent = () => {
  const [currentTab, setCurrentTab] = useState<'HOME' | 'LIBRARY'>('HOME');
  const [showLoginModal, setShowLoginModal] = useState(false);

  const [trackTitle, setTrackTitle] = useState('재생 대기 중');
  const [trackArtist, setTrackArtist] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  const controllerRef = useRef<YoutubeController>(null);

  // 이제 이 훅은 SafeAreaProvider 내부에 있으므로 안전하게 동작합니다.
  const insets = useSafeAreaInsets();
  const userAgentProvider = new GoogleAuthUserAgentProvider();

  return (
    <View className="flex-1 bg-zinc-950" style={{paddingTop: insets.top}}>
      {/* 상단 프로필 바 */}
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
        <TouchableOpacity
          onPress={() => setShowLoginModal(true)}
          className="px-4 py-2 bg-zinc-800 rounded-full">
          <Text className="text-white text-sm font-bold">{profile ? '계정 전환' : '로그인'}</Text>
        </TouchableOpacity>
      </View>

      {/* 백그라운드 코어엔진 */}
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

      {/* 메인 탭 렌더링 */}
      {currentTab === 'HOME' ? (
        <PlayerScreen
          title={trackTitle}
          artist={trackArtist}
          isPlaying={isPlaying}
          controller={controllerRef.current}
        />
      ) : (
        <LibraryScreen playlists={playlists} controller={controllerRef.current} />
      )}

      {/* 하단 커스텀 탭 바 */}
      <View className="absolute bottom-0 w-full h-24 bg-zinc-900 flex-row justify-around items-center pb-6 rounded-t-3xl border-t border-zinc-800">
        <TouchableOpacity onPress={() => setCurrentTab('HOME')} className="items-center p-4">
          <Text className={currentTab === 'HOME' ? 'text-white font-bold' : 'text-zinc-500'}>
            플레이어
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setCurrentTab('LIBRARY')} className="items-center p-4">
          <Text className={currentTab === 'LIBRARY' ? 'text-white font-bold' : 'text-zinc-500'}>
            보관함
          </Text>
        </TouchableOpacity>
      </View>

      {/* 구글 로그인 모달 */}
      <Modal visible={showLoginModal} animationType="slide" presentationStyle="pageSheet">
        <View className="flex-1 bg-zinc-950">
          <View className="flex-row justify-between p-4 bg-zinc-900 mt-10">
            <Text className="text-white font-bold text-lg">유튜브 웹에서 로그인하세요</Text>
            <TouchableOpacity onPress={() => setShowLoginModal(false)}>
              <Text className="text-white text-lg">닫기</Text>
            </TouchableOpacity>
          </View>

          <WebView
            // 우회 조립한 진짜 URL
            source={{uri: 'https://' + 'music.youtube.com'}}
            userAgent={userAgentProvider.getMobileUserAgent()}
            sharedCookiesEnabled={true}
            onNavigationStateChange={navState => {
              const url = navState.url;

              // 1. 사용자가 우측 상단 로그인 버튼을 눌러 구글 계정 화면으로 넘어간 것을 감지
              if (url.includes('accounts.google.com')) {
                // (선택) 여기서 내부 상태를 바꿔도 좋지만,
                // 가장 확실한 방법은 사용자가 로그인을 마치고
                // 다시 뮤직 홈으로 돌아왔을 때 수동으로 '닫기'를 누르게 하거나
                // 아래처럼 콜백 처리를 하는 것입니다.
              }

              // 2. 로그인을 마치고 완벽히 유튜브 뮤직 홈으로 리다이렉트 되었을 때
              // 만약 앱이 강제로 꺼진다면, 이 자동 닫기 로직을 빼고 '수동 닫기'만 쓰셔도 됩니다.
              if (url === 'https://' + 'music.youtube.com/') {
                // setShowLoginModal(false);
                // controllerRef.current?.reload();
              }
            }}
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
