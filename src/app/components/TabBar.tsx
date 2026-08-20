import React from 'react';
import {Text, TouchableOpacity, View} from 'react-native';

import {TAB_BAR_HEIGHT} from '@/design';
import {useTranslate} from '@/i18n';
import type {MessageKey} from '@/i18n';
import type {AppTab} from '@/types';

interface TabBarProps {
  current: AppTab;
  bottomInset: number;
  onSelect(tab: AppTab): void;
}

/** 탭을 추가하려면 이 배열에만 넣으면 된다. */
const TABS: ReadonlyArray<{key: AppTab; label: MessageKey}> = [
  {key: 'PLAYER', label: 'tab.player'},
  {key: 'LIBRARY', label: 'tab.library'},
  {key: 'SETTINGS', label: 'tab.settings'},
];

export const TabBar = ({current, bottomInset, onSelect}: TabBarProps) => {
  const t = useTranslate();

  return (
    <View
      className="absolute bottom-0 w-full flex-row justify-around items-start pt-3 bg-canvas border-t border-border"
      style={{height: bottomInset + TAB_BAR_HEIGHT, paddingBottom: bottomInset}}>
      {TABS.map(({key, label}) => {
        const isActive = current === key;
        const text = t(label);

        return (
          <TouchableOpacity
            key={key}
            onPress={() => onSelect(key)}
            activeOpacity={0.7}
            accessibilityRole="tab"
            accessibilityState={{selected: isActive}}
            accessibilityLabel={text}
            className="items-center px-8 pt-1">
            <Text
              className={
                isActive
                  ? 'text-content text-[15px] font-bold'
                  : 'text-contentSubtle text-[15px] font-medium'
              }>
              {text}
            </Text>

            {/*
            선택된 탭 아래에만 점을 찍는다. 자리는 항상 차지하게 두어
            탭을 옮길 때 글자가 위아래로 흔들리지 않는다.
          */}
            <View
              className={`w-1 h-1 rounded-full mt-1.5 ${isActive ? 'bg-brand' : 'bg-transparent'}`}
            />
          </TouchableOpacity>
        );
      })}
    </View>
  );
};
