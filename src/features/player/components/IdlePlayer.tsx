import React from 'react';
import {Text, View} from 'react-native';

import {PillButton} from '@/design';
import {useTranslate} from '@/i18n';

import {PulseRings} from './PulseRings';

interface IdlePlayerProps {
  /** 여기서 곧바로 보관함으로 보낸다. 막다른 화면이 되지 않게. */
  onOpenLibrary(): void;
}

/** 가운데 원의 지름(pt). 고리는 이보다 커진다. */
const DISC_SIZE = 132;

/**
 * 아직 아무것도 틀지 않았을 때의 재생 화면.
 *
 * 빈 사각형에 'Album Art' 라고만 적혀 있으면 고장 난 화면과 구별되지 않는다.
 * 살아 있다는 표시(퍼지는 고리)와, 다음에 할 일(보관함 열기)을 함께 둔다.
 */
export const IdlePlayer = ({onOpenLibrary}: IdlePlayerProps) => {
  const t = useTranslate();

  return (
    <View className="flex-1 items-center justify-center px-10">
      <View className="items-center justify-center mb-10">
        <PulseRings size={DISC_SIZE} />

        {/* 고리 한가운데. 음표 하나로 무엇을 위한 화면인지 말한다. */}
        <View
          className="absolute rounded-full bg-surface items-center justify-center"
          style={{width: DISC_SIZE, height: DISC_SIZE}}>
          <Text className="text-brand text-5xl">♪</Text>
        </View>
      </View>

      <Text className="text-content text-xl font-bold tracking-tight text-center">
        {t('player.nothingTitle')}
      </Text>
      <Text className="text-contentSubtle text-sm mt-2 text-center">{t('player.nothingHint')}</Text>

      <View className="mt-7">
        <PillButton label={t('player.openLibrary')} onPress={onOpenLibrary} />
      </View>
    </View>
  );
};
