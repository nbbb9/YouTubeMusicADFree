package com.ytmusicadfree

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

/**
 * 재생 중에만 떠 있는 포그라운드 서비스.
 *
 * 하는 일은 알림 하나를 띄우는 것뿐이고, 소리는 여전히 WebView 가 낸다.
 * 그런데도 이게 필요한 이유:
 *
 *   화면을 끄거나 홈으로 나가면 안드로이드는 그 앱을 "안 쓰는 앱"으로 보고
 *   프로세스를 회수 대상에 올린다. 그러면 WebView 도 같이 죽어 음악이 끊긴다.
 *   포그라운드 서비스가 떠 있으면 OS 가 프로세스를 살려 둔다.
 *
 * 알림은 사용자에게 "이 앱이 백그라운드에서 돌고 있다"를 알리는 의무이기도 하다.
 */
class PlaybackService : Service() {

    companion object {
        private const val CHANNEL_ID = "ytmusicadfree_playback"
        private const val NOTIFICATION_ID = 1

        const val EXTRA_TITLE = "title"
        const val EXTRA_ARTIST = "artist"

        /** 재생이 시작됐을 때. 이미 떠 있으면 알림 내용만 갱신된다. */
        fun start(context: Context, title: String, artist: String) {
            val intent = Intent(context, PlaybackService::class.java)
                .putExtra(EXTRA_TITLE, title)
                .putExtra(EXTRA_ARTIST, artist)

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        /** 재생이 멈췄을 때. */
        fun stop(context: Context) {
            context.stopService(Intent(context, PlaybackService::class.java))
        }
    }

    /** 바인딩은 쓰지 않는다. 시작/정지만 있으면 된다. */
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val title = intent?.getStringExtra(EXTRA_TITLE)?.takeIf { it.isNotBlank() } ?: "재생 중"
        val artist = intent?.getStringExtra(EXTRA_ARTIST).orEmpty()

        createChannel()
        startForeground(NOTIFICATION_ID, buildNotification(title, artist))

        // 시스템이 서비스를 죽였다면 마지막 Intent 로 되살린다.
        return START_STICKY
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return

        val manager = getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return

        val channel = NotificationChannel(
            CHANNEL_ID,
            "음악 재생",
            // 소리·진동 없이 조용히 떠 있어야 한다.
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "재생 중일 때 앱이 종료되지 않도록 유지합니다."
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun buildNotification(title: String, artist: String): Notification {
        // 알림을 누르면 앱으로 돌아온다.
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val contentIntent = launchIntent?.let {
            PendingIntent.getActivity(
                this,
                0,
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(artist)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setOngoing(true)
            .setShowWhen(false)
            .setContentIntent(contentIntent)
            .build()
    }
}
