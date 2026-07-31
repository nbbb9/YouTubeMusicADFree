/**
 * 디자인 토큰 — 단일 출처.
 *
 * 이 파일 하나만 고치면 Tailwind 클래스와 JS 코드가 함께 따라온다.
 *   - tailwind.config.js 가 여기서 CSS 변수를 만들어 :root / .dark:root 에 심는다.
 *   - 앱 코드는 useTheme() 으로 현재 테마의 값을 그대로 읽는다.
 *
 * tailwind.config.js(CommonJS)가 읽어야 해서 의도적으로 .js + module.exports 다.
 * 타입은 옆의 tokens.d.ts 가 제공한다.
 */

/** 두 테마가 공유하는 색. 브랜드색은 테마가 바뀌어도 같아야 한다. */
const shared = {
  /** 현재 재생 중인 항목, 진행 바처럼 "지금 여기" 를 가리키는 색 */
  brand: '#ff375f',
  /** 광고 차단 카운트처럼 좋은 소식 */
  success: '#22c55e',
};

const dark = {
  ...shared,
  /** 앱 배경 */
  canvas: '#0a0a0c',
  /** 카드·바 배경 */
  surface: '#17171b',
  /** 한 단계 밝은 표면(썸네일 자리, 눌림 상태) */
  surfaceRaised: '#26262c',
  /** 경계선 — 배경과 거의 붙어 보일 만큼 은은하게 */
  border: '#26262c',

  /** 기본 글자 */
  content: '#fafafa',
  /** 보조 글자 */
  contentMuted: '#a1a1aa',
  /** 캡션, 비활성 탭 */
  contentSubtle: '#71717a',
  /** 진단 패널처럼 존재감이 없어야 하는 글자 */
  contentFaint: '#52525b',

  /** 주요 액션 버튼 배경 */
  accent: '#fafafa',
  /** accent 위의 글자 */
  onAccent: '#0a0a0c',
};

const light = {
  ...shared,
  canvas: '#ffffff',
  surface: '#f4f4f5',
  surfaceRaised: '#e4e4e7',
  border: '#e4e4e7',

  content: '#18181b',
  contentMuted: '#52525b',
  contentSubtle: '#71717a',
  contentFaint: '#a1a1aa',

  accent: '#18181b',
  onAccent: '#ffffff',
};

const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 28,
  full: 9999,
};

const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

/** 두 테마의 색 이름은 반드시 같아야 한다(클래스 이름이 하나뿐이므로). */
const colorNames = Object.keys(dark);

/**
 * '#rrggbb' -> 'r g b'
 * Tailwind 의 <alpha-value> 문법을 쓰려면 채널만 담긴 형태여야 한다.
 */
function toRgbChannels(hex) {
  const value = hex.replace('#', '');
  const r = parseInt(value.substring(0, 2), 16);
  const g = parseInt(value.substring(2, 4), 16);
  const b = parseInt(value.substring(4, 6), 16);
  return `${r} ${g} ${b}`;
}

module.exports = {dark, light, radius, spacing, colorNames, toRgbChannels};
