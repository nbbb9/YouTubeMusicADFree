export interface IScriptletInjector {
  getObserverScript(): string;
}

export class YoutubeObserverScriptlet implements IScriptletInjector {
  getObserverScript(): string {
    return `
      (function() {
        window.ReactNativeWebView.postMessage(JSON.stringify({ 
          type: 'DEBUG', 
          payload: '🚀 스크립트 주입됨!' 
        }));

        setInterval(function() {
          try {
            // 💡 1. 방해물 자동 제거 (프리미엄 가입 유도 팝업 등)
            var dialogs = document.querySelectorAll('tp-yt-paper-dialog, ytmusic-popup-container');
            for (var i = 0; i < dialogs.length; i++) {
               var dialog = dialogs[i];
               if (dialog && dialog.style.display !== 'none') {
                  var dismissBtn = dialog.querySelector('.dismiss-button, [aria-label="닫기"], [aria-label="Close"], yt-button-renderer');
                  if (dismissBtn) dismissBtn.click();
               }
            }

            // 💡 2. 치명적 원인 감지: '로그인' 버튼이 존재한다면 쿠키 동기화가 안 된 것입니다.
            var signInBtn = document.querySelector('a[href*="ServiceLogin"]');
            if (signInBtn) {
               window.ReactNativeWebView.postMessage(JSON.stringify({ 
                 type: 'DEBUG', 
                 payload: '⚠️ [로그아웃 상태] 구글 보안 정책 또는 딜레이로 인해 로그인이 풀려있습니다.' 
               }));
            } else {
               // 💡 3. 끈질긴 프로필 탐색 (구글 프로필 이미지 전용 도메인 ggpht.com 스캔)
               var profileImg = document.querySelector('ytmusic-settings-button img');
               
               if (!profileImg) {
                  // 특정 태그(settings-button)에 없더라도 페이지 전체의 이미지 중 구글 프로필 사진을 찾아냅니다.
                  var allImgs = document.querySelectorAll('img');
                  for (var k = 0; k < allImgs.length; k++) {
                     if (allImgs[k].src && allImgs[k].src.indexOf('ggpht.com') !== -1) {
                        profileImg = allImgs[k];
                        break;
                     }
                  }
               }

               if (profileImg) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({
                    type: 'PROFILE_UPDATE',
                    payload: {
                      name: profileImg.getAttribute('alt') || '내 계정',
                      avatarUrl: profileImg.src
                    }
                  }));
               }
            }

            // 💡 4. 플레이어 상태 파싱 (못 찾더라도 에러 내지 않고 스무스하게 넘어갑니다)
            var playerBar = document.querySelector('ytmusic-player-bar');
            if (playerBar) {
              var titleEl = playerBar.querySelector('.title');
              var artistEl = playerBar.querySelector('.byline');
              var playBtn = document.querySelector('#play-pause-button');
              
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'TRACK_UPDATE',
                payload: {
                  title: titleEl ? titleEl.textContent.trim() : '재생 대기 중',
                  artist: artistEl ? artistEl.textContent.trim() : '',
                  isPlaying: playBtn ? (playBtn.getAttribute('aria-label') === '일시중지' || playBtn.getAttribute('aria-label') === 'Pause') : false
                }
              }));
            }

            // 💡 5. 보관함(재생목록) 파싱
            var playlistElements = document.querySelectorAll('ytmusic-two-row-item-renderer');
            var playlists = [];
            for (var j = 0; j < playlistElements.length; j++) {
              var el = playlistElements[j];
              var titleNode = el.querySelector('.title');
              var linkNode = el.querySelector('a.yt-simple-endpoint');
              var imgNode = el.querySelector('img');
              
              if (titleNode && linkNode && imgNode) {
                var href = linkNode.getAttribute('href');
                if (href && href.indexOf('list=') !== -1) {
                  var listId = href.split('list=')[1].split('&')[0];
                  playlists.push({
                    id: listId,
                    title: titleNode.textContent.trim(),
                    thumbnailUrl: imgNode.src
                  });
                }
              }
            }

            if (playlists.length > 0) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'LIBRARY_UPDATE',
                payload: playlists
              }));
            }
          } catch (e) {
             // 에러 무시
          }
        }, 2000);
      })();
      true;
    `;
  }
}
