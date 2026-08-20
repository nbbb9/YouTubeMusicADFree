import React from 'react';
import {StyleSheet, View} from 'react-native';

interface SleepIconProps {
  color: string;
  size?: number;
}

/** 테두리 두께(지름 대비). */
const RIM_RATIO = 0.085;
/** 바늘 두께(지름 대비). */
const HAND_RATIO = 0.1;
/** 시침·분침 길이(반지름이 아니라 지름 대비). */
const HOUR_LENGTH = 0.2;
const MINUTE_LENGTH = 0.31;
/**
 * 4시 정각.
 *
 * 두 바늘을 크게 벌린다. 나란히 세우면 작게 줄었을 때 체크 표시처럼 보인다 ——
 * 길이가 다른 두 바늘이 서로 다른 방향을 가리켜야 한눈에 시계로 읽힌다.
 */
const HOUR_ANGLE = '120deg';
const MINUTE_ANGLE = '0deg';

/**
 * 잠자기 아이콘. 테두리 원 하나와 바늘 둘로 그린 시계.
 *
 * 이모지(⏰)나 글자를 쓰지 않는다 —— OS·폰트마다 그림이 달라지고 색도 제어할 수
 * 없다. View 로 그리면 어느 기기에서나 같고, 테마 색을 그대로 받는다.
 *
 * 크기는 비율로만 정해 둔다. size 만 바꾸면 두께와 바늘이 함께 따라간다.
 */
export const SleepIcon = ({color, size = 20}: SleepIconProps) => (
  <View style={{width: size, height: size}}>
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: Math.max(1, size * RIM_RATIO),
        borderColor: color,
      }}
    />

    <Hand size={size} color={color} length={HOUR_LENGTH} angle={HOUR_ANGLE} />
    <Hand size={size} color={color} length={MINUTE_LENGTH} angle={MINUTE_ANGLE} />
  </View>
);

/**
 * 바늘 하나.
 *
 * 회전축은 뷰의 한가운데다. 바늘은 가운데가 아니라 **아래 끝**을 축으로 돌아야
 * 하므로, 축을 옮겼다가 돌리고 다시 되돌린다.
 */
const Hand = ({
  size,
  color,
  length,
  angle,
}: {
  size: number;
  color: string;
  length: number;
  angle: string;
}) => {
  const thickness = Math.max(1, size * HAND_RATIO);
  const height = size * length;

  return (
    <View
      style={[
        styles.hand,
        {
          width: thickness,
          height,
          /* 아래 끝이 시계 한가운데에 오도록 둔다. */
          left: (size - thickness) / 2,
          top: size / 2 - height,
          backgroundColor: color,
          borderRadius: thickness / 2,
          transform: [{translateY: height / 2}, {rotate: angle}, {translateY: -height / 2}],
        },
      ]}
    />
  );
};

const styles = StyleSheet.create({
  hand: {position: 'absolute'},
});
