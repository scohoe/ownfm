package com.ownfm.app.connectors

import com.ownfm.app.data.Connection
import com.ownfm.app.data.StationRules
import com.ownfm.app.data.Track

interface Connector {
    suspend fun test(): Pair<Boolean, String?>
    suspend fun getGenres(): List<String>
    suspend fun resolvePool(rules: StationRules): List<Track>
    fun streamUrl(track: Track): String
}

class ConnectorFactory {
    fun create(conn: Connection): Connector = when (conn.type) {
        "subsonic" -> SubsonicConnector(conn)
        "jellyfin" -> JellyfinConnector(conn)
        "plex" -> throw UnsupportedOperationException("Plex connector: implement OAuth + API (M6b)")
        else -> throw IllegalArgumentException("Unknown type: ${conn.type}")
    }
}
