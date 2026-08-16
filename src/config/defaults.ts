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
 * 광고 편성 필드 처리 방식. 값의 의미와 측정 근거는 AdBlockScriptlet 의
 * AdManifestStrategy 주석 참고.
 *
 * 'off' 가 기본이다. 편성에 손대면 곡마다 재생 시작이 들쭉날쭉해지는데
 * (버퍼 구간 0~21초), 건드리지 않으면 0.2초 안팎으로 균일하다.
 *
 * 실기기 A/B 로 정한 기본값이다. 'delete' 는 재생 시작이 평균 10.0초,
 * 'off' 는 2.9초였다.
 */
export const AD_BLOCK_MANIFEST_STRATEGY: AdManifestStrategy = 'off';
