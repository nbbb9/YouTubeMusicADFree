// 웹뷰 -> 네이티브 (상태 전달)
export interface TrackState {
  title: string;
  artist: string;
  isPlaying: boolean;
}

export type WebToNativeMessage =
  | {type: 'TRACK_UPDATE'; payload: TrackState}
  | {type: 'ERROR'; payload: string};

// 네이티브 -> 웹뷰 (제어 명령) - 새로 추가됨!
export type NativeToWebCommand = {type: 'PLAY_PAUSE'} | {type: 'NEXT'} | {type: 'PREV'};
