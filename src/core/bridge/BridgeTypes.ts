// 웹뷰에서 네이티브로 보내는 음악 정보 상태
export interface TrackState {
  title: string;
  artist: string;
  isPlaying: boolean;
}

// 메시지 타입 정의
export type WebToNativeMessage =
  | {type: 'TRACK_UPDATE'; payload: TrackState}
  | {type: 'ERROR'; payload: string};
