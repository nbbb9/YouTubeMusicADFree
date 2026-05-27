export interface IScriptletInjector {
  getObserverScript(): string;
}

export class YoutubeObserverScriptlet implements IScriptletInjector {
  getObserverScript(): string {
    return `
      (function() {
        /* ==========================================
           1. Brave 기반 네트워크 광고 차단 엔진 (Interceptor)
           ========================================== */
        const originalFetch = window.fetch;
        window.fetch = async function() {
          const url = arguments[0];
          // 유튜브 광고 요청(ad_break, pagead 등) 및 추적 스크립트 차단
          if (typeof url === 'string' && (url.includes('/ad_break') || url.includes('doubleclick.net') || url.includes('/pagead/'))) {
            // 빈 응답(Empty Response)을 반환하여 광고 로딩을 원천 차단 (블랙홀 역할)
            return new Response(JSON.stringify({}), { status: 200, statusText: 'OK' });
          }
          return originalFetch.apply(this, arguments);
        };

        /* ==========================================
           2. DOM 스크래핑 및 상태 전송 (Web -> Native)
           ========================================== */
        // 비디오 요소 숨김 처리 (백그라운드 리소스 최적화)
        var style = document.createElement('style');
        style.innerHTML = 'video { display: none !important; }';
        document.head.appendChild(style);

        setInterval(function() {
          try {
            // A. 곡 정보 파싱
            var titleEl = document.querySelector('ytmusic-player-bar .title');
            var artistEl = document.querySelector('ytmusic-player-bar .byline');
            var playBtn = document.querySelector('#play-pause-button');
            
            var message = {
              type: 'TRACK_UPDATE',
              payload: {
                title: titleEl ? titleEl.textContent.trim() : '재생 대기 중',
                artist: artistEl ? artistEl.textContent.trim() : '',
                isPlaying: playBtn ? (playBtn.getAttribute('aria-label') === '일시중지' || playBtn.getAttribute('aria-label') === 'Pause') : false
              }
            };
            window.ReactNativeWebView.postMessage(JSON.stringify(message));

            // B. 프로필 정보 파싱 (상단 우측 프로필 아이콘)
            var profileImg = document.querySelector('ytmusic-settings-button img');
            if (profileImg) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'PROFILE_UPDATE',
                payload: {
                  name: profileImg.getAttribute('alt') || '내 계정',
                  avatarUrl: profileImg.src
                }
              }));
            }

            // C. 재생목록(보관함) 파싱
            // ytmusic-two-row-item-renderer 요소들이 보통 재생목록을 나타냅니다.
            var playlistElements = document.querySelectorAll('ytmusic-two-row-item-renderer');
            var playlists = [];
            playlistElements.forEach(function(el) {
              var titleNode = el.querySelector('.title');
              var linkNode = el.querySelector('a.yt-simple-endpoint');
              var imgNode = el.querySelector('img');
              
              if (titleNode && linkNode && imgNode) {
                var href = linkNode.getAttribute('href');
                if (href && href.includes('list=')) {
                  var listId = href.split('list=')[1].split('&')[0];
                  playlists.push({
                    id: listId,
                    title: titleNode.textContent.trim(),
                    thumbnailUrl: imgNode.src
                  });
                }
              }
            });

            if (playlists.length > 0) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'LIBRARY_UPDATE',
                payload: playlists
              }));
            }
          } catch (e) {}
        }, 1500); // 1.5초 주기로 스크래핑

        /* ==========================================
           3. 네이티브 명령 수신부 (Native -> Web)
           ========================================== */
        window.addEventListener('message', function(event) {
          try {
            var command = JSON.parse(event.data);
            var playerBar = document.querySelector('ytmusic-player-bar');
            
            if (command.type === 'PLAY_PAUSE') {
              var pBtn = playerBar?.querySelector('#play-pause-button');
              if (pBtn) pBtn.click();
            } else if (command.type === 'NEXT') {
              var nBtn = playerBar?.querySelector('.next-button');
              if (nBtn) nBtn.click();
            } else if (command.type === 'PREV') {
              var prBtn = playerBar?.querySelector('.previous-button');
              if (prBtn) prBtn.click();
            } else if (command.type === 'PLAY_PLAYLIST') {
              // 재생목록 재생 명령을 받으면 해당 URL로 강제 이동하여 자동 재생 유도
              window.location.href = 'https://music.youtube.com/watch?list=' + command.payload.playlistId;
            }
          } catch(e) {}
        });

      })();
      true;
    `;
  }
}
