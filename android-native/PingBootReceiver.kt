package app.ping.sos

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

/**
 * Automatically restarts PingForegroundService after device reboot if
 * background protection was enabled by the user.
 *
 * Copy into: android/app/src/main/java/app/ping/sos/PingBootReceiver.kt
 */
class PingBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return

        val prefs = context.getSharedPreferences(
            PingForegroundService.PREFS_NAME,
            Context.MODE_PRIVATE
        )
        val enabled = prefs.getBoolean(PingForegroundService.KEY_ENABLED, false)
        if (!enabled) return

        val serviceIntent = Intent(context, PingForegroundService::class.java).apply {
            action = PingForegroundService.ACTION_START
        }
        ContextCompat.startForegroundService(context, serviceIntent)
    }
}
