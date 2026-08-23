/**
 * 앱 UI 가 재생 엔진에 내릴 수 있는 명령의 전부.
 *
 * 이 인터페이스가 UI 와 WebView 사이의 유일한 접점이다. 화면 컴포넌트는
 * WebView 나 주입 스크립트의 존재를 알 필요가 없다.
 */
export interface YoutubeController {
  toggle(): void;
  /** 재생 중이면 멈춘다. toggle 과 달리 멈춰 있는 것을 다시 틀지 않는다. */
  pause(): void;
  next(): void;
  prev(): void;
  seek(seconds: number): void;
  /** 재생 음량. 0~1. 잠자기 타이머의 페이드아웃이 쓴다. */
  setVolume(level: number): void;
  /** 재생목록을 처음 곡부터 재생한다. */
  playPlaylist(playlistId: string): void;
  /** 재생목록 안의 곡 목록만 가져온다(재생하지 않는다). */
  openPlaylist(playlistId: string): void;
  /** 재생목록 안의 특정 곡부터 재생한다. */
  playTrack(videoId: string, playlistId: string): void;
  /**
   * 백그라운드에서 멈춘 재생을 이어 붙인다.
   * 웹뷰의 타이머가 얼어 있어도 동작하도록 앱 쪽 타이머가 주기적으로 호출한다.
   */
  nudge(): void;
  openLibrary(): void;
  goHome(): void;
  openSignIn(): void;
  reload(): void;
  /** 이 기기에 로그인된 계정 목록을 요청한다. 결과는 ACCOUNTS 메시지로 온다. */
  requestAccounts(): void;
  /** 유튜브가 내려준 주소로 이동해 활성 계정을 바꾼다. */
  switchAccount(signinUrl: string): void;
  resync(): void;
}

/** 하단 탭. 화면이 늘어나면 여기에 추가한다. */
export type AppTab = 'PLAYER' | 'LIBRARY' | 'SETTINGS';
