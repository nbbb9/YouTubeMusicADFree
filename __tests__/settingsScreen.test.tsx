import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {NativeModules, Text} from 'react-native';

import {SettingsScreen} from '@/features/settings/screens/SettingsScreen';
import {en, ja, ko} from '@/i18n';

import {renderWithTheme} from './support/renderWithTheme';

/** 고른 값이 실제로 기기에 남는지 보려면 저장 쪽을 흉내내야 한다. */
const prefs = {
  themePreference: undefined as string | undefined,
  appearanceTheme: undefined as string | undefined,
  language: undefined as string | undefined,
  deviceLanguage: 'ko',
  appVersion: '1.3.0.0',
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
  (NativeModules as Record<string, unknown>).AppPreferences = prefs;
});

const texts = (tree: ReactTestRenderer.ReactTestRenderer): string[] =>
  tree.root.findAllByType(Text).flatMap(node => {
    const children = node.props.children;
    return (Array.isArray(children) ? children : [children]).filter(
      (child): child is string => typeof child === 'string',
    );
  });

/** 라벨로 누를 곳을 찾는다. 화면 구조가 바뀌어도 사용자가 보는 것은 그대로다. */
const pressableFor = (tree: ReactTestRenderer.ReactTestRenderer, label: string) =>
  tree.root.findAll(node => node.props.accessibilityLabel === label && !!node.props.onPress)[0];

const press = async (tree: ReactTestRenderer.ReactTestRenderer, label: string) => {
  await ReactTestRenderer.act(() => pressableFor(tree, label).props.onPress());
};

describe('설정 화면', () => {
  it('테마·밝기·언어를 모두 고를 수 있게 보여 준다', async () => {
    const tree = await renderWithTheme(<SettingsScreen />);
    const shown = texts(tree);

    for (const label of [
      ko['settings.theme.classic'],
      ko['settings.theme.aurora'],
      ko['settings.mode.light'],
      ko['settings.mode.dark'],
      ko['settings.mode.system'],
      ko['settings.language.ko'],
      ko['settings.language.en'],
      ko['settings.language.ja'],
    ]) {
      expect(shown).toContain(label);
    }
  });

  it('고른 테마를 기기에 남긴다', async () => {
    const tree = await renderWithTheme(<SettingsScreen />);
    await press(tree, ko['settings.theme.aurora']);
    expect(prefs.appearanceTheme).toBe('aurora');
  });

  it('고른 밝기를 기기에 남긴다', async () => {
    const tree = await renderWithTheme(<SettingsScreen />);
    await press(tree, ko['settings.mode.dark']);
    expect(prefs.themePreference).toBe('dark');
  });

  /* 언어를 고르는 즉시 화면이 그 말로 바뀌어야 한다. 다시 켤 때까지 기다리면 안 된다. */
  it('언어를 고르면 화면 문구가 곧바로 바뀐다', async () => {
    const tree = await renderWithTheme(<SettingsScreen />);
    expect(texts(tree)).toContain(ko['settings.title']);

    await press(tree, ko['settings.language.en']);
    expect(prefs.language).toBe('en');
    expect(texts(tree)).toContain(en['settings.title']);

    await press(tree, ja['settings.language.ja']);
    expect(texts(tree)).toContain(ja['settings.title']);
  });

  it('설치된 앱의 버전을 보여 준다', async () => {
    const tree = await renderWithTheme(<SettingsScreen />);
    expect(texts(tree)).toContain('1.3.0.0');
  });
});
