package com.example.souqna_mobile

import android.app.NotificationChannel
import android.app.NotificationManager
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.os.Bundle
import io.flutter.embedding.android.FlutterActivity

/** Creates the two alert channels with the Twist sounds (res/raw): a calm one for shoppers, a clearer one for shops and the team. */
class MainActivity : FlutterActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        makeChannel("twist_soft_v1", "إشعارات الطلبات", "تحديثات طلبك والعروض", "twist_soft", longArrayOf(0, 120, 80, 120))
        makeChannel("twist_team_v2", "تنبيهات Twist", "الطلبات الجديدة وتنبيهات الإدارة", "twist_alert", longArrayOf(0, 160, 90, 160))
    }

    private fun makeChannel(id: String, name: String, desc: String, rawName: String, pattern: LongArray) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val sound = Uri.parse("android.resource://$packageName/raw/$rawName")
        val channel = NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH).apply {
            description = desc
            enableVibration(true)
            vibrationPattern = pattern
            setSound(
                sound,
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build(),
            )
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }
}
