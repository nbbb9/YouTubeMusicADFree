import React, {useEffect, useRef, useState} from 'react';
import {Animated, Easing, StyleSheet, Text, View} from 'react-native';
import type {LayoutChangeEvent} from 'react-native';

interface MarqueeTextProps {
  children: string;
  /** Text 에 그대로 넘어간다. */
  className?: string;
  /** 글자가 넘칠 때 흐르는 속도(초당 픽셀). */
  speed?: number;
  /** 양 끝에서 멈춰 있는 시간(ms). 너무 짧으면 읽기 전에 지나간다. */
  pauseMs?: number;
  /**
   * 넘치지 않는 짧은 글자를 어디에 붙일지.
   *
   * 넘쳐서 흐르는 중에는 언제나 왼쪽 끝에서 시작하므로 이 값과 무관하다.
   */
  align?: 'center' | 'left';
}

/**
 * 자를 펼쳐 놓을 폭. 어떤 제목도 이보다 길지 않다.
 *
 * 측정 사본은 이 폭 안에서 배치되므로 컨테이너에 눌리지 않고 제 폭을 갖는다.
 */
const MEASURE_WIDTH = 9999;

/**
 * 넘치는 글자를 좌우로 흘려 보여 준다.
 *
 * React Native 에는 마퀴가 없다. 안드로이드 TextView 의 marquee 속성은
 * RN 의 Text 로 노출되지 않고 iOS 에는 아예 없어서, 직접 재는 수밖에 없다.
 *
 * 재는 게 생각보다 까다롭다. Text 를 그냥 컨테이너 안에 두고 onLayout 으로 재면
 * 언제나 컨테이너 폭이 나온다 —— Yoga 가 가용 폭을 컨테이너 폭으로 주기 때문에
 * 글자가 아무리 길어도 딱 그만큼으로 측정된다. 그래서 폭 제한이 없는 레이어에
 * 보이지 않는 사본을 하나 더 그려서 그쪽을 잰다.
 *
 * 잰 폭은 보이는 Text 에 그대로 지정한다. 이것도 필요하다 —— 지정하지 않으면
 * 보이는 Text 역시 컨테이너 폭으로 잘려 배치되어, 왼쪽으로 밀어도 뒤에
 * 나올 글자가 없다.
 *
 * 넘치지 않으면 평범한 한 줄 Text 그대로다 —— 불필요한 애니메이션을 돌리지 않는다.
 */
export const MarqueeText = ({
  children,
  className,
  speed = 30,
  pauseMs = 1200,
  align = 'center',
}: MarqueeTextProps) => {
  const [containerWidth, setContainerWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);

  const translateX = useRef(new Animated.Value(0)).current;

  const overflow = textWidth - containerWidth;
  const shouldScroll = containerWidth > 0 && overflow > 1;

  useEffect(() => {
    translateX.setValue(0);

    if (!shouldScroll) {
      return;
    }

    const duration = (overflow / speed) * 1000;

    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(pauseMs),
        Animated.timing(translateX, {
          toValue: -overflow,
          duration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.delay(pauseMs),
        // 되감기는 빠르게. 끝에서 처음으로 튀는 것보다 자연스럽다.
        Animated.timing(translateX, {
          toValue: 0,
          duration: duration / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );

    animation.start();
    return () => animation.stop();
    // children 이 바뀌면 폭이 다시 측정되며 여기로 돌아온다.
  }, [shouldScroll, overflow, speed, pauseMs, translateX, children]);

  const handleContainerLayout = (event: LayoutChangeEvent) => {
    setContainerWidth(event.nativeEvent.layout.width);
  };

  const handleMeasureLayout = (event: LayoutChangeEvent) => {
    setTextWidth(event.nativeEvent.layout.width);
  };

  return (
    <View className="w-full overflow-hidden" onLayout={handleContainerLayout}>
      <Animated.View style={{transform: [{translateX}]}}>
        <Text
          className={className}
          numberOfLines={1}
          // 흐르는 도중에는 말줄임표가 보이면 안 된다.
          ellipsizeMode="clip"
          /*
           * 흐를 때만 잰 폭을 박고 왼쪽 끝에 붙인다.
           * 넘치지 않는 짧은 제목은 폭을 비워 둔 채 가운데 —— 아래 아티스트 줄과 맞는다.
           */
          style={
            shouldScroll
              ? [styles.text, {width: textWidth}]
              : align === 'left'
                ? styles.text
                : styles.fitted
          }>
          {children}
        </Text>
      </Animated.View>

      {/*
        측정 전용 사본. 눈에도 안 보이고 레이아웃도 밀지 않는다(absolute).
        스크린 리더가 같은 문장을 두 번 읽지 않도록 접근성에서도 제외한다.
      */}
      <View
        style={styles.measureLayer}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <Text
          className={className}
          numberOfLines={1}
          ellipsizeMode="clip"
          onLayout={handleMeasureLayout}
          style={styles.text}>
          {children}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  // 컨테이너보다 길어질 수 있어야 실제 폭이 나온다.
  text: {alignSelf: 'flex-start'},
  fitted: {alignSelf: 'center'},
  measureLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: MEASURE_WIDTH,
    opacity: 0,
  },
});
