import React from 'react';
import {Text, View} from 'react-native';

import {EMPTY_TRACK} from '@/config';
import type {TrackState} from '@/types';

import {AlbumArt} from '../components/AlbumArt';
import {PlaybackControls} from '../components/PlaybackControls';
import {ProgressBar} from '../components/ProgressBar';

interface PlayerScreenProps {
  track: TrackState;
  onToggle(): void;
  onNext(): void;
  onPrev(): void;
}

export const PlayerScreen = ({track, onToggle, onNext, onPrev}: PlayerScreenProps) => (
  <View className="flex-1 items-center justify-center px-8">
    <View className="mb-10">
      <AlbumArt uri={track.coverUrl} />
    </View>

    <Text className="text-content text-2xl font-bold text-center" numberOfLines={2}>
      {/* 곡 전환 순간에는 제목이 잠깐 비는데, 그때 빈 화면 대신 대기 문구를 보여 준다. */}
      {track.title || EMPTY_TRACK.title}
    </Text>
    <Text className="text-contentMuted text-base text-center mt-2 mb-8" numberOfLines={1}>
      {track.artist}
    </Text>

    <View className="w-full mb-10">
      <ProgressBar position={track.position} duration={track.duration} />
    </View>

    <PlaybackControls
      isPlaying={track.isPlaying}
      onToggle={onToggle}
      onNext={onNext}
      onPrev={onPrev}
    />
  </View>
);
