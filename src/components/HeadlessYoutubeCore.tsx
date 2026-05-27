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

    // 💡 모든 주소에서 music을 완전히 제외하고 www 기본 유튜브 도메인으로 교체
    const sourceConfig = useMemo(
      () => ({
        uri: ['https://', 'www.', 'youtube.', 'com'].join(''),
      }),
      [],
    );

    const injectedScript = useMemo(() => new YoutubeObserverScriptlet().getObserverScript(), []);
    const userAgentProvider = useMemo(() => new GoogleAuthUserAgentProvider(), []);

    useImperativeHandle(ref, () => ({
      playPause: () => {
        webViewRef.current?.injectJavaScript(`
          (function() {
            var video = document.querySelector('.video-stream');
            if (video) {
              if (video.paused) video.play();
              else video.pause();
            }
          })();
          true;
        `);
      },
      nextTrack: () => {
        webViewRef.current?.injectJavaScript(`
          (function() {
            var nextBtn = document.querySelector('.ytp-next-button');
            if (nextBtn) nextBtn.click();
          })();
          true;
        `);
      },
      prevTrack: () => {
        webViewRef.current?.injectJavaScript(`
          (function() {
            window.history.back();
          })();
          true;
        `);
      },
      // 💡 일반 유튜브의 재생목록 전체 재생 핸들러 적용
      playPlaylist: (playlistId: string) => {
        const playUrl = ['https://', 'www.', 'youtube.', 'com', '/playlist?list=', playlistId].join(
          '',
        );
        webViewRef.current?.injectJavaScript(`window.location.href = '${playUrl}'; true;`);
      },
      reload: () => webViewRef.current?.reload(),
      // 💡 영원님이 성공하신 일반 유튜브 재생목록 전용 엔드포인트 피드로 강제 이동
      navigateToLibrary: () => {
        const libraryUrl = ['https://', 'www.', 'youtube.', 'com', '/feed/playlists'].join('');
        webViewRef.current?.injectJavaScript(`window.location.href = '${libraryUrl}'; true;`);
      },
    }));

    const handleMessage = (event: WebViewMessageEvent) => {
      try {
        const rawData = JSON.parse(event.nativeEvent.data);
        if (rawData.type === 'DEBUG') {
          console.log('🛠 [스크래퍼 보고]:', rawData.payload);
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
