import React from 'react';
import {View} from 'react-native';

import {CircleButton} from '@/design';

interface PlaybackControlsProps {
  isPlaying: boolean;
  onToggle(): void;
  onNext(): void;
  onPrev(): void;
}

export const PlaybackControls = ({
  isPlaying,
  onToggle,
  onNext,
  onPrev,
}: PlaybackControlsProps) => (
  <View className="flex-row items-center gap-8">
    <CircleButton glyph="⏮" accessibilityLabel="이전 곡" onPress={onPrev} />
    <CircleButton
      glyph={isPlaying ? '❚❚' : '▶'}
      accessibilityLabel={isPlaying ? '일시정지' : '재생'}
      onPress={onToggle}
      size="lg"
      tone="accent"
    />
    <CircleButton glyph="⏭" accessibilityLabel="다음 곡" onPress={onNext} />
  </View>
);
