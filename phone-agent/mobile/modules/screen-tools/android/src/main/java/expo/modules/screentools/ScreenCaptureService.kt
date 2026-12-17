package expo.modules.screentools

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.cyrillic.CyrillicTextRecognizerOptions
import java.io.File
import java.io.FileOutputStream

/**
 * Short-lived foreground service that holds the one-shot MediaProjection,
 * grabs a single frame, recognizes its text fully on-device and optionally
 * keeps the frame as a PNG in app storage. It stops itself afterwards.
 */
class ScreenCaptureService : Service() {

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    startAsForeground()
    val resultCode = intent?.getIntExtra(ScreenCaptureActivity.EXTRA_RESULT_CODE, 0) ?: 0
    val resultData = readResultData(intent)
    Thread {
      try {
        if (resultData == null || resultCode == 0) {
          ScreenCaptureBridge.fail("capture-permission-denied")
        } else {
          ScreenCaptureBridge.succeed(capture(resultCode, resultData))
        }
      } catch (_: Exception) {
        ScreenCaptureBridge.fail("capture-failed")
      } finally {
        try {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
          } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
          }
        } catch (_: Exception) {
        }
        stopSelf()
      }
    }.start()
    return START_NOT_STICKY
  }

  private fun readResultData(intent: Intent?): Intent? {
    if (intent == null) return null
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      intent.getParcelableExtra(ScreenCaptureActivity.EXTRA_RESULT_DATA, Intent::class.java)
    } else {
      @Suppress("DEPRECATION")
      intent.getParcelableExtra(ScreenCaptureActivity.EXTRA_RESULT_DATA)
    }
  }

  @Suppress("DEPRECATION")
  private fun startAsForeground() {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel("screen-capture", "Screen recognition", NotificationManager.IMPORTANCE_LOW)
      )
    }
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, "screen-capture")
    } else {
      Notification.Builder(this)
    }
    val notification = builder
      .setSmallIcon(android.R.drawable.ic_menu_camera)
      .setContentTitle("Phone Agent")
      .setContentText("Распознаёт содержимое экрана…")
      .setOngoing(true)
      .build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(42, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
    } else {
      startForeground(42, notification)
    }
  }

  private fun capture(resultCode: Int, resultData: Intent): Map<String, Any?> {
    val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
    val projection = manager.getMediaProjection(resultCode, resultData)
      ?: throw IllegalStateException("media-projection-unavailable")
    try {
      projection.registerCallback(object : MediaProjection.Callback() {}, Handler(Looper.getMainLooper()))
      val metrics = resources.displayMetrics
      var width = metrics.widthPixels
      var height = metrics.heightPixels
      val maxSide = 1600
      val longest = maxOf(width, height)
      if (longest > maxSide) {
        width = width * maxSide / longest
        height = height * maxSide / longest
      }
      val reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
      var display: VirtualDisplay? = null
      var frame: Image? = null
      try {
        display = projection.createVirtualDisplay(
          "phone-agent-screen",
          width,
          height,
          metrics.densityDpi,
          DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
          reader.surface,
          null,
          null,
        )
        val deadline = SystemClock.elapsedRealtime() + 5_000
        while (frame == null && SystemClock.elapsedRealtime() < deadline) {
          SystemClock.sleep(250)
          frame = reader.acquireLatestImage()
        }
        val image = frame ?: throw IllegalStateException("no-frame")
        val bitmap = imageToBitmap(image, width, height)
        image.close()
        frame = null

        val recognizer = TextRecognition.getClient(CyrillicTextRecognizerOptions.DEFAULT_OPTIONS)
        val text = try {
          val result = Tasks.await(recognizer.process(InputImage.fromBitmap(bitmap, 0)))
          result.text
        } finally {
          recognizer.close()
        }
        val savedPath = saveScreenshot(bitmap)
        return mapOf(
          "ok" to true,
          "text" to text,
          "imagePath" to (savedPath ?: ""),
          "width" to bitmap.width,
          "height" to bitmap.height,
        )
      } finally {
        frame?.close()
        try {
          display?.release()
        } catch (_: Exception) {
        }
        try {
          reader.close()
        } catch (_: Exception) {
        }
      }
    } finally {
      try {
        projection.stop()
      } catch (_: Exception) {
      }
    }
  }

  private fun imageToBitmap(image: Image, width: Int, height: Int): Bitmap {
    val plane = image.planes[0]
    val buffer = plane.buffer
    val pixelStride = plane.pixelStride
    val rowStride = plane.rowStride
    val rowPadding = rowStride - pixelStride * width
    val bitmap = Bitmap.createBitmap(width + rowPadding / pixelStride, height, Bitmap.Config.ARGB_8888)
    bitmap.copyPixelsFromBuffer(buffer)
    return if (rowPadding == 0) bitmap else Bitmap.createBitmap(bitmap, 0, 0, width, height)
  }

  private fun saveScreenshot(bitmap: Bitmap): String? {
    return try {
      val dir = getExternalFilesDir("screens") ?: return null
      if (!dir.exists()) dir.mkdirs()
      val file = File(dir, "screen-${System.currentTimeMillis()}.png")
      FileOutputStream(file).use { output ->
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)
      }
      file.absolutePath
    } catch (_: Exception) {
      null
    }
  }
}
