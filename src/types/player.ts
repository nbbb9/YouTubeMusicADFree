/**
 * 앱 UI 가 재생 엔진에 내릴 수 있는 명령의 전부.
 *
 * 이 인터페이스가 UI 와 WebView 사이의 유일한 접점이다. 화면 컴포넌트는
 * WebView 나 주입 스크립트의 존재를 알 필요가 없다.
 */
export interface YoutubeController {
  toggle(): void;
  next(): void;
  prev(): void;
  seek(seconds: number): void;
  playPlaylist(playlistId: string): void;
  openLibrary(): void;
  goHome(): void;
  openSignIn(): void;
  reload(): void;
  resync(): void;
}

/** 하단 탭. 화면이 늘어나면 여기에 추가한다. */
export type AppTab = 'PLAYER' | 'LIBRARY';
