// 추상화 (DIP 적용)
export interface IUserAgentProvider {
  getDesktopUserAgent(): string;
  getMobileUserAgent(): string;
}

export class GoogleAuthUserAgentProvider implements IUserAgentProvider {
  getMobileUserAgent(): string {
    return 'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.0.0 Mobile Safari/537.36';
  }

  getDesktopUserAgent(): string {
    return 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.0.0 Safari/537.36';
  }
}
