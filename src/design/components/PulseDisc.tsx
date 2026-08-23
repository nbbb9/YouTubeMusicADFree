import React from 'react';
import {Text, View} from 'react-native';

import {PulseRings} from './PulseRings';

interface PulseDiscProps {
  /** 가운데 원의 지름(pt). 고리는 이보다 커진다. */
  size?: number;
}

/** 기본 지름(pt). 대기 화면과 스플래시가 같은 크기를 써야 전환이 이어져 보인다. */
const DEFAULT_SIZE = 132;

/**
 * 천천히 퍼지는 고리 한가운데 음표가 놓인 원반.
 *
 * 아무것도 틀지 않았을 때(대기 화면)와 세션을 확인하는 동안(스플래시)이 같은 그림을
 * 쓴다. 두 화면은 실제로 이어서 나타나므로, 서로 다른 그림이면 확인이 끝나는 순간
 * 화면이 갈아엎히는 것처럼 보인다.
 */
export const PulseDisc = ({size = DEFAULT_SIZE}: PulseDiscProps) => (
  <View className="items-center justify-center">
    <PulseRings size={size} />

    <View
      className="absolute rounded-full bg-surface items-center justify-center"
      style={{width: size, height: size}}>
      <Text className="text-brand text-5xl">♪</Text>
    </View>
  </View>
);
