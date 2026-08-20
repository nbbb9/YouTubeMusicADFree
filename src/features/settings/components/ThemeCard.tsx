import React from 'react';
import {Pressable, Text, View} from 'react-native';

import type {ColorPalette} from '@/design';

const TRANSPARENT = 'transparent';

interface ThemeCardProps {
  label: string;
  /** 이 테마가 지금 밝기에서 내는 색. 미리보기는 실제 값 그대로 그린다. */
  palette: ColorPalette;
  isSelected: boolean;
  onPress(): void;
}

/**
 * 테마 하나를 색으로 보여 주는 카드.
 *
 * 이름만 늘어놓으면 '오로라'가 무슨 색인지 눌러 봐야 안다. 바탕·면·강조를 그대로
 * 그려 두면 고르기 전에 보인다. 미리보기 안쪽은 지금 테마가 아니라 **그 테마**의
 * 색이므로 Tailwind 클래스가 아니라 값을 직접 넣는다.
 */
export const ThemeCard = ({label, palette, isSelected, onPress}: ThemeCardProps) => {
  /* 고르지 않았을 때도 테두리 자리는 남겨 둔다 —— 고를 때마다 카드가 커지지 않는다. */
  const outline = {borderColor: isSelected ? palette.brand : TRANSPARENT};

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{selected: isSelected}}
      accessibilityLabel={label}
      className="flex-1"
      style={({pressed}) => (pressed ? {opacity: 0.75, transform: [{scale: 0.98}]} : undefined)}>
      <View className="rounded-2xl overflow-hidden border-2" style={outline}>
        <View className="h-24 p-3 justify-end" style={{backgroundColor: palette.canvas}}>
          <View
            className="h-3 rounded-full mb-2"
            style={{backgroundColor: palette.surfaceRaised}}
          />
          <View className="flex-row items-center">
            <View className="w-6 h-6 rounded-full" style={{backgroundColor: palette.brand}} />
            <View
              className="flex-1 h-3 rounded-full ml-2"
              style={{backgroundColor: palette.surface}}
            />
          </View>
        </View>
      </View>

      <Text
        className={`text-center mt-2 text-sm ${
          isSelected ? 'text-content font-bold' : 'text-contentSubtle font-medium'
        }`}>
        {label}
      </Text>
    </Pressable>
  );
};
