import React, {useCallback} from 'react';
import {Image, Text, TouchableOpacity, View} from 'react-native';

import type {Playlist} from '@/types';

interface PlaylistRowProps {
  playlist: Playlist;
  onSelect(playlist: Playlist): void;
}

export const PlaylistRow = ({playlist, onSelect}: PlaylistRowProps) => {
  const handlePress = useCallback(() => onSelect(playlist), [onSelect, playlist]);

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${playlist.title} 재생`}
      className="flex-row items-center mb-3 p-3 bg-surface rounded-card">
      {playlist.thumbnailUrl ? (
        <Image
          source={{uri: playlist.thumbnailUrl}}
          className="w-14 h-14 rounded-lg bg-surfaceRaised"
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View className="w-14 h-14 rounded-lg bg-surfaceRaised" />
      )}

      <View className="flex-1 ml-4 mr-2">
        <Text className="text-content text-base font-semibold" numberOfLines={1}>
          {playlist.title}
        </Text>
        {playlist.subtitle ? (
          <Text className="text-contentSubtle text-xs mt-1" numberOfLines={1}>
            {playlist.subtitle}
          </Text>
        ) : null}
      </View>

      {/* 행 전체가 이미 버튼이라 여기는 시각적 표시만 한다(중첩 터치 방지). */}
      <View className="w-10 h-10 bg-accent rounded-full items-center justify-center">
        <Text className="text-onAccent font-bold">▶</Text>
      </View>
    </TouchableOpacity>
  );
};
