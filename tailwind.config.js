const {colors, radius} = require('./src/design/tokens');

/**
 * 색·둥글기의 단일 출처는 src/design/tokens.js 다.
 * 여기서는 그 값을 Tailwind 어휘(bg-surface, text-content ...)로 노출만 한다.
 * 테마를 바꾸려면 tokens.js 만 고치면 앱 전체가 따라온다.
 *
 * @type {import('tailwindcss').Config}
 */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors,
      borderRadius: {
        card: `${radius.lg}px`,
        art: `${radius.xl}px`,
      },
    },
  },
  plugins: [],
};
