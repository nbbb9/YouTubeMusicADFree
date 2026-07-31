import React from 'react';
import {Text, View} from 'react-native';

import {formatDuration, progressRatio} from '@/utils';

interface ProgressBarProps {
  /** 초 */
  position: number;
  /** 초 */
  duration: number;
}

export const ProgressBar = ({position, duration}: ProgressBarProps) => {
  const ratio = progressRatio(position, duration);

  return (
    <View className="w-full">
      <View className="h-1 w-full bg-surface rounded-full overflow-hidden">
        <View className="h-1 bg-accent rounded-full" style={{width: `${ratio * 100}%`}} />
      </View>

      <View className="flex-row justify-between mt-2">
        <Text className="text-contentSubtle text-xs">{formatDuration(position)}</Text>
        <Text className="text-contentSubtle text-xs">{formatDuration(duration)}</Text>
      </View>
    </View>
  );
};
