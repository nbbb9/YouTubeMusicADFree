import React from 'react';
import {Text, View} from 'react-native';

import {PillButton} from '@/design';
import {useTranslate} from '@/i18n';

interface SignInScreenProps {
  /** 구글 로그인 화면을 연다. */
  onSignIn(): void;
}

/**
 * 로그인하지 않은 사용자가 만나는 유일한 화면.
 *
 * 탭바도 헤더도 없다. 이 상태에서 보관함이나 플레이어를 보여 줘 봐야 전부 비어
 * 있고, 비어 있는 이유가 로그인 때문이라는 것도 드러나지 않는다.
 *
 * 세션이 없다는 판단은 이 화면이 하지 않는다. 여기까지 왔다는 것 자체가
 * 이미 확인이 끝났다는 뜻이다.
 */
export const SignInScreen = ({onSignIn}: SignInScreenProps) => {
  const t = useTranslate();

  return (
    <View className="flex-1 items-center justify-center px-10 bg-canvas">
      <View
        className="w-28 h-28 rounded-full bg-surface items-center justify-center mb-8"
        accessible={false}>
        <Text className="text-brand text-5xl">♪</Text>
      </View>

      <Text className="text-content text-2xl font-bold tracking-tight text-center">
        {t('signIn.headline')}
      </Text>
      <Text className="text-contentSubtle text-sm mt-3 text-center leading-5">
        {t('signIn.body')}
      </Text>

      <View className="mt-8">
        <PillButton label={t('signIn.action')} onPress={onSignIn} />
      </View>
    </View>
  );
};
