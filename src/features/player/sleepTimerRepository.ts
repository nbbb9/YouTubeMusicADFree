import {NativeModules} from 'react-native';

/** 잠자기 모드 설정. 사용자가 고른 값 그대로다. */
export interface SleepTimerSettings {
  /** 재생할 재생목록. 아직 안 골랐으면 빈 문자열. */
  playlistId: string;
  /** 몇 분 뒤에 멈출지. */
  durationMinutes: number;
  /** 끝나기 전에 소리를 서서히 줄일지. */
  fadeOut: boolean;
}

export const DEFAULT_SLEEP_TIMER: SleepTimerSettings = {
  playlistId: '',
  durationMinutes: 30,
  fadeOut: true,
};

/**
 * 잠자기 모드 설정을 이 기기에 저장한다.
 *
 * 저장하고 읽는 일만 안다. 타이머가 어떻게 도는지, 화면이 어떻게 생겼는지는 모른다.
 * 저장 방식이 네이티브 설정인 이유는 hiddenPlaylistRepository.ts 와 같다.
 */
interface AppPreferencesModule {
  /** JSON 객체 문자열. getConstants 로 내려온 값이라 동기적으로 읽힌다. */
  sleepTimer?: string;
  setSleepTimer(json: string): void;
}

const prefs = (): AppPreferencesModule | undefined =>
  NativeModules.AppPreferences as AppPreferencesModule | undefined;

/** 저장된 값이 망가져 있어도 앱이 멈추지 않도록 필드마다 확인한다. */
function parse(raw: string | undefined): SleepTimerSettings {
  if (!raw) {
    return DEFAULT_SLEEP_TIMER;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return DEFAULT_SLEEP_TIMER;
    }

    const record = parsed as Record<string, unknown>;
    const minutes = record.durationMinutes;

    return {
      playlistId: typeof record.playlistId === 'string' ? record.playlistId : '',
      durationMinutes:
        typeof minutes === 'number' && Number.isFinite(minutes) && minutes > 0
          ? Math.floor(minutes)
          : DEFAULT_SLEEP_TIMER.durationMinutes,
      fadeOut: typeof record.fadeOut === 'boolean' ? record.fadeOut : DEFAULT_SLEEP_TIMER.fadeOut,
    };
  } catch {
    return DEFAULT_SLEEP_TIMER;
  }
}

export function readSleepTimerSettings(): SleepTimerSettings {
  return parse(prefs()?.sleepTimer);
}

export function saveSleepTimerSettings(settings: SleepTimerSettings): void {
  prefs()?.setSleepTimer(JSON.stringify(settings));
}
