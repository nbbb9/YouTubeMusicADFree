/**
 * 외부에서 들어온 unknown 값을 안전하게 좁히는 최소 도구.
 * WebView 메시지처럼 신뢰할 수 없는 입력을 다룰 때 쓴다.
 */

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** 문자열이 아니면 빈 문자열. */
export const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

/** 유한한 숫자가 아니면 0. (NaN, Infinity 포함) */
export const asNumber = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

/** 정확히 true 일 때만 true. 문자열 'false' 같은 값에 속지 않는다. */
export const asBoolean = (value: unknown): boolean => value === true;
