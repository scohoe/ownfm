package com.ownfm.app.connectors

import com.ownfm.app.data.Connection
import com.ownfm.app.data.StationRules
import com.ownfm.app.data.Track
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class SubsonicConnector(private val conn: Connection) : Connector {
    private fun base() = conn.baseUrl.trimEnd('/')
    private fun hex(s: String) = s.toByteArray().joinToString("") { "%02x".format(it) }

    private fun params(extra: Map<String, String> = emptyMap()): String {
        val p = mutableListOf("u=${conn.auth.username}", "p=enc:${hex(conn.auth.password ?: "")}", "v=1.16.1", "c=ownfm", "f=json")
        extra.forEach { (k, v) -> p.add("$k=$v") }
        return p.joinToString("&")
    }

    private suspend fun get(endpoint: String, extra: Map<String, String> = emptyMap()): JSONObject = withContext(Dispatchers.IO) {
        val url = "${base()}/rest/$endpoint?${params(extra)}"
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 15000; c.readTimeout = 30000
        val text = c.inputStream.bufferedReader().readText()
        val sr = JSONObject(text).getJSONObject("subsonic-response")
        if (sr.getString("status") != "ok") throw RuntimeException(sr.optString("error"))
        sr
    }

    override suspend fun test(): Pair<Boolean, String?> = try {
        val sr = get("ping")
        true to sr.optString("version")
    } catch (e: Exception) { false to e.message }

    override suspend fun getGenres(): List<String> = try {
        get("getGenres").getJSONObject("genres").getJSONArray("genre").let { arr ->
            (0 until arr.length()).map { arr.getJSONObject(it).getString("value") }
        }
    } catch (e: Exception) { emptyList() }

    override suspend fun resolvePool(rules: StationRules): List<Track> {
        val pool = linkedMapOf<String, Pair<Track, Double>>()
        fun add(song: JSONObject, w: Double) {
            val id = song.getString("id")
            val key = "${conn.id}:$id"
            val t = Track(
                connId = conn.id, id = id, key = key,
                artist = song.optString("artist", "Unknown"),
                album = song.optString("album", "Unknown"),
                title = song.optString("title", "Unknown"),
                genre = song.optString("genre", ""),
                year = if (song.has("year")) song.getInt("year") else null,
                durationSec = song.optInt("duration", 0),
                coverUrl = null,
                playUrl = "${base()}/rest/stream?id=$id&${params()}",
                weight = w,
            )
            val ex = pool[key]
            if (ex != null) pool[key] = ex.first to (ex.second + w) else pool[key] = t to w
        }
        for (rule in rules.include) {
            val w = if (rule.weight > 0) rule.weight else 1.0
            val songs = mutableListOf<JSONObject>()
            try {
                when (rule.type) {
                    "genre" -> {
                        val sr = get("getSongsByGenre", mapOf("genre" to rule.value, "count" to "500", "offset" to "0"))
                        val arr = sr.optJSONObject("songsByGenre")?.optJSONArray("song")
                        if (arr != null) for (i in 0 until arr.length()) songs.add(arr.getJSONObject(i))
                    }
                    "all" -> {
                        val sr = get("getRandomSongs", mapOf("size" to "500"))
                        val arr = sr.optJSONObject("randomSongs")?.optJSONArray("song")
                        if (arr != null) for (i in 0 until arr.length()) songs.add(arr.getJSONObject(i))
                    }
                    "playlist" -> {
                        val sr = get("getPlaylist", mapOf("id" to rule.value))
                        val arr = sr.optJSONObject("playlist")?.optJSONArray("entry")
                        if (arr != null) for (i in 0 until arr.length()) songs.add(arr.getJSONObject(i))
                    }
                }
            } catch (e: Exception) { /* skip */ }
            songs.forEach { add(it, w) }
        }
        // excludes
        val excluded = mutableSetOf<String>()
        for (rule in rules.exclude) {
            val songs = mutableListOf<JSONObject>()
            try {
                when (rule.type) {
                    "genre" -> {
                        val sr = get("getSongsByGenre", mapOf("genre" to rule.value, "count" to "500", "offset" to "0"))
                        val arr = sr.optJSONObject("songsByGenre")?.optJSONArray("song")
                        if (arr != null) for (i in 0 until arr.length()) songs.add(arr.getJSONObject(i))
                    }
                }
            } catch (e: Exception) {}
            songs.forEach { excluded.add("${conn.id}:${it.getString("id")}") }
        }
        return pool.filterNot { excluded.contains(it.key) }.values.map { it.first.copy(weight = it.second) }
    }

    override fun streamUrl(track: Track): String = track.playUrl
}
