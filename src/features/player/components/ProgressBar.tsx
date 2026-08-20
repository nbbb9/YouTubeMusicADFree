import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {PanResponder, Text, View} from 'react-native';
import type {LayoutChangeEvent} from 'react-native';

import {useTranslate} from '@/i18n';
import {formatDuration, progressRatio} from '@/utils';

interface ProgressBarProps {
  /** 초 */
  position: number;
  /** 초 */
  duration: number;
  /** 손을 뗀 순간 한 번만 불린다. 끄는 동안에는 부르지 않는다. */
  onSeek(seconds: number): void;
}

/**
 * 손을 뗀 뒤 웹뷰가 새 위치를 보고해 올 때까지 기다리는 시간.
 *
 * 이 사이에 들어오는 position 은 아직 옛 위치다. 그대로 반영하면 바가 원래
 * 자리로 튕겼다가 다시 날아가는 것처럼 보인다.
 */
const SEEK_SETTLE_MS = 1200;

/** 보고된 위치가 목표에 이만큼 붙으면 이동이 끝난 것으로 보고 제어권을 넘긴다. */
const SEEK_ARRIVED_SEC = 2;

/** 스크린 리더의 위/아래 스와이프 한 번에 옮길 거리. */
const A11Y_STEP_SEC = 10;

const ADJUST_ACTIONS = [{name: 'increment'}, {name: 'decrement'}] as const;

