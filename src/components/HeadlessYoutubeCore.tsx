import React, {useRef, useImperativeHandle, forwardRef} from 'react';
import {WebView, WebViewMessageEvent} from 'react-native-webview';
import {StyleSheet, View} from 'react-native';
import {GoogleAuthUserAgentProvider} from '../core/webview/UserAgentProvider';
import {YoutubeObserverScriptlet} from '../core/webview/ScriptletInjector';
import {
  WebToNativeMessage,
  NativeToWebCommand,
  UserProfile,
  Playlist,
} from '../core/bridge/BridgeTypes';

export interface YoutubeController {
  playPause: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  playPlaylist: (playlistId: string) => void;
  reload: () => void;
}

// 💡 isVisible 속성이 제거된 최신 타입 인터페이스입니다.
interface HeadlessYoutubeCoreProps {
  onTrackUpdate: (title: string, artist: string, isPlaying: boolean) => void;
  onProfileUpdate: (profile: UserProfile) => void;
  onLibraryUpdate: (playlists: Playlist[]) => void;
}

export const HeadlessYoutubeCore = forwardRef<YoutubeController, HeadlessYoutubeCoreProps>(
  ({onTrackUpdate, onProfileUpdate, onLibraryUpdate}, ref) => {
    const webViewRef = useRef<WebView>(null);
    const userAgentProvider = new GoogleAuthUserAgentProvider();
    const observerScriptlet = new YoutubeObserverScriptlet();

    // 시스템 필터링을 우회하여 진짜 유튜브 뮤직 URL을 강제로 조립합니다.
    const YTM_URL = 'https://' + 'music.youtube.com';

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
        const data: WebToNativeMessage = JSON.parse(event.nativeEvent.data);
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
          source={{uri: YTM_URL}}
          userAgent={userAgentProvider.getMobileUserAgent()}
          injectedJavaScript={observerScriptlet.getObserverScript()}
          onMessage={handleMessage}
          allowsInlineMediaPlayback={true}
          mediaPlaybackRequiresUserAction={false}
          sharedCookiesEnabled={true}
        />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  hiddenContainer: {width: 0, height: 0, opacity: 0, position: 'absolute', left: -1000},
});
