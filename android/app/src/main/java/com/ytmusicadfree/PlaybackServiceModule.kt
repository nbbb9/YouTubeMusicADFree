package com.ytmusicadfree

import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.modules.core.DeviceEventManagerModule

/**
 * JS 와 포그라운드 서비스를 잇는 다리.
 *
 * 방향이 둘이다.
 *   JS -> 네이티브 : 재생 상태가 바뀌면 알림을 갱신한다 (start/stop)
 *   네이티브 -> JS : 알림·잠금화면·이어폰 버튼을 누르면 이벤트를 보낸다
 *
 * 소리는 WebView 가 내므로, 버튼이 눌려도 네이티브는 스스로 할 수 있는 게 없다.
 * 반드시 JS 를 거쳐 WebView 의 플레이어를 조작해야 한다.
 *
 * JS 쪽 짝은 src/core/youtube/playbackService.ts 하나뿐이다.
 */
class PlaybackServiceModule(
    private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = NAME

    init {
        // 알림 버튼 -> JS 이벤트
        PlaybackService.commandListener = { command -> emitCommand(command) }
    }

    override fun invalidate() {
        PlaybackService.commandListener = null
        super.invalidate()
    }

    private fun emitCommand(command: String) {
        if (!reactContext.hasActiveReactInstance()) {
            return
        }
        runCatching {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_NAME, command)
        }
    }

    /**
     * 재생이 시작됐거나 곡·상태가 바뀌었다.
     * 이미 서비스가 떠 있으면 알림 내용만 갱신된다.
     */
    @ReactMethod
    fun start(title: String, artist: String, artworkUrl: String, isPlaying: Boolean) {
        runCatching {
            PlaybackService.start(reactContext, title, artist, artworkUrl, isPlaying)
        }
    }

    /** 재생이 끝났다. 서비스를 내려 OS 가 자원을 회수할 수 있게 한다. */
    @ReactMethod
    fun stop() {
        runCatching { PlaybackService.stop(reactContext) }
    }

    /**
     * 백그라운드로 밀린 WebView 를 깨운다.
     *
     * 크로미움은 창이 안 보이면 그 WebView 의 타이머를 멈춘다.
     * onWindowVisibilityChanged 는 라이브러리 패치로 막아 두었지만
     * (patches/react-native-webview+13.16.1.patch), 타이머 쪽은 여기서 한 번 더 깨워 준다.
     */
    @ReactMethod
    fun resumeWebViews() {
        UiThreadUtil.runOnUiThread {
            runCatching {
                val root = reactContext.currentActivity
                    ?.window
                    ?.decorView
                    ?.rootView

                if (root == null) return@runOnUiThread

                forEachWebView(root) { webView ->
                    webView.onResume()
                    // resumeTimers 는 프로세스 내 모든 WebView 에 적용된다(한 번이면 충분).
                    webView.resumeTimers()
                }
            }
        }
    }

    /**
     * WebView 안에서 스크립트를 직접 실행한다.
     *
     * RN 의 injectJavaScript 는 UIManager 의 뷰 커맨드 큐를 탄다. 액티비티가 멈춰
     * 있으면 그 큐가 흐르지 않아 명령이 전달되지 않는다 —— 실기기 추적에서
     * 페이지의 타이머는 멀쩡히 도는데(심장박동 정상) 주입만 닿지 않았다.
     *
     * 여기서는 뷰 트리에서 WebView 를 직접 찾아 실행하므로 그 큐를 거치지 않는다.
     */
    @ReactMethod
    fun evaluateInWebViews(script: String) {
        UiThreadUtil.runOnUiThread {
            runCatching {
                val root = reactContext.currentActivity
                    ?.window
                    ?.decorView
                    ?.rootView

                if (root == null) {
                    Log.d(NAME, "웹뷰를 찾지 못했다: 액티비티 없음")
                    return@runOnUiThread
                }

                forEachWebView(root) { webView ->
                    webView.evaluateJavascript(script, null)
                }
            }
        }
    }

    /** 뷰 트리를 훑어 WebView 를 전부 찾아낸다. */
    private fun forEachWebView(view: View, action: (WebView) -> Unit) {
        if (view is WebView) {
            action(view)
            return
        }
        if (view is ViewGroup) {
            for (index in 0 until view.childCount) {
                forEachWebView(view.getChildAt(index), action)
            }
        }
    }

    /* RN 0.65+ 는 이 두 개가 없으면 addListener 경고를 낸다. */
    @ReactMethod
    fun addListener(eventName: String) = Unit

    @ReactMethod
    fun removeListeners(count: Int) = Unit

    companion object {
        const val NAME = "PlaybackService"

        /** JS 가 구독하는 이벤트 이름. */
        const val EVENT_NAME = "PlaybackServiceCommand"
    }
}
