import '../../global.css';

import React from 'react';
import {StatusBar} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import {colors} from '@/design';

import {AppShell} from './AppShell';

/**
 * 앱 진입점. 전역 프로바이더만 얹고 나머지는 AppShell 이 맡는다.
 * 상태 관리 라이브러리나 네비게이터를 붙인다면 여기가 자리다.
 */
export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor={colors.canvas} />
      <AppShell />
    </SafeAreaProvider>
  );
}
