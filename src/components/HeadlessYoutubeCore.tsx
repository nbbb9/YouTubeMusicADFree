import React, {forwardRef, useCallback, useImperativeHandle, useMemo, useRef} from 'react';
import {StyleSheet, View} from 'react-native';
import {WebView} from 'react-native-webview';
import type {
  ShouldStartLoadRequest,
  WebViewMessageEvent,
} from 'react-native-webview/lib/WebViewTypes';

import {
  GOOGLE_SIGN_IN_URL,
  HEADLESS_VIEWPORT,
  YT_MUSIC_HOME,
  YT_MUSIC_LIBRARY_PATH,
  YT_MUSIC_ORIGIN,
} from '../core/config/AppConfig';
import {
  parseWebMessage,
  type Playlist,
  type TrackState,
  type UserProfile,
} from '../core/bridge/BridgeTypes';
import {ScriptletRegistry} from '../core/webview/scriptlets';
import {GoogleAuthUserAgentProvider} from '../core/webview/UserAgentProvider';

/** 앱 UI 가 재생 엔진에 내릴 수 있는 명령의 전부. */
export interface YoutubeController {
  toggle(): void;
  next(): void;
  prev(): void;
  seek(seconds: number): void;
  playPlaylist(playlistId: string): void;
  openLibrary(): void;
  goHome(): void;
  openSignIn(): void;
  reload(): void;
  resync(): void;
}

interface HeadlessYoutubeCoreProps {
  /** true 면 로그인용으로 전면에 노출된다. 평소에는 화면 밖에서 오디오만 담당. */
  visible: boolean;
  /** 노출 시 상단 헤더에 가려지지 않도록 비워 둘 높이(px). */
  visibleTopInset?: number;
  onTrack(track: TrackState): void;
  onProfile(profile: UserProfile): void;
  onLibrary(playlists: Playlist[]): void;
  onAdBlocked(count: number): void;
  onReady(): void;
}

/**
 * YouTube Music 웹앱을 구동하는 단 하나의 WebView.
 *
 * 로그인 전용 WebView 를 따로 두지 않는다. 인스턴스가 하나면 쿠키 동기화 문제도,
 * "로그인 후 2초 뒤 reload" 같은 타이밍 땜질도 애초에 생기지 않는다.
 */
