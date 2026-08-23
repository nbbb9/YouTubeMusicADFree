import React from 'react';
import {Text, View} from 'react-native';

import {PulseDisc} from '@/design';
import {useTranslate} from '@/i18n';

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
      <View className="mb-10">
        <PulseDisc />
      </View>

      <Text className="text-contentSubtle text-sm">{t('splash.checking')}</Text>
    </View>
  );
};
