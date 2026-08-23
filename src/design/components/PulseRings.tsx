import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, Easing, View} from 'react-native';

interface PulseRingsProps {
  /** 가장 안쪽 원의 지름(pt). 바깥 고리는 여기서 퍼져 나간다. */
  size: number;
}

/** 한 고리가 퍼졌다 사라지기까지(ms). */
const CYCLE_MS = 2800;
/** 고리 수. 늘릴수록 촘촘해지지만 그만큼 계속 그린다. */
const RING_COUNT = 3;
/** 얼마나 커지는가. 1.9 면 원래의 두 배 조금 못 되게 퍼진다. */
const MAX_SCALE = 1.9;

/**
 * 천천히 퍼지는 고리.
 *
 * 아무것도 틀지 않았을 때 화면이 정지 사진처럼 보이지 않게 한다. 소리와는 무관하다
 * —— 재생 중인 것처럼 보이면 안 되므로 빠르거나 튀는 움직임은 쓰지 않는다.
 *
 * 세 고리가 같은 애니메이션을 시차만 두고 돌린다. 값 하나로 세 개를 다 그리므로
 * 타이머가 하나뿐이고, 전부 네이티브 드라이버로 넘어가 JS 를 깨우지 않는다.
 */
export const PulseRings = ({size}: PulseRingsProps) => {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: CYCLE_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();

    /* 화면을 떠나면 멈춘다. 안 보이는 것을 계속 그릴 이유가 없다. */
    return () => loop.stop();
  }, [progress]);

  const rings = useMemo(
    () => Array.from({length: RING_COUNT}, (_unused, index) => index / RING_COUNT),
    [],
  );

  return (
    <View className="items-center justify-center" style={{width: size, height: size}}>
      {rings.map(offset => {
        /*
         * 각 고리는 같은 값을 offset 만큼 앞서 간다. 1 을 넘으면 0 으로 되감아
         * 이어 붙이면 끊긴 데 없이 계속 흐른다.
         */
        const shifted = Animated.modulo(Animated.add(progress, offset), 1);

        return (
          <Animated.View
            key={offset}
            className="absolute rounded-full border-2 border-brand"
            style={{
              width: size,
              height: size,
              opacity: shifted.interpolate({
                inputRange: [0, 0.15, 1],
                outputRange: [0, 0.35, 0],
              }),
              transform: [
                {
                  scale: shifted.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.85, MAX_SCALE],
                  }),
                },
              ],
            }}
          />
        );
      })}
    </View>
  );
};
