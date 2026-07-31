import React from 'react';
import {Text, View} from 'react-native';

import type {Diagnostics} from '@/types';

interface DiagnosticsPanelProps {
  diagnostics: Diagnostics;
}

/**
 * 보관함이 비었을 때 "왜 비었는지" 를 추측하지 않아도 되게 실제 상태를 그대로 보여 준다.
 *
 * 이 앱은 유튜브 내부 구조에 기대고 있어서, 유튜브가 바뀌면 조용히 빈 목록이 된다.
 * 그때 이 패널의 숫자만 보면 어디서 끊겼는지 바로 알 수 있다.
 *   - browse 0건  -> 라우팅/네트워크 단계에서 실패
 *   - 파싱 0개    -> 응답은 받았지만 구조가 바뀜
 */
export const DiagnosticsPanel = ({diagnostics}: DiagnosticsPanelProps) => (
  <View className="mt-8 p-3 bg-surface rounded-card">
    <Text className="text-contentFaint text-xs font-bold">진단</Text>

    <Text className="text-contentSubtle text-xs mt-1">경로 {diagnostics.path}</Text>

    <Text className="text-contentSubtle text-xs">
      로그인 {yesNo(diagnostics.loggedIn)} · 인증확보 {yesNo(diagnostics.authCaptured)} · 직접호출{' '}
      {diagnostics.directStatus || '-'}
    </Text>

    <Text className="text-contentSubtle text-xs">
      browse {diagnostics.browseSeen}건 · 초기데이터 {yesNo(diagnostics.initialDataSeen)} · 파싱{' '}
      {diagnostics.lastFound}개{diagnostics.navFallback ? ' · SPA실패' : ''}
    </Text>
  </View>
);

const yesNo = (value: boolean) => (value ? 'O' : 'X');
