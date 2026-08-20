import {NativeModules} from 'react-native';

import {
  readHiddenPlaylistIds,
  saveHiddenPlaylistIds,
} from '@/features/library/hiddenPlaylistRepository';

/** 네이티브 설정 모듈을 흉내낸다. getConstants 로 내려오는 값은 문자열 하나뿐이다. */
const prefs = {
  hiddenPlaylists: undefined as string | undefined,
  setHiddenPlaylists(json: string) {
    prefs.hiddenPlaylists = json;
  },
};

beforeEach(() => {
  prefs.hiddenPlaylists = undefined;
  (NativeModules as Record<string, unknown>).AppPreferences = prefs;
});

describe('hiddenPlaylistRepository', () => {
  it('저장한 ID 를 그대로 읽어 온다', () => {
    saveHiddenPlaylistIds(['PLa', 'PLb']);
    expect(readHiddenPlaylistIds()).toEqual(['PLa', 'PLb']);
  });

  it('저장된 적이 없으면 빈 목록', () => {
    expect(readHiddenPlaylistIds()).toEqual([]);
  });

  it('값이 망가져 있어도 빈 목록으로 넘어간다', () => {
    prefs.hiddenPlaylists = '{망가진 JSON';
    expect(readHiddenPlaylistIds()).toEqual([]);
  });

  it('배열이 아닌 값이 들어 있어도 빈 목록', () => {
    prefs.hiddenPlaylists = '{"a":1}';
    expect(readHiddenPlaylistIds()).toEqual([]);
  });

  it('문자열이 아닌 원소는 걸러 낸다', () => {
    prefs.hiddenPlaylists = '["PLa", 3, null, "PLb"]';
    expect(readHiddenPlaylistIds()).toEqual(['PLa', 'PLb']);
  });
});
