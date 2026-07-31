/**
 * 앱이 다루는 도메인 모델.
 * 화면·엔진·브릿지 어디에도 속하지 않는, 앱 전체의 공용 어휘다.
 */

/** 현재 재생 중인(또는 재생 대기 중인) 트랙. */
export interface TrackState {
  videoId: string;
  title: string;
  artist: string;
  coverUrl: string;
  isPlaying: boolean;
  /** 초 단위 */
  position: number;
  /** 초 단위. 0 이면 아직 모름 */
  duration: number;
}

/** 로그인한 구글 계정. */
export interface UserProfile {
  isLoggedIn: boolean;
  name: string;
  avatarUrl: string;
}

/** 보관함의 재생목록 한 건. */
export interface Playlist {
  id: string;
  title: string;
  subtitle: string;
  thumbnailUrl: string;
}
