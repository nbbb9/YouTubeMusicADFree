import React from 'react';
import {ActivityIndicator, Text, TouchableOpacity, View} from 'react-native';

import {FadeInImage, useTheme} from '@/design';
import {useTranslate} from '@/i18n';
import type {TrackState} from '@/types';

interface MiniPlayerProps {
  track: TrackState;
  /** 본문을 누르면 전체 플레이어로. */
  onExpand(): void;
  onToggle(): void;
  onNext(): void;
  onPrev(): void;
}

/**
 * 탭바 바로 위에 붙어 있는 작은 플레이어.
 *
 * 상태를 스스로 들고 있지 않다. 전체 플레이어와 똑같이 세션이 주는 track 하나를
 * 읽을 뿐이라, 둘이 어긋날 수가 없다.
 */
export const MiniPlayer = ({track, onExpand, onToggle, onNext, onPrev}: MiniPlayerProps) => {
  const t = useTranslate();
  const {colors} = useTheme();

  return (
    <View className="flex-row items-center bg-surface border-t border-border px-3 py-2">
      <TouchableOpacity
        onPress={onExpand}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={t('player.open')}
        className="flex-row items-center flex-1 mr-2">
        <View className="w-11 h-11 rounded-lg bg-surfaceRaised overflow-hidden">
          {track.coverUrl ? <FadeInImage uri={track.coverUrl} className="w-11 h-11" /> : null}

          {track.isLoading ? (
            <View className="absolute inset-0 items-center justify-center bg-black/45">
              <ActivityIndicator size="small" color={colors.brand} />
            </View>
          ) : null}
        </View>

        <View className="flex-1 ml-3">
          <Text className="text-content text-sm font-semibold" numberOfLines={1}>
            {track.title || t('player.nothingTitle')}
          </Text>
          <Text
            className={
              track.isLoading ? 'text-brand text-xs mt-0.5' : 'text-contentSubtle text-xs mt-0.5'
            }
            numberOfLines={1}>
            {track.isLoading ? t('player.preparing') : track.artist}
          </Text>
        </View>
      </TouchableOpacity>

      <MiniControl label={t('player.prev')} glyph="⏮" onPress={onPrev} />
      <MiniControl
        label={track.isPlaying ? t('player.pause') : t('player.play')}
        glyph={track.isPlaying ? '❚❚' : '▶'}
        onPress={onToggle}
      />
      <MiniControl label={t('player.next')} glyph="⏭" onPress={onNext} />
    </View>
  );
};

const MiniControl = ({label, glyph, onPress}: {label: string; glyph: string; onPress(): void}) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.6}
    accessibilityRole="button"
    accessibilityLabel={label}
    hitSlop={{top: 8, bottom: 8, left: 4, right: 4}}
    className="w-10 h-10 items-center justify-center">
    <Text className="text-content text-base font-bold">{glyph}</Text>
  </TouchableOpacity>
);
