import React from 'react';
import {Animated, Pressable, Text} from 'react-native';

import {usePressScale} from '../usePressScale';

type PillButtonTone = 'accent' | 'surface';

interface PillButtonProps {
  label: string;
  onPress(): void;
  tone?: PillButtonTone;
}

const TONE_CLASS: Record<PillButtonTone, string> = {
  accent: 'bg-accent',
  surface: 'bg-surfaceRaised',
};

const LABEL_CLASS: Record<PillButtonTone, string> = {
  accent: 'text-onAccent',
  surface: 'text-content',
};

/** 헤더의 로그인/계정 전환, 오버레이의 닫기처럼 짧은 액션에 쓰는 알약 버튼. */
export const PillButton = ({label, onPress, tone = 'accent'}: PillButtonProps) => {
  const press = usePressScale();

  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="button"
      accessibilityLabel={label}>
      <Animated.View style={press.style} className={`px-4 py-2 rounded-full ${TONE_CLASS[tone]}`}>
        <Text className={`text-xs font-bold ${LABEL_CLASS[tone]}`}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
};
