import React, {useCallback} from 'react';
import {Image, Text, TouchableOpacity, View} from 'react-native';

import type {Playlist} from '@/types';

interface PlaylistRowProps {
  playlist: Playlist;
  /** 행 본문 탭 — 목록 안을 들여다본다. */
  onOpen(playlist: Playlist): void;
  /** 우측 재생 버튼 탭 — 첫 곡부터 바로 재생한다. */
  onPlay(playlist: Playlist): void;
}

/**
 * 터치 영역이 둘로 나뉜다.
 *
 *   [ 썸네일  제목/부제        ] [ ▶ ]
 *     └ onOpen (곡 목록 보기)     └ onPlay (바로 재생)
 *
 * 재생 버튼을 바깥 TouchableOpacity 안에 겹쳐 두면 두 핸들러가 같이 터지므로,
 * 형제로 나란히 두고 각자 터치를 받게 한다.
 */
export const PlaylistRow = ({playlist, onOpen, onPlay}: PlaylistRowProps) => {
  const handleOpen = useCallback(() => onOpen(playlist), [onOpen, playlist]);
  const handlePlay = useCallback(() => onPlay(playlist), [onPlay, playlist]);

  return (
    <View className="flex-row items-center mb-2.5 pr-2.5 bg-surface rounded-card overflow-hidden">
      <TouchableOpacity
        onPress={handleOpen}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityLabel={`${playlist.title} 곡 목록 열기`}
        className="flex-1 flex-row items-center p-3.5">
        {playlist.thumbnailUrl ? (
          <Image
            source={{uri: playlist.thumbnailUrl}}
            className="w-16 h-16 rounded-xl bg-surfaceRaised"
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View className="w-16 h-16 rounded-xl bg-surfaceRaised" />
        )}

        <View className="flex-1 ml-4">
          <Text className="text-content text-lg font-bold tracking-tight" numberOfLines={2}>
            {playlist.title}
          </Text>
          {playlist.subtitle ? (
            <Text className="text-contentSubtle text-[13px] mt-1" numberOfLines={1}>
              {playlist.subtitle}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={handlePlay}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`${playlist.title} 재생`}
        // 히트 영역을 넉넉히 잡아 손가락으로도 정확히 눌린다.
        hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
        className="w-12 h-12 bg-accent rounded-full items-center justify-center">
        <Text className="text-onAccent text-base font-bold">▶</Text>
      </TouchableOpacity>
    </View>
  );
};
