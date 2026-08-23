import {NativeModules} from 'react-native';

import {isSessionCleared, sessionStore} from '@/core/youtube/sessionStore';

/** 네이티브 쿠키 모듈을 흉내낸다. 이름만 오간다 —— 값은 건너오지 않는다. */
const native = {
  names: [] as string[],
  cleared: 0,
  readSessionCookieNames() {
    return Promise.resolve(native.names);
  },
  clearSession() {
    native.cleared += 1;
    native.names = [];
    return Promise.resolve();
  },
};

beforeEach(() => {
  native.names = ['https://www.youtube.com SID', 'https://www.google.com SAPISID'];
  native.cleared = 0;
  (NativeModules as Record<string, unknown>).SessionCookies = native;
});

describe('세션 저장소', () => {
  it('남아 있는 세션 쿠키 이름을 읽어 온다', async () => {
    await expect(sessionStore.readSessionCookieNames()).resolves.toEqual([
      'https://www.youtube.com SID',
      'https://www.google.com SAPISID',
    ]);
  });

  it('로그아웃하면 세션 쿠키가 남지 않는다', async () => {
    expect(await isSessionCleared()).toBe(false);

    await sessionStore.clearSession();

    expect(native.cleared).toBe(1);
    expect(await isSessionCleared()).toBe(true);
  });

  /*
   * 네이티브가 없는 환경(테스트·다른 플랫폼)에서 앱이 죽으면 안 된다.
   * 다만 "지워졌다"고 착각해서도 안 되므로, 확인 쪽은 빈 목록을 돌려준다.
   */
  it('네이티브 모듈이 없어도 던지지 않는다', async () => {
    delete (NativeModules as Record<string, unknown>).SessionCookies;

    await expect(sessionStore.clearSession()).resolves.toBeUndefined();
    await expect(sessionStore.readSessionCookieNames()).resolves.toEqual([]);
  });

  /* 모듈을 import 시점에 붙잡아 두면 나중에 갈아끼운 흉내 모듈을 못 본다. */
  it('네이티브 모듈을 매번 다시 찾는다', async () => {
    const other = {
      readSessionCookieNames: () => Promise.resolve(['다른모듈 SID']),
      clearSession: () => Promise.resolve(),
    };
    (NativeModules as Record<string, unknown>).SessionCookies = other;

    await expect(sessionStore.readSessionCookieNames()).resolves.toEqual(['다른모듈 SID']);
  });
});
