/**
 * WebView(웹) <-> 앱(네이티브) 사이의 유일한 통신 계약.
 * 웹에서 오는 값은 전부 신뢰할 수 없으므로 parseWebMessage 로만 해석한다.
 */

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

export interface UserProfile {
  isLoggedIn: boolean;
  name: string;
  avatarUrl: string;
}

export interface Playlist {
  id: string;
  title: string;
  subtitle: string;
  thumbnailUrl: string;
}

/** 보관함이 비었을 때 원인을 화면에서 바로 알아보기 위한 진단 정보. */
export interface Diagnostics {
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

export type WebToNativeMessage =
  | {type: 'READY'}
  | {type: 'TRACK'; payload: TrackState}
  | {type: 'PROFILE'; payload: UserProfile}
  | {type: 'LIBRARY'; payload: Playlist[]}
  | {type: 'ADBLOCK'; payload: {blocked: number}}
  | {type: 'DIAG'; payload: Diagnostics}
  | {type: 'LOG'; payload: string};

export const EMPTY_TRACK: TrackState = {
  videoId: '',
  title: '재생 대기 중',
  artist: '',
  coverUrl: '',
  isPlaying: false,
  position: 0,
  duration: 0,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const num = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

/**
 * 웹뷰가 보낸 원시 문자열을 타입 안전한 메시지로 변환한다.
 * 형식이 어긋나면 null 을 돌려주고 조용히 무시한다.
 */
export function parseWebMessage(raw: string): WebToNativeMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || typeof parsed.type !== 'string') {
    return null;
  }

  const payload = parsed.payload;

  switch (parsed.type) {
    case 'READY':
      return {type: 'READY'};

    case 'TRACK': {
      if (!isRecord(payload)) {
        return null;
      }
      return {
        type: 'TRACK',
        payload: {
          videoId: str(payload.videoId),
          title: str(payload.title) || EMPTY_TRACK.title,
          artist: str(payload.artist),
          coverUrl: str(payload.coverUrl),
          isPlaying: payload.isPlaying === true,
          position: num(payload.position),
          duration: num(payload.duration),
        },
      };
    }

    case 'PROFILE': {
      if (!isRecord(payload)) {
        return null;
      }
      return {
        type: 'PROFILE',
        payload: {
          isLoggedIn: payload.isLoggedIn === true,
          name: str(payload.name),
          avatarUrl: str(payload.avatarUrl),
        },
      };
    }

    case 'LIBRARY': {
      if (!Array.isArray(payload)) {
        return null;
      }
      const playlists = payload.filter(isRecord).reduce<Playlist[]>((acc, item) => {
        const id = str(item.id);
        const title = str(item.title);
        if (id && title) {
          acc.push({id, title, subtitle: str(item.subtitle), thumbnailUrl: str(item.thumbnailUrl)});
        }
        return acc;
      }, []);
      return {type: 'LIBRARY', payload: playlists};
    }

    case 'ADBLOCK': {
      if (!isRecord(payload)) {
        return null;
      }
      return {type: 'ADBLOCK', payload: {blocked: num(payload.blocked)}};
    }

    case 'DIAG': {
      if (!isRecord(payload)) {
        return null;
      }
      return {
        type: 'DIAG',
        payload: {
          path: str(payload.path),
          loggedIn: payload.loggedIn === true,
          browseSeen: num(payload.browseSeen),
          initialDataSeen: payload.initialDataSeen === true,
          lastFound: num(payload.lastFound),
          navFallback: payload.navFallback === true,
          authCaptured: payload.authCaptured === true,
          directStatus: str(payload.directStatus),
          premiumEscapes: num(payload.premiumEscapes),
        },
      };
    }

    case 'LOG':
      return {type: 'LOG', payload: str(payload)};

    default:
      return null;
  }
}
