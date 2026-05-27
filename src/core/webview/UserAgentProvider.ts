// 추상화 (DIP 적용)
export interface IUserAgentProvider {
  getDesktopUserAgent(): string;
  getMobileUserAgent(): string;
}

// 구현체
export class GoogleAuthUserAgentProvider implements IUserAgentProvider {
  /**
   * 구글 로그인 403 에러를 우회하기 위해 'wv' 등 웹뷰 식별자가 없는
   * 순수 모바일 크롬 브라우저의 User-Agent를 반환합니다.
   */
  getMobileUserAgent(): string {
    return 'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.0.0 Mobile Safari/537.36';
  }

  getDesktopUserAgent(): string {
    return 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.0.0 Safari/537.36';
  }
}