export const HeadlessYoutubeCore = forwardRef<YoutubeController, HeadlessYoutubeCoreProps>(
  ({visible, visibleTopInset = 0, onTrack, onProfile, onLibrary, onAdBlocked, onReady}, ref) => {
    const webViewRef = useRef<WebView>(null);

    const source = useMemo(() => ({uri: YT_MUSIC_HOME}), []);
    const userAgent = useMemo(() => new GoogleAuthUserAgentProvider().getDesktopUserAgent(), []);
    const scriptlets = useMemo(() => new ScriptletRegistry(), []);

    /** 웹뷰 안의 브릿지 API 를 호출한다. 브릿지가 아직 없으면 조용히 무시된다. */
    const call = useCallback((method: string, ...args: unknown[]) => {
      const argList = args.map(arg => JSON.stringify(arg)).join(',');
      webViewRef.current?.injectJavaScript(
        `try{window.__YTM&&window.__YTM.${method}(${argList});}catch(e){};true;`,
      );
    }, []);

    /**
     * 로그인 중에는 웹뷰가 accounts.google.com 에 가 있다. 그 상태에서 브릿지의
     * SPA 라우팅을 호출하면 구글 도메인 안에서 움직이므로, 도메인을 먼저 확인하고
     * 필요하면 절대 주소로 되돌아온다.
     */
    const navigate = useCallback((bridgeCall: string, absoluteUrl: string) => {
      webViewRef.current?.injectJavaScript(`
        try {
          if (window.location.hostname === 'music.youtube.com' && window.__YTM) { ${bridgeCall} }
          else { window.location.href = ${JSON.stringify(absoluteUrl)}; }
        } catch (e) {}
        true;
      `);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        toggle: () => call('toggle'),
        next: () => call('next'),
        prev: () => call('prev'),
        seek: seconds => call('seek', seconds),
        playPlaylist: playlistId => call('playPlaylist', playlistId),
        resync: () => call('resync'),
        reload: () => webViewRef.current?.reload(),
        openLibrary: () =>
          navigate('window.__YTM.openLibrary();', YT_MUSIC_ORIGIN + YT_MUSIC_LIBRARY_PATH),
        goHome: () => navigate('window.__YTM.goHome();', YT_MUSIC_HOME),
        openSignIn: () => {
          webViewRef.current?.injectJavaScript(
            `window.location.href=${JSON.stringify(GOOGLE_SIGN_IN_URL)};true;`,
          );
        },
      }),
      [call, navigate],
    );

    const handleMessage = useCallback(
      (event: WebViewMessageEvent) => {
        const message = parseWebMessage(event.nativeEvent.data);
        if (!message) {
          return;
        }

        switch (message.type) {
          case 'TRACK':
            onTrack(message.payload);
            break;
          case 'PROFILE':
            onProfile(message.payload);
            break;
          case 'LIBRARY':
            onLibrary(message.payload);
            break;
          case 'ADBLOCK':
            onAdBlocked(message.payload.blocked);
            break;
          case 'READY':
            onReady();
            break;
          case 'LOG':
            if (__DEV__) {
              console.log('[YTM]', message.payload);
            }
            break;
        }
      },
      [onTrack, onProfile, onLibrary, onAdBlocked, onReady],
    );

    /**
     * intent://, market:// 같은 스킴은 YouTube 앱으로 튕겨나가게 만든다. 전부 막는다.
     */
    const handleShouldStartLoad = useCallback((request: ShouldStartLoadRequest) => {
      const {url} = request;
      return url.startsWith('https://') || url.startsWith('http://') || url === 'about:blank';
    }, []);

    return (
      <View
        style={visible ? [styles.visible, {top: visibleTopInset}] : styles.headless}
        pointerEvents={visible ? 'auto' : 'none'}>
        <WebView
          ref={webViewRef}
          source={source}
          userAgent={userAgent}
          // 광고 차단 후킹은 페이지 스크립트보다 먼저 걸려야 의미가 있다.
          injectedJavaScriptBeforeContentLoaded={scriptlets.getDocumentStartSource()}
          injectedJavaScriptBeforeContentLoadedForMainFrameOnly
          injectedJavaScript={scriptlets.getOnLoadSource()}
          injectedJavaScriptForMainFrameOnly
          onMessage={handleMessage}
          onShouldStartLoadWithRequest={handleShouldStartLoad}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          domStorageEnabled
          javaScriptEnabled
          cacheEnabled
          setSupportMultipleWindows={false}
          originWhitelist={['https://*', 'http://*']}
          onError={({nativeEvent}) => console.warn('[YTM] WebView 오류:', nativeEvent.description)}
          onHttpError={({nativeEvent}) => {
            if (nativeEvent.url.startsWith(YT_MUSIC_ORIGIN)) {
              console.warn('[YTM] HTTP', nativeEvent.statusCode, nativeEvent.url);
            }
          }}
        />
      </View>
    );
  },
);

HeadlessYoutubeCore.displayName = 'HeadlessYoutubeCore';

const styles = StyleSheet.create({
  /**
   * 화면 밖. opacity 를 0 이 아닌 0.01 로 두는 이유는 Android 가 완전 투명한 뷰의
   * 렌더링을 건너뛰면서 미디어 파이프라인까지 멈추는 경우가 있기 때문.
   */
  headless: {
    position: 'absolute',
    left: -9999,
    top: -9999,
    width: HEADLESS_VIEWPORT.width,
    height: HEADLESS_VIEWPORT.height,
    opacity: 0.01,
  },
  visible: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    opacity: 1,
  },
});
