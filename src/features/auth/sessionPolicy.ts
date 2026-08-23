import type {SessionStatus, SessionVerdict, UserProfile} from '@/types';

/**
 * 세션을 판단할 때 손에 쥔 근거들.
 *
 * undefined 는 "아직 모른다"이지 "아니다"가 아니다. 이 구분이 이 파일의 전부다.
 */
export interface SessionEvidence {
  /**
   * 이 기기에 세션 쿠키가 남아 있는가.
   *
   * undefined 면 확인할 수 없었다는 뜻이다(네이티브 모듈이 없는 환경 등).
   * 그때는 근거로 쓰지 않는다 —— "못 읽었다"를 "없다"로 읽으면 멀쩡히 로그인된
   * 사용자를 로그인 화면으로 보낸다.
   */
  hasSessionCookies?: boolean;
  /** 웹뷰가 내린 결론. 확정됐을 때만 들어온다. */
  webVerdict?: SessionVerdict;
  /** 웹뷰의 답을 기다릴 만큼 기다렸는가. */
  timedOut: boolean;
}

/**
 * 근거를 모아 화면을 어디로 보낼지 정한다.
 *
 * 순서에 이유가 있다:
 *
 *  1. 웹뷰의 결론이 최종심이다. 유튜브 자신이 "로그인/로그아웃"이라고 답한 것이라
 *     이보다 확실한 근거가 없다.
 *  2. 쿠키가 하나도 없으면 로그인 상태일 수 없다. 웹뷰를 기다릴 것도 없이
 *     로그인 화면으로 보낸다 —— 새로 깐 앱이 splash 에서 머무는 시간이 사라진다.
 *  3. 끝내 답이 없으면(비행기 모드 등) 쿠키 유무로 추정한다. 쿠키가 있는데
 *     로그인 화면을 띄우면 이미 로그인한 사용자를 쫓아내는 셈이라, 본 화면으로
 *     들여보내고 목록은 나중에 채우게 둔다.
 *  4. 그 밖에는 아직 모른다.
 */
export function decideSessionStatus(evidence: SessionEvidence): SessionStatus {
  if (evidence.webVerdict) {
    return evidence.webVerdict;
  }
  if (evidence.hasSessionCookies === false) {
    return 'signedOut';
  }
  if (evidence.timedOut) {
    return evidence.hasSessionCookies ? 'signedIn' : 'signedOut';
  }
  return 'checking';
}

/**
 * 판정에 맞춘 프로필.
 *
 * profile.isLoggedIn 은 계정 이름이 도착해야 true 가 된다. 세션 확인은 그보다
 * 훨씬 먼저 끝나므로, 그 사이 원본을 그대로 화면에 넘기면 헤더가 잠깐
 * "로그인이 필요합니다"를 보여 준다 —— 확인이 끝난 뒤에 나오는 이 문구가
 * 정확히 사용자가 본 깜빡임이다.
 *
 * 이름·사진은 손대지 않는다. 아직 모르는 것을 지어내지는 않는다.
 */
export function profileForSession(profile: UserProfile, status: SessionStatus): UserProfile {
  return status === 'signedIn' ? {...profile, isLoggedIn: true} : profile;
}
