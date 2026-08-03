import React, {useCallback} from 'react';
import {FlatList, Text} from 'react-native';

import type {Diagnostics, Playlist} from '@/types';

import {DiagnosticsPanel} from '../components/DiagnosticsPanel';
import {LibraryEmptyState} from '../components/LibraryEmptyState';
import {PlaylistRow} from '../components/PlaylistRow';

interface LibraryScreenProps {
  playlists: Playlist[];
  isLoading: boolean;
  isLoggedIn: boolean;
  diagnostics: Diagnostics | null;
  /** 행 본문 탭 — 곡 목록을 연다. */
  onOpen(playlist: Playlist): void;
  /** 우측 재생 버튼 탭 — 첫 곡부터 재생한다. */
  onPlay(playlist: Playlist): void;
  onRefresh(): void;
}

export const LibraryScreen = ({
  playlists,
  isLoading,
  isLoggedIn,
  diagnostics,
  onOpen,
  onPlay,
  onRefresh,
}: LibraryScreenProps) => {
  const renderItem = useCallback(
    ({item}: {item: Playlist}) => (
      <PlaylistRow playlist={item} onOpen={onOpen} onPlay={onPlay} />
    ),
    [onOpen, onPlay],
  );

  const renderEmpty = useCallback(
    () => <LibraryEmptyState isLoading={isLoading} isLoggedIn={isLoggedIn} />,
    [isLoading, isLoggedIn],
  );

  /*
   * 진단은 목록이 비었을 때만, 그리고 ListEmptyComponent 가 아니라 푸터로 그린다.
   * 로딩 스피너에 가려 보이지 않는 일을 막기 위해서다.
   */
  const renderFooter = useCallback(
    () =>
      diagnostics && playlists.length === 0 ? (
        <DiagnosticsPanel diagnostics={diagnostics} />
      ) : null,
    [diagnostics, playlists.length],
  );

  return (
    <FlatList
      data={playlists}
      keyExtractor={item => item.id}
      renderItem={renderItem}
      ListHeaderComponent={
        <Text className="text-content text-[32px] font-extrabold tracking-tight mb-6">
          내 보관함
        </Text>
      }
      ListEmptyComponent={renderEmpty}
      ListFooterComponent={renderFooter}
      refreshing={isLoading && playlists.length > 0}
      onRefresh={onRefresh}
      contentContainerClassName="px-4 pt-2 pb-32"
      className="flex-1"
    />
  );
};
