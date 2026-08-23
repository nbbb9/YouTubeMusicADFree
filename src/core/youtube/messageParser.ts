import type {
  AccountOption,
  Playlist,
  PlaylistTrack,
  SessionVerdict,
  WebToNativeMessage,
} from '@/types';
import {asBoolean, asNumber, asString, isRecord} from '@/utils';

/**
 * 웹뷰가 보낸 원시 문자열을 타입 안전한 메시지로 바꾼다.
 *
 * 웹에서 오는 값은 신뢰할 수 없으므로 모든 필드를 개별 검증한다.
 * 형식이 어긋나면 null 을 돌려주고 호출부가 조용히 무시한다.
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

  const {payload} = parsed;

  switch (parsed.type) {
    case 'READY':
      return {type: 'READY'};

    case 'TRACK':
      return isRecord(payload)
        ? {
            type: 'TRACK',
            payload: {
              videoId: asString(payload.videoId),
              title: asString(payload.title),
              artist: asString(payload.artist),
              coverUrl: asString(payload.coverUrl),
              isPlaying: asBoolean(payload.isPlaying),
              position: asNumber(payload.position),
              duration: asNumber(payload.duration),
              isLoading: asBoolean(payload.isLoading),
            },
          }
        : null;

    case 'PROFILE':
      return isRecord(payload)
        ? {
            type: 'PROFILE',
            payload: {
              isLoggedIn: asBoolean(payload.isLoggedIn),
              name: asString(payload.name),
              avatarUrl: asString(payload.avatarUrl),
            },
          }
        : null;

    case 'SESSION': {
      /* 아는 두 값만 받는다. 모르는 값이 오면 판정이 없었던 것으로 친다. */
      const status = isRecord(payload) ? asString(payload.status) : '';
      return status === 'signedIn' || status === 'signedOut'
        ? {type: 'SESSION', payload: status as SessionVerdict}
        : null;
    }

    case 'ACCOUNTS':
      return Array.isArray(payload) ? {type: 'ACCOUNTS', payload: toAccounts(payload)} : null;

    case 'LIBRARY':
      return Array.isArray(payload) ? {type: 'LIBRARY', payload: toPlaylists(payload)} : null;

    case 'PLAYLIST_TRACKS':
      return isRecord(payload)
        ? {
            type: 'PLAYLIST_TRACKS',
            payload: {
              playlistId: asString(payload.playlistId),
              tracks: Array.isArray(payload.tracks) ? toTracks(payload.tracks) : [],
              error: asString(payload.error),
            },
          }
        : null;

    case 'ADBLOCK':
      return isRecord(payload)
        ? {type: 'ADBLOCK', payload: {blocked: asNumber(payload.blocked)}}
        : null;

    case 'DIAG':
      return isRecord(payload)
        ? {
            type: 'DIAG',
            payload: {
              path: asString(payload.path),
              loggedIn: asBoolean(payload.loggedIn),
              browseSeen: asNumber(payload.browseSeen),
              initialDataSeen: asBoolean(payload.initialDataSeen),
              lastFound: asNumber(payload.lastFound),
              navFallback: asBoolean(payload.navFallback),
              authCaptured: asBoolean(payload.authCaptured),
              directStatus: asString(payload.directStatus),
              premiumEscapes: asNumber(payload.premiumEscapes),
            },
          }
        : null;

    case 'LOG':
      return {type: 'LOG', payload: asString(payload)};

    default:
      return null;
  }
}

/** videoId 와 title 이 모두 있는 곡만 남긴다. */
function toTracks(items: unknown[]): PlaylistTrack[] {
  return items.filter(isRecord).reduce<PlaylistTrack[]>((acc, item) => {
    const videoId = asString(item.videoId);
    const title = asString(item.title);
    if (videoId && title) {
      acc.push({
        videoId,
        title,
        artist: asString(item.artist),
        duration: asString(item.duration),
        thumbnailUrl: asString(item.thumbnailUrl),
      });
    }
    return acc;
  }, []);
}

/** id 와 title 이 모두 있는 항목만 남긴다. */
function toPlaylists(items: unknown[]): Playlist[] {
  return items.filter(isRecord).reduce<Playlist[]>((acc, item) => {
    const id = asString(item.id);
    const title = asString(item.title);
    if (id && title) {
      acc.push({
        id,
        title,
        subtitle: asString(item.subtitle),
        thumbnailUrl: asString(item.thumbnailUrl),
      });
    }
    return acc;
  }, []);
}

/**
 * 계정 목록.
 *
 * signinUrl 이 없는 항목은 버린다 —— 눌러도 전환할 방법이 없는 줄을 보여 주면
 * 고장으로 읽힌다. 이름 없는 항목도 마찬가지다.
 */
function toAccounts(items: unknown[]): AccountOption[] {
  return items.filter(isRecord).reduce<AccountOption[]>((acc, item) => {
    const name = asString(item.name);
    const signinUrl = asString(item.signinUrl);
    if (name && signinUrl) {
      acc.push({
        name,
        signinUrl,
        photoUrl: asString(item.photoUrl),
        isSelected: asBoolean(item.isSelected),
      });
    }
    return acc;
  }, []);
}
