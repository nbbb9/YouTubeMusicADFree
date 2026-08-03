import React from 'react';
import {Text, View} from 'react-native';

import {EMPTY_TRACK} from '@/config';
import {MarqueeText} from '@/design';
import type {TrackState} from '@/types';

import {AlbumArt} from '../components/AlbumArt';
import {PlaybackControls} from '../components/PlaybackControls';
import {ProgressBar} from '../components/ProgressBar';

interface PlayerScreenProps {
  track: TrackState;
  onToggle(): void;
  onNext(): void;
  onPrev(): void;
  onSeek(seconds: number): void;
}

export const PlayerScreen = ({
  track,
  onToggle,
  onNext,
  onPrev,
  onSeek,
}: PlayerScreenProps) => (
  <View className="flex-1 items-center justify-center px-7">
    <View className="mb-12">
      <AlbumArt uri={track.coverUrl} isLoading={track.isLoading} />
    </View>

    {/*
      유튜브 제목은 대체로 길다. 두 줄로 접으면 화면이 출렁이고 그래도 잘리므로,
      한 줄로 두고 넘칠 때만 흘려 보여 준다.
    */}
    <MarqueeText className="text-content text-[22px] font-bold text-center tracking-tight">
      {track.title || EMPTY_TRACK.title}
    </MarqueeText>

    {/*
      준비 중에는 아티스트 대신 진행 상황을 말해 준다. 아티스트 이름은 어차피
      곡 정보가 도착해야 나오는데, 사용자가 궁금한 건 그 시점에 이름이 아니다.
    */}
    <Text
      className={
        track.isLoading
          ? 'text-brand text-[15px] text-center mt-2 mb-10 font-medium'
          : 'text-contentMuted text-[15px] text-center mt-2 mb-10'
      }
      numberOfLines={1}>
      {track.isLoading ? '재생 준비 중…' : track.artist}
    </Text>

    <View className="w-full mb-12">
      <ProgressBar position={track.position} duration={track.duration} onSeek={onSeek} />
    </View>

    <PlaybackControls
      isPlaying={track.isPlaying}
      onToggle={onToggle}
      onNext={onNext}
      onPrev={onPrev}
    />
  </View>
);