export const ProgressBar = ({position, duration, onSeek}: ProgressBarProps) => {
  const t = useTranslate();
  const [trackWidth, setTrackWidth] = useState(0);

  /** 끄는 중일 때의 비율. null 이면 손을 대고 있지 않다는 뜻이다. */
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  /** 손을 뗀 뒤 웹뷰가 따라올 때까지 보여 줄 목표 위치(초). */
  const [pendingSeek, setPendingSeek] = useState<number | null>(null);

  /*
   * 제스처 콜백은 만들어진 시점의 값을 가둬 버리므로, 그 안에서 읽는 값은
   * 전부 ref 로 둔다. PanResponder 를 매 렌더 다시 만들면 끄는 도중에
   * 손가락을 놓치기 때문에 한 번만 만든다.
   */
  const trackWidthRef = useRef(0);
  const durationRef = useRef(0);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  trackWidthRef.current = trackWidth;
  durationRef.current = duration;

  const seekable = duration > 0;

  const clearSettleTimer = useCallback(() => {
    if (settleTimer.current) {
      clearTimeout(settleTimer.current);
      settleTimer.current = null;
    }
  }, []);

  useEffect(() => clearSettleTimer, [clearSettleTimer]);

  /* 웹뷰가 목표 근처를 보고해 오면 기다리기를 끝낸다. */
  useEffect(() => {
    if (pendingSeek === null) {
      return;
    }
    if (Math.abs(position - pendingSeek) <= SEEK_ARRIVED_SEC) {
      clearSettleTimer();
      setPendingSeek(null);
    }
  }, [position, pendingSeek, clearSettleTimer]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        /* 길이를 모르면(=아직 곡이 안 물렸으면) 만질 게 없다. */
        onStartShouldSetPanResponder: () => durationRef.current > 0,
        onMoveShouldSetPanResponder: () => durationRef.current > 0,

        /* 눌린 지점으로 즉시 따라간다. 탭만 해도 그 자리로 이동한다. */
        onPanResponderGrant: event => {
          setDragRatio(toRatio(event.nativeEvent.locationX, trackWidthRef.current));
        },
        onPanResponderMove: event => {
          setDragRatio(toRatio(event.nativeEvent.locationX, trackWidthRef.current));
        },

        onPanResponderRelease: event => {
          const ratio = toRatio(event.nativeEvent.locationX, trackWidthRef.current);
          const seconds = Math.round(ratio * durationRef.current);

          setDragRatio(null);
          setPendingSeek(seconds);
          onSeek(seconds);

          /* 웹뷰가 끝내 대답하지 않아도 바가 굳어 있지 않도록 시한을 둔다. */
          clearSettleTimer();
          settleTimer.current = setTimeout(() => setPendingSeek(null), SEEK_SETTLE_MS);
        },

        /* 알림 조작 등으로 제스처를 빼앗기면 아무 일도 없었던 것으로 되돌린다. */
        onPanResponderTerminate: () => setDragRatio(null),
        onPanResponderTerminationRequest: () => false,
      }),
    [onSeek, clearSettleTimer],
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    setTrackWidth(event.nativeEvent.layout.width);
  };

  /*
   * 스크린 리더로는 끌 수가 없다. adjustable 로 선언한 이상 위/아래 스와이프에
   * 실제로 반응해야 하므로 같은 동작을 초 단위로 열어 둔다.
   */
  const handleAccessibilityAction = useCallback(
    (event: {nativeEvent: {actionName: string}}) => {
      if (durationRef.current <= 0) {
        return;
      }
      const step = event.nativeEvent.actionName === 'increment' ? A11Y_STEP_SEC : -A11Y_STEP_SEC;
      const next = Math.min(durationRef.current, Math.max(0, position + step));

      setPendingSeek(next);
      onSeek(next);

      clearSettleTimer();
      settleTimer.current = setTimeout(() => setPendingSeek(null), SEEK_SETTLE_MS);
    },
    [position, onSeek, clearSettleTimer],
  );

  /*
   * 표시 우선순위: 끄는 중 > 이동 직후 대기 > 웹뷰가 보고한 위치.
   * 손가락과 화면이 어긋나 보이는 순간을 만들지 않기 위해서다.
   */
  const shownSeconds =
    dragRatio !== null ? dragRatio * duration : pendingSeek !== null ? pendingSeek : position;
  const ratio = dragRatio !== null ? dragRatio : progressRatio(shownSeconds, duration);
  const isActive = dragRatio !== null;

  return (
    <View className="w-full">
      {/*
        누를 수 있는 영역을 바보다 위아래로 넓힌다. 두께 6px 짜리를 정확히
        짚으라고 하면 아무도 못 짚는다.
      */}
      <View
        {...panResponder.panHandlers}
        className="w-full py-3"
        accessibilityRole="adjustable"
        accessibilityLabel={t('player.seek')}
        accessibilityValue={{min: 0, max: Math.max(duration, 1), now: Math.round(shownSeconds)}}
        accessibilityActions={ADJUST_ACTIONS}
        onAccessibilityAction={handleAccessibilityAction}>
        <View
          onLayout={handleLayout}
          className="h-1.5 w-full bg-surfaceRaised rounded-full justify-center">
          <View className="h-1.5 bg-accent rounded-full" style={{width: `${ratio * 100}%`}} />

          {/*
            끌 수 있다는 걸 알리는 손잡이. 곡이 안 물렸으면 그리지 않는다 ——
            만질 수 없는데 만질 수 있어 보이면 안 된다.
          */}
          {seekable ? (
            <View
              pointerEvents="none"
              className={`absolute rounded-full bg-accent ${isActive ? 'w-4 h-4' : 'w-3 h-3'}`}
              style={{left: ratio * trackWidth - (isActive ? 8 : 6)}}
            />
          ) : null}
        </View>
      </View>

      <View className="flex-row justify-between">
        <Text
          className={
            isActive
              ? 'text-content text-xs tabular-nums font-bold'
              : 'text-contentSubtle text-xs tabular-nums'
          }>
          {formatDuration(shownSeconds)}
        </Text>
        <Text className="text-contentSubtle text-xs tabular-nums">{formatDuration(duration)}</Text>
      </View>
    </View>
  );
};

/** 터치 지점을 0~1 비율로. 바깥으로 끌고 나가도 양 끝에서 멈춘다. */
function toRatio(x: number, width: number): number {
  if (width <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, x / width));
}
