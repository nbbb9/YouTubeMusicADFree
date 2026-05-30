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
          payload: '🚀 YT Music 스크립트 6.4 (곡 정보 글로벌 강제 파싱 적용)!' 
        }));

        function simulateRealClick(element) {
          if (!element) return false;
          try { element.click(); } catch(e) {} 
          try { element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); } catch(e) {}
          return true;
        }

        setInterval(function() {
          try {
            var currentPath = window.location.pathname || '';

            // 1. 하드 업셀 탈출
            if (currentPath.indexOf('musicpremium') !== -1) {
               var logoBtn = document.querySelector('ytmusic-nav-bar a[href="/"], a[title*="YouTube Music"], a[href="/"]');
               if (logoBtn) simulateRealClick(logoBtn);
               return; 
            }

            // 2. 플레이어 화면 (/watch) 강제 재생 타격
            if (currentPath.indexOf('/watch') !== -1) {
               if (window.__lastWatchUrl !== window.location.href) {
                   window.__lastWatchUrl = window.location.href;
                   window.__playAttempts = 0;
               }

               var videoEl = document.querySelector('video');
               var moviePlayer = document.getElementById('movie_player');

               if (videoEl && (videoEl.paused || videoEl.currentTime === 0)) {
                   window.__playAttempts = (window.__playAttempts || 0) + 1;
                   if (window.__playAttempts <= 10) { 
                       try { videoEl.play(); } catch(e) {}
                       try { if (moviePlayer && typeof moviePlayer.playVideo === 'function') moviePlayer.playVideo(); } catch(e) {}
                       var playBtn = document.querySelector('#play-pause-button');
                       if (playBtn && playBtn.getAttribute('aria-label') && (playBtn.getAttribute('aria-label').indexOf('재생') !== -1 || playBtn.getAttribute('aria-label').indexOf('Play') !== -1)) {
                           simulateRealClick(playBtn);
                       }
                   }
               }
            }

            // 3. 일반 팝업 분쇄
            var activePopups = document.querySelectorAll('tp-yt-paper-dialog, ytmusic-popup-container, ytmusic-mealbar-promo-renderer');
            for (var i = 0; i < activePopups.length; i++) {
               var popup = activePopups[i];
               if (popup && popup.style.display !== 'none' && popup.innerHTML.trim() !== '') {
                  var dismissBtn = popup.querySelector('.dismiss-button, [aria-label*="닫기"], [aria-label*="Close"], yt-button-renderer');
                  if (dismissBtn) simulateRealClick(dismissBtn);
                  popup.style.display = 'none';
               }
            }
            var adOverlay = document.querySelector('.ytp-ad-overlay-close-button, .ytp-skip-ad-button, .ytp-ad-skip-button');
            if (adOverlay) simulateRealClick(adOverlay);

            // 4. 계정 프로필 상태 감지
            var signInBtn = document.querySelector('a[href*="ServiceLogin"], a[aria-label*="로그인"], yt-button-renderer[aria-label*="로그인"]');
            var profileImg = document.querySelector('ytmusic-settings-button img, img.ytmusic-settings-button');
            if (!profileImg) {
               var allImgs = document.querySelectorAll('img');
               for (var k = 0; k < allImgs.length; k++) {
                  if (allImgs[k].src && (allImgs[k].src.indexOf('ggpht.com') !== -1 || allImgs[k].src.indexOf('googleusercontent.com') !== -1)) { 
                     profileImg = allImgs[k]; break; 
                  }
               }
            }
            if (signInBtn) {} else if (profileImg) {
               window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'PROFILE_UPDATE', payload: { name: profileImg.getAttribute('alt') || '내 계정', avatarUrl: profileImg.src } }));
            }

            // 💡 5. 플레이어 상태 파싱 (껍데기 의존성 완전 제거, 글로벌 파싱)
            var parsedTitle = '재생 대기 중';
            var parsedArtist = '';
            var isPlayingState = false;

            // 5-1. 정확한 재생 상태 감지
            var vEl = document.querySelector('video');
            if (vEl) {
                isPlayingState = !vEl.paused && vEl.currentTime > 0;
            } else {
                var pBtn = document.querySelector('#play-pause-button');
                if (pBtn) isPlayingState = (pBtn.getAttribute('aria-label') === '일시중지' || pBtn.getAttribute('aria-label') === 'Pause');
            }

            // 5-2. 제목 강제 추출 (태그가 없으면 브라우저 문서 타이틀에서라도 긁어옵니다)
            var tNode = document.querySelector('ytmusic-player-bar .title, ytmusic-player-page .title, .title.style-scope.ytmusic-player-bar');
            if (tNode && tNode.textContent.trim() !== '') {
                parsedTitle = tNode.textContent.replace(/\\n/g, '').trim();
            } else if (document.title && document.title.indexOf('YouTube Music') === -1) {
                // 문서 제목에서 '(1) 노래제목 - 아티스트' 형태로 뜨는 것을 정제
                parsedTitle = document.title.replace(' - YouTube Music', '').replace(/^\\([0-9]+\\)\\s*/, '').trim();
            } else if (document.title && document.title !== 'YouTube Music') {
                parsedTitle = document.title.replace(' - YouTube Music', '').trim();
            }

            // 5-3. 아티스트 강제 추출
            var aNode = document.querySelector('ytmusic-player-bar .byline, ytmusic-player-page .byline, .byline.style-scope.ytmusic-player-bar');
            if (aNode) {
                parsedArtist = aNode.textContent.replace(/\\n/g, '').trim();
            }

            // 5-4. UI에 보고
            if (window.__lastParsedTitle !== parsedTitle || window.__lastParsedState !== isPlayingState) {
                window.__lastParsedTitle = parsedTitle;
                window.__lastParsedState = isPlayingState;
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'DEBUG', payload: '🎵 UI 업데이트 -> 제목: ' + parsedTitle + ' / 재생중: ' + isPlayingState }));
            }

            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'TRACK_UPDATE',
              payload: { title: parsedTitle, artist: parsedArtist, isPlaying: isPlayingState }
            }));

            // 6. 보관함 정밀 및 불도저 파싱 유지
            var playlists = [];
            var seenIds = {};
            var renderers = document.querySelectorAll('ytmusic-two-row-item-renderer, ytmusic-responsive-list-item-renderer, ytmusic-item-section-renderer a, ytmusic-grid-renderer');
            for (var j = 0; j < renderers.length; j++) {
              var el = renderers[j];
              var linkEl = (el.tagName.toLowerCase() === 'a') ? el : (el.querySelector('a.yt-simple-endpoint') || el.querySelector('a'));
              if (linkEl) {
                var href = linkEl.getAttribute('href') || '';
                var listId = '';
                if (href.indexOf('list=') !== -1) { var match = href.match(/[?&]list=([^&]+)/); if (match && match[1]) listId = match[1]; }
                else if (href.indexOf('browse/VL') !== -1) { var match = href.match(/browse\\/VL([^&?]+)/); if (match && match[1]) listId = match[1]; }
                if (listId && !seenIds[listId]) {
                  var titleNode = el.querySelector('.title, [title]');
                  var title = titleNode ? (titleNode.textContent.trim() || titleNode.getAttribute('title')) : (linkEl.textContent.trim() || '제목 없음');
                  var imgNode = el.querySelector('img');
                  var imgUrl = imgNode ? (imgNode.src || imgNode.getAttribute('src')) : 'https://via.placeholder.com/150';
                  seenIds[listId] = true;
                  playlists.push({ id: listId, title: title.replace(/\\n/g, '').trim(), thumbnailUrl: imgUrl });
                }
              }
            }

            if (playlists.length === 0) {
              var allLinks = document.querySelectorAll('a');
              for (var l = 0; l < allLinks.length; l++) {
                var href2 = allLinks[l].getAttribute('href') || '';
                var listId2 = '';
                if (href2.indexOf('list=') !== -1) { var m1 = href2.match(/[?&]list=([^&]+)/); if (m1 && m1[1]) listId2 = m1[1]; }
                else if (href2.indexOf('browse/VL') !== -1) { var m2 = href2.match(/browse\\/VL([^&?]+)/); if (m2 && m2[1]) listId2 = m2[1]; }
                if (listId2 && !seenIds[listId2]) {
                  var title2 = allLinks[l].getAttribute('aria-label') || allLinks[l].getAttribute('title') || allLinks[l].textContent.trim();
                  if (!title2) {
                     var pTitle = allLinks[l].parentElement; var depthT = 0;
                     while (pTitle && depthT < 3) {
                        var tNode = pTitle.querySelector('.title, [title], [aria-label]');
                        if (tNode) { title2 = tNode.getAttribute('aria-label') || tNode.getAttribute('title') || tNode.textContent.trim(); break; }
                        pTitle = pTitle.parentElement; depthT++;
                     }
                  }
                  var imgUrl2 = ''; var pImg = allLinks[l].parentElement; var depthI = 0;
                  while(pImg && depthI < 4) {
                     var iNode = pImg.querySelector('img');
                     if (iNode) { imgUrl2 = iNode.src || iNode.getAttribute('src'); break; }
                     pImg = pImg.parentElement; depthI++;
                  }
                  if (title2 && title2.trim() !== '') {
                    seenIds[listId2] = true;
                    playlists.push({ id: listId2, title: title2.replace(/\\n/g, '').trim(), thumbnailUrl: imgUrl2 || 'https://via.placeholder.com/150' });
                  }
                }
              }
            }

            if (playlists.length > 0) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'LIBRARY_UPDATE', payload: playlists }));
            }

          } catch (e) {}
        }, 2000);
      })();
      true;
    `;
  }
}
