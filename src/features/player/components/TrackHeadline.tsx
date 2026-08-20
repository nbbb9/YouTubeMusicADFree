import React from 'react';
import {Text, View} from 'react-native';

import {MarqueeText} from '@/design';
import {useTranslate} from '@/i18n';
import type {TrackState} from '@/types';

interface TrackHeadlineProps {
  track: TrackState;
  /** 세로는 가운데, 가로 분할은 왼쪽 정렬이다. */
  align?: 'center' | 'left';
}

/**
 * 곡 제목 + 그 아래 한 줄.
 *
 * 세로·가로 두 레이아웃이 이 덩어리를 그대로 공유한다. 각자 그리면
 * 한쪽만 고치는 일이 생긴다(제목 마퀴, 준비 중 문구 같은 것들).
 */
export const TrackHeadline = ({track, align = 'center'}: TrackHeadlineProps) => {
  const t = useTranslate();
  const isLeft = align === 'left';

  return (
    <View className={isLeft ? 'w-full items-start' : 'w-full items-center'}>
      {/*
        유튜브 제목은 대체로 길다. 두 줄로 접으면 화면이 출렁이고 그래도 잘리므로,
        한 줄로 두고 넘칠 때만 흘려 보여 준다.
      */}
      <MarqueeText
        align={align}
        className={`text-content text-[22px] font-bold tracking-tight ${
          isLeft ? '' : 'text-center'
        }`}>
        {track.title || t('player.nothingTitle')}
      </MarqueeText>

      {/*
        준비 중에는 아티스트 대신 진행 상황을 말해 준다. 아티스트 이름은 어차피
        곡 정보가 도착해야 나오는데, 사용자가 궁금한 건 그 시점에 이름이 아니다.
      */}
      <Text
        className={`text-[15px] mt-2 ${isLeft ? '' : 'text-center'} ${
          track.isLoading ? 'text-brand font-medium' : 'text-contentMuted'
        }`}
        numberOfLines={1}>
        {track.isLoading ? t('player.preparing') : track.artist}
      </Text>
    </View>
  );
};
