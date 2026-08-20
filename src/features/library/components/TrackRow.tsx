import React, {useCallback} from 'react';
import {Pressable, Text, View} from 'react-native';

import {useTranslate} from '@/i18n';
import type {PlaylistTrack} from '@/types';
import {FadeInImage} from '@/design';

interface TrackRowProps {
  track: PlaylistTrack;
  /** 목록에서의 순번(1부터). */
  index: number;
  /** 지금 재생 중인 곡이면 강조한다. */
  isCurrent: boolean;
  onPress(track: PlaylistTrack): void;
}

export const TrackRow = ({track, index, isCurrent, onPress}: TrackRowProps) => {
  const t = useTranslate();
  const handlePress = useCallback(() => onPress(track), [onPress, track]);

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityState={{selected: isCurrent}}
      accessibilityLabel={t('playlist.playTrack', {title: track.title})}
      /* 눌린 순간 살짝 가라앉는다. 손가락이 닿았다는 것을 즉시 알린다. */
      style={({pressed}) => (pressed ? styles.pressed : undefined)}
      className={`flex-row items-center py-3 px-3 rounded-2xl ${isCurrent ? 'bg-surface' : ''}`}>
      {/* 번호 자리. 재생 중이면 표시로 바꿔 현재 위치를 한눈에 알 수 있게 한다. */}
      <View className="w-6 items-center">
        {isCurrent ? (
          <Text className="text-brand text-base">▶</Text>
        ) : (
          <Text className="text-contentFaint text-sm tabular-nums">{index}</Text>
        )}
      </View>

      <View className="w-14 h-14 rounded-xl bg-surfaceRaised overflow-hidden ml-2">
        {track.thumbnailUrl ? <FadeInImage uri={track.thumbnailUrl} className="w-14 h-14" /> : null}
      </View>

      <View className="flex-1 mx-3">
        <Text
          className={`text-[15px] leading-5 ${
            isCurrent ? 'text-brand font-bold' : 'text-content font-medium'
          }`}
          numberOfLines={2}>
          {track.title}
        </Text>
        {track.artist ? (
          <Text className="text-contentSubtle text-[13px] mt-1" numberOfLines={1}>
            {track.artist}
          </Text>
        ) : null}
      </View>

      {track.duration ? (
        <Text className="text-contentFaint text-xs tabular-nums">{track.duration}</Text>
      ) : null}
    </Pressable>
  );
};

const styles = {
  pressed: {opacity: 0.6, transform: [{scale: 0.985}]},
} as const;
