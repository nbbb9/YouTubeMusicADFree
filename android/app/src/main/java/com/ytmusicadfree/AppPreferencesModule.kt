package com.ytmusicadfree

import android.content.Context
import java.util.Locale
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
        KEY_HIDDEN_PLAYLISTS to (preferences.getString(KEY_HIDDEN_PLAYLISTS, EMPTY_JSON_ARRAY)
            ?: EMPTY_JSON_ARRAY),
        KEY_SLEEP_TIMER to (preferences.getString(KEY_SLEEP_TIMER, EMPTY_JSON_OBJECT)
            ?: EMPTY_JSON_OBJECT),
        KEY_APPEARANCE_THEME to (preferences.getString(KEY_APPEARANCE_THEME, DEFAULT_THEME)
            ?: DEFAULT_THEME),
        KEY_LANGUAGE to (preferences.getString(KEY_LANGUAGE, DEFAULT_LANGUAGE)
            ?: DEFAULT_LANGUAGE),
        // 'system' 을 고른 사용자를 어느 말로 맞이할지는 기기가 정한다.
        KEY_DEVICE_LANGUAGE to Locale.getDefault().language,
        // 설정 화면에 그대로 보여 준다. 지금 깔려 있는 APK 의 값이라 어긋날 일이 없다.
        KEY_APP_VERSION to BuildConfig.VERSION_NAME,
    )

    /** 'light' | 'dark' | 'system' */
    @ReactMethod
    fun setThemePreference(value: String) {
        preferences.edit().putString(KEY_THEME, value).apply()
    }

    /**
     * 보관함에서 감출 재생목록 ID 들. JSON 배열 문자열로 담는다.
     *
     * 이 값은 이 기기에만 남는다 —— 유튜브 쪽 데이터는 건드리지 않는다.
     * 구조를 아는 쪽은 JS 이고, 여기서는 문자열 하나를 맡아 둘 뿐이다.
     */
    @ReactMethod
    fun setHiddenPlaylists(json: String) {
        preferences.edit().putString(KEY_HIDDEN_PLAYLISTS, json).apply()
    }

    /**
     * 잠자기 모드 설정(재생목록·시간·페이드아웃). JSON 객체 문자열로 담는다.
     * 구조를 아는 쪽은 JS 이고, 여기서는 문자열 하나를 맡아 둘 뿐이다.
     */
    @ReactMethod
    fun setSleepTimer(json: String) {
        preferences.edit().putString(KEY_SLEEP_TIMER, json).apply()
    }

    /** 색 테마 이름. */
    @ReactMethod
    fun setAppearanceTheme(value: String) {
        preferences.edit().putString(KEY_APPEARANCE_THEME, value).apply()
    }

    /** 화면 언어. 'system' 이면 기기 설정을 따른다. */
    @ReactMethod
    fun setLanguage(value: String) {
        preferences.edit().putString(KEY_LANGUAGE, value).apply()
    }

    companion object {
        const val NAME = "AppPreferences"

        private const val PREF_FILE = "ytmusicadfree_prefs"
        private const val KEY_THEME = "themePreference"
        private const val THEME_SYSTEM = "system"
        private const val KEY_HIDDEN_PLAYLISTS = "hiddenPlaylists"
        private const val EMPTY_JSON_ARRAY = "[]"
        private const val KEY_SLEEP_TIMER = "sleepTimer"
        private const val EMPTY_JSON_OBJECT = "{}"
        private const val KEY_APPEARANCE_THEME = "appearanceTheme"
        private const val DEFAULT_THEME = "classic"
        private const val KEY_LANGUAGE = "language"
        private const val DEFAULT_LANGUAGE = "system"
        private const val KEY_DEVICE_LANGUAGE = "deviceLanguage"
        private const val KEY_APP_VERSION = "appVersion"
    }
}
