import React, {useEffect, useRef} from 'react';
import {Animated, Easing} from 'react-native';

interface ScreenTransitionProps {
  /** 이 값이 바뀌면 새 화면으로 보고 다시 들어온다. */
  id: string;
  children: React.ReactNode;
}

/** 새 화면이 자리를 잡기까지(ms). */
const DURATION_MS = 260;
/** 아래에서 올라오는 거리(pt). 크면 화면이 튀는 것처럼 보인다. */
const RISE = 10;

/**
 * 탭을 옮길 때 새 화면이 살짝 올라오며 나타난다.
 *
 * 딱 바뀌면 눌렀는지 화면이 원래 그랬는지 구분이 안 간다. 짧게 올라오는 것만으로
 * "지금 바뀌었다"가 전해진다.
 *
 * 나가는 화면은 따라 하지 않는다. 두 화면을 겹쳐 두려면 둘 다 살아 있어야 하고,
 * 그러면 떠나는 화면이 마지막 순간까지 계속 그려진다 —— 목록이 긴 보관함에서
 * 그 값이 비싸다.
 */
export const ScreenTransition = ({id, children}: ScreenTransitionProps) => {
  const enter = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    enter.setValue(0);
    const animation = Animated.timing(enter, {
      toValue: 1,
      duration: DURATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();

    return () => animation.stop();
  }, [id, enter]);

  return (
    <Animated.View
      className="flex-1"
      style={{
        opacity: enter,
        transform: [{translateY: enter.interpolate({inputRange: [0, 1], outputRange: [RISE, 0]})}],
      }}>
      {children}
    </Animated.View>
  );
};
