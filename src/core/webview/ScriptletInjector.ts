export interface IScriptletInjector {
  getObserverScript(): string;
}

export class YoutubeObserverScriptlet implements IScriptletInjector {
  getObserverScript(): string {
    return `
      (function() {
        if (window !== window.top) return;
        if (window.__ytObserverInjected) return;
        window.__ytObserverInjected = true;

        window.ReactNativeWebView.postMessage(JSON.stringify({ 
          type: 'DEBUG', 
          payload: '🚀 일반 YouTube 코어 스크립트 주입 완료!' 
        }));

        setInterval(function() {
          try {
            // 1. 방해물 자동 제거 (일반 유튜브 팝업 대응)
            var dialogs = document.querySelectorAll('tp-yt-paper-dialog, ytmusic-popup-container, ytd-popup-container');
            for (var i = 0; i < dialogs.length; i++) {
               var dialog = dialogs[i];
               if (dialog && dialog.style.display !== 'none') {
                  var dismissBtn = dialog.querySelector('.dismiss-button, [aria-label="닫기"], [aria-label="Close"], yt-button-renderer');
                  if (dismissBtn) dismissBtn.click();
               }
            }

            // 2. 로그인 상태 검사
            var signInBtn = document.querySelector('a[href*="ServiceLogin"]');
            if (signInBtn) {
               window.ReactNativeWebView.postMessage(JSON.stringify({ 
                 type: 'DEBUG', 
                 payload: '⚠️ [로그아웃 상태] 로그인이 풀려있습니다.' 
               }));
            } else {
               // 3. 프로필 탐색 (유튜브 기본 아바타 버튼 대응)
               var profileImg = document.querySelector('ytmusic-settings-button img, button#avatar-btn img');
               if (!profileImg) {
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
                    payload: { name: profileImg.getAttribute('alt') || '내 계정', avatarUrl: profileImg.src }
                  }));
               }
            }

            // 4. 플레이어 상태 파싱 (HTML5 비디오 스트림 직접 제어)
            var videoTitleEl = document.querySelector('h1.ytd-watch-metadata, .title.ytmusic-player-bar');
            if (videoTitleEl) {
              var isPlayingBtn = document.querySelector('.video-stream');
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'TRACK_UPDATE',
                payload: {
                  title: videoTitleEl.textContent.trim(),
                  artist: document.querySelector('#owner-sub-count, .byline.ytmusic-player-bar')?.textContent.trim() || '',
                  isPlaying: isPlayingBtn ? !isPlayingBtn.paused : false
                }
              }));
            }

            // 5. 보관함(재생목록) 끈질긴 하이브리드 파싱
            var playlists = [];
            var seenIds = {};

            var allLinks = document.querySelectorAll('a');
            for (var j = 0; j < allLinks.length; j++) {
              var href = allLinks[j].getAttribute('href');
              if (href && href.indexOf('list=') !== -1) {
                var listMatch = href.match(/[?&]list=([^&]+)/);
                if (listMatch && listMatch[1]) {
                  var listId = listMatch[1];
                  
                  if (seenIds[listId]) continue;

                  var title = allLinks[j].getAttribute('aria-label') || allLinks[j].getAttribute('title') || allLinks[j].textContent.trim();
                  if (!title) {
                     var pTitle = allLinks[j].parentElement;
                     var depthT = 0;
                     while (pTitle && depthT < 3) {
                        var tNode = pTitle.querySelector('#video-title, .title, [title]');
                        if (tNode) title = tNode.getAttribute('title') || tNode.textContent.trim();
                        if (title) break;
                        pTitle = pTitle.parentElement;
                        depthT++;
                     }
                  }

                  var imgUrl = '';
                  var pImg = allLinks[j].parentElement;
                  var depthI = 0;
                  while(pImg && depthI < 4) {
                     var iNode = pImg.querySelector('img');
                     if (iNode) { imgUrl = iNode.src || iNode.getAttribute('src'); if (imgUrl) break; }
                     pImg = pImg.parentElement;
                     depthI++;
                  }

                  if (title && title.trim() !== '') {
                    seenIds[listId] = true;
                    playlists.push({
                      id: listId,
                      title: title.replace(/\\n/g, '').trim(),
                      thumbnailUrl: imgUrl || 'https://via.placeholder.com/150'
                    });
                  }
                }
              }
            }

            if (playlists.length > 0) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'LIBRARY_UPDATE',
                payload: playlists
              }));
            }
          } catch (e) {}
        }, 2000);
      })();
      true;
    `;
  }
}
