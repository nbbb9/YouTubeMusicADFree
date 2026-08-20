import React, {useCallback, useEffect, useState} from 'react';
import {FlatList, Pressable, Switch, Text, View} from 'react-native';

import {BottomSheet, FadeInImage, PillButton, useTheme} from '@/design';
import {useTranslate} from '@/i18n';
import type {Playlist} from '@/types';

interface PlaylistVisibilitySheetProps {
  visible: boolean;
  /** 감춘 것까지 포함한 전체 목록. 여기서는 하나도 빠지면 안 된다. */
  playlists: readonly Playlist[];
  hiddenIds: readonly string[];
  onClose(): void;
  /** 확인을 눌렀을 때. 감출 ID 전체를 넘긴다. */
  onConfirm(hiddenIds: readonly string[]): void;
}

/**
 * 보관함에 무엇을 보여 줄지 고르는 화면.
 *
 * 열면 먼저 전체 목록을 보여 주고, 편집을 눌러야 고를 수 있게 된다.
 * 고른 내용은 확인을 누르기 전까지 저장되지 않는다 —— 편집 중에 화면이 바로
 * 바뀌면 무엇을 되돌려야 하는지 알기 어렵다.
 *
 * 저장이 어디에 어떻게 되는지는 모른다. 결과만 밖으로 넘긴다.
 */
export const PlaylistVisibilitySheet = ({
  visible,
  playlists,
  hiddenIds,
  onClose,
  onConfirm,
}: PlaylistVisibilitySheetProps) => {
  const t = useTranslate();
  const [isEditing, setEditing] = useState(false);
  /** 편집 중인 임시 선택. 확인 전까지 바깥에 영향을 주지 않는다. */
  const [draft, setDraft] = useState<Set<string>>(() => new Set(hiddenIds));

  /* 열 때마다 저장된 상태에서 다시 시작한다. 지난번에 취소한 편집이 남으면 안 된다. */
  useEffect(() => {
    if (visible) {
      setDraft(new Set(hiddenIds));
      setEditing(false);
    }
  }, [visible, hiddenIds]);

  const toggle = useCallback((id: string) => {
    setDraft(current => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const renderItem = useCallback(
    ({item}: {item: Playlist}) => (
      <VisibilityRow
        playlist={item}
        isHidden={draft.has(item.id)}
        isEditing={isEditing}
        onToggle={toggle}
      />
    ),
    [draft, isEditing, toggle],
  );

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View className="flex-row items-center justify-between px-5 pb-3">
        <View className="flex-1 mr-3">
          <Text className="text-content text-lg font-bold tracking-tight">
            {t('visibility.title')}
          </Text>
          <Text className="text-contentSubtle text-xs mt-0.5">
            {isEditing
              ? t('visibility.editingHint')
              : t('visibility.summary', {total: playlists.length, hidden: draft.size})}
          </Text>
        </View>

        {isEditing ? (
          <PillButton label={t('common.confirm')} onPress={() => onConfirm([...draft])} />
        ) : (
          <PillButton label={t('common.edit')} tone="surface" onPress={() => setEditing(true)} />
        )}
      </View>

      <FlatList
        data={playlists}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        contentContainerClassName="px-3 pb-6"
        ListEmptyComponent={
          <Text className="text-contentSubtle text-sm text-center mt-10">
            아직 불러온 재생목록이 없습니다.
          </Text>
        }
      />
    </BottomSheet>
  );
};

const VisibilityRow = ({
  playlist,
  isHidden,
  isEditing,
  onToggle,
}: {
  playlist: Playlist;
  isHidden: boolean;
  isEditing: boolean;
  onToggle(id: string): void;
}) => {
  const {colors} = useTheme();
  const t = useTranslate();
  const handlePress = useCallback(() => onToggle(playlist.id), [onToggle, playlist.id]);

  /* 켜짐이 곧 "보인다". 사용자가 읽는 방향과 값의 방향을 맞춘다. */
  const isVisible = !isHidden;

  return (
    <Pressable
      onPress={handlePress}
      disabled={!isEditing}
      accessibilityRole="switch"
      accessibilityState={{checked: isVisible, disabled: !isEditing}}
      accessibilityLabel={t('visibility.toggle', {title: playlist.title})}
      className="flex-row items-center py-2.5 px-2 rounded-xl">
      <View className="w-12 h-12 rounded-lg bg-surfaceRaised overflow-hidden">
        {playlist.thumbnailUrl ? (
          <FadeInImage uri={playlist.thumbnailUrl} className="w-12 h-12" />
        ) : null}
      </View>

      <Text
        className={`flex-1 mx-3 text-base ${isVisible ? 'text-content' : 'text-contentFaint'}`}
        numberOfLines={1}>
        {playlist.title}
      </Text>

      {/*
        토글은 눈으로 보는 몫만 한다. 누르는 것은 행 전체가 받는다 ——
        작은 스위치를 정확히 짚게 하는 것보다 낫고, 둘이 각자 반응해서
        한 번 누른 것이 두 번 뒤집히는 일도 없다.
      */}
      <View pointerEvents="none">
        <Switch
          value={isVisible}
          disabled={!isEditing}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          trackColor={{false: colors.border, true: colors.brand}}
          thumbColor={colors.content}
        />
      </View>
    </Pressable>
  );
};
