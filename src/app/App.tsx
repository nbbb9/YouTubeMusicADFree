import '../../global.css';

import React from 'react';
import {StatusBar} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import {ThemeProvider, applySavedTheme, useTheme} from '@/design';
import {I18nProvider} from '@/i18n';

import {AppShell} from './AppShell';

/*
 * 저장된 테마를 첫 렌더 "전에" 적용한다.
 * 렌더 안에서 하면 라이트로 한 번 그려진 뒤 어두워지는 깜빡임이 생긴다.
 */
applySavedTheme();

/**
 * 앱 진입점. 전역 프로바이더만 얹고 나머지는 AppShell 이 맡는다.
 * 상태 관리 라이브러리나 네비게이터를 붙인다면 여기가 자리다.
 */
export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <I18nProvider>
          <ThemedStatusBar />
          <AppShell />
        </I18nProvider>
      </ThemeProvider>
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
