import './global.css';
import React, {useState, useRef} from 'react';
import {StatusBar, View, Text, TouchableOpacity, Image, Modal, ScrollView} from 'react-native';
import {SafeAreaProvider, useSafeAreaInsets} from 'react-native-safe-area-context';
import {WebView} from 'react-native-webview';
import {HeadlessYoutubeCore, YoutubeController} from './src/components/HeadlessYoutubeCore';
import {UserProfile, Playlist} from './src/core/bridge/BridgeTypes';
import {GoogleAuthUserAgentProvider} from './src/core/webview/UserAgentProvider';

// --- 화면 컴포넌트 1: 홈 플레이어 ---
const PlayerScreen = ({title, artist, isPlaying, coverUrl, controller}: any) => (
  <View className="flex-1 items-center justify-center">
    {/* 💡 수정된 부분: 이제 coverUrl이 있으면 이미지를 띄우고, 없으면 회색 박스를 띄웁니다 */}
    {coverUrl ? (
      <Image
        source={{uri: coverUrl}}
        className="w-64 h-64 rounded-3xl mb-8 shadow-2xl bg-zinc-800"
        resizeMode="cover"
      />
    ) : (
      <View className="w-64 h-64 bg-zinc-800 rounded-3xl mb-8 shadow-2xl items-center justify-center">
        <Text className="text-zinc-600 font-bold">Album Art</Text>
      </View>
    )}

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
  const [trackCover, setTrackCover] = useState(''); // 💡 앨범 아트 상태 추가
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  const controllerRef = useRef<YoutubeController>(null);
  const insets = useSafeAreaInsets();
  const userAgentProvider = new GoogleAuthUserAgentProvider();
  const YTM_URL = ['https://', 'music.', 'youtube.', 'com'].join('');

  return (
    <View className="flex-1 bg-zinc-950" style={{paddingTop: insets.top}}>
      <View className="flex-row justify-between items-center px-6 py-4 bg-zinc-900/50">
        <View className="flex-row items-center">
          {profile && (
            <Image source={{uri: profile.avatarUrl}} className="w-10 h-10 rounded-full mr-3" />
          )}
          <Text className="text-white font-semibold text-lg">
            {profile ? profile.name + '님' : '로그인이 필요합니다'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => setShowLoginModal(true)}
          className="px-4 py-2 bg-white rounded-full">
          <Text className="text-black font-bold text-sm">{profile ? '계정 전환' : '로그인'}</Text>
        </TouchableOpacity>
      </View>

      <HeadlessYoutubeCore
        ref={controllerRef}
        onTrackUpdate={(t, a, p, c) => {
          setTrackTitle(t);
          setTrackArtist(a);
          setIsPlaying(p);
          if (c) setTrackCover(c); // 💡 이미지 주소 업데이트
        }}
        onProfileUpdate={p => setProfile(p)}
        onLibraryUpdate={pList => setPlaylists(pList)}
      />

      {currentTab === 'HOME' ? (
        <PlayerScreen
          title={trackTitle}
          artist={trackArtist}
          isPlaying={isPlaying}
          coverUrl={trackCover} // 💡 앨범 아트 전달
          controller={controllerRef.current}
        />
      ) : (
        <LibraryScreen
          playlists={playlists}
          controller={{
            ...controllerRef.current,
            playPlaylist: (id: string) => {
              controllerRef.current?.playPlaylist(id);
              setCurrentTab('HOME');
            },
          }}
        />
      )}

      <View className="absolute bottom-0 w-full h-24 bg-zinc-900 flex-row justify-around items-center pb-6 border-t border-zinc-800">
        <TouchableOpacity onPress={() => setCurrentTab('HOME')}>
          <Text className={currentTab === 'HOME' ? 'text-white font-bold' : 'text-zinc-500'}>
            플레이어
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            setCurrentTab('LIBRARY');
            controllerRef.current?.navigateToLibrary();
          }}>
          <Text className={currentTab === 'LIBRARY' ? 'text-white font-bold' : 'text-zinc-500'}>
            보관함
          </Text>
        </TouchableOpacity>
      </View>

      <Modal visible={showLoginModal} animationType="slide" presentationStyle="pageSheet">
        <View className="flex-1 bg-zinc-950">
          <TouchableOpacity
            onPress={() => {
              setShowLoginModal(false);
              setTimeout(() => controllerRef.current?.reload(), 2000);
            }}
            className="p-4 mt-10">
            <Text className="text-white">닫기</Text>
          </TouchableOpacity>
          <WebView
            source={{uri: YTM_URL}}
            userAgent={userAgentProvider.getDesktopUserAgent()}
            sharedCookiesEnabled={true}
          />
        </View>
      </Modal>
    </View>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <MainContent />
    </SafeAreaProvider>
  );
}
