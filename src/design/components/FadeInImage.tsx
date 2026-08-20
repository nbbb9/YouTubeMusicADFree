import React, {useEffect, useRef} from 'react';
import {Animated, Easing} from 'react-native';
import type {ImageResizeMode} from 'react-native';

interface FadeInImageProps {
  uri: string;
  className?: string;
  resizeMode?: ImageResizeMode;
}

/** 다 받은 그림이 떠오르는 시간(ms). */
const FADE_MS = 260;

/**
 * 다 받은 뒤에 떠오르는 그림.
 *
 * 썸네일과 커버는 네트워크에서 온다. 도착하는 순간 툭 튀어나오면 목록을 넘길 때마다
 * 화면이 깜빡이는 것처럼 보인다. 주소가 바뀌면 다시 0 에서 시작하므로 이전 곡의
 * 그림이 새 곡의 자리에 남아 있는 일도 없다.
 */
export const FadeInImage = ({uri, className, resizeMode = 'cover'}: FadeInImageProps) => {
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fade.setValue(0);
  }, [uri, fade]);

  const handleLoad = () =>
    Animated.timing(fade, {
      toValue: 1,
      duration: FADE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

  return (
    <Animated.Image
      source={{uri}}
      onLoad={handleLoad}
      style={{opacity: fade}}
      className={className}
      resizeMode={resizeMode}
      accessibilityIgnoresInvertColors
    />
  );
};
