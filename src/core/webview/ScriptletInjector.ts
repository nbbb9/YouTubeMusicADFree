export interface IScriptletInjector {
  getObserverScript(): string;
}

export class YoutubeObserverScriptlet implements IScriptletInjector {
  getObserverScript(): string {
    return `
      (function() {
        /* 1. 비디오 화면 숨기기 */
        var style = document.createElement('style');
        style.innerHTML = 'video { display: none !important; }';
        document.head.appendChild(style);

        /* 2. 상태를 네이티브로 전송 (Web -> Native) */
        setInterval(function() {
          try {
            var titleEl = document.querySelector('ytmusic-player-bar .title');
            var artistEl = document.querySelector('ytmusic-player-bar .byline');
            var playButton = document.querySelector('#play-pause-button');
            
            var title = titleEl ? titleEl.textContent.trim() : '재생 대기 중';
            var artist = artistEl ? artistEl.textContent.trim() : '';
            var isPlaying = playButton ? playButton.getAttribute('aria-label') === '일시중지' || playButton.getAttribute('aria-label') === 'Pause' : false;

            var message = {
              type: 'TRACK_UPDATE',
              payload: { title: title, artist: artist, isPlaying: isPlaying }
            };
            window.ReactNativeWebView.postMessage(JSON.stringify(message));
          } catch (e) {}
        }, 1000);

        /* 3. 네이티브의 명령 수신 및 DOM 제어 (Native -> Web) - 새로 추가됨! */
        window.addEventListener('message', function(event) {
          try {
            var command = JSON.parse(event.data);
            var playerBar = document.querySelector('ytmusic-player-bar');
            if (!playerBar) return;

            if (command.type === 'PLAY_PAUSE') {
              var playBtn = playerBar.querySelector('#play-pause-button');
              if (playBtn) playBtn.click();
            } else if (command.type === 'NEXT') {
              var nextBtn = playerBar.querySelector('.next-button');
              if (nextBtn) nextBtn.click();
            } else if (command.type === 'PREV') {
              var prevBtn = playerBar.querySelector('.previous-button');
              if (prevBtn) prevBtn.click();
            }
          } catch(e) {}
        });

      })();
      true;
    `;
  }
}
