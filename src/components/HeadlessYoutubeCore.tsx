import React, {useRef} from 'react';
import {WebView, WebViewMessageEvent} from 'react-native-webview';
import {StyleSheet, View} from 'react-native';
import {GoogleAuthUserAgentProvider} from '../core/webview/UserAgentProvider';
import {YoutubeObserverScriptlet} from '../core/webview/ScriptletInjector';
import {WebToNativeMessage} from '../core/bridge/BridgeTypes';

interface HeadlessYoutubeCoreProps {
  onTrackUpdate: (title: string, artist: string, isPlaying: boolean) => void;
  isVisible: boolean; // 구글 로그인을 위해 잠시 띄울 때 사용하는 플래그
}

export const HeadlessYoutubeCore: React.FC<HeadlessYoutubeCoreProps> = ({
  onTrackUpdate,
  isVisible,
}) => {
  const webViewRef = useRef<WebView>(null);

  const userAgentProvider = new GoogleAuthUserAgentProvider();
  const observerScriptlet = new YoutubeObserverScriptlet();

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data: WebToNativeMessage = JSON.parse(event.nativeEvent.data);
      if (data.type === 'TRACK_UPDATE') {
        onTrackUpdate(data.payload.title, data.payload.artist, data.payload.isPlaying);
      }
    } catch (error) {
      console.error('Bridge Message Parse Error:', error);
    }
  };

  return (
    <View style={isVisible ? styles.visibleContainer : styles.hiddenContainer}>
      <WebView
        ref={webViewRef}
        source={{uri: 'https://music.youtube.com'}} // 정확한 공식 URL
        userAgent={userAgentProvider.getMobileUserAgent()}
        injectedJavaScript={observerScriptlet.getObserverScript()}
        onMessage={handleMessage}
        allowsInlineMediaPlayback={true} // 백그라운드 오디오 재생 필수 옵션
        mediaPlaybackRequiresUserAction={false}
        sharedCookiesEnabled={true}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  // 평소에는 화면 밖으로 치워버리거나 크기를 0으로 만들어 메모리만 점유하게 합니다.
  hiddenContainer: {
    width: 0,
    height: 0,
    opacity: 0,
    position: 'absolute',
    left: -1000,
  },
  // 로그인이나 초기 설정 시 전체 화면으로 보여줍니다.
  visibleContainer: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
});
