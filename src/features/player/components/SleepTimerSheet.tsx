import React, {useCallback} from 'react';
import {Pressable, ScrollView, Switch, Text, TouchableOpacity, View} from 'react-native';

import {BottomSheet, PillButton, useTheme} from '@/design';
import {useTranslate} from '@/i18n';
import type {Playlist} from '@/types';

import type {SleepTimerSettings} from '../sleepTimerRepository';
import {MIN_FADE_MINUTES, canFadeOut} from '../SleepTimerService';
import type {SleepTimerSnapshot} from '../SleepTimerService';

interface SleepTimerSheetProps {
  visible: boolean;
  playlists: readonly Playlist[];
  settings: SleepTimerSettings;
  status: SleepTimerSnapshot;
  onClose(): void;
  onChange(settings: SleepTimerSettings): void;
  /** 고른 재생목록을 틀고 타이머를 시작한다. */
  onStart(): void;
  onStop(): void;
}

const MINUTE_STEP = 1;
const MAX_HOURS = 12;

/** 아무리 줄여도 1분보다 짧게는 못 잡는다. */
const clampMinutes = (total: number) => Math.max(1, Math.min(MAX_HOURS * 60, total));

/**
 * 잠자기 모드 설정 화면.
 *
 * 무엇을 얼마나 틀지 고르는 것까지만 한다. 시간을 세거나 소리를 줄이는 일은
 * SleepTimerService 가, 저장은 저장소가 맡는다.
 */
