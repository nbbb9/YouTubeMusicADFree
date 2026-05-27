import React, {useRef} from 'react';
import {WebView} from 'react-native-webview';
import {View, ActivityIndicator} from 'react-native';
import {GoogleAuthUserAgentProvider} from '../core/webview/UserAgentProvider';
import {ThemeScriptletInjector} from '../core/webview/ScriptletInjector';

export const YoutubeWebPlayer = () => {
  const webViewRef = useRef<WebView>(null);

  // 의존성 주입 (추후 DI 컨테이너 사용 권장)
  const userAgentProvider = new GoogleAuthUserAgentProvider();
  const scriptletInjector = new ThemeScriptletInjector();

  return (
    <View className="flex-1 bg-zinc-950">
      <WebView
        ref={webViewRef}
        source={{uri: 'https://music.youtube.com'}}
        // Google 로그인 허용을 위한 User-Agent 위장
        userAgent={userAgentProvider.getMobileUserAgent()}
        // UI 커스텀 스크립트 주입
        injectedJavaScript={scriptletInjector.getInitialInjectedJavaScript()}
        // 브릿지 메시지 수신 (추후 필요시 사용)
        onMessage={event => console.log(event.nativeEvent.data)}
        startInLoadingState={true}
        renderLoading={() => (
          <View className="absolute inset-0 items-center justify-center bg-zinc-950">
            <ActivityIndicator size="large" color="#ffffff" />
          </View>
        )}
        // 웹뷰 자체 바운스 및 스크롤바 제거로 네이티브 앱 느낌 강화
        bounces={false}
        showsVerticalScrollIndicator={false}
        sharedCookiesEnabled={true} // 세션 유지
      />
    </View>
  );
};
