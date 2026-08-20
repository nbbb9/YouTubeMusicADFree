import React, {useCallback} from 'react';
import {FlatList, Text, TouchableOpacity, View} from 'react-native';

import {useTranslate} from '@/i18n';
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
  /** 어떤 목록을 보여 줄지 고르는 화면을 연다. */
  onEditVisibility(): void;
}

export const LibraryScreen = ({
  playlists,
  isLoading,
  isLoggedIn,
  diagnostics,
  onOpen,
  onPlay,
  onRefresh,
  onEditVisibility,
}: LibraryScreenProps) => {
  const t = useTranslate();
  const renderItem = useCallback(
    ({item}: {item: Playlist}) => <PlaylistRow playlist={item} onOpen={onOpen} onPlay={onPlay} />,
    [onOpen, onPlay],
  );

  const renderEmpty = useCallback(
    () => <LibraryEmptyState isLoading={isLoading} isLoggedIn={isLoggedIn} />,
    [isLoading, isLoggedIn],
  );

  /*
   * 푸터는 두 가지를 맡는다.
   *  - 목록을 고르는 입구(목록이 비어 있어도 필요하다. 전부 감춰 둔 상태일 수 있다)
   *  - 진단. 목록이 비었을 때만, ListEmptyComponent 가 아니라 여기에 둔다
   *    —— 로딩 스피너에 가려 보이지 않는 일을 막기 위해서다.
   */
  const renderFooter = useCallback(
    () => (
      <View>
        {diagnostics && playlists.length === 0 ? (
          <DiagnosticsPanel diagnostics={diagnostics} />
        ) : null}

        <View className="items-center mt-6">
          <TouchableOpacity
            onPress={onEditVisibility}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={t('library.editVisibility')}
            className="px-5 py-3 rounded-full bg-surface border border-border">
            <Text className="text-contentMuted text-sm font-medium">
              {t('library.editVisibilityButton')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    ),
    [diagnostics, playlists.length, onEditVisibility, t],
  );

  return (
    <FlatList
      data={playlists}
      keyExtractor={item => item.id}
      renderItem={renderItem}
      ListHeaderComponent={
        <Text className="text-content text-[32px] font-extrabold tracking-tight mb-6">
          {t('library.title')}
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
