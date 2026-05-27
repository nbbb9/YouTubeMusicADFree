export interface IScriptletInjector {
  getObserverScript(): string;
}

export class YoutubeObserverScriptlet implements IScriptletInjector {
  getObserverScript(): string {
    return `
      (function() {
        // 불필요한 렌더링 리소스를 줄이기 위해 비디오 화면을 숨깁니다.
        var style = document.createElement('style');
        style.innerHTML = 'video { display: none !important; }';
        document.head.appendChild(style);

        // 1초마다 유튜브 뮤직 하단 플레이어 바의 곡 정보를 파싱하여 네이티브로 전송합니다.
        setInterval(function() {
          try {
            var titleEl = document.querySelector('ytmusic-player-bar .title');
            var artistEl = document.querySelector('ytmusic-player-bar .byline');
            var playButton = document.querySelector('#play-pause-button');
            
            var title = titleEl ? titleEl.textContent.trim() : '재생 대기 중';
            var artist = artistEl ? artistEl.textContent.trim() : '';
            // 재생 버튼의 상태(aria-label)를 통해 현재 재생 여부를 판단합니다.
            var isPlaying = playButton ? playButton.getAttribute('aria-label') === '일시중지' || playButton.getAttribute('aria-label') === 'Pause' : false;

            var message = {
              type: 'TRACK_UPDATE',
              payload: { title: title, artist: artist, isPlaying: isPlaying }
            };
            
            window.ReactNativeWebView.postMessage(JSON.stringify(message));
          } catch (e) {
            // 파싱 에러 무시
          }
        }, 1000);
      })();
      true;
    `;
  }
}
