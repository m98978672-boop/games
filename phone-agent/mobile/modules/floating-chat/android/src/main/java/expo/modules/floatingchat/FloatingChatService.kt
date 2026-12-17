package expo.modules.floatingchat

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import kotlin.math.abs

/**
 * Foreground service that owns one draggable floating bubble. Tapping it
 * opens the Phone Agent chat (`phoneagent://chat`); dragging moves it.
 * No data leaves the device and no other UI is controlled.
 */
class FloatingChatService : Service() {
  companion object {
    const val ACTION_SHOW = "expo.modules.floatingchat.SHOW"
    const val ACTION_HIDE = "expo.modules.floatingchat.HIDE"
    private const val NOTIFICATION_ID = 71337
    private const val CHANNEL_ID = "phone-agent-floating-chat"
  }

  private var bubbleView: View? = null
  private var windowManager: WindowManager? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_HIDE) {
      removeBubble()
      stopSelf()
      return START_NOT_STICKY
    }
    startAsForeground()
    showBubble()
    return START_STICKY
  }

  @Suppress("DEPRECATION")
  private fun startAsForeground() {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Floating chat", NotificationManager.IMPORTANCE_LOW)
      )
    }
    val launch = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      data = Uri.parse("phoneagent://chat")
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    val pending = PendingIntent.getActivity(this, 0, launch ?: Intent(), pendingFlags)
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      Notification.Builder(this)
    }
    val notification = builder
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle("Phone Agent")
      .setContentText("Плавающий чат активен: коснитесь кнопки, чтобы открыть ИИ")
      .setContentIntent(pending)
      .setOngoing(true)
      .build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  private fun showBubble() {
    if (bubbleView != null) return
    val manager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
    windowManager = manager
    val size = (58 * resources.displayMetrics.density).toInt()
    val view = TextView(this).apply {
      text = "✦"
      textSize = 22f
      gravity = Gravity.CENTER
      setTextColor(0xFFFFFFFF.toInt())
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(0xFF4D6BFE.toInt())
      }
    }

    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    } else {
      @Suppress("DEPRECATION")
      WindowManager.LayoutParams.TYPE_PHONE
    }
    val params = WindowManager.LayoutParams(size, size, type, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT).apply {
      gravity = Gravity.TOP or Gravity.START
      x = 24
      y = 220
    }

    var downRawX = 0f
    var downRawY = 0f
    var startX = 0
    var startY = 0
    var dragging = false
    view.setOnTouchListener { v, event ->
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          downRawX = event.rawX
          downRawY = event.rawY
          startX = params.x
          startY = params.y
          dragging = false
          true
        }
        MotionEvent.ACTION_MOVE -> {
          val dx = event.rawX - downRawX
          val dy = event.rawY - downRawY
          if (abs(dx) > 8f || abs(dy) > 8f) dragging = true
          params.x = startX + dx.toInt()
          params.y = startY + dy.toInt()
          try {
            manager.updateViewLayout(v, params)
          } catch (_: Exception) {
          }
          true
        }
        MotionEvent.ACTION_UP -> {
          if (!dragging) openChat()
          true
        }
        else -> false
      }
    }

    try {
      manager.addView(view, params)
      bubbleView = view
    } catch (_: Exception) {
      bubbleView = null
    }
  }

  private fun openChat() {
    val launch = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      data = Uri.parse("phoneagent://chat")
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    if (launch != null) {
      try {
        startActivity(launch)
      } catch (_: Exception) {
      }
    }
  }

  private fun removeBubble() {
    val view = bubbleView ?: return
    try {
      windowManager?.removeViewImmediate(view)
    } catch (_: Exception) {
    }
    bubbleView = null
  }

  override fun onDestroy() {
    removeBubble()
    super.onDestroy()
  }
}
