/**
 * 외부 주소. 여기 외의 곳에 URL 을 하드코딩하지 않는다.
 *
 * 대상은 YouTube Music 이 아니라 "순수 유튜브"다.
 * YTM 은 무료 계정의 웹 재생을 Premium 뒤에 가둬 둔다 —— 실기기에서
 * /musicpremium 강제 이동, 재생 1초 후 강제 정지를 확인했다.
 * 반면 youtube.com 은 광고만 견디면 무료로 재생된다. 그 광고를 우리가 없앤다.
 */
export const YT_ORIGIN = 'https://www.youtube.com';

export const YT_HOME = `${YT_ORIGIN}/`;

/** 내 재생목록 모음 화면. 로그인 상태 확인과 첫 진입에 쓴다. */
export const YT_LIBRARY_PATH = '/feed/playlists';

export const YT_LIBRARY_URL = `${YT_ORIGIN}${YT_LIBRARY_PATH}`;

/**
 * 구글은 임베디드 WebView 의 로그인을 차단(disallowed_useragent)하므로
 * Android Chrome UA 로 위장한 상태에서 이 주소로 직접 진입시킨다.
 */
export const GOOGLE_SIGN_IN_URL =
  'https://accounts.google.com/ServiceLogin?service=youtube&hl=ko&continue=' +
  encodeURIComponent(YT_HOME);

/**
 * 계정에 항상 존재하는 특수 재생목록.
 * 일반 재생목록 목록(browse)에는 안 들어 있어서 직접 넣어 줘야 한다.
 */
export const SPECIAL_PLAYLISTS = [
  {id: 'LL', title: '좋아요 표시한 동영상'},
  {id: 'WL', title: '나중에 볼 동영상'},
] as const;
