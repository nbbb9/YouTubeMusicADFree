/**
 * 외부 주소. 여기 외의 곳에 URL 을 하드코딩하지 않는다.
 */
export const YT_MUSIC_ORIGIN = 'https://music.youtube.com';

export const YT_MUSIC_HOME = `${YT_MUSIC_ORIGIN}/`;

export const YT_MUSIC_LIBRARY_PATH = '/library/playlists';

export const YT_MUSIC_LIBRARY_URL = `${YT_MUSIC_ORIGIN}${YT_MUSIC_LIBRARY_PATH}`;

/**
 * 구글은 임베디드 WebView 의 로그인을 차단(disallowed_useragent)하므로
 * Android Chrome UA 로 위장한 상태에서 이 주소로 직접 진입시킨다.
 */
export const GOOGLE_SIGN_IN_URL =
  'https://accounts.google.com/ServiceLogin?service=youtube&hl=ko&continue=' +
  encodeURIComponent(YT_MUSIC_HOME);

/** Premium 업셀 랜딩. 여기 갇히면 플레이어도 보관함도 없다. 이동 자체를 막는다. */
export const PREMIUM_UPSELL_MARKER = '/musicpremium';
