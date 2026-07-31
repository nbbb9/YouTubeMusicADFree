import React, {useCallback} from 'react';
import {ActivityIndicator, FlatList, Image, Text, TouchableOpacity, View} from 'react-native';

import type {Playlist} from '../core/bridge/BridgeTypes';

interface LibraryScreenProps {
  playlists: Playlist[];
  isLoading: boolean;
  isLoggedIn: boolean;
  onSelect(playlist: Playlist): void;
  onRefresh(): void;
}

export const LibraryScreen = ({
  playlists,
  isLoading,
  isLoggedIn,
  onSelect,
  onRefresh,
}: LibraryScreenProps) => {
  const renderItem = useCallback(
    ({item}: {item: Playlist}) => (
      <TouchableOpacity
        onPress={() => onSelect(item)}
        activeOpacity={0.7}
        className="flex-row items-center mb-3 p-3 bg-zinc-900 rounded-2xl">
        {item.thumbnailUrl ? (
          <Image
            source={{uri: item.thumbnailUrl}}
            className="w-14 h-14 rounded-lg bg-zinc-800"
            resizeMode="cover"
          />
        ) : (
          <View className="w-14 h-14 rounded-lg bg-zinc-800" />
        )}

        <View className="flex-1 ml-4 mr-2">
          <Text className="text-white text-base font-semibold" numberOfLines={1}>
            {item.title}
          </Text>
          {item.subtitle ? (
            <Text className="text-zinc-500 text-xs mt-1" numberOfLines={1}>
              {item.subtitle}
            </Text>
          ) : null}
        </View>

        <View className="w-10 h-10 bg-white rounded-full items-center justify-center">
          <Text className="text-black font-bold">▶</Text>
        </View>
      </TouchableOpacity>
    ),
    [onSelect],
  );

  const renderEmpty = () => {
    if (isLoading) {
      return (
        <View className="items-center py-16">
          <ActivityIndicator color="#ffffff" />
          <Text className="text-zinc-500 mt-4">보관함을 불러오는 중…</Text>
        </View>
      );
    }
    return (
      <View className="items-center py-16 px-6">
        <Text className="text-zinc-500 text-center">
          {isLoggedIn
            ? '재생목록이 없습니다.\n당겨서 새로고침해 보세요.'
            : '로그인하면 내 재생목록이 표시됩니다.'}
        </Text>
      </View>
    );
  };

  return (
    <FlatList
      data={playlists}
      keyExtractor={item => item.id}
      renderItem={renderItem}
      ListHeaderComponent={<Text className="text-white text-2xl font-bold mb-5">내 보관함</Text>}
      ListEmptyComponent={renderEmpty}
      refreshing={isLoading && playlists.length > 0}
      onRefresh={onRefresh}
      contentContainerClassName="px-4 pt-4 pb-32"
      className="flex-1"
    />
  );
};
