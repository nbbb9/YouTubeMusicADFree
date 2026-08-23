package com.ytmusicadfree

import android.webkit.CookieManager
import android.webkit.WebStorage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.UiThreadUtil

/**
 * 웹뷰의 로그인 세션을 다룬다. 쿠키만 안다 —— 화면도, 유튜브도, 재생도 모른다.
 *
 * 자바스크립트로는 할 수 없는 일이라 네이티브에 둔다. 실기기 쿠키 저장소를 열어
 * 확인한 결과, 세션 쿠키의 절반이 HttpOnly 라 document.cookie 에 아예 보이지 않는다:
 *
 *   HttpOnly (JS 로 불가)  HSID, SSID, __Secure-1PSID, __Secure-3PSID,
 *                          __Secure-*PSIDTS, __Secure-*PSIDCC, LOGIN_INFO
 *   JS 로 읽힘             SID, APISID, SAPISID
 *
 * 그래서 JS 로는 반쪽짜리 로그아웃밖에 안 된다 —— 지울 수 있는 것만 지우고
 * __Secure-1PSID 같은 핵심이 남으면 서버가 세션을 그대로 되살린다.
 */
class SessionCookieModule(
    reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = NAME

    /**
     * 지금 어떤 세션 쿠키가 남아 있는지 이름만 알려 준다.
     *
     * 값은 절대 내보내지 않는다. 값이 곧 계정 자격증명이고, JS 로 건너가는 순간
     * 로그에 찍히거나 웹뷰로 새어 나갈 길이 생긴다. 확인에는 이름이면 충분하다.
     */
    @ReactMethod
    fun readSessionCookieNames(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            val found: WritableArray = Arguments.createArray()
            val cookies = CookieManager.getInstance()

            for (url in URLS) {
                val raw = cookies.getCookie(url) ?: continue
                for (pair in raw.split(";")) {
                    val name = pair.substringBefore("=").trim()
                    if (name in SESSION_COOKIES) {
                        found.pushString("$url $name")
                    }
                }
            }
            promise.resolve(found)
        }
    }

    /**
     * 로그아웃. 신원을 담은 쿠키만 만료시킨다.
     *
     * 전부 지우지 않는 이유: PREF·SOCS(동의)·VISITOR_INFO1_LIVE 까지 날리면
     * 유튜브가 이 기기를 처음 보는 방문자로 취급해 동의 벽부터 다시 세운다.
     * 로그아웃은 "누구인지 잊는 것"이지 "처음으로 되돌리는 것"이 아니다.
     *
     * 안드로이드에는 쿠키 한 건을 지우는 API 가 없다. 같은 이름·도메인·경로로
     * 과거 만료일을 덮어써야 지워진다.
     */
    @ReactMethod
    fun clearSession(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            val cookies = CookieManager.getInstance()

            for ((url, domain) in TARGETS) {
                for (name in SESSION_COOKIES) {
                    /* 도메인 쿠키(.google.com 등)와 호스트 전용 쿠키를 모두 덮는다. */
                    cookies.setCookie(url, "$name=; $EXPIRED; Path=/; Domain=$domain; Secure")
                    cookies.setCookie(url, "$name=; $EXPIRED; Path=/; Secure")
                }
            }
            cookies.flush()

            /*
             * 유튜브는 IndexedDB 에도 신원 캐시를 남긴다(ytidb). 쿠키만 지우면
             * 다시 로드했을 때 이전 계정의 이름·사진이 잠깐 되살아난다.
             */
            WebStorage.getInstance().deleteAllData()

            promise.resolve(null)
        }
    }

    companion object {
        const val NAME = "SessionCookies"

        private const val EXPIRED = "Expires=Thu, 01 Jan 1970 00:00:00 GMT"

        /**
         * 신원을 담은 쿠키들. 이 목록에 없는 것은 건드리지 않는다.
         *
         * 구글은 같은 세션을 여러 이름으로 나눠 담는다(1P/3P, 타임스탬프, 캐시 힌트).
         * 하나라도 남으면 서버가 세션을 되살릴 수 있으므로 계열을 통째로 지운다.
         */
        private val SESSION_COOKIES = setOf(
            "SID",
            "HSID",
            "SSID",
            "APISID",
            "SAPISID",
            "SIDCC",
            "__Secure-1PSID",
            "__Secure-3PSID",
            "__Secure-1PAPISID",
            "__Secure-3PAPISID",
            "__Secure-1PSIDTS",
            "__Secure-3PSIDTS",
            "__Secure-1PSIDCC",
            "__Secure-3PSIDCC",
            "LOGIN_INFO",
        )

        /**
         * 쿠키를 읽어 볼 주소들.
         *
         * 알려진 한계: 구글은 국가 도메인에도 같은 세션 쿠키를 복사해 둔다
         * (실기기에서 .google.co.kr 에 9건 확인). 그 사본은 여기서 지우지 못한다.
         * 이 앱은 youtube.com 과 accounts.google.com 만 오가므로 로그아웃 자체는
         * 완결되지만, 기기에 사본이 남는다는 사실은 사실대로 적어 둔다.
         * 서버 세션까지 끊으려면 구글 로그아웃 엔드포인트를 한 번 태워야 한다.
         */
        private val URLS = listOf(
            "https://www.google.com",
            "https://accounts.google.com",
            "https://www.youtube.com",
            "https://m.youtube.com",
            "https://music.youtube.com",
        )

        /**
         * (주소, 도메인) 짝. 도메인이 주소와 맞지 않으면 쿠키 저장소가 거부한다 ——
         * youtube.com 주소로 .google.com 도메인 쿠키를 지울 수는 없다.
         */
        private val TARGETS = listOf(
            "https://www.google.com" to ".google.com",
            "https://accounts.google.com" to ".google.com",
            "https://www.youtube.com" to ".youtube.com",
            "https://m.youtube.com" to ".youtube.com",
            "https://music.youtube.com" to ".youtube.com",
        )
    }
}
