import React, {useState, useRef} from 'react';
import {View, Text, TouchableOpacity} from 'react-native';
import {HeadlessYoutubeCore, YoutubeController} from '../components/HeadlessYoutubeCore';

export const HomeScreen = () => {
  const [title, setTitle] = useState<string>('재생 대기 중');
  const [artist, setArtist] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showWebCore, setShowWebCore] = useState<boolean>(true);

  // 컨트롤러 Ref 생성
  const playerControllerRef = useRef<YoutubeController>(null);

  return (
    <View className="flex-1 bg-zinc-950 px-6 py-12 justify-between">
      <HeadlessYoutubeCore
        ref={playerControllerRef} // Ref 연결
        isVisible={showWebCore}
        onTrackUpdate={(newTitle, newArtist, currentPlayingState) => {
          setTitle(newTitle);
          setArtist(newArtist);
          setIsPlaying(currentPlayingState);
        }}
      />

      {!showWebCore && (
        <>
          <View className="items-center mt-20">
            <View className="w-64 h-64 bg-zinc-800 rounded-3xl mb-8 shadow-2xl items-center justify-center">
              <Text className="text-zinc-600">Album Art</Text>
            </View>

            <Text className="text-white text-3xl font-bold text-center mb-2">{title}</Text>
            <Text className="text-zinc-400 text-lg text-center">{artist}</Text>
          </View>

          <View className="flex-row justify-center items-center mb-20 space-x-8">
            {/* 이전 곡 버튼 */}
            <TouchableOpacity
              onPress={() => playerControllerRef.current?.prevTrack()}
              className="w-16 h-16 bg-zinc-800 rounded-full items-center justify-center">
              <Text className="text-white text-lg">{'<'}</Text>
            </TouchableOpacity>

            {/* 재생/일시정지 버튼 */}
            <TouchableOpacity
              onPress={() => playerControllerRef.current?.playPause()}
              className="w-20 h-20 bg-white rounded-full items-center justify-center">
              <Text className="text-black font-bold text-lg">{isPlaying ? 'PAUSE' : 'PLAY'}</Text>
            </TouchableOpacity>

            {/* 다음 곡 버튼 */}
            <TouchableOpacity
              onPress={() => playerControllerRef.current?.nextTrack()}
              className="w-16 h-16 bg-zinc-800 rounded-full items-center justify-center">
              <Text className="text-white text-lg">{'>'}</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      <TouchableOpacity
        className="absolute top-12 right-6 p-3 bg-zinc-800 rounded-xl z-50"
        onPress={() => setShowWebCore(!showWebCore)}>
        <Text className="text-white text-sm font-bold">
          {showWebCore ? '로그인 완료 (UI로 돌아가기)' : '유튜브 웹 열기'}
        </Text>
      </TouchableOpacity>
    </View>
  );
};
