import React, {useEffect, useRef, useState} from 'react';
import {Animated, Easing, Pressable, Text, View} from 'react-native';
import type {LayoutChangeEvent} from 'react-native';

export interface Segment<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  segments: ReadonlyArray<Segment<T>>;
  value: T;
  onChange(value: T): void;
}

/** 고른 칸으로 미끄러지는 시간(ms). 눈이 따라올 만큼 짧게. */
const SLIDE_MS = 220;
/** 바깥 여백. 강조 칸이 테두리에 닿지 않게 한다. */
const PADDING = 4;

/**
 * 서로 배타적인 몇 개 중 하나를 고르는 줄.
 *
 * 강조 칸이 순간이동하지 않고 미끄러진다 —— 어디에서 어디로 옮겨 갔는지가
 * 눈에 남아야 방금 무엇을 눌렀는지 되짚지 않아도 된다.
 *
 * 폭은 재서 쓴다. 퍼센트로 옮기면 translateX 가 부모 폭이 아니라 자기 폭을
 * 기준으로 계산돼 칸 수가 바뀔 때마다 어긋난다.
 */
export const SegmentedControl = <T extends string>({
  segments,
  value,
  onChange,
}: SegmentedControlProps<T>) => {
  const [width, setWidth] = useState(0);
  const index = Math.max(
    0,
    segments.findIndex(segment => segment.value === value),
  );

  const slide = useRef(new Animated.Value(index)).current;
  /** 첫 그림에서는 미끄러지지 않는다. 열자마자 움직이면 무엇이 골라졌는지 헷갈린다. */
  const hasDrawn = useRef(false);

  useEffect(() => {
    if (!hasDrawn.current) {
      hasDrawn.current = true;
      slide.setValue(index);
      return;
    }
    Animated.timing(slide, {
      toValue: index,
      duration: SLIDE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [index, slide]);

  const segmentWidth = width > 0 ? (width - PADDING * 2) / segments.length : 0;

  const handleLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  return (
    <View
      onLayout={handleLayout}
      className="flex-row bg-surface rounded-2xl"
      style={{padding: PADDING}}>
      {segmentWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          className="absolute rounded-xl bg-surfaceRaised"
          style={{
            top: PADDING,
            bottom: PADDING,
            left: PADDING,
            width: segmentWidth,
            transform: [
              {
                translateX: slide.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, segmentWidth],
                }),
              },
            ],
          }}
        />
      ) : null}

      {segments.map(segment => {
        const isSelected = segment.value === value;

        return (
          <Pressable
            key={segment.value}
            onPress={() => onChange(segment.value)}
            accessibilityRole="radio"
            accessibilityState={{selected: isSelected}}
            accessibilityLabel={segment.label}
            className="flex-1 py-2.5 items-center justify-center">
            <Text
              className={`text-sm ${
                isSelected ? 'text-content font-bold' : 'text-contentSubtle font-medium'
              }`}
              numberOfLines={1}>
              {segment.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};
