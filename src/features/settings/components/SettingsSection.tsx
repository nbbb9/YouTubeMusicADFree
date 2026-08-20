import React from 'react';
import {Text, View} from 'react-native';

interface SettingsSectionProps {
  title: string;
  children: React.ReactNode;
}

/** 설정 한 묶음. 제목과 카드 한 장. */
export const SettingsSection = ({title, children}: SettingsSectionProps) => (
  <View className="mb-7">
    <Text className="text-contentMuted text-xs font-bold uppercase tracking-wider mb-2 px-1">
      {title}
    </Text>
    <View className="bg-surface rounded-3xl p-4">{children}</View>
  </View>
);
