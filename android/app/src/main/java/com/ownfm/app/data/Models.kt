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
    val playCount: Int = 0,
    val rating: Double? = null,
    val bitrate: Int? = null,
    val format: String? = null,
    val favorite: Boolean = false,
    val addedAt: String? = null,
    val lastPlayedAt: String? = null,
    val weight: Double = 1.0,
)

data class RuleSpec(
    val type: String,
    val value: String = "*",
    val weight: Double = 1.0,
    val min: Double? = null,
    val max: Double? = null,
    val op: String? = null,
    val limit: Int? = null,
    val cap: Int? = null,
    val days: Int? = null,
)

data class RuleGroup(
    val id: String? = null,
    val mode: String = "or",
    val rules: List<RuleSpec> = emptyList(),
    val weight: Double? = null,
    val limit: Int? = null,
    val cap: Int? = null,
)

data class StationRules(
    val include: List<RuleSpec> = emptyList(),
    val exclude: List<RuleSpec> = emptyList(),
    val groups: List<RuleGroup>? = null,
    val groupCombine: String? = null,
    val includeMode: String? = null,
    val combine: String? = null,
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
