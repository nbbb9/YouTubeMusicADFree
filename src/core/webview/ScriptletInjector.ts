export interface IScriptletInjector {
  getInitialInjectedJavaScript(): string;
}

export class ThemeScriptletInjector implements IScriptletInjector {
  /**
   * 유튜브 뮤직 웹의 기본 상단바를 숨기고, 네이티브 앱처럼 보이도록
   * 여백을 조정하는 CSS를 렌더링 초기에 주입합니다.
   */
  getInitialInjectedJavaScript(): string {
    return `
      (function() {
        var style = document.createElement('style');
        style.type = 'text/css';
        style.innerHTML = ' \
          /* 웹 상단 네비게이션 바 숨기기 */ \
          ytmusic-nav-bar { display: none !important; } \
          /* 모바일 하단 플레이어 여백 확보 (네이티브 탭바 공간) */ \
          ytmusic-player-bar { bottom: 80px !important; } \
          /* 배경을 모던한 다크 톤으로 강제 지정 */ \
          body { background-color: #09090b !important; } \
        ';
        document.head.appendChild(style);
        
        // 추가: 모바일 웹 강제 리다이렉트 방지 및 터치 최적화 로직 배치 가능
      })();
      true;
    `;
  }
}
