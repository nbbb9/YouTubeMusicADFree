import {useMemo, useRef} from 'react';
import {Animated} from 'react-native';

/** 눌렀을 때 줄어드는 정도. 0.94 면 눈에 띄되 흔들려 보이지 않는다. */
const PRESSED_SCALE = 0.94;

export interface PressScale {
  /** Animated.View 에 그대로 넘긴다. */
  style: {transform: Array<{scale: Animated.Value}>};
  onPressIn(): void;
  onPressOut(): void;
}

/**
 * 누르는 동안 살짝 눌리는 느낌.
 *
 * 투명도만 바뀌는 기본 동작은 손가락이 버튼을 덮고 있는 동안 잘 안 보인다.
 * 크기가 함께 변하면 가려진 상태에서도 눌렸다는 게 주변 여백으로 전해진다.
 *
 * 스프링을 쓰는 이유: 손을 떼는 순간 원래 크기로 튕겨 돌아와야 기계적이지 않다.
 * 전부 네이티브 드라이버로 넘어가므로 재생 중에도 프레임을 떨어뜨리지 않는다.
 */
export function usePressScale(pressedScale: number = PRESSED_SCALE): PressScale {
  const scale = useRef(new Animated.Value(1)).current;

  return useMemo(() => {
    const animateTo = (toValue: number) =>
      Animated.spring(scale, {
        toValue,
        useNativeDriver: true,
        speed: 40,
        bounciness: 6,
      }).start();

    return {
      style: {transform: [{scale}]},
      onPressIn: () => animateTo(pressedScale),
      onPressOut: () => animateTo(1),
    };
  }, [scale, pressedScale]);
}
