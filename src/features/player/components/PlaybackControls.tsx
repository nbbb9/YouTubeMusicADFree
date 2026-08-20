import React from 'react';
import {View} from 'react-native';

import {CircleButton} from '@/design';
import {useTranslate} from '@/i18n';

interface PlaybackControlsProps {
  isPlaying: boolean;
  onToggle(): void;
  onNext(): void;
  onPrev(): void;
}

export const PlaybackControls = ({isPlaying, onToggle, onNext, onPrev}: PlaybackControlsProps) => {
  const t = useTranslate();

  return (
    <View className="flex-row items-center gap-8">
      <CircleButton glyph="⏮" accessibilityLabel={t('player.prev')} onPress={onPrev} />
      <CircleButton
        glyph={isPlaying ? '❚❚' : '▶'}
        accessibilityLabel={isPlaying ? t('player.pause') : t('player.play')}
        onPress={onToggle}
        size="lg"
        tone="accent"
      />
      <CircleButton glyph="⏭" accessibilityLabel={t('player.next')} onPress={onNext} />
    </View>
  );
};
