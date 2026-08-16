package com.ytmusicadfree

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Handler
import android.os.Looper
import android.util.Log
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * 잠금화면·알림에 띄울 앨범 아트를 받아 온다.
 *
 * 이 클래스가 아는 것은 "주소를 주면 비트맵을 준다" 하나뿐이다.
 * 재생도 알림도 모른다 —— 받아 온 뒤에 무엇을 할지는 부른 쪽이 정한다.
 *
 * 같은 주소를 다시 받지 않는다. 곡 하나를 듣는 동안 재생/정지가 바뀔 때마다
 * 알림이 갱신되는데, 그때마다 네트워크를 타면 데이터도 배터리도 낭비다.
 */
class ArtworkLoader {

    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    /** 마지막으로 받아 둔 것 하나만 들고 있는다. 동시에 한 곡만 재생하기 때문이다. */
    @Volatile
    private var cachedUrl: String? = null

    @Volatile
    private var cachedBitmap: Bitmap? = null

    /** 같은 주소를 두 번 받으러 가지 않도록. */
    @Volatile
    private var loadingUrl: String? = null

    /** 이미 받아 둔 것이 있으면 즉시 준다. 없으면 null. */
    fun cached(url: String): Bitmap? = if (url == cachedUrl) cachedBitmap else null

    /**
     * 아트워크를 확보한다.
     *
     * 이미 있으면 즉시 [onReady] 를 부르고, 없으면 내려받은 뒤 메인 스레드에서 부른다.
     * 실패하면 아무것도 부르지 않는다 —— 아트워크가 없다고 재생이 막히면 안 된다.
     */
    fun load(url: String, onReady: (Bitmap) -> Unit) {
        if (url.isBlank()) return

        cached(url)?.let {
            onReady(it)
            return
        }

        if (url == loadingUrl) return
        loadingUrl = url

        executor.execute {
            val bitmap = runCatching { download(url) }.getOrNull()
            loadingUrl = null

            if (bitmap == null) {
                Log.d(TAG, "아트워크 실패: $url")
                return@execute
            }

            cachedUrl = url
            cachedBitmap = bitmap
            mainHandler.post { onReady(bitmap) }
        }
    }

    private fun download(url: String): Bitmap? {
        val connection = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = TIMEOUT_MS
            readTimeout = TIMEOUT_MS
            instanceFollowRedirects = true
        }

        return try {
            connection.inputStream.use { stream ->
                /*
                 * 잠금화면은 이 그림을 크게 쓰지 않는다. 원본이 1280px 이어도
                 * 그대로 들고 있으면 메모리만 먹으므로 받으면서 줄인다.
                 */
                BitmapFactory.decodeStream(stream, null, BitmapFactory.Options().apply {
                    inSampleSize = 2
                })
            }
        } finally {
            connection.disconnect()
        }
    }

    private companion object {
        const val TAG = "ArtworkLoader"
        const val TIMEOUT_MS = 5_000
    }
}
