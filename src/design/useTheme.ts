import {useColorScheme} from 'nativewind';

import type {ColorPalette} from './tokens';
import {dark, light} from './tokens';

export interface Theme {
  /** 현재 적용 중인 팔레트. StatusBar 색처럼 클래스로 못 주는 곳에 쓴다. */
  colors: ColorPalette;
  isDark: boolean;
  /** 'system' 이면 기기 설정을 따라간다. */
  scheme: 'light' | 'dark' | 'system';
  /** 라이트 <-> 다크 수동 전환. */
  toggle(): void;
}

/**
 * 테마 접근점.
 *
 * 화면 스타일은 대부분 Tailwind 클래스(bg-canvas, text-content …)가 알아서
 * 처리하므로 이 훅은 클래스로 표현할 수 없는 값에만 쓴다.
 * 예: StatusBar 배경, ActivityIndicator 색.
 */
export function useTheme(): Theme {
  const {colorScheme, setColorScheme} = useColorScheme();

  const isDark = colorScheme === 'dark';

  return {
    colors: isDark ? dark : light,
    isDark,
    scheme: colorScheme ?? 'system',
    toggle: () => setColorScheme(isDark ? 'light' : 'dark'),
  };
}
