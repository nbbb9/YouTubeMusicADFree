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
import android.util.Log
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import androidx.media.app.NotificationCompat.MediaStyle

/**
 * 재생 중에만 떠 있는 포그라운드 서비스 + 미디어 세션.
 *
 * 소리는 여전히 WebView 가 낸다. 이 서비스가 하는 일은 둘이다.
 *
 *  1. 프로세스를 살려 둔다.
 *     화면을 끄거나 홈으로 나가면 안드로이드는 그 앱을 회수 대상에 올린다.
 *     포그라운드 서비스가 떠 있으면 그 대상에서 빠진다.
 *
 *  2. 알림·잠금화면에 재생 컨트롤을 띄운다.
 *     버튼을 누르면 JS 로 이벤트를 보내고, JS 가 WebView 의 플레이어를 조작한다.
 *     (이 서비스는 소리를 직접 다루지 않으므로 스스로 할 수 있는 게 없다)
 */
class PlaybackService : Service() {

    companion object {
        private const val TAG = "PlaybackService"
        private const val CHANNEL_ID = "ytmusicadfree_playback"
        private const val NOTIFICATION_ID = 1

        private const val EXTRA_TITLE = "title"
        private const val EXTRA_ARTIST = "artist"
        private const val EXTRA_ARTWORK = "artworkUrl"
        private const val EXTRA_IS_PLAYING = "isPlaying"

        /** 알림 버튼이 이 서비스로 되돌아올 때 쓰는 액션. */
        const val ACTION_TOGGLE = "com.ytmusicadfree.TOGGLE"
        const val ACTION_NEXT = "com.ytmusicadfree.NEXT"
        const val ACTION_PREV = "com.ytmusicadfree.PREV"

        /**
         * 컨트롤 입력을 JS 로 넘기는 통로.
         * PlaybackServiceModule 이 자기 자신을 여기에 꽂아 둔다.
         */
        @Volatile
        var commandListener: ((String) -> Unit)? = null

        /**
         * 재생 상태를 알린다. 이미 떠 있으면 알림 내용만 갱신된다.
         * 곡이 바뀔 때마다 호출해도 안전하다.
         */
        fun start(
            context: Context,
            title: String,
            artist: String,
            artworkUrl: String,
            isPlaying: Boolean,
        ) {
            val intent = Intent(context, PlaybackService::class.java)
                .putExtra(EXTRA_TITLE, title)
                .putExtra(EXTRA_ARTIST, artist)
                .putExtra(EXTRA_ARTWORK, artworkUrl)
                .putExtra(EXTRA_IS_PLAYING, isPlaying)

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, PlaybackService::class.java))
        }
    }

    private var mediaSession: MediaSessionCompat? = null

    private var currentTitle = "재생 중"
    private var currentArtist = ""
    private var currentArtworkUrl = ""
    private var currentlyPlaying = true

    /** 아트워크를 받아 오는 일만 맡는다. 이 서비스는 네트워크를 직접 다루지 않는다. */
    private val artwork = ArtworkLoader()

    /** 바인딩은 쓰지 않는다. 시작/정지와 알림 액션만 있으면 된다. */
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createChannel()
        createMediaSession()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            // 알림 버튼 —— 우리가 직접 재생을 못 하므로 JS 에 넘긴다.
            ACTION_TOGGLE -> dispatch("toggle")
            ACTION_NEXT -> dispatch("next")
            ACTION_PREV -> dispatch("prev")

            else -> {
                intent?.getStringExtra(EXTRA_TITLE)?.takeIf { it.isNotBlank() }?.let {
                    currentTitle = it
                }
                currentArtist = intent?.getStringExtra(EXTRA_ARTIST).orEmpty()
                currentArtworkUrl = intent?.getStringExtra(EXTRA_ARTWORK).orEmpty()
                currentlyPlaying = intent?.getBooleanExtra(EXTRA_IS_PLAYING, true) ?: true
            }
        }

        updateMediaSession()
        startForeground(NOTIFICATION_ID, buildNotification())
        ensureArtwork()

        // 시스템이 서비스를 죽였다면 마지막 Intent 로 되살린다.
        return START_STICKY
    }

    override fun onDestroy() {
        mediaSession?.release()
        mediaSession = null
        super.onDestroy()
    }

    /* ── 미디어 세션 ─────────────────────────────────────────── */

    /**
     * 세션이 있어야 잠금화면과 볼륨 패널에 재생 정보가 뜨고,
     * 블루투스 이어폰의 재생/다음 버튼도 우리 앱으로 들어온다.
     */
    private fun createMediaSession() {
        mediaSession = MediaSessionCompat(this, "YtMusicAdFree").apply {
            /*
             * 이 선언이 없으면 잠금화면·알림의 컨트롤이 눌려도 콜백이 오지 않는다.
             * 최신 androidx 에서는 기본값이지만, 제조사 미디어 패널(삼성 등)은
             * 이 플래그를 보고 컨트롤을 연결하는 경우가 있어 명시한다.
             */
            @Suppress("DEPRECATION")
            setFlags(
                MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS or
                    MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS,
            )

            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPlay() = dispatch("toggle")
                override fun onPause() = dispatch("toggle")
                override fun onSkipToNext() = dispatch("next")
                override fun onSkipToPrevious() = dispatch("prev")
            })
            isActive = true
        }
    }

    /** 컨트롤 입력 한 곳. 어디서 왔든(알림 버튼·잠금화면·이어폰) 여기로 모인다. */
    private fun dispatch(command: String) {
        val listener = commandListener
        Log.d(TAG, "컨트롤 입력: $command (JS 연결됨=${listener != null})")
        listener?.invoke(command)
    }

    /**
     * 아트워크를 확보한다.
     *
     * 받아 오는 데 시간이 걸리므로 알림은 먼저 띄우고, 도착하면 그때 다시 그린다.
     * 그림 하나 때문에 컨트롤이 늦게 뜨면 안 된다.
     */
    private fun ensureArtwork() {
        val url = currentArtworkUrl
        if (url.isBlank() || artwork.cached(url) != null) return

        artwork.load(url) {
            // 그 사이 곡이 바뀌었다면 지난 그림이다. 버린다.
            if (url != currentArtworkUrl) return@load

            updateMediaSession()
            runCatching {
                val manager = getSystemService(NotificationManager::class.java)
                manager?.notify(NOTIFICATION_ID, buildNotification())
            }
        }
    }

    private fun updateMediaSession() {
        val session = mediaSession ?: return

        val metadata = MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentArtist)

        /*
         * 잠금화면과 미디어 패널은 세션의 메타데이터에서 그림을 찾는다.
         * 아직 못 받았으면 넣지 않는다 —— 빈 값을 넣으면 이전 곡의 그림이 남는 것보다
         * 나을 게 없고, 도착하는 즉시 다시 그린다.
         */
        artwork.cached(currentArtworkUrl)?.let {
            metadata.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, it)
            metadata.putBitmap(MediaMetadataCompat.METADATA_KEY_ART, it)
        }

        session.setMetadata(metadata.build())

        session.setPlaybackState(
            PlaybackStateCompat.Builder()
                .setActions(
                    PlaybackStateCompat.ACTION_PLAY or
                        PlaybackStateCompat.ACTION_PAUSE or
                        PlaybackStateCompat.ACTION_PLAY_PAUSE or
                        PlaybackStateCompat.ACTION_SKIP_TO_NEXT or
                        PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS,
                )
                .setState(
                    if (currentlyPlaying) PlaybackStateCompat.STATE_PLAYING
                    else PlaybackStateCompat.STATE_PAUSED,
                    // 재생 위치는 WebView 안에 있어 정확히 알 수 없다.
                    // 진행 바를 그리지 않도록 UNKNOWN 을 준다.
                    PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN,
                    1f,
                )
                .build(),
        )
    }

    /* ── 알림 ────────────────────────────────────────────────── */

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
            description = "재생 중일 때 컨트롤을 표시하고 앱이 종료되지 않도록 유지합니다."
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    /** 알림 버튼이 눌리면 이 서비스로 되돌아오는 PendingIntent. */
    private fun actionIntent(action: String): PendingIntent {
        val intent = Intent(this, PlaybackService::class.java).setAction(action)
        return PendingIntent.getService(
            this,
            action.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun buildNotification(): Notification {
        // 알림 본문을 누르면 앱으로 돌아온다.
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
            .setContentTitle(currentTitle)
            .setContentText(currentArtist)
            /* 펼친 알림에 뜨는 그림. 세션 메타데이터와 별개로 지정해야 한다. */
            .setLargeIcon(artwork.cached(currentArtworkUrl))
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(currentlyPlaying)
            .setShowWhen(false)
            .setContentIntent(contentIntent)
            .addAction(
                android.R.drawable.ic_media_previous,
                "이전 곡",
                actionIntent(ACTION_PREV),
            )
            .addAction(
                if (currentlyPlaying) android.R.drawable.ic_media_pause
                else android.R.drawable.ic_media_play,
                if (currentlyPlaying) "일시정지" else "재생",
                actionIntent(ACTION_TOGGLE),
            )
            .addAction(
                android.R.drawable.ic_media_next,
                "다음 곡",
                actionIntent(ACTION_NEXT),
            )
            .setStyle(
                MediaStyle()
                    .setMediaSession(mediaSession?.sessionToken)
                    // 접힌 알림에서도 세 버튼이 모두 보이게 한다.
                    .setShowActionsInCompactView(0, 1, 2),
            )
            .build()
    }
}
