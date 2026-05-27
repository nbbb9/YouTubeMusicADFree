// --- 상태 (Web -> Native) ---
export interface TrackState {
  title: string;
  artist: string;
  isPlaying: boolean;
}

export interface UserProfile {
  name: string;
  avatarUrl: string;
}

export interface Playlist {
  id: string;
  title: string;
  thumbnailUrl: string;
}

export type WebToNativeMessage =
  | {type: 'TRACK_UPDATE'; payload: TrackState}
  | {type: 'PROFILE_UPDATE'; payload: UserProfile}
  | {type: 'LIBRARY_UPDATE'; payload: Playlist[]}
  | {type: 'ERROR'; payload: string};

// --- 제어 명령 (Native -> Web) ---
export type NativeToWebCommand =
  | {type: 'PLAY_PAUSE'}
  | {type: 'NEXT'}
  | {type: 'PREV'}
  | {type: 'PLAY_PLAYLIST'; payload: {playlistId: string}};
