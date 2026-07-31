const plugin = require('tailwindcss/plugin');

const {dark, light, radius, colorNames, toRgbChannels} = require('./src/design/tokens');

/**
 * 색 이름 -> CSS 변수 참조.
 * <alpha-value> 를 남겨 두면 bg-surface/50 같은 투명도 문법도 그대로 쓸 수 있다.
 */
const semanticColors = Object.fromEntries(
  colorNames.map(name => [name, `rgb(var(--color-${name}) / <alpha-value>)`]),
);

/** 팔레트 하나를 CSS 변수 선언으로 바꾼다. */
const toCssVariables = palette =>
  Object.fromEntries(
    colorNames.map(name => [`--color-${name}`, toRgbChannels(palette[name])]),
  );

/**
 * 색의 단일 출처는 src/design/tokens.js 다.
 * 여기서는 그것을 (1) CSS 변수로 심고 (2) Tailwind 어휘로 노출하기만 한다.
 * 그래서 테마를 바꿔도 컴포넌트의 클래스 이름은 하나도 건드릴 필요가 없다.
 *
 * @type {import('tailwindcss').Config}
 */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: semanticColors,
      borderRadius: {
        card: `${radius.lg}px`,
        art: `${radius.xl}px`,
      },
    },
  },
  plugins: [
    plugin(({addBase}) => {
      addBase({
        // 기본값은 라이트. .dark 가 붙으면 어두운 팔레트로 갈아끼운다.
        ':root': toCssVariables(light),
        '.dark:root': toCssVariables(dark),
      });
    }),
  ],
};
