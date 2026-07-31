/**
 * 디자인 토큰 — 단일 출처.
 *
 * tailwind.config.js(CommonJS)와 앱 코드(TS)가 이 파일 하나를 함께 읽는다.
 * 그래서 의도적으로 .js + module.exports 다. 색을 바꾸려면 여기만 고치면 된다.
 * 타입은 옆의 tokens.d.ts 가 제공한다.
 */

const colors = {
  /** 앱 배경 */
  canvas: '#09090b',
  /** 카드·바 배경 */
  surface: '#18181b',
  /** 한 단계 밝은 표면(썸네일 자리, 눌림 상태) */
  surfaceRaised: '#27272a',
  /** 경계선 */
  border: '#27272a',

  /** 기본 글자 */
  content: '#ffffff',
  /** 보조 글자 */
  contentMuted: '#a1a1aa',
  /** 더 흐린 글자(캡션, 비활성 탭) */
  contentSubtle: '#71717a',
  /** 진단 패널처럼 존재감이 없어야 하는 글자 */
  contentFaint: '#52525b',

  /** 주요 액션(재생 버튼 등) */
  accent: '#ffffff',
  /** accent 위의 글자 */
  onAccent: '#000000',
  /** 광고 차단 카운트처럼 "좋은 소식" */
  success: '#10b981',
};

const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};

const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

module.exports = {colors, radius, spacing};
