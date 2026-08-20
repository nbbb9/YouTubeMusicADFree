import React, {useCallback, useEffect, useRef} from 'react';
import {FlatList, Text, View} from 'react-native';

import {BottomSheet} from '@/design';
import {TrackRow} from '@/features/library/components/TrackRow';
import {useTranslate} from '@/i18n';
import type {PlaylistTrack} from '@/types';

interface PlaylistQueueSheetProps {
  visible: boolean;
  tracks: PlaylistTrack[];
  /** 지금 재생 중인 곡. 강조하고 그 자리로 스크롤한다. */
  currentVideoId: string;
  onClose(): void;
  onSelectTrack(track: PlaylistTrack): void;
}

/** 목록 항목 하나의 대략적인 높이. 스크롤 위치를 계산하는 데 쓴다. */
const ROW_HEIGHT = 80;

/**
 * 지금 재생 중인 재생목록을 보여 주는 시트.
 *
 * 시트가 어떻게 열리고 닫히는지는 BottomSheet 가 알아서 한다.
 * 여기서는 무엇을 담을지와, 열릴 때 어디를 보여 줄지만 정한다.
 */
export const PlaylistQueueSheet = ({
  visible,
  tracks,
  currentVideoId,
  onClose,
  onSelectTrack,
}: PlaylistQueueSheetProps) => {
  const t = useTranslate();
  const listRef = useRef<FlatList<PlaylistTrack>>(null);

  /*
   * 열릴 때 재생 중인 곡이 보이도록 옮긴다.
   * 열리는 애니메이션이 끝난 뒤에 움직여야 목록이 이미 그려져 있다.
   */
  useEffect(() => {
    if (!visible) {
      return;
    }
    const index = tracks.findIndex(item => item.videoId === currentVideoId);
    if (index < 0) {
      return;
    }

    const timer = setTimeout(() => {
      listRef.current?.scrollToIndex({index, animated: false, viewPosition: 0.3});
    }, 300);
    return () => clearTimeout(timer);
  }, [visible, tracks, currentVideoId]);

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

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text className="text-content text-[22px] font-extrabold tracking-tight px-5 pb-3">
        {t('queue.title')}
      </Text>

      {tracks.length ? (
        <FlatList
          ref={listRef}
          data={tracks}
          keyExtractor={(item, index) => `${item.videoId}-${index}`}
          renderItem={renderItem}
          getItemLayout={(_data, index) => ({
            length: ROW_HEIGHT,
            offset: ROW_HEIGHT * index,
            index,
          })}
          /* 목록이 짧거나 항목 높이가 달라 위치 계산이 빗나가도 앱이 죽지 않게 한다. */
          onScrollToIndexFailed={() => {}}
          showsVerticalScrollIndicator={false}
          contentContainerClassName="px-2 pb-6"
        />
      ) : (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-contentSubtle text-sm text-center">{t('queue.empty')}</Text>
        </View>
      )}
    </BottomSheet>
  );
};
