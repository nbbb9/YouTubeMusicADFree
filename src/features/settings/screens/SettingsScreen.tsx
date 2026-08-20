import React, {useMemo} from 'react';
import {ScrollView, Text, View} from 'react-native';

import {SegmentedControl, themes, useTheme} from '@/design';
import type {ThemeMode, ThemeName} from '@/design';
import {useI18n} from '@/i18n';
import type {Language} from '@/i18n';

import {appVersion} from '../appVersion';
import {ChoiceRow} from '../components/ChoiceRow';
import {SettingsSection} from '../components/SettingsSection';
import {ThemeCard} from '../components/ThemeCard';

const THEME_NAMES: ReadonlyArray<ThemeName> = ['classic', 'aurora'];
const MODES: ReadonlyArray<ThemeMode> = ['light', 'dark', 'system'];
const LANGUAGES: ReadonlyArray<Language> = ['system', 'ko', 'en', 'ja'];

/**
 * 설정 화면.
 *
 * 값을 들고 있지 않다. 고른 것을 ThemeProvider·I18nProvider 에 넘기기만 하고,
 * 저장과 적용은 그쪽이 맡는다 —— 그래서 이 화면을 지워도 설정은 그대로 산다.
 */
export const SettingsScreen = () => {
  const {appearance, isDark, setTheme, setMode} = useTheme();
  const {language, setLanguage, t} = useI18n();

  const modeSegments = useMemo(
    () => MODES.map(mode => ({value: mode, label: t(`settings.mode.${mode}`)})),
    [t],
  );

  return (
    <ScrollView contentContainerClassName="px-4 pt-2 pb-32" className="flex-1">
      <Text className="text-content text-[32px] font-extrabold tracking-tight mb-6">
        {t('settings.title')}
      </Text>

      <SettingsSection title={t('settings.appearance')}>
        <Text className="text-contentSubtle text-xs mb-2">{t('settings.theme')}</Text>
        <View className="flex-row gap-3 mb-5">
          {THEME_NAMES.map(name => (
            <ThemeCard
              key={name}
              label={t(`settings.theme.${name}`)}
              /* 미리보기는 지금 밝기에 맞춘다. 어두운 화면에 밝은 카드만 뜨면 헷갈린다. */
              palette={themes[name][isDark ? 'dark' : 'light']}
              isSelected={appearance.theme === name}
              onPress={() => setTheme(name)}
            />
          ))}
        </View>

        <Text className="text-contentSubtle text-xs mb-2">{t('settings.mode')}</Text>
        <SegmentedControl segments={modeSegments} value={appearance.mode} onChange={setMode} />
      </SettingsSection>

      <SettingsSection title={t('settings.language')}>
        {LANGUAGES.map(item => (
          <ChoiceRow
            key={item}
            label={t(`settings.language.${item}`)}
            isSelected={language === item}
            onPress={() => setLanguage(item)}
          />
        ))}
      </SettingsSection>

      <SettingsSection title={t('settings.about')}>
        <View className="flex-row items-center justify-between py-1">
          <Text className="text-contentMuted text-base">{t('settings.version')}</Text>
          <Text className="text-content text-base font-semibold tabular-nums">{appVersion()}</Text>
        </View>
      </SettingsSection>
    </ScrollView>
  );
};
