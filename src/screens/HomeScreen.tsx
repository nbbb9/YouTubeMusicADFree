import React, {useState} from 'react';
import {View, Text, TouchableOpacity} from 'react-native';
import {HeadlessYoutubeCore} from '../components/HeadlessYoutubeCore';

export const HomeScreen = () => {
  // 상태 관리 (곡 정보 및 웹뷰 표시 여부)
  const [title, setTitle] = useState<string>('재생 대기 중');
  const [artist, setArtist] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showWebCore, setShowWebCore] = useState<boolean>(true); // 초기 로그인을 위해 true로 시작

  return (
    <View className="flex-1 bg-zinc-950 px-6 py-12 justify-between">
      {/* 백그라운드 코어 엔진 (숨겨져 있거나 로그인 시 노출) */}
      <HeadlessYoutubeCore
        isVisible={showWebCore}
        onTrackUpdate={(newTitle, newArtist, currentPlayingState) => {
          setTitle(newTitle);
          setArtist(newArtist);
          setIsPlaying(currentPlayingState);
        }}
      />

      {/* --- 여기서부터 100% 우리가 통제하는 커스텀 네이티브 UI --- */}
      {!showWebCore && (
        <>
          <View className="items-center mt-20">
            {/* 가상의 앨범 아트 플레이스홀더 */}
            <View className="w-64 h-64 bg-zinc-800 rounded-3xl mb-8 shadow-2xl" />

            {/* 곡 정보 */}
            <Text className="text-white text-3xl font-bold text-center mb-2">{title}</Text>
            <Text className="text-zinc-400 text-lg text-center">{artist}</Text>
          </View>

          {/* 재생 컨트롤러 (현재는 상태 표시 역할, 추후 제어 기능 연동) */}
          <View className="flex-row justify-center items-center mb-20 space-x-8">
            <TouchableOpacity className="w-16 h-16 bg-zinc-800 rounded-full items-center justify-center">
              <Text className="text-white text-lg">{'<'}</Text>
            </TouchableOpacity>

            <TouchableOpacity className="w-20 h-20 bg-white rounded-full items-center justify-center">
              <Text className="text-black font-bold text-lg">{isPlaying ? 'PAUSE' : 'PLAY'}</Text>
            </TouchableOpacity>

            <TouchableOpacity className="w-16 h-16 bg-zinc-800 rounded-full items-center justify-center">
              <Text className="text-white text-lg">{'>'}</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* 로그인 및 UI 전환 버튼 */}
      <TouchableOpacity
        className="absolute top-12 right-6 p-3 bg-zinc-800 rounded-xl z-50"
        onPress={() => setShowWebCore(!showWebCore)}>
        <Text className="text-white text-sm font-bold">
          {showWebCore ? '로그인 완료 (UI로 돌아가기)' : '유튜브 로그인 화면 열기'}
        </Text>
      </TouchableOpacity>
    </View>
  );
};
