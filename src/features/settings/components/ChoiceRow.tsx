import React from 'react';
import {Pressable, Text, View} from 'react-native';

interface ChoiceRowProps {
  label: string;
  isSelected: boolean;
  onPress(): void;
}

/**
 * 목록에서 하나를 고르는 줄.
 *
 * 오른쪽 점은 항상 자리를 차지한다 —— 고를 때마다 글자가 좌우로 밀리지 않는다.
 */
export const ChoiceRow = ({label, isSelected, onPress}: ChoiceRowProps) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="radio"
    accessibilityState={{selected: isSelected}}
    accessibilityLabel={label}
    className="flex-row items-center justify-between py-3"
    style={({pressed}) => (pressed ? {opacity: 0.6} : undefined)}>
    <Text
      className={`text-base ${isSelected ? 'text-content font-semibold' : 'text-contentMuted'}`}>
      {label}
    </Text>

    <View
      className={`w-5 h-5 rounded-full border-2 items-center justify-center ${
        isSelected ? 'border-brand' : 'border-border'
      }`}>
      {isSelected ? <View className="w-2.5 h-2.5 rounded-full bg-brand" /> : null}
    </View>
  </Pressable>
);
