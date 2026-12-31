package app.ping.sos

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import kotlin.concurrent.thread
import kotlin.math.abs

/**
 * Persistent Android Foreground Service for true background / screen-off
 * 3-clap acoustic SOS detection and automatic /api/sos dispatch.
 *
 * Copy into: android/app/src/main/java/app/ping/sos/PingForegroundService.kt
 */
class PingForegroundService : Service() {

    companion object {
        const val CHANNEL_ID = "ping_background_protection"
        const val NOTIFICATION_ID = 1001
        const val ACTION_START = "app.ping.sos.ACTION_START"
        const val ACTION_STOP = "app.ping.sos.ACTION_STOP"
        const val EXTRA_API_URL = "apiUrl"
        const val EXTRA_THRESHOLD = "threshold"
        const val EXTRA_USER_NAME = "userName"
        const val PREFS_NAME = "ping_bg_prefs"
        const val KEY_ENABLED = "bg_enabled"

        @Volatile
        var isRunning: Boolean = false
    }

    private var wakeLock: PowerManager.WakeLock? = null
    private var audioRecord: AudioRecord? = null
    private var listenThread: Thread? = null
    @Volatile private var shouldListen = false

    private var apiUrl = "https://ping-delta-nine-96.vercel.app/api/sos"
    private var threshold = 0.32
    private var userName = "Ping User"

    private val spikeTimestamps = ArrayDeque<Long>()
    private var lastSpikeAt = 0L
    private var lastDispatchAt = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            setEnabledPref(false)
            stopSelf()
            return START_NOT_STICKY
        }

        intent?.getStringExtra(EXTRA_API_URL)?.takeIf { it.isNotBlank() }?.let { apiUrl = it }
        intent?.getStringExtra(EXTRA_USER_NAME)?.takeIf { it.isNotBlank() }?.let { userName = it }
        if (intent?.hasExtra(EXTRA_THRESHOLD) == true) {
            threshold = intent.getDoubleExtra(EXTRA_THRESHOLD, 0.32).coerceIn(0.18, 0.85)
        }

        setEnabledPref(true)
        createNotificationChannel()
        val notification = buildNotification()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE or
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        acquireWakeLock()
        startListeningLoop()
        isRunning = true

        return START_STICKY
    }

    private fun startListeningLoop() {
        if (shouldListen) return
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }

        val sampleRate = 16000
        val minBuf = AudioRecord.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        )
        if (minBuf <= 0) return

        shouldListen = true
        listenThread = thread(name = "PingClapListener", isDaemon = true) {
            try {
                val recorder = AudioRecord(
                    MediaRecorder.AudioSource.MIC,
                    sampleRate,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    minBuf * 2
                )
                audioRecord = recorder
                recorder.startRecording()

                val buffer = ShortArray(minBuf)
                while (shouldListen) {
                    val read = recorder.read(buffer, 0, buffer.size)
                    if (read <= 0) continue

                    var maxAbs = 0
                    var zeroCrossings = 0
                    var prevSample = buffer[0].toInt()
                    for (i in 0 until read) {
                        val s = buffer[i].toInt()
                        val v = abs(s)
                        if (v > maxAbs) maxAbs = v
                        if ((s >= 0 && prevSample < 0) || (s < 0 && prevSample >= 0)) {
                            zeroCrossings += 1
                        }
                        prevSample = s
                    }
                    val normalizedPeak = maxAbs / 32768.0
                    val zeroCrossingRate = zeroCrossings.toDouble() / read.toDouble()
                    val now = System.currentTimeMillis()

                    // Balanced clap filter: firm peak + moderate zero-crossing rate (rejects rumble while catching real claps)
                    val isSharpHighFreqClap =
                        normalizedPeak >= threshold && zeroCrossingRate >= 0.045

                    if (isSharpHighFreqClap && now - lastSpikeAt >= 150L) {
                        lastSpikeAt = now
                        spikeTimestamps.addLast(now)
                        while (spikeTimestamps.isNotEmpty() && now - spikeTimestamps.first() > 3500L) {
                            spikeTimestamps.removeFirst()
                        }

                        if (spikeTimestamps.size >= 3 && now - lastDispatchAt >= 15000L) {
                            lastDispatchAt = now
                            spikeTimestamps.clear()
                            onBackgroundSosTriggered()
                        }
                    }
                }
            } catch (_: Throwable) {
                // Gracefully stop if mic is reclaimed by OS
            } finally {
                try {
                    audioRecord?.stop()
                    audioRecord?.release()
                } catch (_: Throwable) {}
                audioRecord = null
            }
        }
    }

    private fun onBackgroundSosTriggered() {
        // 1. Dispatch /api/sos immediately with last-known GPS
        thread(name = "PingSosDispatch") {
            val loc = getLastKnownLocation()
            val mapsUrl = loc?.let {
                "https://www.google.com/maps?q=${it.latitude},${it.longitude}"
            }
            val payload = JSONObject().apply {
                put("userName", userName)
                put("message", "EMERGENCY! Background 3-clap trigger detected by Ping.")
                put("mapsUrl", mapsUrl ?: JSONObject.NULL)
                put("accuracy", loc?.accuracy?.toInt() ?: JSONObject.NULL)
                put("timestamp", Instant.now().toString())
            }
            try {
                val conn = (URL(apiUrl).openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 10000
                    readTimeout = 10000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                }
                OutputStreamWriter(conn.outputStream).use { it.write(payload.toString()) }
                conn.responseCode
                conn.disconnect()
            } catch (_: Throwable) {}
        }

        // 2. Wake/launch the app UI so user sees active SOS screen
        val launchIntent = Intent(this, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            putExtra("sos_triggered", true)
        }
        startActivity(launchIntent)
    }

    private fun getLastKnownLocation(): Location? {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
            != PackageManager.PERMISSION_GRANTED
        ) {
            return null
        }
        val lm = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val gps = runCatching { lm.getLastKnownLocation(LocationManager.GPS_PROVIDER) }.getOrNull()
        val net = runCatching { lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER) }.getOrNull()
        val best = gps ?: net
        if (best != null) {
            getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString("last_lat", best.latitude.toString())
                .putString("last_lng", best.longitude.toString())
                .putFloat("last_acc", best.accuracy)
                .apply()
        }
        return best
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Keep background clap listening alive even if the user swipes the app UI away
        val enabled = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_ENABLED, false)
        if (enabled) {
            val restartIntent = Intent(applicationContext, PingForegroundService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_API_URL, apiUrl)
                putExtra(EXTRA_THRESHOLD, threshold)
                putExtra(EXTRA_USER_NAME, userName)
            }
            ContextCompat.startForegroundService(applicationContext, restartIntent)
        }
        super.onTaskRemoved(rootIntent)
    }

    private fun acquireWakeLock() {
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        if (wakeLock == null) {
            wakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "Ping::BackgroundListenerWakeLock"
            ).apply {
                setReferenceCounted(false)
                acquire()
            }
        }
    }

    private fun setEnabledPref(enabled: Boolean) {
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_ENABLED, enabled)
            .apply()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Ping Background Protection",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Persistent status while Ping listens for emergency triggers."
            }
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Ping is protecting you in the background")
            .setContentText("Listening for your 3-clap emergency trigger")
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openIntent)
            .build()
    }

    override fun onDestroy() {
        shouldListen = false
        isRunning = false
        listenThread?.interrupt()
        listenThread = null
        try {
            wakeLock?.release()
        } catch (_: Throwable) {}
        wakeLock = null
        super.onDestroy()
    }
}
