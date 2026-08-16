import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Switch} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import {PlaylistVisibilitySheet} from '@/features/library/components/PlaylistVisibilitySheet';
import type {Playlist} from '@/types';

const playlist = (id: string, title: string): Playlist => ({
  id,
  title,
  subtitle: '',
  thumbnailUrl: '',
});

const PLAYLISTS = [playlist('PLa', '첫 목록'), playlist('PLb', '둘째 목록')];

/* 시트는 하단 안전 영역을 읽는다. 실제 앱과 같은 조건으로 감싸 준다. */
const FRAME = {x: 0, y: 0, width: 400, height: 800};
const INSETS = {top: 24, left: 0, right: 0, bottom: 16};

const render = async (props: Parameters<typeof PlaylistVisibilitySheet>[0]) => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={{frame: FRAME, insets: INSETS}}>
        <PlaylistVisibilitySheet {...props} />
      </SafeAreaProvider>,
    );
  });
  return tree;
};

/** 행 전체가 누름을 받는다. 라벨로 찾는다. */
const rowFor = (tree: ReactTestRenderer.ReactTestRenderer, title: string) =>
  tree.root.findAll(
    node => node.props.accessibilityLabel === `${title} 보관함에 표시` && !!node.props.onPress,
  )[0];

const press = async (node: ReactTestRenderer.ReactTestInstance) => {
  await ReactTestRenderer.act(() => node.props.onPress());
};

const switchValues = (tree: ReactTestRenderer.ReactTestRenderer) =>
  tree.root.findAllByType(Switch).map(node => node.props.value);

const noop = () => {};

describe('PlaylistVisibilitySheet', () => {
  it('켜짐이 곧 보임이다 — 감춘 목록만 꺼져 있다', async () => {
    const tree = await render({
      visible: true,
      playlists: PLAYLISTS,
      hiddenIds: ['PLb'],
      onClose: noop,
      onConfirm: noop,
    });

    /* 첫 목록은 보이므로 켜짐, 둘째는 감췄으므로 꺼짐. */
    expect(switchValues(tree)).toEqual([true, false]);
  });

  it('편집 중이 아니면 토글이 잠겨 있다', async () => {
    const tree = await render({
      visible: true,
      playlists: PLAYLISTS,
      hiddenIds: [],
      onClose: noop,
      onConfirm: noop,
    });

    expect(tree.root.findAllByType(Switch).every(node => node.props.disabled)).toBe(true);
  });

  it('편집 후 확인을 누르면 꺼 둔 목록의 ID 를 넘긴다', async () => {
    const confirmed: string[][] = [];
    const tree = await render({
      visible: true,
      playlists: PLAYLISTS,
      hiddenIds: [],
      onClose: noop,
      onConfirm: ids => confirmed.push([...ids]),
    });

    const editButton = tree.root.findAll(
      node => node.props.accessibilityLabel === '편집' && !!node.props.onPress,
    )[0];
    await press(editButton);

    await press(rowFor(tree, '첫 목록'));
    expect(switchValues(tree)).toEqual([false, true]);

    const confirmButton = tree.root.findAll(
      node => node.props.accessibilityLabel === '확인' && !!node.props.onPress,
    )[0];
    await press(confirmButton);

    expect(confirmed).toEqual([['PLa']]);
  });

  it('확인하기 전에는 아무것도 넘기지 않는다', async () => {
    const confirmed: string[][] = [];
    const tree = await render({
      visible: true,
      playlists: PLAYLISTS,
      hiddenIds: [],
      onClose: noop,
      onConfirm: ids => confirmed.push([...ids]),
    });

    const editButton = tree.root.findAll(
      node => node.props.accessibilityLabel === '편집' && !!node.props.onPress,
    )[0];
    await press(editButton);
    await press(rowFor(tree, '첫 목록'));

    expect(confirmed).toEqual([]);
  });
});
