import React, {forwardRef, useCallback, useImperativeHandle, useMemo, useRef} from 'react';
import {StyleSheet, View} from 'react-native';
import {WebView} from 'react-native-webview';
import type {
  ShouldStartLoadRequest,
  WebViewMessageEvent,
} from 'react-native-webview/lib/WebViewTypes';

import {GOOGLE_SIGN_IN_URL, HEADLESS_VIEWPORT, YT_HOME, YT_LIBRARY_URL, YT_ORIGIN} from '@/config';
import type {
  AccountOption,
  Diagnostics,
  Playlist,
  PlaylistTracksPayload,
  SessionVerdict,
  TrackState,
  UserProfile,
  YoutubeController,
} from '@/types';

import {parseWebMessage} from './messageParser';
import {AdBlockScriptlet, BridgeScriptlet} from './scriptlets';
import type {AdManifestStrategy} from './scriptlets';
import {evaluateInWebViews} from './nativeWebView';
import {ScriptletRegistry} from './scriptlets';
import {GoogleAuthUserAgentProvider} from './userAgent';

export interface HeadlessYoutubeCoreProps {
  /** 광고 편성 처리 방식. 바뀌면 다음 문서 로드부터 적용된다. */
  adManifestStrategy: AdManifestStrategy;
  /** true 면 로그인용으로 전면에 노출된다. 평소에는 화면 밖에서 오디오만 담당. */
  visible: boolean;
  /** 노출 시 상단 헤더에 가려지지 않도록 비워 둘 높이(px). */
  visibleTopInset?: number;
  onTrack(track: TrackState): void;
  onProfile(profile: UserProfile): void;
  onLibrary(playlists: Playlist[]): void;
  onPlaylistTracks(payload: PlaylistTracksPayload): void;
  onAdBlocked(count: number): void;
  /** 이 기기에 로그인된 계정들. 목록을 요청했을 때만 온다. */
  onAccounts(accounts: AccountOption[]): void;
  /** 세션 확인 결과. 확정됐을 때 한 번만 온다. */
  onSession(verdict: SessionVerdict): void;
  onDiagnostics(diagnostics: Diagnostics): void;
  /** 현재 로드된 주소가 바뀔 때마다 호출된다. 로그인 완료 판정에 쓴다. */
  onNavigate(url: string): void;
  onReady(): void;
}

/**
 * YouTube Music 웹앱을 구동하는 단 하나의 WebView.
 *
 * 로그인 전용 WebView 를 따로 두지 않는다. 인스턴스가 하나면 쿠키 동기화 문제도,
 * "로그인 후 2초 뒤 reload" 같은 타이밍 땜질도 애초에 생기지 않는다.
 */
