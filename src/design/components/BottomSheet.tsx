import React, {useEffect, useMemo, useRef} from 'react';
import {Animated, Easing, PanResponder, Pressable, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {useTranslate} from '@/i18n';

interface BottomSheetProps {
  visible: boolean;
  onClose(): void;
  /** 화면 높이 대비 시트가 차지할 비율(0~1). */
  heightRatio?: number;
  children: React.ReactNode;
}

const ANIMATION_MS = 260;

/** 손잡이를 이만큼 아래로 끌면 닫는다. */
const DISMISS_DISTANCE = 80;

/**
 * 아래에서 올라오는 시트.
 *
 * 무엇을 담는지 모른다 —— 열고 닫는 애니메이션, 배경 어둡게, 손잡이를 끌어
 * 내리는 동작까지만 맡는다. 내용은 children 이 정한다.
 *
 * Modal 을 쓰지 않는 이유: 이 시트는 화면 안에서 올라오는 것이라 상단 헤더나
 * 탭바와 같은 층에 있어야 자연스럽다. Modal 은 별도 창이라 그 관계가 끊긴다.
 */
export const BottomSheet = ({visible, onClose, heightRatio = 0.72, children}: BottomSheetProps) => {
  const t = useTranslate();
  const insets = useSafeAreaInsets();

  /* 0 = 완전히 열림, 1 = 완전히 닫힘. 비율로 두면 높이를 몰라도 된다. */
  const progress = useRef(new Animated.Value(1)).current;
  const dragged = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: visible ? 0 : 1,
      duration: ANIMATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      if (visible) {
        dragged.setValue(0);
      }
    });
  }, [visible, progress, dragged]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderMove: (_event, gesture) => {
          /* 위로는 끌리지 않는다. 이미 다 올라와 있다. */
          dragged.setValue(Math.max(0, gesture.dy));
        },
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dy > DISMISS_DISTANCE) {
            onCloseRef.current();
            return;
          }
          Animated.timing(dragged, {
            toValue: 0,
            duration: 160,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start();
        },
      }),
    [dragged],
  );

  return (
    <View
      pointerEvents={visible ? 'auto' : 'none'}
      style={StyleSheet.absoluteFill}
      accessibilityViewIsModal={visible}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.backdrop,
          {opacity: progress.interpolate({inputRange: [0, 1], outputRange: [1, 0]})},
        ]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
      </Animated.View>

      <Animated.View
        className="absolute left-0 right-0 bottom-0 bg-surface rounded-t-3xl border-t border-border overflow-hidden"
        style={{
          height: `${heightRatio * 100}%`,
          paddingBottom: insets.bottom,
          transform: [
            {
              /*
               * 닫힘(1)일 때 자기 높이만큼 아래로 내려간다. 여기에 손으로 끈
               * 거리를 더해, 끄는 동안 손가락을 그대로 따라오게 한다.
               */
              translateY: Animated.add(
                progress.interpolate({inputRange: [0, 1], outputRange: [0, 1000]}),
                dragged,
              ),
            },
          ],
        }}>
        {/* 손잡이. 여기만 끌어 내려 닫을 수 있다 —— 목록 스크롤과 부딪히지 않는다. */}
        <View {...panResponder.panHandlers} className="items-center pt-3 pb-2">
          <View className="w-10 h-1 rounded-full bg-border" />
        </View>

        {children}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: {backgroundColor: 'rgba(0,0,0,0.5)'},
});
