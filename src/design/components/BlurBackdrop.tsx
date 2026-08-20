import React from 'react';
import {Pressable, StyleSheet} from 'react-native';
import {BlurView} from '@react-native-community/blur';

import {useTheme} from '@/design/ThemeProvider';
import {useTranslate} from '@/i18n';

interface BlurBackdropProps {
  /** 배경을 누르면 닫는다. 팝오버의 기본 기대 동작이다. */
  onPress(): void;
}

/**
 * 팝업 뒤를 흐리게 덮는 배경.
 *
 * 반투명 검정만 깔면 "어두워질" 뿐 흐려지지는 않는다. 실제로 뒤 화면을 뭉개야
 * 팝업이 앞으로 떠 보이므로 네이티브 블러를 쓴다.
 *
 * blurType 을 테마에 맞춰 바꾸는 이유: 라이트 화면에 어두운 블러를 씌우면
 * 갑자기 밤이 된 것처럼 보이고, 다크 화면에 밝은 블러를 씌우면 눈이 아프다.
 */
export const BlurBackdrop = ({onPress}: BlurBackdropProps) => {
  const t = useTranslate();
  const {isDark} = useTheme();

  return (
    <Pressable
      style={StyleSheet.absoluteFill}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('common.close')}>
      <BlurView
        style={StyleSheet.absoluteFill}
        blurType={isDark ? 'dark' : 'light'}
        blurAmount={12}
        // 안드로이드에서 블러가 준비되기 전 한 프레임 동안 쓰이는 색.
        reducedTransparencyFallbackColor={isDark ? '#000000' : '#ffffff'}
      />
    </Pressable>
  );
};
