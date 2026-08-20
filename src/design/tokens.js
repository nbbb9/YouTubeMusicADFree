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

/**
 * 색 테마.
 *
 * 각 테마는 라이트/다크 한 쌍을 갖는다. 이름은 두 팔레트가 반드시 같아야 한다 ——
 * 화면이 쓰는 클래스 이름은 하나뿐이기 때문이다.
 */

/** 기본. 중성 회색 + 선명한 분홍. */
const classic = {
  dark: {
    brand: '#ff375f',
    success: '#22c55e',

    /** 앱 배경 */
    canvas: '#08080a',
    /** 카드·바 배경 */
    surface: '#141417',
    /** 한 단계 밝은 표면(썸네일 자리, 눌림 상태) */
    surfaceRaised: '#1f1f24',
    /** 경계선 —— 배경과 거의 붙어 보일 만큼 은은하게 */
    border: '#232329',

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
    onAccent: '#08080a',
  },
  light: {
    brand: '#ff375f',
    success: '#16a34a',

    canvas: '#ffffff',
    /* 흰 배경 위의 카드는 아주 옅어야 한다. 진하면 목록이 얼룩덜룩해 보인다. */
    surface: '#f6f6f7',
    surfaceRaised: '#eaeaec',
    border: '#e6e6e9',

    content: '#0f0f12',
    contentMuted: '#5b5b63',
    contentSubtle: '#7a7a83',
    contentFaint: '#a8a8b0',

    accent: '#0f0f12',
    onAccent: '#ffffff',
  },
};

/**
 * 오로라. 남보라로 물들인 중성색 + 보라 강조.
 *
 * 요즘 흐름은 순수한 회색보다 아주 옅게 색이 도는 중성색이다. 같은 밝기라도
 * 화면이 덜 삭막해 보이고, 강조색이 배경 위에서 더 자연스럽게 앉는다.
 */
const aurora = {
  dark: {
    brand: '#8b5cf6',
    success: '#34d399',

    canvas: '#0b0a12',
    surface: '#16141f',
    surfaceRaised: '#201d2c',
    border: '#282336',

    content: '#f4f2ff',
    contentMuted: '#a9a3c4',
    contentSubtle: '#7c7596',
    contentFaint: '#565070',

    accent: '#f4f2ff',
    onAccent: '#0b0a12',
  },
  light: {
    brand: '#7c3aed',
    success: '#10b981',

    canvas: '#fbfaff',
    surface: '#f2f0fa',
    surfaceRaised: '#e7e4f4',
    border: '#e4e0f0',

    content: '#171528',
    contentMuted: '#5d5878',
    contentSubtle: '#7d7897',
    contentFaint: '#a8a3bd',

    accent: '#171528',
    onAccent: '#fbfaff',
  },
};

const themes = {classic, aurora};

/** 기본 테마. tailwind 가 심는 CSS 변수의 출처이기도 하다. */
const dark = classic.dark;
const light = classic.light;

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

module.exports = {themes, dark, light, radius, spacing, colorNames, toRgbChannels};
