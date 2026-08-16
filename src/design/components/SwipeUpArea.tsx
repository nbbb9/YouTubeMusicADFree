import React, {useMemo, useRef} from 'react';
import {PanResponder, View} from 'react-native';
import type {ViewProps} from 'react-native';

interface SwipeUpAreaProps extends ViewProps {
  /** 위로 충분히 밀어 올렸을 때 한 번 불린다. */
  onSwipeUp(): void;
  children: React.ReactNode;
}

/** 이만큼 위로 움직여야 "밀어 올렸다"로 본다. 손 떨림과 구분하는 기준. */
const TRIGGER_DISTANCE = 60;

/** 세로 움직임이 가로보다 이만큼 커야 위아래 제스처로 본다. */
const VERTICAL_BIAS = 1.5;

/**
 * 감싼 영역에서 위로 미는 동작만 잡아낸다.
 *
 * 탭은 가로채지 않는다. onStart 가 아니라 onMove 에서만 응답자가 되므로,
 * 안에 있는 버튼들은 평소대로 눌린다 —— 제스처가 컨트롤을 잡아먹지 않게 하려면
 * 이 구분이 필요하다.
 *
 * 무엇이 열릴지는 모른다. 부르는 쪽이 정한다.
 */
export const SwipeUpArea = ({onSwipeUp, children, ...viewProps}: SwipeUpAreaProps) => {
  /* 콜백이 만들어진 시점의 값에 갇히지 않도록 최신 것을 들고 있는다. */
  const onSwipeUpRef = useRef(onSwipeUp);
  onSwipeUpRef.current = onSwipeUp;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        /* 탭은 그대로 흘려보낸다. 움직임이 생긴 뒤에만 끼어든다. */
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_event, gesture) =>
          gesture.dy < -10 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * VERTICAL_BIAS,

        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dy < -TRIGGER_DISTANCE) {
            onSwipeUpRef.current();
          }
        },
      }),
    [],
  );

  return (
    <View {...viewProps} {...panResponder.panHandlers}>
      {children}
    </View>
  );
};
