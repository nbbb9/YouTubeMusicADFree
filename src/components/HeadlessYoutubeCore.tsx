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
  onTrackUpdate: (title: string, artist: string, isPlaying: boolean) => void;
  onProfileUpdate: (profile: UserProfile) => void;
  onLibraryUpdate: (playlists: Playlist[]) => void;
}

export const HeadlessYoutubeCore = forwardRef<YoutubeController, HeadlessYoutubeCoreProps>(
  ({onTrackUpdate, onProfileUpdate, onLibraryUpdate}, ref) => {
    const webViewRef = useRef<WebView>(null);

    // 💡 수정 전 (www) -> 수정 후 (music)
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
        webViewRef.current?.injectJavaScript(
          `(function(){ var btn = document.querySelector('#play-pause-button'); if(btn) btn.click(); })(); true;`,
        );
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
      // 💡 핵심 수정: 강제 새로고침(window.location.href)을 폐기하고,
      // 가짜 버튼을 만들어 가상 마우스로 클릭(SPA 라우팅)하여 재생 화면으로 부드럽게 미끄러져 들어갑니다.
      playPlaylist: (playlistId: string) => {
        webViewRef.current?.injectJavaScript(`
          (function() {
            // 가상 마우스 이벤트 생성기
            function simulateRealClick(el) {
              if(!el) return false;
              el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
              return true;
            }

            // 1. 투명한 가짜 a 태그 생성 (경로는 반드시 /watch?list= 이어야 즉시 재생됩니다)
            var tempLink = document.createElement('a');
            tempLink.href = '/watch?list=${playlistId}';
            tempLink.style.display = 'none';
            document.body.appendChild(tempLink);
            
            // 2. 가상 마우스로 클릭하여 SPA 라우터 속이기
            simulateRealClick(tempLink);
            
            // 3. 흔적 지우기
            setTimeout(function() {
              if (tempLink.parentNode) tempLink.parentNode.removeChild(tempLink);
            }, 100);
          })();
          true;
        `);
      },
      reload: () => webViewRef.current?.reload(),

      // 💡 핵심 수정: 강제 새로고침(URL 변경) 대신 SPA 라우팅을 위한 가상 마우스 클릭 방식 사용
      navigateToLibrary: () => {
        webViewRef.current?.injectJavaScript(`
          (function() {
            function simulateRealClick(el) {
              if(!el) return false;
              el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
              return true;
            }

            var libBtn = document.querySelector('a[href*="/library/playlists"], a[href*="/library"]');
            if (libBtn) {
              simulateRealClick(libBtn);
            } else {
              // 버튼이 없다면(프리미엄 창에 갇혔다면) 로고를 먼저 눌러 탈출을 시도합니다.
              var logoBtn = document.querySelector('a[href="/"]');
              if (logoBtn) simulateRealClick(logoBtn);
            }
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
          onTrackUpdate(data.payload.title, data.payload.artist, data.payload.isPlaying);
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
