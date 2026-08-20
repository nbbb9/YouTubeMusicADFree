import React, {useEffect, useRef, useState} from 'react';
import {Animated, Easing} from 'react-native';

interface RevealProps {
  visible: boolean;
  /** 나타날 때 아래에서 올라오는 거리(pt). */
  offset?: number;
  children: React.ReactNode;
}

/** 나타나고 사라지는 데 걸리는 시간(ms). */
const DURATION_MS = 240;

/**
 * 나타날 땐 올라오면서, 사라질 땐 내려가면서.
 *
 * 조건부 렌더링만 하면 미니 플레이어 같은 것이 화면에 툭 나타났다 툭 사라진다.
 * 여기서는 사라지는 애니메이션이 끝날 때까지 붙잡고 있다가 그때 내린다 ——
 * 아니면 사라지는 모습을 볼 새도 없이 사라진다.
 */
export const Reveal = ({visible, offset = 24, children}: RevealProps) => {
  const progress = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const [isMounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
    }

    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: DURATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({finished}) => {
      if (finished && !visible) {
        setMounted(false);
      }
    });

    return () => animation.stop();
  }, [visible, progress]);

  if (!isMounted) {
    return null;
  }

  return (
    <Animated.View
      /* 사라지는 중에는 눌리지 않는다. 반쯤 투명한 것을 누르면 헛짚은 느낌이 든다. */
      pointerEvents={visible ? 'auto' : 'none'}
      style={{
        opacity: progress,
        transform: [
          {translateY: progress.interpolate({inputRange: [0, 1], outputRange: [offset, 0]})},
        ],
      }}>
      {children}
    </Animated.View>
  );
};
