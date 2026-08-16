import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text} from 'react-native';

import {MiniPlayer} from '@/features/player/components/MiniPlayer';
import {EMPTY_TRACK} from '@/config';
import type {TrackState} from '@/types';

const track = (over: Partial<TrackState>): TrackState => ({...EMPTY_TRACK, ...over});

/** 트리 전체에서 화면에 보이는 글자를 모아 온다. */
const textsOf = (tree: ReactTestRenderer.ReactTestRenderer): string[] =>
  tree.root.findAllByType(Text).flatMap(node => {
    const children = node.props.children;
    return (Array.isArray(children) ? children : [children]).filter(
      (child): child is string => typeof child === 'string',
    );
  });

const render = async (props: Parameters<typeof MiniPlayer>[0]) => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(<MiniPlayer {...props} />);
  });
  return tree;
};

const noop = () => {};

describe('MiniPlayer', () => {
  it('지금 곡의 제목과 아티스트를 보여 준다', async () => {
    const tree = await render({
      track: track({videoId: 'abc123XYZ01', title: '곡 제목', artist: '아티스트'}),
      onExpand: noop,
      onToggle: noop,
      onNext: noop,
      onPrev: noop,
    });

    const texts = textsOf(tree);
    expect(texts).toContain('곡 제목');
    expect(texts).toContain('아티스트');
  });

  it('준비 중이면 아티스트 자리에 진행 상황을 쓴다', async () => {
    const tree = await render({
      track: track({videoId: 'abc123XYZ01', title: '곡 제목', artist: '아티스트', isLoading: true}),
      onExpand: noop,
      onToggle: noop,
      onNext: noop,
      onPrev: noop,
    });

    const texts = textsOf(tree);
    expect(texts).toContain('재생 준비 중…');
    expect(texts).not.toContain('아티스트');
  });

  it('재생 중이면 정지 표시를, 멈춰 있으면 재생 표시를 낸다', async () => {
    const playing = await render({
      track: track({videoId: 'abc123XYZ01', isPlaying: true}),
      onExpand: noop,
      onToggle: noop,
      onNext: noop,
      onPrev: noop,
    });
    expect(textsOf(playing)).toContain('❚❚');

    const paused = await render({
      track: track({videoId: 'abc123XYZ01', isPlaying: false}),
      onExpand: noop,
      onToggle: noop,
      onNext: noop,
      onPrev: noop,
    });
    expect(textsOf(paused)).toContain('▶');
  });

  it('컨트롤을 누르면 그 동작을 그대로 넘긴다', async () => {
    const calls: string[] = [];
    const tree = await render({
      track: track({videoId: 'abc123XYZ01', title: '곡'}),
      onExpand: () => calls.push('expand'),
      onToggle: () => calls.push('toggle'),
      onNext: () => calls.push('next'),
      onPrev: () => calls.push('prev'),
    });

    for (const label of ['이전 곡', '재생', '다음 곡', '플레이어 열기']) {
      const node = tree.root.findAll(
        item => item.props.accessibilityLabel === label && !!item.props.onPress,
      )[0];
      await ReactTestRenderer.act(() => node.props.onPress());
    }

    expect(calls).toEqual(['prev', 'toggle', 'next', 'expand']);
  });
});
