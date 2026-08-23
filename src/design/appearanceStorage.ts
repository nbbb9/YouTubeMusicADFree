import {NativeModules} from 'react-native';
import {colorScheme} from 'nativewind';

import type {ThemeName} from './tokens';

/** 'system' 이면 기기 설정을 따라간다. */
export type ThemeMode = 'light' | 'dark' | 'system';

export interface Appearance {
  /** 색 테마 이름. */
  theme: ThemeName;
  /** 라이트/다크 선택. */
  mode: ThemeMode;
}

export const DEFAULT_APPEARANCE: Appearance = {theme: 'classic', mode: 'system'};

/**
 * 겉모습 설정을 이 기기에 저장한다.
 *
 * 저장하고 읽는 일만 안다. 어떤 색인지, 화면이 어떻게 쓰는지는 모른다.
 *
 * 네이티브 설정을 쓰는 이유: getConstants 로 내려와 첫 렌더 전에 동기적으로
 * 읽힌다. 비동기 저장소였다면 기본 테마로 한 번 그려진 뒤 갈아끼워지는
 * 깜빡임이 생긴다.
 */
interface AppPreferencesModule {
  themePreference?: string;
  appearanceTheme?: string;
  setThemePreference(value: ThemeMode): void;
  setAppearanceTheme(value: string): void;
}

const prefs = (): AppPreferencesModule | undefined =>
  NativeModules.AppPreferences as AppPreferencesModule | undefined;

const isMode = (value: unknown): value is ThemeMode =>
  value === 'light' || value === 'dark' || value === 'system';

const isThemeName = (value: unknown): value is ThemeName =>
  value === 'classic' || value === 'aurora';

export function readAppearance(): Appearance {
  const saved = prefs();
  return {
    theme: isThemeName(saved?.appearanceTheme) ? saved.appearanceTheme : DEFAULT_APPEARANCE.theme,
    mode: isMode(saved?.themePreference) ? saved.themePreference : DEFAULT_APPEARANCE.mode,
  };
}

export function saveAppearance(appearance: Appearance): void {
  const saved = prefs();
  saved?.setThemePreference(appearance.mode);
  saved?.setAppearanceTheme(appearance.theme);
}

/**
 * 저장된 라이트/다크 선택을 첫 렌더 전에 적용한다.
 *
 * 모듈이 import 되는 순간(=앱 진입점에서) 실행된다. 비동기 저장소였다면
 * 흰 화면이 한 번 번쩍인 뒤 어두워지는데, 네이티브 상수는 동기라 그 깜빡임이 없다.
 *
 * 색 테마 쪽은 ThemeProvider 가 CSS 변수로 심는다.
 */
export function applySavedTheme(): void {
  const {mode} = readAppearance();
  if (mode !== 'system') {
    colorScheme.set(mode);
  }
}
