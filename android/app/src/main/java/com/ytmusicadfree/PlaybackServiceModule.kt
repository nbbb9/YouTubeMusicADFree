package com.ytmusicadfree

import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil

/**
 * JS 에서 포그라운드 서비스를 켜고 끄기 위한 다리.
 *
 * JS 쪽 사용처는 src/core/youtube/playbackService.ts 하나뿐이다.
 */
class PlaybackServiceModule(
    private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = NAME

    /**
     * 재생 시작을 알린다. 이미 켜져 있으면 알림 문구만 바뀐다.
     * 알림에 곡 정보를 실어 두면 잠금화면에서도 무엇이 재생 중인지 보인다.
     */
    @ReactMethod
    fun start(title: String, artist: String) {
        runCatching { PlaybackService.start(reactContext, title, artist) }
    }

    /** 재생이 멈췄다. 서비스를 내려 OS 가 자원을 회수할 수 있게 한다. */
    @ReactMethod
    fun stop() {
        runCatching { PlaybackService.stop(reactContext) }
    }

    /**
     * 백그라운드로 밀린 WebView 를 깨운다.
     *
     * 앱이 뒤로 가면 크로미움이 그 WebView 의 타이머와 미디어 파이프라인을 정지시킨다.
     * JS 로 play() 를 아무리 불러도 재생 위치가 1초도 흐르지 않는다
     * (실기기 로그: t=159 에 멈춘 채 재생/정지만 반복).
     *
     * WebView.onResume() / resumeTimers() 로 타이머는 되살아나지만,
     * 크로미움이 창 가시성(onWindowVisibilityChanged)을 근거로 끊은 미디어
     * 파이프라인까지는 되돌리지 못한다 —— 실기기에서 재생 위치가 t=154 에 멈춘 채
     * 움직이지 않는 것으로 확인했다. 완전한 해결은 WebView 를 상속해
     * onWindowVisibilityChanged 를 덮어써야 하고, 그건 react-native-webview 를
     * 패치해야 가능하다. 여기서는 할 수 있는 만큼만 되살린다.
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

    companion object {
        const val NAME = "PlaybackService"
    }
}
