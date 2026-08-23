import {EMPTY_PROFILE} from '@/config';
import {decideSessionStatus, profileForSession} from '@/features/auth/sessionPolicy';

describe('세션 판단 규칙', () => {
  it('아무 근거도 없으면 아직 확인 중이다', () => {
    expect(decideSessionStatus({timedOut: false})).toBe('checking');
  });

  /* 이 한 줄이 깜빡임의 유무를 가른다. 쿠키가 있는 동안은 결론을 미룬다. */
  it('쿠키가 있어도 웹뷰 답이 없으면 아직 확인 중이다', () => {
    expect(decideSessionStatus({hasSessionCookies: true, timedOut: false})).toBe('checking');
  });

  it('웹뷰의 결론이 최종심이다', () => {
    expect(
      decideSessionStatus({hasSessionCookies: true, webVerdict: 'signedOut', timedOut: false}),
    ).toBe('signedOut');
    expect(
      decideSessionStatus({hasSessionCookies: false, webVerdict: 'signedIn', timedOut: false}),
    ).toBe('signedIn');
  });

  /* 쿠키가 하나도 없으면 로그인 상태일 수 없다. 웹뷰를 기다릴 이유가 없다. */
  it('쿠키가 없으면 기다리지 않고 로그아웃으로 본다', () => {
    expect(decideSessionStatus({hasSessionCookies: false, timedOut: false})).toBe('signedOut');
  });

  /*
   * "못 읽었다"와 "없다"는 다르다. 못 읽은 것을 없다고 읽으면 멀쩡히 로그인한
   * 사용자가 로그인 화면으로 쫓겨난다.
   */
  it('쿠키를 못 읽은 것은 없는 것과 다르다', () => {
    expect(decideSessionStatus({hasSessionCookies: undefined, timedOut: false})).toBe('checking');
  });

  describe('끝내 답이 없을 때', () => {
    it('쿠키가 있으면 들여보낸다', () => {
      expect(decideSessionStatus({hasSessionCookies: true, timedOut: true})).toBe('signedIn');
    });

    it('쿠키를 못 읽었으면 로그인 화면으로 보낸다', () => {
      expect(decideSessionStatus({timedOut: true})).toBe('signedOut');
    });
  });
});

describe('판정에 맞춘 프로필', () => {
  /*
   * 사용자가 본 깜빡임의 정체. 세션 확인은 끝났는데 계정 이름이 아직 안 와서
   * profile.isLoggedIn 이 false 로 남아 있던 그 순간이다.
   */
  it('로그인으로 판정났으면 이름이 없어도 로그인 상태다', () => {
    const profile = profileForSession({...EMPTY_PROFILE, name: ''}, 'signedIn');

    expect(profile.isLoggedIn).toBe(true);
    /* 모르는 것을 지어내지는 않는다. */
    expect(profile.name).toBe('');
  });

  it('이미 받은 이름과 사진은 그대로 둔다', () => {
    const source = {isLoggedIn: true, name: 'yt brave', avatarUrl: 'https://a/1.png'};

    expect(profileForSession(source, 'signedIn')).toEqual(source);
  });

  it('확인 중이거나 로그아웃이면 원본을 그대로 쓴다', () => {
    expect(profileForSession(EMPTY_PROFILE, 'checking')).toBe(EMPTY_PROFILE);
    expect(profileForSession(EMPTY_PROFILE, 'signedOut')).toBe(EMPTY_PROFILE);
  });
});
