import {NativeModules} from 'react-native';

import {DEFAULT_APPEARANCE, readAppearance, saveAppearance} from '@/design/appearanceStorage';
import {readLanguage, resolveLanguage, saveLanguage} from '@/i18n/languageStorage';

/** 네이티브 설정 모듈을 흉내낸다. 값은 전부 문자열 하나씩이다. */
const prefs = {
  themePreference: undefined as string | undefined,
  appearanceTheme: undefined as string | undefined,
  language: undefined as string | undefined,
  deviceLanguage: undefined as string | undefined,
  setThemePreference(value: string) {
    prefs.themePreference = value;
  },
  setAppearanceTheme(value: string) {
    prefs.appearanceTheme = value;
  },
  setLanguage(value: string) {
    prefs.language = value;
  },
};

beforeEach(() => {
  prefs.themePreference = undefined;
  prefs.appearanceTheme = undefined;
  prefs.language = undefined;
  prefs.deviceLanguage = undefined;
  (NativeModules as Record<string, unknown>).AppPreferences = prefs;
});

describe('겉모습 저장소', () => {
  it('저장한 테마와 밝기를 그대로 읽어 온다', () => {
    saveAppearance({theme: 'aurora', mode: 'dark'});
    expect(readAppearance()).toEqual({theme: 'aurora', mode: 'dark'});
  });

  it('저장된 적이 없으면 기본값', () => {
    expect(readAppearance()).toEqual(DEFAULT_APPEARANCE);
  });

  /* 앱을 되돌리거나 값이 손상되면 모르는 이름이 남을 수 있다. 그때 죽으면 안 된다. */
  it('모르는 값은 기본값으로 넘어간다', () => {
    prefs.appearanceTheme = '없는테마';
    prefs.themePreference = '보라색';
    expect(readAppearance()).toEqual(DEFAULT_APPEARANCE);
  });
});

describe('언어 저장소', () => {
  it('저장한 언어를 그대로 읽어 온다', () => {
    saveLanguage('ja');
    expect(readLanguage()).toBe('ja');
  });

  it("저장된 적이 없으면 'system'", () => {
    expect(readLanguage()).toBe('system');
  });

  it("'system' 은 기기 언어로 풀린다", () => {
    prefs.deviceLanguage = 'ja';
    expect(resolveLanguage('system')).toBe('ja');
  });

  it('우리가 모르는 기기 언어면 영어로 본다', () => {
    prefs.deviceLanguage = 'de';
    expect(resolveLanguage('system')).toBe('en');
  });

  it('고른 언어는 기기 언어보다 앞선다', () => {
    prefs.deviceLanguage = 'ko';
    expect(resolveLanguage('en')).toBe('en');
  });
});