export const SleepTimerSheet = ({
  visible,
  playlists,
  settings,
  status,
  onClose,
  onChange,
  onStart,
  onStop,
}: SleepTimerSheetProps) => {
  const {colors} = useTheme();
  const t = useTranslate();

  const hours = Math.floor(settings.durationMinutes / 60);
  const minutes = settings.durationMinutes % 60;

  const setDuration = useCallback(
    (total: number) => onChange({...settings, durationMinutes: clampMinutes(total)}),
    [onChange, settings],
  );

  const canStart = !!settings.playlistId && !status.isRunning && !status.isWaitingForPlayback;
  const fadeAllowed = canFadeOut(settings.durationMinutes);

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View className="flex-row items-center justify-between px-5 pb-3">
        <View className="flex-1 mr-3">
          <Text className="text-content text-lg font-bold tracking-tight">{t('sleep.title')}</Text>
          <Text className="text-contentSubtle text-xs mt-0.5">{describeStatus(status, t)}</Text>
        </View>

        {status.isRunning || status.isWaitingForPlayback ? (
          <PillButton label={t('common.stop')} tone="surface" onPress={onStop} />
        ) : (
          <PillButton label={t('common.start')} onPress={onStart} />
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="px-5 pb-8">
        <Section title={t('sleep.playlistSection')}>
          {playlists.length ? (
            playlists.map(item => (
              <PlaylistOption
                key={item.id}
                playlist={item}
                isSelected={item.id === settings.playlistId}
                onSelect={id => onChange({...settings, playlistId: id})}
              />
            ))
          ) : (
            <Text className="text-contentSubtle text-sm py-2">{t('sleep.noPlaylists')}</Text>
          )}
        </Section>

        <Section title={t('sleep.durationSection')}>
          <Stepper
            label={t('sleep.hoursLabel')}
            value={hours}
            display={t('sleep.hoursValue', {count: hours})}
            onDecrease={() => setDuration(settings.durationMinutes - 60)}
            onIncrease={() => setDuration(settings.durationMinutes + 60)}
          />
          <Stepper
            label={t('sleep.minutesLabel')}
            value={minutes}
            display={t('sleep.minutesValue', {count: minutes})}
            onDecrease={() => setDuration(settings.durationMinutes - MINUTE_STEP)}
            onIncrease={() => setDuration(settings.durationMinutes + MINUTE_STEP)}
          />
        </Section>

        <Section title={t('sleep.endingSection')}>
          <View className="flex-row items-center justify-between py-2">
            <View className="flex-1 mr-3">
              <Text className={`text-base ${fadeAllowed ? 'text-content' : 'text-contentFaint'}`}>
                {t('sleep.fadeTitle')}
              </Text>
              <Text className="text-contentSubtle text-xs mt-0.5">
                {fadeAllowed ? t('sleep.fadeOn') : t('sleep.fadeOff', {count: MIN_FADE_MINUTES})}
              </Text>
            </View>
            {/*
              쓸 수 없을 때는 꺼진 모습으로 보여 준다. 저장된 값은 그대로 두므로
              시간을 다시 늘리면 원래 설정으로 돌아온다.
            */}
            <Switch
              value={settings.fadeOut && fadeAllowed}
              disabled={!fadeAllowed}
              onValueChange={value => onChange({...settings, fadeOut: value})}
              trackColor={{false: colors.border, true: colors.brand}}
              thumbColor={colors.content}
            />
          </View>
        </Section>
      </ScrollView>

      {!canStart && !status.isRunning ? (
        <Text className="text-contentFaint text-xs text-center pb-4">
          재생할 목록을 골라야 시작할 수 있습니다
        </Text>
      ) : null}
    </BottomSheet>
  );
};

/** 문구는 t 로 받는다 —— 이 함수들이 어느 말인지 알 필요는 없다. */
type Translate = ReturnType<typeof useTranslate>;

function describeStatus(status: SleepTimerSnapshot, t: Translate): string {
  if (status.isWaitingForPlayback) {
    /* 광고와 로딩은 세지 않는다. 소리가 나야 시작한다. */
    return t('sleep.waiting');
  }
  if (!status.isRunning) {
    return t('sleep.idle');
  }
  return (
    t('sleep.running', {time: formatRemaining(status.remainingMs, t)}) +
    (status.isFading ? t('sleep.fading') : '')
  );
}

/** m분 / h시간 m분 */
function formatRemaining(ms: number, t: Translate): string {
  const totalMinutes = Math.ceil(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0
    ? t('sleep.durationHM', {hours, minutes})
    : t('sleep.minutesValue', {count: minutes});
}

const Section = ({title, children}: {title: string; children: React.ReactNode}) => (
  <View className="mt-4">
    <Text className="text-contentMuted text-xs font-semibold mb-1">{title}</Text>
    {children}
  </View>
);

const PlaylistOption = ({
  playlist,
  isSelected,
  onSelect,
}: {
  playlist: Playlist;
  isSelected: boolean;
  onSelect(id: string): void;
}) => (
  <Pressable
    onPress={() => onSelect(playlist.id)}
    accessibilityRole="radio"
    accessibilityState={{selected: isSelected}}
    accessibilityLabel={playlist.title}
    className="flex-row items-center py-2.5">
    <View
      className={`w-5 h-5 rounded-full border-2 items-center justify-center ${
        isSelected ? 'border-brand' : 'border-border'
      }`}>
      {isSelected ? <View className="w-2.5 h-2.5 rounded-full bg-brand" /> : null}
    </View>
    <Text
      className={`flex-1 ml-3 text-base ${isSelected ? 'text-content' : 'text-contentMuted'}`}
      numberOfLines={1}>
      {playlist.title}
    </Text>
  </Pressable>
);

const Stepper = ({
  label,
  display,
  onDecrease,
  onIncrease,
}: {
  label: string;
  value: number;
  display: string;
  onDecrease(): void;
  onIncrease(): void;
}) => {
  const t = useTranslate();

  return (
    <View className="flex-row items-center justify-between py-2">
      <Text className="text-content text-base">{label}</Text>

      <View className="flex-row items-center">
        <StepButton label={t('sleep.decrease', {label})} glyph="−" onPress={onDecrease} />
        <Text className="text-content text-base font-semibold w-20 text-center tabular-nums">
          {display}
        </Text>
        <StepButton label={t('sleep.increase', {label})} glyph="+" onPress={onIncrease} />
      </View>
    </View>
  );
};

const StepButton = ({label, glyph, onPress}: {label: string; glyph: string; onPress(): void}) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.6}
    accessibilityRole="button"
    accessibilityLabel={label}
    className="w-9 h-9 rounded-full bg-surfaceRaised items-center justify-center">
    <Text className="text-content text-lg font-bold">{glyph}</Text>
  </TouchableOpacity>
);
