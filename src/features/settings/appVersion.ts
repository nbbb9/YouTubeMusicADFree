import {NativeModules} from 'react-native';

/**
 * 지금 깔려 있는 APK 의 버전.
 *
 * version.json 을 JS 에서 직접 읽지 않는 이유: 그 파일은 빌드할 때의 값이라
 * 개발 중 번들과 설치본이 어긋날 수 있다. BuildConfig 에서 온 값이 사실이다.
 */
export function appVersion(): string {
  const prefs = NativeModules.AppPreferences as {appVersion?: string} | undefined;
  return prefs?.appVersion ?? '—';
}
