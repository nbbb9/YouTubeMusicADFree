import {useCallback, useMemo, useState} from 'react';

import type {Playlist} from '@/types';

import {readHiddenPlaylistIds, saveHiddenPlaylistIds} from './hiddenPlaylistRepository';

export interface HiddenPlaylists {
  /** 감춘 재생목록 ID. 편집 화면이 체크 상태를 그리는 데 쓴다. */
  hiddenIds: readonly string[];
  /** 화면에 보여 줄 목록만 남긴다. 원본 목록은 그대로 둔다. */
  visible(playlists: readonly Playlist[]): Playlist[];
  /** 편집 화면에서 확인을 눌렀을 때. 저장까지 함께 한다. */
  replace(ids: readonly string[]): void;
}

/**
 * "무엇을 감출 것인가" 를 들고 있는 곳.
 *
 * 저장은 repository 에 맡기고, 화면은 결과만 받는다. 재생목록 원본은 어디서도
 * 지우지 않는다 —— 감추는 것은 보기 방식이지 목록 자체가 아니다. 그래서
 * 편집 화면은 감춘 것까지 포함한 전체를 그대로 볼 수 있다.
 */
export function useHiddenPlaylists(): HiddenPlaylists {
  /* 네이티브 상수라 동기적으로 읽힌다. 첫 렌더부터 올바른 목록이 그려진다. */
  const [hiddenIds, setHiddenIds] = useState<readonly string[]>(readHiddenPlaylistIds);

  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);

  const visible = useCallback(
    (playlists: readonly Playlist[]) => playlists.filter(item => !hiddenSet.has(item.id)),
    [hiddenSet],
  );

  const replace = useCallback((ids: readonly string[]) => {
    const next = [...ids];
    setHiddenIds(next);
    saveHiddenPlaylistIds(next);
  }, []);

  return {hiddenIds, visible, replace};
}
