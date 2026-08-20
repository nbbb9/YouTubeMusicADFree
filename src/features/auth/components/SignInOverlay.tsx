import React from 'react';
import {Text, View} from 'react-native';

import {PillButton} from '@/design';
import {useTranslate} from '@/i18n';

interface SignInOverlayProps {
  /** 상태바 높이. 헤더가 상태바를 침범하지 않게 한다. */
  topInset: number;
  onClose(): void;
}

/**
 * 로그인 중 WebView 위에 얹히는 헤더.
 *
 * WebView 자체는 HeadlessYoutubeCore 가 계속 들고 있다(언마운트하면 세션이 날아간다).
 * 여기서는 그 위에 닫기 버튼만 얹는다.
 */
export const SignInOverlay = ({topInset, onClose}: SignInOverlayProps) => {
  const t = useTranslate();

  return (
    <View
      className="absolute top-0 left-0 right-0 flex-row items-center justify-between px-4 py-3 bg-canvas"
      style={{paddingTop: topInset + 12}}>
      <Text className="text-content font-semibold">{t('account.signInTitle')}</Text>
      <PillButton label={t('common.close')} tone="surface" onPress={onClose} />
    </View>
  );
};
