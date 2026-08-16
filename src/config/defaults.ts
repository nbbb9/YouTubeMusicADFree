import type {AdManifestStrategy} from '@/core/youtube/scriptlets/AdBlockScriptlet';
import type {TrackState, UserProfile} from '@/types';

/** 아직 아무것도 재생하지 않은 상태. */
export const EMPTY_TRACK: TrackState = {
  videoId: '',
  title: '재생 대기 중',
  artist: '',
  coverUrl: '',
  isPlaying: false,
  position: 0,
  duration: 0,
  isLoading: false,
};

/** 로그아웃 상태. */
export const EMPTY_PROFILE: UserProfile = {
  isLoggedIn: false,
  name: '',
  avatarUrl: '',
};

/** 오프스크린 WebView 의 논리적 뷰포트(dp). YTM 데스크톱 레이아웃이 깨지지 않는 최소 크기. */
export const HEADLESS_VIEWPORT = {width: 1024, height: 768} as const;

/** 보관함 로딩 스피너가 영원히 도는 것을 막는다. */
export const LIBRARY_TIMEOUT_MS = 10_000;

/**
 * 백그라운드에서 재생을 이어 붙이기 위해 웹뷰를 찔러 보는 주기.
 *
 * 앱이 뒤로 가면 크로미움이 웹뷰의 setInterval 을 얼려 감시 틱이 멈춘다.
 * RN 타이머는 얼지 않으므로 여기서 대신 신호를 보낸다.
 */
export const PLAYBACK_NUDGE_MS = 4_000;

/**
 * 재생을 누른 뒤 "준비 중" 표시를 유지하는 최대 시간.
 *
 * 정상 경로에서는 소리가 나기 시작하는 순간 걷히므로 이 값까지 가지 않는다.
 * 어떤 이유로든 끝내 재생되지 않을 때 표시가 영원히 남지 않게 하는 안전망이다.
 */
export const PLAYBACK_START_GRACE_MS = 30_000;

/**
 * 평상시의 광고 편성 처리 방식. 값의 의미는 AdBlockScriptlet 의 AdManifestStrategy 참고.
 *
 * 'off' 는 편성을 건드리지 않는다. 곡 전환이 2.7~3.1초로 균일하다.
 * 대신 세션의 첫 재생에는 프리롤이 붙으므로 그때만 아래 값을 쓴다.
 */
export const AD_BLOCK_MANIFEST_STRATEGY: AdManifestStrategy = 'off';

/**
 * 세션의 첫 재생에만 쓰는 방식.
 *
 * 유튜브는 첫 재생에만 프리롤을 붙인다. 실측(같은 5곡, 광고 시간 포함):
 *   off   첫 곡 27.5초 / 이후 2.7~3.1초
 *   empty 첫 곡  7.7초 / 이후 7.1~14.1초
 * 그래서 첫 곡만 막고 그 뒤로는 푼다. 자세한 근거는 adPolicy.ts 참고.
 */
export const AD_BLOCK_FIRST_PLAY_STRATEGY: AdManifestStrategy = 'empty';
