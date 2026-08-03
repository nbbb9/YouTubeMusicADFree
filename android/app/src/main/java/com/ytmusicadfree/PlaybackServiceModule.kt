package com.ytmusicadfree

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
    fun start(title: String, artist: String, isPlaying: Boolean) {
        runCatching { PlaybackService.start(reactContext, title, artist, isPlaying) }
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
                    ?.rootView ?: return@runOnUiThread

                forEachWebView(root) { webView ->
                    webView.onResume()
                    // resumeTimers 는 프로세스 내 모든 WebView 에 적용된다(한 번이면 충분).
                    webView.resumeTimers()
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
