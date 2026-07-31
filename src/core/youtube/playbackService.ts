import {NativeModules, PermissionsAndroid, Platform} from 'react-native';

/**
 * 안드로이드 포그라운드 서비스 제어.
 *
 * 소리는 WebView 가 낸다. 이 서비스는 "앱이 살아 있게" 만드는 역할만 한다.
 * 화면을 끄거나 홈으로 나가면 OS 가 프로세스를 회수하는데, 포그라운드 서비스가
 * 떠 있으면 그 대상에서 빠진다.
 */
interface PlaybackServiceModule {
  start(title: string, artist: string): void;
  stop(): void;
  resumeWebViews(): void;
}

const nativeModule: PlaybackServiceModule | undefined =
  NativeModules.PlaybackService as PlaybackServiceModule | undefined;

/** Android 13+ 는 알림 권한이 없으면 포그라운드 서비스 알림이 뜨지 않는다. */
export async function ensureNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Platform.Version < 33) {
    return;
  }
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  } catch {
    // 거부해도 재생 자체는 된다. 백그라운드 지속성만 약해진다.
  }
}

export function startPlaybackService(title: string, artist: string): void {
  nativeModule?.start(title, artist);
}

export function stopPlaybackService(): void {
  nativeModule?.stop();
}

/**
 * 백그라운드로 밀린 WebView 를 깨운다.
 *
 * 크로미움은 화면 밖으로 나간 WebView 의 미디어 파이프라인을 정지시킨다.
 * 그 상태에서는 JS 로 play() 를 불러도 재생 위치가 흐르지 않으므로,
 * 네이티브 WebView.onResume() 을 함께 호출해야 실제로 소리가 이어진다.
 */
export function resumeWebViews(): void {
  nativeModule?.resumeWebViews();
}
