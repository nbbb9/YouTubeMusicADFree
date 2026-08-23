package com.ytmusicadfree

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

/** 이 앱이 직접 만든 네이티브 모듈 묶음. MainApplication 이 등록한다. */
class AppNativePackage : ReactPackage {

    override fun createNativeModules(
        reactContext: ReactApplicationContext,
    ): List<NativeModule> = listOf(
        PlaybackServiceModule(reactContext),
        AppPreferencesModule(reactContext),
        SessionCookieModule(reactContext),
    )

    override fun createViewManagers(
        reactContext: ReactApplicationContext,
    ): List<ViewManager<*, *>> = emptyList()
}
