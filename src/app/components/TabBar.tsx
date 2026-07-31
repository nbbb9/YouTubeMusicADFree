import React from 'react';
import {Text, TouchableOpacity, View} from 'react-native';

import type {AppTab} from '@/types';

interface TabBarProps {
  current: AppTab;
  bottomInset: number;
  onSelect(tab: AppTab): void;
}

/** 탭을 추가하려면 이 배열에만 넣으면 된다. */
const TABS: ReadonlyArray<{key: AppTab; label: string}> = [
  {key: 'PLAYER', label: '플레이어'},
  {key: 'LIBRARY', label: '보관함'},
];

export const TabBar = ({current, bottomInset, onSelect}: TabBarProps) => (
  <View
    className="absolute bottom-0 w-full flex-row justify-around items-center pt-4 bg-surface border-t border-border"
    style={{paddingBottom: bottomInset + 16}}>
    {TABS.map(({key, label}) => (
      <TouchableOpacity
        key={key}
        onPress={() => onSelect(key)}
        accessibilityRole="tab"
        accessibilityState={{selected: current === key}}
        accessibilityLabel={label}
        className="px-6 py-1">
        <Text className={current === key ? 'text-content font-bold' : 'text-contentSubtle'}>
          {label}
        </Text>
      </TouchableOpacity>
    ))}
  </View>
);
