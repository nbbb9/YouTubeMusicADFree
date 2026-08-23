import {NativeModules} from 'react-native';

/**
 * 웹뷰의 로그인 세션을 다루는 창구.
 *
 * 세션이 "쿠키"라는 사실은 여기까지만 안다. 화면도 재생 엔진도 이 인터페이스만
 * 보므로, 훗날 저장 방식이 바뀌어도 이 파일 한 곳만 고치면 된다.
 */
export interface SessionStore {
  /**
   * 쿠키 저장소를 읽을 수 있는가.
   *
   * 읽을 수 없는 환경에서 빈 목록을 "세션 없음"으로 읽으면, 멀쩡히 로그인된
   * 사용자를 로그인 화면으로 보내게 된다. 근거로 쓰기 전에 이걸 먼저 본다.
   */
  isAvailable(): boolean;
  /**
   * 남아 있는 세션 쿠키의 이름들. 값은 오지 않는다.
   *
   * 값은 곧 계정 자격증명이라 JS 로 건너오지 않게 막아 두었다. 로그아웃이
   * 실제로 먹었는지 확인하는 데는 이름이면 충분하다.
   */
  readSessionCookieNames(): Promise<string[]>;
  /** 신원을 담은 쿠키를 만료시킨다. 동의·방문자 설정은 남긴다. */
  clearSession(): Promise<void>;
}

interface SessionCookiesNativeModule {
  readSessionCookieNames(): Promise<string[]>;
  clearSession(): Promise<void>;
}

/*
 * 모듈은 쓸 때마다 찾는다. import 시점에 붙잡아 두면 테스트가 흉내낸 모듈로
 * 갈아끼울 수 없고, 네이티브 등록이 늦는 환경에서 영영 undefined 로 남는다.
 */
const native = (): SessionCookiesNativeModule | undefined =>
  NativeModules.SessionCookies as SessionCookiesNativeModule | undefined;

/**
 * 안드로이드 CookieManager 를 쓰는 실제 구현.
 *
 * 네이티브 모듈이 없으면(테스트·다른 플랫폼) 조용히 아무 일도 하지 않는다 ——
 * 로그아웃을 못 했다고 앱이 죽는 것보다 낫다. 대신 확인 쪽은 빈 목록을 돌려주므로
 * "지워졌다"고 착각하지는 않는다.
 */
export const sessionStore: SessionStore = {
  isAvailable: () => !!native(),
  readSessionCookieNames: () => native()?.readSessionCookieNames() ?? Promise.resolve([]),
  clearSession: () => native()?.clearSession() ?? Promise.resolve(),
};

/** 로그아웃이 실제로 먹었는가. 남은 쿠키가 없으면 참. */
export async function isSessionCleared(store: SessionStore = sessionStore): Promise<boolean> {
  const remaining = await store.readSessionCookieNames();
  return remaining.length === 0;
}
