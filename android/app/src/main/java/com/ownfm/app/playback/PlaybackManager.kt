package com.ownfm.app.playback

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.cast.CastPlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import com.google.android.gms.cast.framework.CastContext

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
object PlaybackManager {
    @Volatile
    private var player: Player? = null

    @androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
    private fun createPlayer(context: Context): Player {
        val castContext = CastContext.getSharedInstance(context)
        return CastPlayer(castContext)
    }

    fun player(context: Context): Player {
        player?.let { return it }
        synchronized(this) {
            player?.let { return it }
            val p = createPlayer(context)
            player = p
            return p
        }
    }

    fun playUrl(context: Context, url: String, title: String = "OwnFM Radio") {
        val p = player(context)
        val mediaItem = MediaItem.Builder()
            .setUri(url)
            .setMediaMetadata(
                MediaMetadata.Builder().setTitle(title).build()
            )
            .build()
        p.setMediaItem(mediaItem)
        p.prepare()
        p.play()
    }

    fun stop(context: Context) {
        player(context).stop()
    }
}