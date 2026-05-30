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
          payload: '🚀 YT Music 스크립트 5.3 (먹통 결함 픽스 및 완전 덤프)!' 
        }));

        var noPlaylistCount = 0;

        function simulateRealClick(element) {
          if (!element) return false;
          var clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true, view: window });
          element.dispatchEvent(clickEvent);
          return true;
        }

        setInterval(function() {
          try {
            var currentPath = window.location.pathname || '';

            // 1. 하드 업셀 탈출
            if (currentPath.indexOf('musicpremium') !== -1) {
               var logoBtn = document.querySelector('ytmusic-nav-bar a[href="/"], a[title*="YouTube Music"], a[href="/"]');
               if (logoBtn) {
                  simulateRealClick(logoBtn);
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'DEBUG', payload: '🚨 프리미엄 탈출! 로고를 가상 마우스로 클릭했습니다.' }));
               }
               return; 
            }

            // 💡 2. 홈 화면 자동 네비게이션 (결함 수정: 실패 시 return 금지)
            if (currentPath === '/') {
               var libBtn = document.querySelector('a[href*="/library/playlists"], a[href*="/library"]');
               if (libBtn) {
                  simulateRealClick(libBtn);
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'DEBUG', payload: '🏠 홈 화면 감지! 보관함 탭을 가상 마우스로 클릭합니다.' }));
                  return; // 성공했을 때만 라우팅 대기를 위해 return
               } else {
                  // 실패 시 침묵하지 않고 강제 덤프 출력
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'DEBUG', payload: '❓ [홈 화면] 보관함 버튼이 안 보입니다. 계정 정보를 스캔합니다.' }));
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

            // 💡 4. 계정 프로필 정보 및 강제 덤프
            var signInBtn = document.querySelector('a[href*="ServiceLogin"], a[aria-label*="로그인"], yt-button-renderer[aria-label*="로그인"]');
            var profileImg = document.querySelector('ytmusic-settings-button img, img.ytmusic-settings-button');
            
            if (!profileImg) {
               var allImgs = document.querySelectorAll('img');
               for (var k = 0; k < allImgs.length; k++) {
                  if (allImgs[k].src && (allImgs[k].src.indexOf('ggpht.com') !== -1 || allImgs[k].src.indexOf('googleusercontent.com') !== -1)) { 
                     profileImg = allImgs[k]; 
                     break; 
                  }
               }
            }

            if (signInBtn) {
               window.ReactNativeWebView.postMessage(JSON.stringify({ 
                 type: 'DEBUG', payload: '⚠️ [로그아웃 상태] 구글 보안 정책으로 로그인이 풀려있습니다.' 
               }));
            } else if (profileImg) {
               window.ReactNativeWebView.postMessage(JSON.stringify({
                 type: 'PROFILE_UPDATE',
                 payload: { name: profileImg.getAttribute('alt') || '내 계정', avatarUrl: profileImg.src }
               }));
            } else {
               var navBar = document.querySelector('ytmusic-nav-bar');
               var navText = navBar ? navBar.innerHTML.replace(/\\n/g, '').replace(/"/g, "'").substring(0, 200) : '네비게이션 태그 없음';
               window.ReactNativeWebView.postMessage(JSON.stringify({ 
                 type: 'DEBUG', payload: '❓ [계정 탐색 실패] 우측 상단 구조: ' + navText 
               }));
            }

            // 5. 플레이어 상태 파싱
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

            // 6. 보관함 정밀 파싱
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
              noPlaylistCount = 0; 
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'LIBRARY_UPDATE', payload: playlists }));
            } else {
              noPlaylistCount++;
              if (noPlaylistCount % 3 === 0) {
                 window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'DEBUG', payload: '⏳ [탐색 대기] 경로: ' + currentPath }));
              }
            }
          } catch (e) {}
        }, 2000);
      })();
      true;
    `;
  }
}
