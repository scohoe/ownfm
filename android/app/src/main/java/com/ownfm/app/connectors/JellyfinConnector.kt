package com.ownfm.app.connectors

import com.ownfm.app.data.Connection
import com.ownfm.app.data.StationRules
import com.ownfm.app.data.Track

class JellyfinConnector(private val conn: Connection) : Connector {
    override suspend fun test(): Pair<Boolean, String?> = false to "Jellyfin connector: implement in M6b"
    override suspend fun getGenres(): List<String> = emptyList()
    override suspend fun resolvePool(rules: StationRules): List<Track> = emptyList()
    override fun streamUrl(track: Track): String = ""
}
