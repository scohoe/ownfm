package com.ownfm.app.scheduler

import com.ownfm.app.data.Station
import com.ownfm.app.data.Track
import kotlin.random.Random

class Scheduler(private val poolProvider: (Station) -> List<Track>) {
    private val pools = mutableMapOf<String, List<Track>>()
    private val recentKeys = mutableMapOf<String, MutableList<String>>()
    private val recentArtists = mutableMapOf<String, MutableList<String>>()

    fun pool(station: Station): List<Track> {
        return pools.getOrPut(station.id) { poolProvider(station) }
    }

    fun invalidate(stationId: String) { pools.remove(stationId) }

    fun next(station: Station, listener: String, n: Int): List<Track> {
        val p = pool(station)
        if (p.isEmpty()) return emptyList()
        val key = "${station.id}::$listener"
        val recent = recentKeys.getOrPut(key) { mutableListOf() }
        val artists = recentArtists.getOrPut(key) { mutableListOf() }
        val sep = station.rules.artistSeparation
        val maxRecent = (station.rules.noRepeatHours * 15).coerceAtLeast(1)
        val out = mutableListOf<Track>()
        repeat(n) {
            var eligible = p.filter { t -> t.key !in recent && t.artist !in artists.take(sep) }
            if (eligible.isEmpty()) eligible = p.filter { t -> t.key !in recent }
            if (eligible.isEmpty()) { recent.clear(); artists.clear(); eligible = p.toList() }
            if (eligible.isEmpty()) return@repeat
            val pick = weightedPick(eligible)
            out.add(pick)
            recent.add(0, pick.key)
            artists.add(0, pick.artist)
            if (recent.size > maxRecent) recent.removeAt(recent.lastIndex)
            if (artists.size > sep * 4 + 4) artists.removeAt(artists.lastIndex)
        }
        return out
    }

    private fun weightedPick(candidates: List<Track>): Track {
        val weights = candidates.map { it.weight.coerceAtLeast(0.1) }
        val total = weights.sum()
        var r = Random.nextDouble() * total
        for (i in candidates.indices) {
            r -= weights[i]
            if (r <= 0) return candidates[i]
        }
        return candidates.last()
    }
}
