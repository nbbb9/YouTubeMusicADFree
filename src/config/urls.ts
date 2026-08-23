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
 * 계정 선택 화면.
 *
 * ServiceLogin 을 쓰면 안 된다. 그쪽은 "세션이 **없으면** 로그인시켜라"라는 뜻이라,
 * 이미 로그인돼 있으면 구글이 할 일이 없다고 보고 continue 로 곧장 튕겨 버린다
 * —— 계정 전환을 눌러도 선택 화면을 못 보고 유튜브 홈만 스쳐 지나갔다(실기기 확인).
 *
 * AccountChooser 는 세션이 있어도 화면을 띄운다. 실기기에서 확인한 내용:
 *   - 이미 로그인된 계정 목록 + '다른 계정 사용' 이 한 화면에 나온다
 *   - 계정을 고르면 continue 로 돌아오고, 그때 오버레이가 닫힌다
 *   - 유튜브 홈을 거치지 않아 프로필 정보가 초기화되지 않는다
 *
 * hl 은 넘기지 않는다. 앱 언어는 한/영/일로 갈리는데 여기에 한 언어를 박아 두면
 * 나머지 언어 사용자가 엉뚱한 말의 로그인 화면을 본다. 비워 두면 구글이
 * 기기·계정 설정을 따른다.
 *
 * 구글은 임베디드 WebView 로그인을 차단하므로(disallowed_useragent)
 * 이 주소로 갈 때는 Android Chrome UA 로 위장한다(core/youtube/userAgent.ts).
 */
export const GOOGLE_SIGN_IN_URL =
  'https://accounts.google.com/AccountChooser?service=youtube&continue=' +
  encodeURIComponent(YT_HOME);

/**
 * 계정에 항상 존재하는 특수 재생목록.
 * 일반 재생목록 목록(browse)에는 안 들어 있어서 직접 넣어 줘야 한다.
 */
export const SPECIAL_PLAYLISTS = [
  {id: 'LL', title: '좋아요 표시한 동영상'},
  {id: 'WL', title: '나중에 볼 동영상'},
] as const;
