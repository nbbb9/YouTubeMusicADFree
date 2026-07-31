import React from 'react';
import {Image, Text, TouchableOpacity, View} from 'react-native';

import type {TrackState} from '../core/bridge/BridgeTypes';

interface PlayerScreenProps {
  track: TrackState;
  onToggle(): void;
  onNext(): void;
  onPrev(): void;
}

const formatTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '0:00';
  }
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
};

export const PlayerScreen = ({track, onToggle, onNext, onPrev}: PlayerScreenProps) => {
  const progress = track.duration > 0 ? Math.min(track.position / track.duration, 1) : 0;

  return (
    <View className="flex-1 items-center justify-center px-8">
      {track.coverUrl ? (
        <Image
          source={{uri: track.coverUrl}}
          className="w-64 h-64 rounded-3xl mb-10 bg-zinc-800"
          resizeMode="cover"
        />
      ) : (
        <View className="w-64 h-64 bg-zinc-800 rounded-3xl mb-10 items-center justify-center">
          <Text className="text-zinc-600 font-bold">Album Art</Text>
        </View>
      )}

      <Text className="text-white text-2xl font-bold text-center" numberOfLines={2}>
        {track.title}
      </Text>
      <Text className="text-zinc-400 text-base text-center mt-2 mb-8" numberOfLines={1}>
        {track.artist}
      </Text>

      <View className="w-full mb-10">
        <View className="h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
          <View className="h-1 bg-white rounded-full" style={{width: `${progress * 100}%`}} />
        </View>
        <View className="flex-row justify-between mt-2">
          <Text className="text-zinc-500 text-xs">{formatTime(track.position)}</Text>
          <Text className="text-zinc-500 text-xs">{formatTime(track.duration)}</Text>
        </View>
      </View>

      <View className="flex-row items-center gap-8">
        <TouchableOpacity
          onPress={onPrev}
          accessibilityLabel="이전 곡"
          className="w-16 h-16 bg-zinc-800 rounded-full items-center justify-center">
          <Text className="text-white text-xl">⏮</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onToggle}
          accessibilityLabel={track.isPlaying ? '일시정지' : '재생'}
          className="w-20 h-20 bg-white rounded-full items-center justify-center">
          <Text className="text-black font-bold text-2xl">{track.isPlaying ? '❚❚' : '▶'}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onNext}
          accessibilityLabel="다음 곡"
          className="w-16 h-16 bg-zinc-800 rounded-full items-center justify-center">
          <Text className="text-white text-xl">⏭</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};
