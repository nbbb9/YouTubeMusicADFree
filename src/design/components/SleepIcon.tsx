import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

interface SleepIconProps {
  color: string;
  size?: number;
}

/**
 * 잠자기 아이콘. 크기가 다른 z 세 개가 비스듬히 올라간다.
 *
 * 이모지(💤)를 쓰지 않는 이유는 ThemeIcon 과 같다 —— OS·폰트마다 그림이 달라지고
 * 색도 제어할 수 없다. 라틴 문자 z 는 어디서나 같게 그려진다.
 */
/** 아래에서 위로 갈수록 작아지고 오른쪽으로 밀린다(크기 비율, 위치 비율). */
const LETTERS = [
  {scale: 0.42, offset: 0},
  {scale: 0.34, offset: 0.3},
  {scale: 0.26, offset: 0.56},
];

export const SleepIcon = ({color, size = 20}: SleepIconProps) => (
  <View style={[styles.canvas, {width: size, height: size}]}>
    {LETTERS.map(letter => (
      <Text
        key={letter.scale}
        style={[
          styles.z,
          {
            color,
            fontSize: size * letter.scale,
            bottom: size * letter.offset,
            left: size * letter.offset,
          },
        ]}>
        z
      </Text>
    ))}
  </View>
);

const styles = StyleSheet.create({
  canvas: {alignItems: 'center', justifyContent: 'center'},
  z: {position: 'absolute', fontWeight: 'bold'},
});
