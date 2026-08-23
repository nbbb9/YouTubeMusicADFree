import {NativeModules} from 'react-native';

/**
 * "보관함에서 감출 재생목록" 을 이 기기에 저장한다.
 *
 * 저장하고 읽는 일만 안다. 무엇을 감출지, 언제 감출지는 모른다.
 *
 * 유튜브 쪽에는 아무것도 보내지 않는다 —— 이 설정은 이 기기의 보기 방식일 뿐,
 * 계정의 데이터가 아니다.
 *
 * AsyncStorage 대신 네이티브 설정을 쓰는 이유는 appearanceStorage.ts 와 같다.
 * getConstants 로 내려오므로 첫 렌더 전에 동기적으로 읽을 수 있어, 목록이
 * 한 번 다 보였다가 뒤늦게 걷히는 깜빡임이 없다.
 */
interface AppPreferencesModule {
  /** JSON 배열 문자열. getConstants 로 내려온 값이라 동기적으로 읽힌다. */
  hiddenPlaylists?: string;
  setHiddenPlaylists(json: string): void;
}

/*
 * 부를 때마다 찾는다. 모듈을 로드 시점에 한 번 잡아 두면, 네이티브 모듈이
 * 나중에 등록되는 경우 영영 놓친다.
 */
const prefs = (): AppPreferencesModule | undefined =>
  NativeModules.AppPreferences as AppPreferencesModule | undefined;

/** 저장된 값이 망가져 있어도 앱이 멈추지 않도록, 문자열 배열만 받아들인다. */
function parse(raw: string | undefined): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function readHiddenPlaylistIds(): string[] {
  return parse(prefs()?.hiddenPlaylists);
}

export function saveHiddenPlaylistIds(ids: readonly string[]): void {
  prefs()?.setHiddenPlaylists(JSON.stringify([...ids]));
}
