import React, {useRef, useImperativeHandle, forwardRef, useMemo} from 'react';
import {WebView, WebViewMessageEvent} from 'react-native-webview';
import {StyleSheet, View} from 'react-native';
import {GoogleAuthUserAgentProvider} from '../core/webview/UserAgentProvider';
import {YoutubeObserverScriptlet} from '../core/webview/ScriptletInjector';
import {WebToNativeMessage, UserProfile, Playlist} from '../core/bridge/BridgeTypes';

export interface YoutubeController {
  playPause: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  playPlaylist: (playlistId: string) => void;
  reload: () => void;
  navigateToLibrary: () => void;
}

interface HeadlessYoutubeCoreProps {
  // coverUrl 파라미터 추가!
  onTrackUpdate: (title: string, artist: string, isPlaying: boolean, coverUrl: string) => void;
  onProfileUpdate: (profile: UserProfile) => void;
  onLibraryUpdate: (playlists: Playlist[]) => void;
}

export const HeadlessYoutubeCore = forwardRef<YoutubeController, HeadlessYoutubeCoreProps>(
  ({onTrackUpdate, onProfileUpdate, onLibraryUpdate}, ref) => {
    const webViewRef = useRef<WebView>(null);

    const sourceConfig = useMemo(
      () => ({
        uri: ['https://', 'music.', 'youtube.', 'com'].join(''),
      }),
      [],
    );

    const injectedScript = useMemo(() => new YoutubeObserverScriptlet().getObserverScript(), []);
    const userAgentProvider = useMemo(() => new GoogleAuthUserAgentProvider(), []);

    useImperativeHandle(ref, () => ({
      playPause: () => {
        webViewRef.current?.injectJavaScript(`
          (function(){ 
            var video = document.querySelector('video');
            if (video) { if (video.paused) video.play(); else video.pause(); }
            else { var btn = document.querySelector('#play-pause-button'); if(btn) btn.click(); }
          })(); true;
        `);
      },
      nextTrack: () => {
        webViewRef.current?.injectJavaScript(
          `(function(){ var btn = document.querySelector('.next-button'); if(btn) btn.click(); })(); true;`,
        );
      },
      prevTrack: () => {
        webViewRef.current?.injectJavaScript(
          `(function(){ var btn = document.querySelector('.previous-button'); if(btn) btn.click(); })(); true;`,
        );
      },

      // 💡 핵심 픽스: DOM 탐색을 폐기하고, SPA 라우터 하이재킹으로 플레이어 화면에 다이렉트 진입합니다.
      playPlaylist: (playlistId: string) => {
        console.log('📱 [앱 -> 웹뷰] 재생 명령 호출됨! Playlist ID:', playlistId);

        webViewRef.current?.injectJavaScript(`
          (function() {
            var isMix = ('${playlistId}'.indexOf('RD') === 0 && '${playlistId}'.length >= 13);
            var routePath = isMix
                ? '/watch?v=' + '${playlistId}'.substring(2, 13) + '&list=' + '${playlistId}'
                : '/watch?list=' + '${playlistId}'; // 일반 목록도 /watch 로 직행하여 큐 로드

            // 완벽한 규격의 가짜 링크를 생성하여 유튜브 라우터를 속입니다. (새로고침 방지)
            var tempLink = document.createElement('a');
            tempLink.className = 'yt-simple-endpoint'; 
            tempLink.href = routePath;
            tempLink.style.display = 'none';
            document.body.appendChild(tempLink);
            
            var clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true, view: window });
            tempLink.dispatchEvent(clickEvent);
            
            setTimeout(function() { tempLink.remove(); }, 100);
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'DEBUG', payload: '🚀 [SPA 하이재킹] 플레이어 다이렉트 진입: ' + routePath }));
          })();
          true;
        `);
      },

      reload: () => webViewRef.current?.reload(),

      // 보관함 이동 탭 역시 새로고침 없이 부드럽게 SPA로 이동합니다.
      navigateToLibrary: () => {
        webViewRef.current?.injectJavaScript(`
          (function() {
            var tempLink = document.createElement('a');
            tempLink.className = 'yt-simple-endpoint';
            tempLink.href = '/library/playlists';
            tempLink.style.display = 'none';
            document.body.appendChild(tempLink);
            
            var clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true, view: window });
            tempLink.dispatchEvent(clickEvent);
            
            setTimeout(function() { tempLink.remove(); }, 100);
          })();
          true;
        `);
      },
    }));

    const handleMessage = (event: WebViewMessageEvent) => {
      try {
        const rawData = JSON.parse(event.nativeEvent.data);
        if (rawData.type === 'DEBUG') {
          console.log('🛠 [스크래퍼]:', rawData.payload);
          return;
        }

        const data = rawData as WebToNativeMessage;
        if (data.type === 'TRACK_UPDATE')
          onTrackUpdate(
            data.payload.title,
            data.payload.artist,
            data.payload.isPlaying,
            data.payload.coverUrl,
          );
        else if (data.type === 'PROFILE_UPDATE') onProfileUpdate(data.payload);
        else if (data.type === 'LIBRARY_UPDATE') onLibraryUpdate(data.payload);
      } catch (error) {}
    };

    return (
      <View style={styles.hiddenContainer}>
        <WebView
          ref={webViewRef}
          source={sourceConfig}
          userAgent={userAgentProvider.getDesktopUserAgent()}
          injectedJavaScript={injectedScript}
          injectedJavaScriptForMainFrameOnly={true}
          onMessage={handleMessage}
          allowsInlineMediaPlayback={true}
          mediaPlaybackRequiresUserAction={false}
          sharedCookiesEnabled={true}
          thirdPartyCookiesEnabled={true}
          setSupportMultipleWindows={false}
          javaScriptEnabled={true}
          domStorageEnabled={true}
        />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  hiddenContainer: {
    width: 1000,
    height: 1000,
    opacity: 0.01,
    position: 'absolute',
    left: -5000,
    top: -5000,
  },
});
