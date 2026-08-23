import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

import {EMPTY_PROFILE} from '@/config';
import {AccountSheet} from '@/features/auth/components/AccountSheet';
import {ko} from '@/i18n';
import type {AccountOption, UserProfile} from '@/types';

import {renderWithTheme} from './support/renderWithTheme';

const noop = () => {};

const profile = (over: Partial<UserProfile>): UserProfile => ({...EMPTY_PROFILE, ...over});

const account = (name: string, isSelected: boolean): AccountOption => ({
  name,
  photoUrl: '',
  isSelected,
  signinUrl: `/signin?authuser=${name}`,
});

interface Handlers {
  onClose?(): void;
  onSwitchAccount?(): void;
  onSignOut?(): void;
  onSelectAccount?(account: AccountOption): void;
}

const render = (
  over: Partial<UserProfile>,
  handlers: Handlers = {},
  accounts: AccountOption[] = [],
) =>
  renderWithTheme(
    <AccountSheet
      visible
      profile={profile(over)}
      adsBlocked={3}
      accounts={accounts}
      onClose={handlers.onClose ?? noop}
      onSwitchAccount={handlers.onSwitchAccount ?? noop}
      onSelectAccount={handlers.onSelectAccount ?? noop}
      onSignOut={handlers.onSignOut ?? noop}
    />,
  );

const buttonFor = (tree: ReactTestRenderer.ReactTestRenderer, label: string) =>
  tree.root.findAll(node => node.props.accessibilityLabel === label && !!node.props.onPress)[0];

describe('계정 시트 — 계정 목록', () => {
  const two = [account('yt brave', true), account('다른 계정', false)];

  /* 하나뿐이면 위 헤더와 같은 말을 반복할 뿐이다. */
  it('계정이 하나면 목록을 보여 주지 않는다', async () => {
    const tree = await render({isLoggedIn: true, name: 'yt brave'}, {}, [
      account('yt brave', true),
    ]);
    expect(buttonFor(tree, ko['account.switchTo'].replace('{name}', 'yt brave'))).toBeUndefined();
    expect(buttonFor(tree, ko['account.switch'])).toBeDefined();
  });

  it('둘 이상이면 목록을 보여 주고 버튼은 계정 추가가 된다', async () => {
    const tree = await render({isLoggedIn: true, name: 'yt brave'}, {}, two);

    expect(buttonFor(tree, ko['account.switchTo'].replace('{name}', '다른 계정'))).toBeDefined();
    expect(buttonFor(tree, ko['account.add'])).toBeDefined();
    expect(buttonFor(tree, ko['account.switch'])).toBeUndefined();
  });

  it('다른 계정을 누르면 그 계정을 그대로 넘긴다', async () => {
    const selected = jest.fn();
    const tree = await render({isLoggedIn: true}, {onSelectAccount: selected}, two);

    await ReactTestRenderer.act(() =>
      buttonFor(tree, ko['account.switchTo'].replace('{name}', '다른 계정')).props.onPress(),
    );

    expect(selected).toHaveBeenCalledWith(two[1]);
  });

  /* 지금 쓰는 계정을 눌러도 서버 왕복만 돌고 제자리다. 눌리지 않아야 한다. */
  it('사용 중인 계정은 누를 수 없다', async () => {
    const selected = jest.fn();
    const tree = await render({isLoggedIn: true}, {onSelectAccount: selected}, two);

    const current = tree.root.findAll(
      node => node.props.accessibilityLabel === 'yt brave' && node.props.disabled !== undefined,
    )[0];

    expect(current.props.disabled).toBe(true);
  });
});

describe('계정 시트', () => {
  it('로그인 상태에서 로그아웃을 내놓는다', async () => {
    const tree = await render({isLoggedIn: true, name: 'yt brave'});
    expect(buttonFor(tree, ko['account.signOut'])).toBeDefined();
  });

  /* 지울 세션이 없는데 로그아웃을 보여 주면 눌러도 아무 일이 없어 고장으로 읽힌다. */
  it('로그아웃 상태에서는 로그아웃을 감춘다', async () => {
    const tree = await render({isLoggedIn: false});
    expect(buttonFor(tree, ko['account.signOut'])).toBeUndefined();
  });

  /*
   * 시트는 확인을 묻지 않는다. 되돌릴 수 없는 동작이라 확인은 바깥이 맡고,
   * 여기서는 눌렸다는 사실만 그대로 넘긴다.
   */
  it('로그아웃을 누르면 그대로 넘긴다', async () => {
    const signOut = jest.fn();
    const tree = await render({isLoggedIn: true}, {onSignOut: signOut});

    await ReactTestRenderer.act(() => buttonFor(tree, ko['account.signOut']).props.onPress());

    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('계정 전환을 누르면 그대로 넘긴다', async () => {
    const switchAccount = jest.fn();
    const tree = await render({isLoggedIn: true}, {onSwitchAccount: switchAccount});

    await ReactTestRenderer.act(() => buttonFor(tree, ko['account.switch']).props.onPress());

    expect(switchAccount).toHaveBeenCalledTimes(1);
  });
});
