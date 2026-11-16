package com.ownfm.app.data

import android.content.Context
import com.ownfm.app.dataStore
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

object PrefsKeys {
    val SERVER_URL = stringPreferencesKey("server_url")
    val TOKEN = stringPreferencesKey("token")
    val USERNAME = stringPreferencesKey("username")
}

class Prefs(private val context: Context) {
    val serverUrl: Flow<String?> = context.dataStore.data.map { it[PrefsKeys.SERVER_URL] }
    val token: Flow<String?> = context.dataStore.data.map { it[PrefsKeys.TOKEN] }
    val username: Flow<String?> = context.dataStore.data.map { it[PrefsKeys.USERNAME] }

    suspend fun setServerUrl(v: String?) = context.dataStore.edit { if (v == null) it.remove(PrefsKeys.SERVER_URL) else it[PrefsKeys.SERVER_URL] = v }
    suspend fun setToken(v: String?) = context.dataStore.edit { if (v == null) it.remove(PrefsKeys.TOKEN) else it[PrefsKeys.TOKEN] = v }
    suspend fun setUsername(v: String?) = context.dataStore.edit { if (v == null) it.remove(PrefsKeys.USERNAME) else it[PrefsKeys.USERNAME] = v }
}