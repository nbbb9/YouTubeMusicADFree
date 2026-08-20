import React from 'react';
import {Animated, Pressable, Text} from 'react-native';

import {usePressScale} from '../usePressScale';

type CircleButtonSize = 'sm' | 'md' | 'lg';
type CircleButtonTone = 'accent' | 'surface';

interface CircleButtonProps {
  /** 버튼 안에 표시할 글리프. 아이콘 폰트를 붙이면 여기만 바꾸면 된다. */
  glyph: string;
  onPress(): void;
  accessibilityLabel: string;
  size?: CircleButtonSize;
  tone?: CircleButtonTone;
}

const SIZE_CLASS: Record<CircleButtonSize, string> = {
  sm: 'w-10 h-10',
  md: 'w-16 h-16',
  lg: 'w-20 h-20',
};

const GLYPH_CLASS: Record<CircleButtonSize, string> = {
  sm: 'text-base',
  md: 'text-xl',
  lg: 'text-2xl',
};

const TONE_CLASS: Record<CircleButtonTone, string> = {
  accent: 'bg-accent',
  surface: 'bg-surfaceRaised',
};

const TONE_GLYPH_CLASS: Record<CircleButtonTone, string> = {
  accent: 'text-onAccent',
  surface: 'text-content',
};

/** 재생 컨트롤과 재생목록 재생 버튼이 공유하는 원형 버튼. */
export const CircleButton = ({
  glyph,
  onPress,
  accessibilityLabel,
  size = 'md',
  tone = 'surface',
}: CircleButtonProps) => {
  const press = usePressScale();

  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}>
      <Animated.View
        style={press.style}
        className={`${SIZE_CLASS[size]} ${TONE_CLASS[tone]} rounded-full items-center justify-center`}>
        <Text className={`${GLYPH_CLASS[size]} ${TONE_GLYPH_CLASS[tone]} font-bold`}>{glyph}</Text>
      </Animated.View>
    </Pressable>
  );
};
