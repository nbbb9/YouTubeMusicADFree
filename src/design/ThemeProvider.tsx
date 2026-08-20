import React, {createContext, useCallback, useContext, useMemo, useState} from 'react';
import {View} from 'react-native';
import {colorScheme, useColorScheme, vars} from 'nativewind';

import {DEFAULT_APPEARANCE, readAppearance, saveAppearance} from './appearanceStorage';
import type {Appearance, ThemeMode} from './appearanceStorage';
import {colorNames, themes, toRgbChannels} from './tokens';
import type {ColorPalette, ThemeName} from './tokens';

export interface ThemeContextValue {
  /** 지금 적용 중인 팔레트. 클래스로 못 주는 곳(StatusBar 등)에 쓴다. */
  colors: ColorPalette;
  isDark: boolean;
  appearance: Appearance;
  setTheme(theme: ThemeName): void;
  setMode(mode: ThemeMode): void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** 팔레트를 nativewind 가 이해하는 CSS 변수 묶음으로 바꾼다. */
const toVars = (palette: ColorPalette) =>
  vars(
    Object.fromEntries(colorNames.map(name => [`--color-${name}`, toRgbChannels(palette[name])])),
  );

/**
 * 고른 테마의 색을 앱 전체에 심는다.
 *
 * Tailwind 클래스(bg-canvas 등)는 CSS 변수를 읽으므로, 여기서 변수만 갈아끼우면
 * 화면 코드는 한 줄도 바뀌지 않는다. 라이트/다크는 nativewind 의 colorScheme 이,
 * 색 테마는 이 변수들이 맡는다.
 */
export const ThemeProvider = ({children}: {children: React.ReactNode}) => {
  const [appearance, setAppearance] = useState<Appearance>(readAppearance);
  const {colorScheme: scheme} = useColorScheme();

  const isDark = scheme === 'dark';
  const palette = (themes[appearance.theme] ?? themes[DEFAULT_APPEARANCE.theme])[
    isDark ? 'dark' : 'light'
  ];

  const update = useCallback((next: Appearance) => {
    setAppearance(next);
    saveAppearance(next);
    /* 'system' 이면 nativewind 가 기기 설정을 따라가도록 되돌린다. */
    colorScheme.set(next.mode);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: palette,
      isDark,
      appearance,
      setTheme: theme => update({...appearance, theme}),
      setMode: mode => update({...appearance, mode}),
    }),
    [palette, isDark, appearance, update],
  );

  return (
    <ThemeContext.Provider value={value}>
      <View style={toVars(palette)} className="flex-1">
        {children}
      </View>
    </ThemeContext.Provider>
  );
};

/**
 * 테마 접근점.
 *
 * 화면 스타일은 대부분 Tailwind 클래스가 알아서 처리하므로, 이 훅은 클래스로
 * 표현할 수 없는 값에만 쓴다. 예: StatusBar 배경, ActivityIndicator 색.
 */
export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error('useTheme 은 ThemeProvider 안에서만 쓸 수 있습니다.');
  }
  return value;
}
