/**
 * 앱 전역 상수. 여기 외의 곳에 URL 을 하드코딩하지 않는다.
 */
export const YT_MUSIC_ORIGIN = 'https://music.youtube.com';

export const YT_MUSIC_HOME = `${YT_MUSIC_ORIGIN}/`;

export const YT_MUSIC_LIBRARY_PATH = '/library/playlists';

/**
 * 구글은 임베디드 WebView 의 로그인을 차단(disallowed_useragent)하므로
 * 데스크톱 UA 로 위장한 상태에서 이 주소로 직접 진입시킨다.
 */
export const GOOGLE_SIGN_IN_URL =
  'https://accounts.google.com/ServiceLogin?service=youtube&hl=ko&continue=' +
  encodeURIComponent(YT_MUSIC_HOME);

/** 오프스크린 WebView 의 논리적 뷰포트(dp). YTM 데스크톱 레이아웃이 깨지지 않는 최소 크기. */
export const HEADLESS_VIEWPORT = {width: 1024, height: 768} as const;
