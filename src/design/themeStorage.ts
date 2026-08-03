import {NativeModules} from 'react-native';
import {colorScheme} from 'nativewind';

/** 'system' 이면 기기 설정을 따라간다. */
export type ThemePreference = 'light' | 'dark' | 'system';

interface AppPreferencesModule {
  /** getConstants 로 내려온 값이라 동기적으로 읽힌다. */
  themePreference?: string;
  setThemePreference(value: ThemePreference): void;
}

const nativeModule: AppPreferencesModule | undefined =
  NativeModules.AppPreferences as AppPreferencesModule | undefined;

const isThemePreference = (value: unknown): value is ThemePreference =>
  value === 'light' || value === 'dark' || value === 'system';

export function readSavedTheme(): ThemePreference {
  const saved = nativeModule?.themePreference;
  return isThemePreference(saved) ? saved : 'system';
}

export function saveTheme(preference: ThemePreference): void {
  nativeModule?.setThemePreference(preference);
}

/**
 * 저장된 테마를 첫 렌더 전에 적용한다.
 *
 * 모듈이 import 되는 순간(=앱 진입점에서) 실행된다. 비동기 저장소였다면
 * 흰 화면이 한 번 번쩍인 뒤 어두워지는데, 네이티브 상수는 동기라 그 깜빡임이 없다.
 */
export function applySavedTheme(): void {
  const saved = readSavedTheme();
  if (saved !== 'system') {
    colorScheme.set(saved);
  }
}
