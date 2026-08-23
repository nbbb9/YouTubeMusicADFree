import {useEffect, useMemo, useRef, useState} from 'react';

import {sessionStore} from '@/core/youtube';
import type {SessionStore} from '@/core/youtube';
import type {SessionStatus, SessionVerdict} from '@/types';

import {decideSessionStatus} from './sessionPolicy';

/**
 * 웹뷰의 답을 기다리는 한계(ms).
 *
 * 아직 실기기에서 재 보지 않은 값이다. 페이지 로드 타임아웃(LIBRARY_TIMEOUT_MS,
 * 10초)보다는 짧게 두어 splash 에 오래 갇히지 않게 했다. 실제 판정 지연을 재고
 * 나면 그 값에 맞춰 조정할 것.
 *
 * 이 값이 실제로 쓰이는 경우는 드물다 —— 판정은 보통 ytcfg 에서 즉시 나오고,
 * 여기까지 오는 것은 네트워크가 죽었거나 페이지가 뜨지 못한 상황이다.
 */
export const SESSION_TIMEOUT_MS = 8_000;

/**
 * 세션 확인이 끝날 때까지 화면을 붙잡아 두는 관문.
 *
 * 판단 규칙 자체는 갖고 있지 않다(sessionPolicy 가 안다). 여기서는 근거를 모아
 * 오는 일 —— 쿠키를 읽고, 웹뷰의 답을 받고, 시계를 보는 일만 한다.
 */
export function useSessionGate(
  webVerdict: SessionVerdict | null,
  store: SessionStore = sessionStore,
  timeoutMs: number = SESSION_TIMEOUT_MS,
): SessionStatus {
  const [hasSessionCookies, setHasSessionCookies] = useState<boolean | undefined>(undefined);
  const [timedOut, setTimedOut] = useState(false);

  /* 저장소는 처음 한 번만 붙잡는다. 매 렌더마다 새 값이 오면 아래 효과가 다시 돈다. */
  const storeRef = useRef(store);

  useEffect(() => {
    let alive = true;
    const current = storeRef.current;

    if (!current.isAvailable()) {
      return;
    }
    current
      .readSessionCookieNames()
      .then(names => {
        if (alive) {
          setHasSessionCookies(names.length > 0);
        }
      })
      .catch(() => {
        /* 읽지 못했으면 근거가 없는 것이다. 없다고 단정하지 않는다. */
      });

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), timeoutMs);
    return () => clearTimeout(timer);
  }, [timeoutMs]);

  return useMemo(
    () =>
      decideSessionStatus({
        hasSessionCookies,
        webVerdict: webVerdict ?? undefined,
        timedOut,
      }),
    [hasSessionCookies, webVerdict, timedOut],
  );
}
