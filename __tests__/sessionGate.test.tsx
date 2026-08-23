import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text} from 'react-native';

import type {SessionStore} from '@/core/youtube';
import {useSessionGate} from '@/features/auth/useSessionGate';
import type {SessionStatus, SessionVerdict} from '@/types';

/** 훅의 결과를 글자로 뱉는 최소 화면. */
const Probe = ({
  verdict,
  store,
  timeoutMs,
}: {
  verdict: SessionVerdict | null;
  store: SessionStore;
  timeoutMs: number;
}) => <Text>{useSessionGate(verdict, store, timeoutMs)}</Text>;

const storeWith = (names: string[] | null, available = true): SessionStore => ({
  isAvailable: () => available,
  readSessionCookieNames: () => (names ? Promise.resolve(names) : Promise.reject(new Error('실패'))),
  clearSession: () => Promise.resolve(),
});

const statusOf = (tree: ReactTestRenderer.ReactTestRenderer): SessionStatus =>
  tree.root.findByType(Text).props.children as SessionStatus;

const render = async (
  verdict: SessionVerdict | null,
  store: SessionStore,
  timeoutMs = 10_000,
) => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(
      <Probe verdict={verdict} store={store} timeoutMs={timeoutMs} />,
    );
  });
  return tree;
};

/** 붙어 있는 프라미스들이 소진될 때까지 흘린다. */
const settle = async () => {
  await ReactTestRenderer.act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('세션 관문', () => {
  it('쿠키가 있고 답을 기다리는 동안은 확인 중이다', async () => {
    const tree = await render(null, storeWith(['https://www.youtube.com SID']));
    await settle();
    expect(statusOf(tree)).toBe('checking');
  });

  it('쿠키가 하나도 없으면 곧바로 로그아웃으로 간다', async () => {
    const tree = await render(null, storeWith([]));
    await settle();
    expect(statusOf(tree)).toBe('signedOut');
  });

  it('웹뷰가 답하면 그 답을 따른다', async () => {
    const tree = await render('signedIn', storeWith([]));
    await settle();
    expect(statusOf(tree)).toBe('signedIn');
  });

  /* 저장소를 못 읽는 환경에서 빈 목록으로 오인하면 안 된다. */
  it('저장소를 쓸 수 없으면 쿠키를 근거로 삼지 않는다', async () => {
    const tree = await render(null, storeWith([], false));
    await settle();
    expect(statusOf(tree)).toBe('checking');
  });

  it('쿠키 조회가 실패해도 로그아웃으로 단정하지 않는다', async () => {
    const tree = await render(null, storeWith(null));
    await settle();
    expect(statusOf(tree)).toBe('checking');
  });

  it('끝내 답이 없으면 쿠키 유무로 정한다', async () => {
    const tree = await render(null, storeWith(['https://www.youtube.com SID']), 1_000);
    await settle();
    expect(statusOf(tree)).toBe('checking');

    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(1_000);
    });

    expect(statusOf(tree)).toBe('signedIn');
  });
});
