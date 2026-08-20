import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {NativeModules} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import {ThemeProvider} from '@/design';
import {I18nProvider} from '@/i18n';

/* 시트·미니플레이어는 안전 영역을 읽는다. 실제 앱과 같은 조건으로 감싼다. */
const FRAME = {x: 0, y: 0, width: 400, height: 800};
const INSETS = {top: 24, left: 0, right: 0, bottom: 16};

/**
 * 앱과 같은 껍데기 안에서 그린다.
 *
 * useTheme 은 ThemeProvider 밖에서 던진다 —— 테마를 안 감싼 화면을 조용히
 * 기본색으로 그리는 것보다 바로 터지는 편이 낫기 때문이다. 그래서 화면 조각을
 * 테스트할 때도 같은 껍데기가 필요하다.
 */
export const renderWithTheme = async (
  element: React.ReactElement,
): Promise<ReactTestRenderer.ReactTestRenderer> => {
  /*
   * 한국어 기기인 척한다. 기기 언어를 모르면 영어로 떨어지는데, 그러면 화면 문구를
   * 확인하는 테스트가 "지금 이 기기가 무슨 말을 쓰는가"에 따라 흔들린다.
   *
   * 이미 흉내낸 모듈이 있으면 그쪽이 우선이다 —— 테스트가 직접 심어 둔 저장 동작을
   * 덮어쓰면 저장을 확인하는 테스트가 조용히 통과해 버린다.
   */
  const natives = NativeModules as Record<string, unknown>;
  const prefs = natives.AppPreferences as Record<string, unknown> | undefined;
  if (!prefs) {
    natives.AppPreferences = {deviceLanguage: 'ko', setLanguage() {}};
  } else if (prefs.deviceLanguage === undefined) {
    prefs.deviceLanguage = 'ko';
  }

  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{frame: FRAME, insets: INSETS}}>
        <ThemeProvider>
          <I18nProvider>{element}</I18nProvider>
        </ThemeProvider>
      </SafeAreaProvider>,
    );
  });
  return tree;
};
