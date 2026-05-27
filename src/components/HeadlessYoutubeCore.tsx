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
}

interface HeadlessYoutubeCoreProps {
  onTrackUpdate: (title: string, artist: string, isPlaying: boolean) => void;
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
      playPause: () => webViewRef.current?.postMessage(JSON.stringify({type: 'PLAY_PAUSE'})),
      nextTrack: () => webViewRef.current?.postMessage(JSON.stringify({type: 'NEXT'})),
      prevTrack: () => webViewRef.current?.postMessage(JSON.stringify({type: 'PREV'})),
      playPlaylist: (playlistId: string) =>
        webViewRef.current?.postMessage(
          JSON.stringify({type: 'PLAY_PLAYLIST', payload: {playlistId}}),
        ),
      reload: () => webViewRef.current?.reload(),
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
          onMessage={handleMessage}
          allowsInlineMediaPlayback={true}
          mediaPlaybackRequiresUserAction={false}
          // 💡 무한 새로고침을 막는 3대 필수 보안/쿠키 설정입니다.
          sharedCookiesEnabled={true}
          thirdPartyCookiesEnabled={true}
          setSupportMultipleWindows={false}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          onNavigationStateChange={nav =>
            console.log(
              '🌐 https://www.collinsdictionary.com/dictionary/korean-english/%EC%9D%B4%EB%8F%99: ',
              nav.url,
            )
          }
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
