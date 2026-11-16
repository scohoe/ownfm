package com.ownfm.app

import android.app.Application
import android.content.Context
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.preferencesDataStore
import com.google.android.gms.cast.framework.CastContext

val Context.dataStore by preferencesDataStore(name = "ownfm_prefs")

class OwnFMApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // Warm up Cast framework (required before using CastContext).
        try { CastContext.getSharedInstance(this) } catch (_: Exception) { }
    }
}