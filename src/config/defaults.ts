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
 * 재생을 누른 직후, 브릿지가 준비 상태를 보고해 오기 전까지 화면이 자체적으로
 * "준비 중"을 보여 주는 시간.
 *
 * 웹뷰의 감시 틱은 1초 주기라 그 사이 화면이 조용해진다. 그 틈만 메우면 되고,
 * 이후로는 브릿지가 보내 주는 값이 정확하므로 짧게 잡는다.
 */
export const PLAYBACK_START_GRACE_MS = 1_500;
