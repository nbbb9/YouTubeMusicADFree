import {NativeModules} from 'react-native';

/** 'system' 이면 기기 언어를 따라간다. */
export type Language = 'system' | 'ko' | 'en' | 'ja';

/** 실제로 화면에 쓰이는 말. 'system' 이 풀린 결과다. */
export type ResolvedLanguage = 'ko' | 'en' | 'ja';

export const DEFAULT_LANGUAGE: Language = 'system';

/** 우리가 모르는 말을 쓰는 기기에서 보여 줄 말. */
export const FALLBACK_LANGUAGE: ResolvedLanguage = 'en';

interface AppPreferencesModule {
  language?: string;
  deviceLanguage?: string;
  setLanguage(value: Language): void;
}

const prefs = (): AppPreferencesModule | undefined =>
  NativeModules.AppPreferences as AppPreferencesModule | undefined;

const isResolved = (value: unknown): value is ResolvedLanguage =>
  value === 'ko' || value === 'en' || value === 'ja';

const isLanguage = (value: unknown): value is Language =>
  value === 'system' || isResolved(value);

/**
 * 고른 언어를 이 기기에서 읽는다.
 *
 * 네이티브 상수라 첫 렌더 전에 동기적으로 읽힌다 —— 한국어 사용자가 영어 화면을
 * 한 번 본 뒤 바뀌는 깜빡임이 없다.
 */
export function readLanguage(): Language {
  const saved = prefs()?.language;
  return isLanguage(saved) ? saved : DEFAULT_LANGUAGE;
}

export function saveLanguage(language: Language): void {
  prefs()?.setLanguage(language);
}

/** 기기 언어. 우리가 지원하지 않는 말이면 영어로 본다. */
export function deviceLanguage(): ResolvedLanguage {
  const device = prefs()?.deviceLanguage;
  return isResolved(device) ? device : FALLBACK_LANGUAGE;
}

/** 'system' 을 실제 말로 푼다. */
export function resolveLanguage(language: Language): ResolvedLanguage {
  return language === 'system' ? deviceLanguage() : language;
}
