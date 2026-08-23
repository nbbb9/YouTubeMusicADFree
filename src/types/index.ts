/**
 * 타입 배럴.
 *
 * 앱 코드는 `import type {TrackState} from '@/types'` 한 줄이면 된다.
 * 하위 파일을 직접 import 해도 되지만, 여기를 거치면 폴더 구조 변경에 강해진다.
 */
export type {
  AccountOption,
  Playlist,
  PlaylistTrack,
  SessionStatus,
  SessionVerdict,
  TrackState,
  UserProfile,
} from './models';
export type {Diagnostics, PlaylistTracksPayload, WebToNativeMessage} from './bridge';
export type {AppTab, YoutubeController} from './player';
