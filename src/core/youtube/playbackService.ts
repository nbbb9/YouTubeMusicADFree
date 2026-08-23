import {DeviceEventEmitter, NativeModules, PermissionsAndroid, Platform} from 'react-native';

import {resumeWebViews} from './nativeWebView';

/**
 * 안드로이드 포그라운드 서비스 + 미디어 알림 제어.
 *
 * 소리는 WebView 가 낸다. 이 서비스는 두 가지를 맡는다.
 *   1. 앱이 살아 있게 유지 —— 화면을 끄거나 홈으로 나가도 OS 가 회수하지 않는다.
 *   2. 알림·잠금화면의 재생 컨트롤 —— 버튼이 눌리면 이벤트로 되돌아온다.
 */
interface PlaybackServiceModule {
  start(title: string, artist: string, artworkUrl: string, isPlaying: boolean): void;
  stop(): void;
}

/** 알림·잠금화면·이어폰 버튼이 보내오는 명령. */
export type PlaybackCommand = 'toggle' | 'next' | 'prev';

const nativeModule: PlaybackServiceModule | undefined = NativeModules.PlaybackService as
  | PlaybackServiceModule
  | undefined;

const EVENT_NAME = 'PlaybackServiceCommand';

/** Android 13+ 는 알림 권한이 없으면 포그라운드 서비스 알림이 뜨지 않는다. */
export async function ensureNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Platform.Version < 33) {
    return;
  }
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  } catch {
    // 거부해도 재생 자체는 된다. 알림 컨트롤만 안 보인다.
  }
}

/**
 * 재생 상태를 알린다.
 * 곡이나 재생/정지 상태가 바뀔 때마다 불러도 된다 —— 알림 내용만 갱신된다.
 */
export interface NowPlaying {
  title: string;
  artist: string;
  /** 잠금화면·미디어 패널에 띄울 그림. 없으면 빈 문자열. */
  artworkUrl: string;
  isPlaying: boolean;
}

export function updatePlaybackNotification(nowPlaying: NowPlaying): void {
  nativeModule?.start(
    nowPlaying.title,
    nowPlaying.artist,
    nowPlaying.artworkUrl,
    nowPlaying.isPlaying,
  );
}

export function stopPlaybackService(): void {
  nativeModule?.stop();
}

/**
 * 알림·잠금화면·이어폰의 재생 컨트롤을 구독한다.
 *
 * 네이티브는 소리를 직접 다루지 않으므로 버튼이 눌리면 여기로 넘어오고,
 * 실제 조작은 WebView 안의 플레이어에게 전달된다.
 */
export function subscribeToPlaybackCommands(
  handler: (command: PlaybackCommand) => void,
): () => void {
  if (!nativeModule) {
    return () => {};
  }

  /*
   * DeviceEventEmitter 를 쓴다. 네이티브가 RCTDeviceEventEmitter 로 쏘기 때문이다.
   * NativeEventEmitter(module) 조합은 신아키텍처(TurboModule interop)에서
   * 레거시 모듈의 이벤트를 못 받는다 —— 실기기에서 네이티브는 발신하는데
   * JS 리스너가 조용한 것으로 확인했다.
   */
  const subscription = DeviceEventEmitter.addListener(EVENT_NAME, (command: string) => {
    if (command !== 'toggle' && command !== 'next' && command !== 'prev') {
      return;
    }

    /*
     * 조작하기 전에 웹뷰부터 깨운다.
     *
     * 백그라운드에서는 이벤트가 여기까지 멀쩡히 도착하는데도 아무 일이 일어나지
     * 않았다. 실기기 추적 결과, 끊기는 곳은 마지막 한 칸이었다 —— 크로미움이
     * 잠재운 웹뷰에는 injectJavaScript 가 닿지 않는다(네이티브·JS 로그는 모두
     * 찍히는데 웹뷰 안의 로그만 없었다).
     *
     * 깨우기와 조작 모두 UI 스레드 큐를 타므로, 여기서 순서대로 부르면
     * 웹뷰가 깨어난 뒤에 명령이 실행된다. 재생 유지(nudge)가 쓰는 것과 같은 순서다.
     */
    /*
     * 조작하기 전에 웹뷰부터 깨운다. 재생 유지(nudge)가 쓰는 것과 같은 순서다.
     * 명령 자체는 handler 가 세션 상태를 거쳐 웹뷰로 보낸다.
     */
    resumeWebViews();
    handler(command);
  });

  return () => subscription.remove();
}
