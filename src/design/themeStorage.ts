import {colorScheme} from 'nativewind';

import {readAppearance} from './appearanceStorage';

/**
 * 저장된 라이트/다크 선택을 첫 렌더 전에 적용한다.
 *
 * 모듈이 import 되는 순간(=앱 진입점에서) 실행된다. 비동기 저장소였다면
 * 흰 화면이 한 번 번쩍인 뒤 어두워지는데, 네이티브 상수는 동기라 그 깜빡임이 없다.
 *
 * 색 테마 쪽은 ThemeProvider 가 CSS 변수로 심는다.
 */
export function applySavedTheme(): void {
  const {mode} = readAppearance();
  if (mode !== 'system') {
    colorScheme.set(mode);
  }
}
