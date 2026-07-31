import React, {useCallback} from 'react';
import {ActivityIndicator, FlatList, Text, TouchableOpacity, View} from 'react-native';

import {useTheme} from '@/design';
import type {Playlist, PlaylistTrack, PlaylistTracksPayload} from '@/types';

import {TrackRow} from '../components/TrackRow';

interface PlaylistDetailScreenProps {
  playlist: Playlist;
  data: PlaylistTracksPayload | null;
  isLoading: boolean;
  /** 지금 재생 중인 videoId. 목록에서 강조 표시에 쓴다. */
  currentVideoId: string;
  onBack(): void;
  onPlayAll(): void;
  onSelectTrack(track: PlaylistTrack): void;
}

export const PlaylistDetailScreen = ({
  playlist,
  data,
  isLoading,
  currentVideoId,
  onBack,
  onPlayAll,
  onSelectTrack,
}: PlaylistDetailScreenProps) => {
  const {colors} = useTheme();
  const tracks = data?.tracks ?? [];

  const renderItem = useCallback(
    ({item, index}: {item: PlaylistTrack; index: number}) => (
      <TrackRow
        track={item}
        index={index + 1}
        isCurrent={!!currentVideoId && item.videoId === currentVideoId}
        onPress={onSelectTrack}
      />
    ),
    [currentVideoId, onSelectTrack],
  );

  const renderEmpty = useCallback(() => {
    if (isLoading) {
      return (
        <View className="items-center py-16">
          <ActivityIndicator color={colors.content} />
          <Text className="text-contentSubtle mt-4">곡을 불러오는 중…</Text>
        </View>
      );
    }
    return (
      <View className="items-center py-16 px-6">
        <Text className="text-contentSubtle text-center">
          {data?.error ? `곡을 불러오지 못했습니다.\n(${data.error})` : '곡이 없습니다.'}
        </Text>
      </View>
    );
  }, [isLoading, data?.error, colors.content]);

  return (
    <View className="flex-1">
      {/* ── 헤더: 뒤로 + 제목 + 전체 재생 ── */}
      <View className="flex-row items-center px-4 pb-3">
        <TouchableOpacity
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="보관함으로 돌아가기"
          hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
          className="w-9 h-9 items-center justify-center">
          <Text className="text-content text-xl">‹</Text>
        </TouchableOpacity>

        <View className="flex-1 mx-2">
          <Text className="text-content text-lg font-bold" numberOfLines={1}>
            {playlist.title}
          </Text>
          <Text className="text-contentSubtle text-xs" numberOfLines={1}>
            {tracks.length > 0 ? `${tracks.length}곡` : playlist.subtitle}
          </Text>
        </View>

        <TouchableOpacity
          onPress={onPlayAll}
          accessibilityRole="button"
          accessibilityLabel="전체 재생"
          className="px-4 py-2 bg-accent rounded-full">
          <Text className="text-onAccent text-xs font-bold">전체 재생</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={tracks}
        keyExtractor={item => item.videoId}
        renderItem={renderItem}
        ListEmptyComponent={renderEmpty}
        contentContainerClassName="px-2 pb-32"
        className="flex-1"
      />
    </View>
  );
};
