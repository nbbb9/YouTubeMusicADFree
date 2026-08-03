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
  /**
   * 곡을 고른 뒤 실제로 소리가 나기까지의 구간.
   *
   * 페이지 이동·플레이어 로드·자동재생 해제에 몇 초가 걸린다. 그 사이 화면이
   * 아무 말도 안 하면 "재생 화면인데 왜 조용하지?"가 되므로 표시에 쓴다.
   */
  isLoading: boolean;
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

/**
 * 재생목록 안의 곡 한 건.
 *
 * TrackState 와 다르다. 이쪽은 "목록에 적혀 있는 정보"라 재생 상태가 없고,
 * duration 도 초가 아니라 유튜브가 준 표시용 문자열("3:45")이다.
 */
export interface PlaylistTrack {
  videoId: string;
  title: string;
  artist: string;
  /** 표시용 문자열. 계산에 쓰지 말 것. */
  duration: string;
  thumbnailUrl: string;
}
