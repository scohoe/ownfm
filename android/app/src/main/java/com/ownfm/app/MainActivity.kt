package com.ownfm.app

import android.content.Context
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cast
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.mediarouter.app.MediaRouteButton
import androidx.mediarouter.media.MediaRouteSelector
import androidx.mediarouter.media.MediaRouter
import com.google.android.gms.cast.framework.CastButtonFactory
import com.ownfm.app.playback.PlaybackManager
import com.ownfm.app.ui.OwnFmViewModel
import com.ownfm.app.ui.theme.OwnFMTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            OwnFMTheme {
                AppRoot()
            }
        }
    }
}

@Composable
fun AppRoot() {
    val vm: OwnFmViewModel = viewModel()
    val nav = remember { mutableStateOf("home") }
    when (nav.value) {
        "home" -> HomeScreen(vm, onOpenSettings = { nav.value = "settings" })
        "settings" -> SettingsScreen(vm, onBack = { nav.value = "home" })
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(vm: OwnFmViewModel, onOpenSettings: () -> Unit) {
    val context = LocalContext.current
    val stations by vm.stations.collectAsState()
    val loading by vm.loading.collectAsState()
    val error by vm.error.collectAsState()
    val serverUrl by vm.serverUrl.collectAsState()
    val token by vm.token.collectAsState()

    LaunchedEffect(serverUrl, token) {
        if (!serverUrl.isNullOrBlank() && !token.isNullOrBlank()) vm.loadStations()
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("OwnFM") },
                actions = {
                    CastButton(context)
                    IconButton(onClick = onOpenSettings) { Icon(Icons.Default.Settings, "Settings") }
                }
            )
        }
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding).padding(16.dp)) {
            if (serverUrl.isNullOrBlank() || token.isNullOrBlank()) {
                Text("Connect to an OwnFM server in Settings to load stations.")
            } else {
                if (loading) LinearProgressIndicator(Modifier.fillMaxWidth())
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(stations) { st ->
                        val scope = rememberCoroutineScope()
                        StationCard(st, onPlay = {
                            scope.launch { playStation(context, vm, st) }
                        })
                    }
                }
                if (stations.isEmpty() && !loading) {
                    Text("No stations. Create some on the server.")
                }
            }
        }
    }
}

@Composable
fun StationCard(station: com.ownfm.app.data.Station, onPlay: () -> Unit) {
    Card(Modifier.fillMaxWidth()) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(station.name, style = MaterialTheme.typography.titleMedium)
                Text(station.mode, style = MaterialTheme.typography.bodySmall)
            }
            Button(onClick = onPlay) { Text("Play") }
        }
    }
}

suspend fun playStation(context: Context, vm: OwnFmViewModel, station: com.ownfm.app.data.Station) {
    val url = vm.serverUrl.value ?: return
    try {
        val api = com.ownfm.app.net.ApiFactory.create(url) { vm.token.value }
        // try broadcast stream
        val stream = try { api.stream(station.id) } catch (e: Exception) { null }
        val playUrl = stream?.liveUrl ?: stream?.url
        if (!playUrl.isNullOrBlank()) {
            val full = if (playUrl.startsWith("http")) playUrl else url.trimEnd('/') + playUrl
            PlaybackManager.playUrl(context, full, station.name)
            return
        }
        // personal
        val personal = api.personal(station.id, 1)
        val track = personal.tracks.firstOrNull()
        if (track != null) {
            val tUrl = if (track.playUrl.startsWith("http")) track.playUrl else url.trimEnd('/') + track.playUrl
            PlaybackManager.playUrl(context, tUrl, "${track.artist} - ${track.title}")
        }
    } catch (e: Exception) {
        android.util.Log.e("OwnFM", "playStation failed", e)
    }
}

@Composable
fun CastButton(context: Context) {
    AndroidView(
        factory = {
            val themed = android.view.ContextThemeWrapper(context, androidx.appcompat.R.style.Theme_AppCompat)
            val btn = MediaRouteButton(themed)
            CastButtonFactory.setUpMediaRouteButton(context, btn)
            btn
        },
        modifier = Modifier.size(48.dp)
    )
}

@Composable
fun SettingsScreen(vm: OwnFmViewModel, onBack: () -> Unit) {
    val context = LocalContext.current
    var serverUrl by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("admin") }
    var password by remember { mutableStateOf("") }
    val loading by vm.loading.collectAsState()
    val error by vm.error.collectAsState()
    val current by vm.serverUrl.collectAsState()

    LaunchedEffect(current) { if (!current.isNullOrBlank()) serverUrl = current!! }

    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Text("Settings", style = MaterialTheme.typography.headlineSmall)
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(value = serverUrl, onValueChange = { serverUrl = it }, label = { Text("Server URL") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = username, onValueChange = { username = it }, label = { Text("Username") }, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password") }, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth())
        error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { vm.setServer(serverUrl, username, password) }, enabled = !loading) { Text("Connect") }
            OutlinedButton(onClick = { vm.logout() }) { Text("Logout") }
            OutlinedButton(onClick = onBack) { Text("Back") }
        }
    }
}