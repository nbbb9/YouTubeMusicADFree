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
