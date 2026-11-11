package com.ownfm.app.data

data class Connection(
    val id: String,
    val type: String, // subsonic | jellyfin | plex
    val name: String,
    val baseUrl: String,
    val auth: ConnectionAuth,
)

data class ConnectionAuth(
    val username: String? = null,
    val password: String? = null,
    val token: String? = null,
    val plexToken: String? = null,
)

data class Track(
    val connId: String,
    val id: String,
    val key: String,
    val artist: String,
    val album: String,
    val title: String,
    val genre: String = "",
    val year: Int? = null,
    val durationSec: Int = 0,
    val coverUrl: String? = null,
    val playUrl: String,
    val weight: Double = 1.0,
)

data class RuleSpec(
    val type: String, // genre | artist | decade | playlist | all
    val value: String,
    val weight: Double = 1.0,
)

data class StationRules(
    val include: List<RuleSpec>,
    val exclude: List<RuleSpec> = emptyList(),
    val artistSeparation: Int = 3,
    val noRepeatHours: Int = 6,
    val crossfadeSec: Int = 2,
)

data class Station(
    val id: String,
    val name: String,
    val mode: String = "both", // broadcast | personal | both
    val description: String = "",
    val rules: StationRules,
    val active: Boolean = true,
)
