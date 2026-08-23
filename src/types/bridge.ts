import type {
  AccountOption,
  Playlist,
  PlaylistTrack,
  SessionVerdict,
  TrackState,
  UserProfile,
} from './models';

/** 재생목록 상세 조회 결과. error 가 비어 있지 않으면 실패다. */
export interface PlaylistTracksPayload {
  playlistId: string;
  tracks: PlaylistTrack[];
  error: string;
}

/**
 * WebView(웹) -> 앱(네이티브) 단방향 메시지 계약.
 *
 * 웹에서 오는 값은 전부 신뢰할 수 없다. 반드시 parseWebMessage 를 거쳐야 한다.
 * (@/core/youtube/messageParser)
 */
export type WebToNativeMessage =
  | {type: 'READY'}
  | {type: 'TRACK'; payload: TrackState}
  | {type: 'PROFILE'; payload: UserProfile}
  | {type: 'ACCOUNTS'; payload: AccountOption[]}
  | {type: 'SESSION'; payload: SessionVerdict}
  | {type: 'LIBRARY'; payload: Playlist[]}
  | {type: 'PLAYLIST_TRACKS'; payload: PlaylistTracksPayload}
  | {type: 'ADBLOCK'; payload: {blocked: number}}
  | {type: 'DIAG'; payload: Diagnostics}
  | {type: 'LOG'; payload: string};

/** 보관함이 비었을 때 원인을 화면에서 바로 알아보기 위한 진단 정보. */
export interface Diagnostics {
  /** host + pathname. music.youtube.com 이 아니면 대부분의 로직이 꺼진다. */
  path: string;
  loggedIn: boolean;
  /** 가로챈 browse 응답 수 */
  browseSeen: number;
  /** 페이지에 박힌 ytInitialData 를 읽었는지 */
  initialDataSeen: boolean;
  /** 마지막 파싱에서 찾은 재생목록 수 */
  lastFound: number;
  /** SPA 라우팅이 실패해 폴백했는지 */
  navFallback: boolean;
  /** InnerTube 인증 헤더를 확보했는지 */
  authCaptured: boolean;
  /** 직접 호출 결과: '' | 'no-auth' | 'pending' | 'ok' | 'empty' | 'fail:...' */
  directStatus: string;
  /** /musicpremium 업셀 페이지 탈출 시도 횟수 */
  premiumEscapes: number;
}
