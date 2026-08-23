import {NativeModules} from 'react-native';

/**
 * 네이티브에서 WebView 를 직접 다루는 통로.
 *
 * RN 이 주는 길(ref.injectJavaScript)은 UIManager 의 뷰 커맨드 큐를 탄다.
 * 액티비티가 멈춰 있으면 그 큐가 흐르지 않아 명령이 전달되지 않는다 ——
 * 실기기 추적: 백그라운드에서 페이지의 타이머는 멀쩡히 돌고 네이티브·JS 로그도
 * 다 찍히는데, 주입된 스크립트만 실행되지 않았다.
 *
 * 여기서는 네이티브가 뷰 트리에서 WebView 를 직접 찾아 실행하므로 그 큐를 거치지
 * 않는다. 재생 제어가 잠금화면·알림에서도 동작하려면 이 길이어야 한다.
 *
 * 이 모듈이 아는 것은 "웹뷰에 이걸 시켜라" 하나뿐이다. 무엇을 시킬지는 부르는 쪽이 정한다.
 */
interface NativeWebViewModule {
  resumeWebViews(): void;
  evaluateInWebViews(script: string): void;
}

const nativeModule: NativeWebViewModule | undefined = NativeModules.PlaybackService as
  | NativeWebViewModule
  | undefined;

/**
 * 백그라운드로 밀린 WebView 를 깨운다.
 * 크로미움이 창이 안 보일 때 타이머를 멈추기 때문에 주기적으로 찔러 준다.
 */
export function resumeWebViews(): void {
  nativeModule?.resumeWebViews();
}

/** WebView 안에서 스크립트를 실행한다. 액티비티가 멈춰 있어도 전달된다. */
export function evaluateInWebViews(script: string): void {
  nativeModule?.evaluateInWebViews(script);
}
