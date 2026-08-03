package com.ytmusicadfree

import android.content.Context
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * 앱을 껐다 켜도 유지돼야 하는 아주 작은 설정들.
 *
 * AsyncStorage 를 쓰지 않는 이유: 그쪽은 비동기라 첫 렌더 시점에 값을 모른다.
 * 다크 모드를 쓰는 사용자에게 흰 화면이 한 번 번쩍인 뒤 어두워지는 게 그 결과다.
 * 여기서는 getConstants() 로 내려보내 JS 가 **동기적으로** 읽게 한다.
 */
class AppPreferencesModule(
    private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = NAME

    private val preferences
        get() = reactContext.getSharedPreferences(PREF_FILE, Context.MODE_PRIVATE)

    /**
     * JS 번들이 로드될 때 함께 전달된다. 그래서 첫 렌더 전에 읽을 수 있다.
     */
    override fun getConstants(): Map<String, Any> = mapOf(
        KEY_THEME to (preferences.getString(KEY_THEME, THEME_SYSTEM) ?: THEME_SYSTEM),
    )

    /** 'light' | 'dark' | 'system' */
    @ReactMethod
    fun setThemePreference(value: String) {
        preferences.edit().putString(KEY_THEME, value).apply()
    }

    companion object {
        const val NAME = "AppPreferences"

        private const val PREF_FILE = "ytmusicadfree_prefs"
        private const val KEY_THEME = "themePreference"
        private const val THEME_SYSTEM = "system"
    }
}
