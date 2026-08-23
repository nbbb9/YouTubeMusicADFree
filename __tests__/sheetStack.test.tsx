import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text} from 'react-native';

import {useSheetStack} from '@/app/navigation/useSheetStack';
import type {SheetStack} from '@/app/navigation/useSheetStack';

/** 훅을 화면 밖에서 붙잡아 두고 직접 부른다. */
let stack!: SheetStack;

const Probe = () => {
  stack = useSheetStack();
  const open = (['account', 'queue', 'visibility', 'sleep'] as const).filter(
    name => stack[name].isOpen,
  );
  return <Text>{open.join(',')}</Text>;
};

const openNames = (tree: ReactTestRenderer.ReactTestRenderer) =>
  (tree.root.findByType(Text).props.children as string).split(',').filter(Boolean);

const mount = async () => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(<Probe />);
  });
  return tree;
};

const act = async (fn: () => void) => {
  await ReactTestRenderer.act(async () => {
    fn();
  });
};

describe('시트 스택', () => {
  it('처음에는 아무것도 열려 있지 않다', async () => {
    const tree = await mount();
    expect(openNames(tree)).toEqual([]);
  });

  it('열고 닫는다', async () => {
    const tree = await mount();

    await act(() => stack.sleep.open());
    expect(openNames(tree)).toEqual(['sleep']);

    await act(() => stack.sleep.close());
    expect(openNames(tree)).toEqual([]);
  });

  /*
   * 두 번 눌러 두 번 쌓이면 뒤로가기를 두 번 눌러야 닫힌다 —— 사용자에게는
   * 첫 번째 뒤로가기가 먹지 않은 것으로 보인다.
   */
  it('같은 시트를 두 번 열어도 뒤로가기 한 번에 닫힌다', async () => {
    const tree = await mount();

    await act(() => stack.queue.open());
    await act(() => stack.queue.open());
    await act(() => stack.closeTopmost());

    expect(openNames(tree)).toEqual([]);
  });

  /* 뒤로가기가 시트를 지나쳐 앱을 꺼 버리면 안 된다. */
  it('닫을 것이 있으면 뒤로가기를 처리했다고 알린다', async () => {
    const tree = await mount();
    await act(() => stack.account.open());

    let handled = false;
    await act(() => {
      handled = stack.closeTopmost();
    });

    expect(handled).toBe(true);
    expect(openNames(tree)).toEqual([]);
  });

  it('닫을 것이 없으면 처리하지 않았다고 알린다', async () => {
    await mount();

    let handled = true;
    await act(() => {
      handled = stack.closeTopmost();
    });

    expect(handled).toBe(false);
  });

  /* 나중에 연 것이 위에 있다. 그것부터 닫혀야 눈에 보이는 순서와 맞는다. */
  it('가장 나중에 연 것부터 닫는다', async () => {
    const tree = await mount();

    await act(() => stack.account.open());
    await act(() => stack.sleep.open());
    expect(openNames(tree)).toEqual(['account', 'sleep']);

    await act(() => stack.closeTopmost());
    expect(openNames(tree)).toEqual(['account']);

    await act(() => stack.closeTopmost());
    expect(openNames(tree)).toEqual([]);
  });
});
