import React, {useRef} from 'react';
import {WebView} from 'react-native-webview';
import {View, ActivityIndicator} from 'react-native';
import {GoogleAuthUserAgentProvider} from '../core/webview/UserAgentProvider';
import {ThemeScriptletInjector} from '../core/webview/ScriptletInjector';

export const YoutubeWebPlayer = () => {
  const webViewRef = useRef<WebView>(null);

  const userAgentProvider = new GoogleAuthUserAgentProvider();
  const scriptletInjector = new ThemeScriptletInjector();

  return (
    <View className="flex-1 bg-zinc-950">
      <WebView
        ref={webViewRef}
        // 정확한 유튜브 뮤직 공식 URL
        source={{uri: 'https://music.youtube.com'}}
        userAgent={userAgentProvider.getMobileUserAgent()}
        injectedJavaScript={scriptletInjector.getInitialInjectedJavaScript()}
        onMessage={event => console.log(event.nativeEvent.data)}
        startInLoadingState={true}
        renderLoading={() => (
          <View className="absolute inset-0 items-center justify-center bg-zinc-950">
            <ActivityIndicator size="large" color="#ffffff" />
          </View>
        )}
        bounces={false}
        showsVerticalScrollIndicator={false}
        sharedCookiesEnabled={true}
      />
    </View>
  );
};
