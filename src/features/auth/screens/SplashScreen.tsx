import React from 'react';
import {Text, View} from 'react-native';

import {useTranslate} from '@/i18n';
import {PulseRings} from '@/features/player/components/PulseRings';

/** 가운데 원의 지름(pt). 대기 화면과 같은 크기라 전환이 이어져 보인다. */
const DISC_SIZE = 132;

/**
 * 세션을 확인하는 동안 보여 주는 화면.
 *
 * 본 화면을 미리 그리지 않는 것이 이 화면의 존재 이유다. 확인 전에 그리면
 * "로그인이 필요합니다"가 한 번 번쩍였다가 사라진다.
 *
 * 재생 대기 화면과 같은 고리를 쓴다. 확인이 끝나 본 화면으로 넘어갈 때
 * 가운데 원이 그대로 이어져 화면이 갈아엎히는 느낌이 없다.
 */
export const SplashScreen = () => {
  const t = useTranslate();

  return (
    <View className="flex-1 items-center justify-center px-10 bg-canvas">
      <View className="items-center justify-center mb-10">
        <PulseRings size={DISC_SIZE} />
        <View
          className="absolute rounded-full bg-surface items-center justify-center"
          style={{width: DISC_SIZE, height: DISC_SIZE}}>
          <Text className="text-brand text-5xl">♪</Text>
        </View>
      </View>

      <Text className="text-contentSubtle text-sm">{t('splash.checking')}</Text>
    </View>
  );
};
