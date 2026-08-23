import {useCallback, useEffect, useRef, useState} from 'react';

import {PLAYBACK_START_GRACE_MS} from '@/config';

export interface StartGrace {
  /** 눌렀지만 아직 소리가 나기 전인가. 화면은 이 값으로 준비 표시를 낸다. */
  isStarting: boolean;
  /** 재생을 눌렀다. */
  begin(): void;
  /** 소리가 났거나, 더는 기다릴 필요가 없다. */
  end(): void;
}

/**
 * 재생을 누른 직후의 공백을 메우는 화면 쪽 표시.
 *
 * 실제 준비 상태는 웹뷰(track.isLoading)가 알지만 그건 1초 감시 틱을 타고 오므로,
 * 누른 순간부터 그때까지 화면이 조용해진다.
 *
 * 스스로 시한이 있다 —— 웹뷰가 끝내 침묵해도 표시가 영원히 남지 않는다.
 */
export function useStartGrace(graceMs: number = PLAYBACK_START_GRACE_MS): StartGrace {
  const [isStarting, setStarting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const end = useCallback(() => {
    setStarting(false);
    clear();
  }, [clear]);

  const begin = useCallback(() => {
    setStarting(true);
    clear();
    timer.current = setTimeout(() => setStarting(false), graceMs);
  }, [clear, graceMs]);

  useEffect(() => clear, [clear]);

  return {isStarting, begin, end};
}
