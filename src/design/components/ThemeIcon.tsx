import React from 'react';
import {StyleSheet, View} from 'react-native';

interface ThemeIconProps {
  /** 지금이 다크 모드인가. 다크면 "라이트로 전환"을 뜻하는 해를 그린다. */
  isDark: boolean;
  color: string;
  /**
   * 초승달의 파인 부분을 채울 색. 아이콘이 놓인 배경과 같아야 한다.
   * (실제로 구멍을 뚫는 대신 배경색 원을 겹쳐 초승달을 만든다)
   */
  backgroundColor: string;
  size?: number;
}

/**
 * 해 / 달 아이콘.
 *
 * 이모지(☀️🌙)를 쓰지 않는 이유: 렌더링이 OS·폰트마다 달라 안드로이드와 iOS 에서
 * 다른 그림이 나오고, 색도 제어할 수 없다.
 * 아이콘 폰트나 SVG 라이브러리를 새로 들이는 대신 View 두세 개로 그린다 ——
 * 어디서나 똑같이 보이고 색도 테마를 따라간다.
 */
export const ThemeIcon = ({isDark, color, backgroundColor, size = 20}: ThemeIconProps) => {
  if (isDark) {
    return <SunIcon color={color} size={size} />;
  }
  return <MoonIcon color={color} backgroundColor={backgroundColor} size={size} />;
};

/** 가운데 원 + 사방 광선. 광선은 회전시킨 막대 네 개로 8방향을 만든다. */
const SunIcon = ({color, size}: {color: string; size: number}) => {
  const core = size * 0.44;
  const rayLength = size * 0.16;
  const rayThickness = Math.max(1.5, size * 0.09);
  const rayOffset = size * 0.42;

  return (
    <View style={[styles.canvas, {width: size, height: size}]}>
      <View
        style={{
          width: core,
          height: core,
          borderRadius: core / 2,
          backgroundColor: color,
        }}
      />

      {[0, 45, 90, 135].map(angle => (
        <View
          key={angle}
          pointerEvents="none"
          style={[
            styles.rayTrack,
            {width: size, height: size, transform: [{rotate: `${angle}deg`}]},
          ]}>
          <View
            style={{
              width: rayThickness,
              height: rayLength,
              borderRadius: rayThickness,
              backgroundColor: color,
              marginTop: size / 2 - rayOffset,
            }}
          />
          <View
            style={{
              width: rayThickness,
              height: rayLength,
              borderRadius: rayThickness,
              backgroundColor: color,
              marginBottom: size / 2 - rayOffset,
            }}
          />
        </View>
      ))}
    </View>
  );
};

/** 꽉 찬 원 위에 배경색 원을 비스듬히 겹쳐 초승달 모양을 만든다. */
const MoonIcon = ({
  color,
  backgroundColor,
  size,
}: {
  color: string;
  backgroundColor: string;
  size: number;
}) => {
  const disc = size * 0.82;

  return (
    <View style={[styles.canvas, {width: size, height: size}]}>
      <View
        style={{
          width: disc,
          height: disc,
          borderRadius: disc / 2,
          backgroundColor: color,
        }}
      />
      <View
        pointerEvents="none"
        style={[styles.absolute, {
          width: disc,
          height: disc,
          borderRadius: disc / 2,
          backgroundColor,
          // 오른쪽 위로 밀어 왼쪽 아래가 남는 초승달을 만든다.
          transform: [{translateX: disc * 0.3}, {translateY: -disc * 0.28}],
        }]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  canvas: {alignItems: 'center', justifyContent: 'center'},
  rayTrack: {position: 'absolute', alignItems: 'center', justifyContent: 'space-between'},
  absolute: {position: 'absolute'},
});
