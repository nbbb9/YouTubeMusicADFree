import React, {useRef, useImperativeHandle, forwardRef} from 'react';
import {WebView, WebViewMessageEvent} from 'react-native-webview';
import {StyleSheet, View} from 'react-native';
import {GoogleAuthUserAgentProvider} from '../core/webview/UserAgentProvider';
import {YoutubeObserverScriptlet} from '../core/webview/ScriptletInjector';
import {WebToNativeMessage, NativeToWebCommand} from '../core/bridge/BridgeTypes';

// 부모 컴포넌트(HomeScreen)에 노출할 컨트롤러 인터페이스
export interface YoutubeController {
  playPause: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
}

interface HeadlessYoutubeCoreProps {
  onTrackUpdate: (title: string, artist: string, isPlaying: boolean) => void;
  isVisible: boolean;
}

export const HeadlessYoutubeCore = forwardRef<YoutubeController, HeadlessYoutubeCoreProps>(
  ({onTrackUpdate, isVisible}, ref) => {
    const webViewRef = useRef<WebView>(null);
    const userAgentProvider = new GoogleAuthUserAgentProvider();
    const observerScriptlet = new YoutubeObserverScriptlet();

    // 부모 컴포넌트에서 호출할 수 있도록 메서드 연결 (명령 전송)
    useImperativeHandle(ref, () => ({
      playPause: () => {
        const cmd: NativeToWebCommand = {type: 'PLAY_PAUSE'};
        webViewRef.current?.postMessage(JSON.stringify(cmd));
      },
      nextTrack: () => {
        const cmd: NativeToWebCommand = {type: 'NEXT'};
        webViewRef.current?.postMessage(JSON.stringify(cmd));
      },
      prevTrack: () => {
        const cmd: NativeToWebCommand = {type: 'PREV'};
        webViewRef.current?.postMessage(JSON.stringify(cmd));
      },
    }));

    // 웹뷰로부터 메시지 수신
    const handleMessage = (event: WebViewMessageEvent) => {
      try {
        const data: WebToNativeMessage = JSON.parse(event.nativeEvent.data);
        if (data.type === 'TRACK_UPDATE') {
          onTrackUpdate(data.payload.title, data.payload.artist, data.payload.isPlaying);
        }
      } catch (error) {}
    };

    return (
      <View style={isVisible ? styles.visibleContainer : styles.hiddenContainer}>
        <WebView
          ref={webViewRef}
          source={{uri: 'https://music.youtube.com'}}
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
  visibleContainer: {flex: 1, width: '100%', height: '100%'},
});
