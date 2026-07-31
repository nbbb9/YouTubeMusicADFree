import '../../global.css';

import React from 'react';
import {StatusBar} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import {useTheme} from '@/design';

import {AppShell} from './AppShell';

/**
 * 앱 진입점. 전역 프로바이더만 얹고 나머지는 AppShell 이 맡는다.
 * 상태 관리 라이브러리나 네비게이터를 붙인다면 여기가 자리다.
 */
export default function App() {
  return (
    <SafeAreaProvider>
      <ThemedStatusBar />
      <AppShell />
    </SafeAreaProvider>
  );
}

/**
 * StatusBar 는 클래스로 색을 줄 수 없어 토큰 값을 직접 넘겨야 한다.
 * useTheme 이 훅이라 별도 컴포넌트로 분리했다.
 */
const ThemedStatusBar = () => {
  const {colors, isDark} = useTheme();

  return (
    <StatusBar
      barStyle={isDark ? 'light-content' : 'dark-content'}
      backgroundColor={colors.canvas}
    />
  );
};
