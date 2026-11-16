package com.ownfm.app.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.ownfm.app.data.Prefs
import com.ownfm.app.data.Station
import com.ownfm.app.net.ApiFactory
import com.ownfm.app.net.OwnFmApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class OwnFmViewModel(app: Application) : AndroidViewModel(app) {
    private val prefs = Prefs(app)
    private val _serverUrl = MutableStateFlow<String?>(null)
    val serverUrl: StateFlow<String?> = _serverUrl
    private val _token = MutableStateFlow<String?>(null)
    val token: StateFlow<String?> = _token
    private val _stations = MutableStateFlow<List<Station>>(emptyList())
    val stations: StateFlow<List<Station>> = _stations
    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error
    private val _loading = MutableStateFlow(false)
    val loading: StateFlow<Boolean> = _loading

    private var api: OwnFmApi? = null

    init {
        viewModelScope.launch {
            _serverUrl.value = prefs.serverUrl.first()
            _token.value = prefs.token.first()
            rebuildApi()
        }
    }

    private fun rebuildApi() {
        val url = _serverUrl.value
        if (url.isNullOrBlank()) { api = null; return }
        api = ApiFactory.create(url) { _token.value }
    }

    fun setServer(url: String, username: String, password: String) {
        viewModelScope.launch {
            _loading.value = true
            _error.value = null
            try {
                prefs.setServerUrl(url)
                prefs.setUsername(username)
                _serverUrl.value = url
                rebuildApi()
                val resp = api!!.login(com.ownfm.app.net.LoginBody(username, password))
                prefs.setToken(resp.token)
                _token.value = resp.token
                loadStations()
            } catch (e: Exception) {
                _error.value = e.message ?: "Login failed"
            } finally {
                _loading.value = false
            }
        }
    }

    fun loadStations() {
        val a = api ?: return
        viewModelScope.launch {
            _loading.value = true
            _error.value = null
            try {
                _stations.value = a.stations()
            } catch (e: Exception) {
                _error.value = e.message ?: "Failed to load stations"
            } finally {
                _loading.value = false
            }
        }
    }

    fun logout() {
        viewModelScope.launch {
            prefs.setToken(null)
            prefs.setServerUrl(null)
            _token.value = null
            _serverUrl.value = null
            _stations.value = emptyList()
            api = null
        }
    }
}