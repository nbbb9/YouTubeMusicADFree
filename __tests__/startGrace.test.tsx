import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text} from 'react-native';

import {useStartGrace} from '@/core/youtube/useStartGrace';
import type {StartGrace} from '@/core/youtube/useStartGrace';

let grace!: StartGrace;

const Probe = ({ms}: {ms: number}) => {
  grace = useStartGrace(ms);
  return <Text>{grace.isStarting ? '준비중' : '조용함'}</Text>;
};

const shown = (tree: ReactTestRenderer.ReactTestRenderer) =>
  tree.root.findByType(Text).props.children as string;

const mount = async (ms = 3_000) => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(<Probe ms={ms} />);
  });
  return tree;
};

const act = async (fn: () => void) => {
  await ReactTestRenderer.act(async () => {
    fn();
  });
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('재생 준비 표시', () => {
  it('처음에는 조용하다', async () => {
    expect(shown(await mount())).toBe('조용함');
  });

  it('재생을 누르면 준비 표시가 뜬다', async () => {
    const tree = await mount();
    await act(() => grace.begin());
    expect(shown(tree)).toBe('준비중');
  });

  it('소리가 나면 걷는다', async () => {
    const tree = await mount();
    await act(() => grace.begin());
    await act(() => grace.end());
    expect(shown(tree)).toBe('조용함');
  });

  /* 웹뷰가 끝내 침묵해도 표시가 영원히 남으면 안 된다. */
  it('시한이 지나면 스스로 걷힌다', async () => {
    const tree = await mount(3_000);
    await act(() => grace.begin());

    await act(() => jest.advanceTimersByTime(3_000));

    expect(shown(tree)).toBe('조용함');
  });

  /* 다시 누르면 시한도 처음부터다. 이전 타이머가 남아 먼저 걷어 가면 안 된다. */
  it('다시 누르면 시한이 새로 시작된다', async () => {
    const tree = await mount(3_000);
    await act(() => grace.begin());
    await act(() => jest.advanceTimersByTime(2_000));
    await act(() => grace.begin());

    await act(() => jest.advanceTimersByTime(2_000));

    expect(shown(tree)).toBe('준비중');
  });
});
