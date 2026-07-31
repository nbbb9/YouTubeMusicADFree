import React, {useCallback} from 'react';
import {Text, TouchableOpacity, View} from 'react-native';

import type {PlaylistTrack} from '@/types';

interface TrackRowProps {
  track: PlaylistTrack;
  /** 목록에서의 순번(1부터). */
  index: number;
  /** 지금 재생 중인 곡이면 강조한다. */
  isCurrent: boolean;
  onPress(track: PlaylistTrack): void;
}

export const TrackRow = ({track, index, isCurrent, onPress}: TrackRowProps) => {
  const handlePress = useCallback(() => onPress(track), [onPress, track]);

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.6}
      accessibilityRole="button"
      accessibilityState={{selected: isCurrent}}
      accessibilityLabel={`${track.title} 재생`}
      className="flex-row items-center py-3 px-3 rounded-xl">
      {/* 재생 중이면 번호 대신 표시를 띄워 현재 위치를 한눈에 알 수 있게 한다. */}
      <View className="w-7 items-center">
        {isCurrent ? (
          <Text className="text-brand text-sm">▶</Text>
        ) : (
          <Text className="text-contentFaint text-sm">{index}</Text>
        )}
      </View>

      <View className="flex-1 mx-3">
        <Text
          className={`text-base ${isCurrent ? 'text-brand font-semibold' : 'text-content'}`}
          numberOfLines={1}>
          {track.title}
        </Text>
        {track.artist ? (
          <Text className="text-contentSubtle text-xs mt-0.5" numberOfLines={1}>
            {track.artist}
          </Text>
        ) : null}
      </View>

      {track.duration ? (
        <Text className="text-contentFaint text-xs">{track.duration}</Text>
      ) : null}
    </TouchableOpacity>
  );
};
