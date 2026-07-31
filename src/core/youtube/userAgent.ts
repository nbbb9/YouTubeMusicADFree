export interface IUserAgentProvider {
  getDesktopUserAgent(): string;
  getSignInUserAgent(): string;
}

/**
 * 구글은 2023-07-24 부터 임베디드 WebView 의 계정 로그인을 차단한다(disallowed_useragent).
 * 탐지 신호는 크게 셋이다.
 *
 *   1) User-Agent 의 "; wv" 토큰과 "Version/4.0"  → 여기서 제거할 수 있다.
 *   2) X-Requested-With 헤더(앱 패키지명)          → WebView 111+ 는 기본적으로 보내지 않는다.
 *   3) User-Agent Client Hints (Sec-CH-UA)         → 네이티브에서 제어 불가.
 *
 * 따라서 UA 위장은 "확률을 올리는" 수단이지 보장이 아니다.
 */
export class GoogleAuthUserAgentProvider implements IUserAgentProvider {
  /**
   * 재생용. 데스크톱 YTM 레이아웃을 받기 위해 데스크톱 Chrome 으로 위장한다.
   */
  getDesktopUserAgent(): string {
    return (
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    );
  }

  /**
   * 로그인용. Android Chrome 의 실제 UA 와 완전히 동일한 문자열이다.
   *
   * 로그인 화면에서 데스크톱(Macintosh) UA 를 쓰면 안 되는 이유:
   * WebView 는 UA 문자열을 바꿔도 클라이언트 힌트로 `Sec-CH-UA-Platform: "Android"` 를
   * 계속 보낸다. "맥에서 온 요청인데 플랫폼은 안드로이드" 라는 모순이 생겨
   * 오히려 위장이 들통나기 좋다. 플랫폼과 일치하는 UA 가 더 안전하다.
   *
   * ("Android 10; K" 는 오타가 아니라 Chrome 의 UA Reduction 이 실제로 보내는 고정값이다.)
   */
  getSignInUserAgent(): string {
    return (
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'
    );
  }
}
