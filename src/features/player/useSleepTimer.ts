import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {SleepTimerService} from './SleepTimerService';
import type {SleepTimerSnapshot} from './SleepTimerService';
import {
  DEFAULT_SLEEP_TIMER,
  readSleepTimerSettings,
  saveSleepTimerSettings,
} from './sleepTimerRepository';
import type {SleepTimerSettings} from './sleepTimerRepository';

/** 남은 시간을 화면에 보여 줄 만큼만 자주 확인한다. */
const TICK_MS = 1_000;

/**
 * 화면에 같은 것으로 보이는가. 분 단위까지만 비교한다.
 *
 * 서비스는 1초마다 알려 주지만 화면에 보이는 것은 "분"이다. 그대로 흘리면 앱
 * 전체가 초당 한 번 다시 그려진다 —— 재생 중인 웹뷰까지 매초 조정 대상이 되므로
 * 아무 이득 없이 부담만 준다.
 */
function isSameToUser(a: SleepTimerSnapshot, b: SleepTimerSnapshot): boolean {
  return (
    a.isRunning === b.isRunning &&
    a.isFading === b.isFading &&
    a.isWaitingForPlayback === b.isWaitingForPlayback &&
    Math.ceil(a.remainingMs / 60_000) === Math.ceil(b.remainingMs / 60_000)
  );
}

export interface SleepTimer {
  settings: SleepTimerSettings;
  status: SleepTimerSnapshot;
  /** 설정을 바꾸고 저장한다. 돌고 있는 타이머에는 영향을 주지 않는다. */
  update(settings: SleepTimerSettings): void;
  /** 저장된 설정으로 시작한다. 재생을 거는 것은 부르는 쪽이 맡는다. */
  start(): void;
  stop(): void;
}

interface SleepTimerBindings {
  setVolume(level: number): void;
  pausePlayback(): void;
  /**
   * 듣고 싶은 소리가 지금 실제로 나고 있는가.
   *
   * 광고와 버퍼링은 빠진 값이어야 한다. 이 값이 참이 되는 순간부터 시간을 센다 ——
   * 누른 순간부터 세면 페이지 로드와 프리롤 광고가 그 시간에 포함된다.
   */
  isAudible: boolean;
}

/**
 * 잠자기 타이머를 앱에 붙인다.
 *
 * 세 가지를 잇기만 한다 —— 저장소에서 읽고 쓰기, 서비스에 시간을 흘려 주기,
 * 서비스가 요구하는 재생 조작을 세션으로 넘기기.
 * 세는 일도 음량 계산도 서비스가 하고, 여기서는 하지 않는다.
 */
export function useSleepTimer(bindings: SleepTimerBindings): SleepTimer {
  /* 네이티브 상수라 동기적으로 읽힌다. */
  const [settings, setSettings] = useState<SleepTimerSettings>(readSleepTimerSettings);
  const [status, setStatus] = useState<SleepTimerSnapshot>({
    isRunning: false,
    remainingMs: 0,
    isFading: false,
    isWaitingForPlayback: false,
  });

  /*
   * 서비스가 부를 때 늘 최신 세션 동작을 보도록 ref 로 건넨다.
   * 서비스를 매번 새로 만들면 돌던 타이머가 사라진다.
   */
  const bindingsRef = useRef(bindings);
  bindingsRef.current = bindings;

  const service = useMemo(
    () =>
      new SleepTimerService(
        {
          setVolume: level => bindingsRef.current.setVolume(level),
          pause: () => bindingsRef.current.pausePlayback(),
        },
        next => setStatus(current => (isSameToUser(current, next) ? current : next)),
      ),
    [],
  );

  /*
   * 돌고 있을 때만 시계를 흘려 준다. 서비스는 흘러간 횟수가 아니라 시계를 보므로
   * 틱을 몇 번 놓쳐도 남은 시간은 어긋나지 않는다.
   */
  useEffect(() => {
    if (!status.isRunning) {
      return;
    }
    const timer = setInterval(() => service.tick(), TICK_MS);
    return () => clearInterval(timer);
  }, [status.isRunning, service]);

  const update = useCallback((next: SleepTimerSettings) => {
    setSettings(next);
    saveSleepTimerSettings(next);
  }, []);

  /*
   * 예약만 한다. 실제로 세기 시작하는 것은 소리가 났을 때다(아래 effect).
   * 짧은 타이머에 페이드를 걸지 않는 판단은 서비스가 한다.
   */
  const start = useCallback(() => {
    service.arm(settings.durationMinutes * 60_000, settings.fadeOut);
  }, [service, settings]);

  const stop = useCallback(() => service.stop(), [service]);

  /* 소리가 나기 시작했다. 예약해 둔 시간을 이제부터 센다. */
  useEffect(() => {
    if (status.isWaitingForPlayback && bindings.isAudible) {
      service.begin();
    }
  }, [status.isWaitingForPlayback, bindings.isAudible, service]);

  return {settings, status, update, start, stop};
}

export {DEFAULT_SLEEP_TIMER};
export type {SleepTimerSettings};
