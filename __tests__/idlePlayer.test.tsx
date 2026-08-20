import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text} from 'react-native';

import {EMPTY_TRACK} from '@/config';
import {PlayerScreen} from '@/features/player/screens/PlayerScreen';
import {ko} from '@/i18n';
import type {TrackState} from '@/types';

import {renderWithTheme} from './support/renderWithTheme';

const noop = () => {};

const track = (over: Partial<TrackState>): TrackState => ({...EMPTY_TRACK, ...over});

const texts = (tree: ReactTestRenderer.ReactTestRenderer): string[] =>
  tree.root.findAllByType(Text).flatMap(node => {
    const children = node.props.children;
    return (Array.isArray(children) ? children : [children]).filter(
      (child): child is string => typeof child === 'string',
    );
  });

const render = (over: Partial<TrackState>, onOpenLibrary = noop) =>
  renderWithTheme(
    <PlayerScreen
      track={track(over)}
      onToggle={noop}
      onNext={noop}
      onPrev={noop}
      onSeek={noop}
      onSwipeUp={noop}
      onOpenLibrary={onOpenLibrary}
    />,
  );

describe('재생 대기 화면', () => {
  it('튼 적이 없으면 다음에 할 일을 알려 준다', async () => {
    const tree = await render({});
    const shown = texts(tree);

    expect(shown).toContain(ko['player.nothingTitle']);
    expect(shown).toContain(ko['player.nothingHint']);
  });

  /* 막다른 화면이 되면 안 된다. 여기서 곧바로 보관함으로 갈 수 있어야 한다. */
  it('보관함 열기를 누르면 그대로 넘긴다', async () => {
    const opened = jest.fn();
    const tree = await render({}, opened);

    const button = tree.root.findAll(
      node => node.props.accessibilityLabel === ko['player.openLibrary'] && !!node.props.onPress,
    )[0];
    await ReactTestRenderer.act(() => button.props.onPress());

    expect(opened).toHaveBeenCalled();
  });

  /* 한 곡이라도 걸리면 진짜 재생 화면이 나와야 한다. */
  it('곡이 걸리면 재생 화면으로 바뀐다', async () => {
    const tree = await render({videoId: 'abc123XYZ01', title: '곡 제목', artist: '아티스트'});
    const shown = texts(tree);

    expect(shown).toContain('곡 제목');
    expect(shown).not.toContain(ko['player.nothingTitle']);
  });
});