export const HeadlessYoutubeCore = forwardRef<YoutubeController, HeadlessYoutubeCoreProps>(
  (
    {
      visible,
      visibleTopInset = 0,
      onTrack,
      onProfile,
      onLibrary,
      onPlaylistTracks,
      onAdBlocked,
      onAccounts,
      onSession,
      onDiagnostics,
      onNavigate,
      onReady,
      adManifestStrategy,
    },
    ref,
  ) => {
    const webViewRef = useRef<WebView>(null);

    /*
     * 첫 진입은 내 재생목록 화면.
     * 로그인 여부가 바로 드러나고, 앱이 첫 화면에서 필요로 하는 데이터이기도 하다.
     */
    const source = useMemo(() => ({uri: YT_LIBRARY_URL}), []);
    /*
     * 광고 편성 방식이 바뀌면 주입 내용도 새로 만든다.
     * 다음 문서 로드부터 적용된다 —— 곡을 고를 때마다 문서를 다시 받으므로
     * 첫 곡이 끝나고 방식이 바뀌면 그 다음 곡에 곧바로 반영된다.
     */
    const scriptlets = useMemo(
      () =>
        new ScriptletRegistry([
          new AdBlockScriptlet({manifestStrategy: adManifestStrategy}),
          new BridgeScriptlet(),
        ]),
      [adManifestStrategy],
    );
    const userAgents = useMemo(() => new GoogleAuthUserAgentProvider(), []);

    /*
     * 로그인은 Android Chrome UA, 재생은 데스크톱 UA.
     *
     * 모바일 UA 로는 YouTube 가 비프리미엄 계정의 웹 재생을 1초 만에 정지시키고
     * /musicpremium 으로 유도한다(실기기 로그로 확인). 데스크톱 웹은 비프리미엄도
     * 광고와 함께 재생을 허용하므로, 재생은 반드시 데스크톱 UA 여야 한다.
     *
     * 반대로 로그인은 데스크톱 UA 로 하면 구글이 임베디드 WebView 로 탐지해 차단한다.
     * 그래서 두 UA 를 상황에 따라 갈아 끼운다.
     */
    const userAgent = visible ? userAgents.getSignInUserAgent() : userAgents.getDesktopUserAgent();

    /**
     * 웹뷰 안의 브릿지 API 를 호출한다. 브릿지가 아직 없으면 조용히 무시된다.
     *
     * RN 의 injectJavaScript 를 쓰지 않는다. 그쪽은 UIManager 의 뷰 커맨드 큐를
     * 타는데, 액티비티가 멈춰 있으면 그 큐가 흐르지 않아 명령이 사라진다 ——
     * 잠금화면·알림의 재생 컨트롤이 백그라운드에서 먹지 않던 원인이었다
     * (실기기 추적: 페이지 타이머는 정상, 주입만 미도달).
     */
    const call = useCallback((method: string, ...args: unknown[]) => {
      const argList = args.map(arg => JSON.stringify(arg)).join(',');
      evaluateInWebViews(`try{window.__YTM&&window.__YTM.${method}(${argList});}catch(e){};true;`);
    }, []);

    /**
     * 로그인 중에는 웹뷰가 accounts.google.com 에 가 있다. 그 상태에서 브릿지의
     * SPA 라우팅을 호출하면 구글 도메인 안에서 움직이므로, 도메인을 먼저 확인하고
     * 필요하면 절대 주소로 되돌아온다.
     */
    const navigate = useCallback((bridgeCall: string, absoluteUrl: string) => {
      webViewRef.current?.injectJavaScript(`
        try {
          if (window.location.hostname.indexOf('youtube.com') !== -1 && window.__YTM) { ${bridgeCall} }
          else { window.location.href = ${JSON.stringify(absoluteUrl)}; }
        } catch (e) {}
        true;
      `);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        toggle: () => call('toggle'),
        pause: () => call('pause'),
        next: () => call('next'),
        prev: () => call('prev'),
        seek: seconds => call('seek', seconds),
        setVolume: level => call('setVolume', level),
        playPlaylist: playlistId => call('playPlaylist', playlistId),
        openPlaylist: playlistId => call('openPlaylist', playlistId),
        playTrack: (videoId, playlistId) => call('playTrack', videoId, playlistId),
        requestAccounts: () => call('requestAccounts'),
        /*
         * 계정 전환은 SPA 라우팅이 아니라 전체 이동이다. 서버가 세션을 갈아 주는
         * 왕복이라 문서를 새로 받아야 한다 —— 브릿지도 그때 다시 살아난다.
         */
        switchAccount: signinUrl => call('switchAccount', signinUrl),
        resync: () => call('resync'),
        nudge: () => call('nudge'),
        reload: () => webViewRef.current?.reload(),
        openLibrary: () => navigate('window.__YTM.openLibrary();', YT_LIBRARY_URL),
        /*
         * SPA 라우팅이 아니라 항상 전체 로드다. 로그인 진입/이탈 시에만 호출되는데,
         * 그 순간 User-Agent 가 바뀌므로 반드시 새 요청이 나가야 새 UA 가 적용된다.
         * (이미 같은 주소에 있어도 location.href 재대입은 리로드를 일으킨다.)
         */
        goHome: () => {
          webViewRef.current?.injectJavaScript(
            `window.location.href=${JSON.stringify(YT_HOME)};true;`,
          );
        },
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
          case 'PLAYLIST_TRACKS':
            onPlaylistTracks(message.payload);
            break;
          case 'SESSION':
            onSession(message.payload);
            break;
          case 'ACCOUNTS':
            onAccounts(message.payload);
            break;
          case 'ADBLOCK':
            onAdBlocked(message.payload.blocked);
            break;
          case 'DIAG':
            onDiagnostics(message.payload);
            if (__DEV__) {
              console.log('[YTM] 진단', message.payload);
            }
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
      [
        onTrack,
        onProfile,
        onLibrary,
        onPlaylistTracks,
        onAccounts,
        onSession,
        onAdBlocked,
        onDiagnostics,
        onReady,
      ],
    );

    /**
     * 이동을 허용할지 결정하는 유일한 관문.
     * intent://, market:// 같은 스킴은 유튜브 앱으로 튕겨나가게 만든다. 전부 막는다.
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
          onNavigationStateChange={({url}) => onNavigate(url)}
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
            if (nativeEvent.url.startsWith(YT_ORIGIN)) {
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
