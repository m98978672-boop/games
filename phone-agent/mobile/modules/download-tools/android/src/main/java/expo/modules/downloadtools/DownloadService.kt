package expo.modules.downloadtools

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Short-lived foreground service that downloads one HTTPS file while the app
 * may be in the background. It resumes partial downloads with HTTP Range
 * requests, streams progress to the JS bridge, verifies size and SHA-256 when
 * given, and stops itself when finished. The partial file is kept on cancel or
 * network failure so the next attempt continues from where it stopped.
 */
class DownloadService : Service() {

  companion object {
    const val EXTRA_URL = "download-url"
    const val EXTRA_DESTINATION = "download-destination"
    const val EXTRA_EXPECTED_SHA256 = "download-expected-sha256"
    const val EXTRA_EXPECTED_BYTES = "download-expected-bytes"
    const val MAX_BYTES = 2_500_000_000L
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val url = intent?.getStringExtra(EXTRA_URL) ?: ""
    val destination = DownloadBridge.toFilePath(intent?.getStringExtra(EXTRA_DESTINATION) ?: "")
    val expectedSha256 = intent?.getStringExtra(EXTRA_EXPECTED_SHA256)?.lowercase() ?: ""
    val expectedBytes = intent?.getLongExtra(EXTRA_EXPECTED_BYTES, 0L) ?: 0L
    if (url.isBlank() || destination.isBlank()) {
      DownloadBridge.fail("invalid-download-request")
      stopSelf()
      return START_NOT_STICKY
    }
    startAsForeground(0, 0)
    Thread {
      try {
        val result = run(url, destination, expectedSha256, expectedBytes)
        DownloadBridge.succeed(result)
      } catch (cancelled: DownloadCancelledException) {
        DownloadBridge.fail("cancelled")
      } catch (reason: IllegalStateException) {
        // Known failure reasons (sha256-mismatch, size-mismatch, http-<code>)
        // reach the JS layer so the user gets an accurate message.
        DownloadBridge.fail(reason.message?.takeIf { it.isNotBlank() } ?: "download-failed")
      } catch (_: Exception) {
        DownloadBridge.fail("download-failed")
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

  private class DownloadCancelledException : Exception()

  private fun run(url: String, destination: String, expectedSha256: String, expectedBytes: Long): Map<String, Any?> {
    val target = File(destination)
    val partial = File("$destination.part")
    target.parentFile?.mkdirs()

    if (target.exists() && expectedBytes > 0 && target.length() == expectedBytes) {
      val existingHash = sha256Of(target)
      if (expectedSha256.isEmpty() || existingHash == expectedSha256) {
        DownloadBridge.progress(target.length(), target.length())
        return mapOf("ok" to true, "path" to target.absolutePath, "bytes" to target.length(), "sha256" to existingHash, "resumed" to false)
      }
      target.delete()
    }

    var resumedFrom = if (partial.exists()) partial.length() else 0L
    if (resumedFrom > 0 && expectedBytes > 0 && resumedFrom >= expectedBytes) {
      // A stale or corrupt partial; start clean instead of serving it.
      partial.delete()
      resumedFrom = 0L
    }

    val connection = URL(url).openConnection() as HttpURLConnection
    connection.connectTimeout = 30_000
    connection.readTimeout = 60_000
    connection.instanceFollowRedirects = true
    connection.setRequestProperty("User-Agent", "PhoneAgent/29 (Android model download)")
    if (resumedFrom > 0) {
      connection.setRequestProperty("Range", "bytes=$resumedFrom-")
    }
    try {
      val status = connection.responseCode
      val ok = status == HttpURLConnection.HTTP_OK || status == HttpURLConnection.HTTP_PARTIAL
      if (!ok) {
        if (resumedFrom > 0) {
          // The server refused the range; retry once from scratch.
          partial.delete()
          return runFresh(url, destination, expectedSha256, expectedBytes)
        }
        throw IllegalStateException("http-$status")
      }
      if (status == HttpURLConnection.HTTP_OK && resumedFrom > 0) {
        partial.delete()
        resumedFrom = 0L
      }
      val totalFromServer = connection.contentLengthLong
      val expectedTotal = when {
        expectedBytes > 0 -> expectedBytes
        totalFromServer > 0 -> totalFromServer + resumedFrom
        else -> 0L
      }
      updateNotification(resumedFrom, expectedTotal)

      connection.inputStream.use { input ->
        FileOutputStream(partial, resumedFrom > 0).use { output ->
          val buffer = ByteArray(256 * 1024)
          var written = resumedFrom
          var sinceNotify = SystemClock.elapsedRealtime()
          while (true) {
            if (DownloadBridge.cancelRequested) throw DownloadCancelledException()
            val read = input.read(buffer)
            if (read < 0) break
            output.write(buffer, 0, read)
            written += read
            if (expectedTotal > 0 && written > expectedTotal + 16) {
              throw IllegalStateException("size-overflow")
            }
            val now = SystemClock.elapsedRealtime()
            if (now - sinceNotify >= 400) {
              sinceNotify = now
              DownloadBridge.progress(written, expectedTotal)
              updateNotification(written, expectedTotal)
            }
          }
          output.flush()
        }
      }

      if (expectedBytes > 0 && partial.length() != expectedBytes) {
        partial.delete()
        throw IllegalStateException("size-mismatch")
      }
      val hash = sha256Of(partial)
      if (expectedSha256.isNotEmpty() && hash != expectedSha256) {
        partial.delete()
        throw IllegalStateException("sha256-mismatch")
      }
      if (target.exists()) target.delete()
      if (!partial.renameTo(target)) {
        partial.copyTo(target, overwrite = true)
        partial.delete()
      }
      DownloadBridge.progress(target.length(), target.length())
      return mapOf("ok" to true, "path" to target.absolutePath, "bytes" to target.length(), "sha256" to hash, "resumed" to (resumedFrom > 0))
    } finally {
      connection.disconnect()
    }
  }

  private fun runFresh(url: String, destination: String, expectedSha256: String, expectedBytes: Long): Map<String, Any?> {
    File("${DownloadBridge.toFilePath(destination)}.part").delete()
    return run(url, destination, expectedSha256, expectedBytes)
  }

  private fun sha256Of(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buffer = ByteArray(256 * 1024)
      while (true) {
        if (DownloadBridge.cancelRequested) throw DownloadCancelledException()
        val read = input.read(buffer)
        if (read < 0) break
        digest.update(buffer, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  @Suppress("DEPRECATION")
  private fun startAsForeground(written: Long, total: Long) {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel("downloads", "Загрузки", NotificationManager.IMPORTANCE_LOW)
      )
    }
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, "downloads")
    } else {
      Notification.Builder(this)
    }
    val notification = builder
      .setSmallIcon(android.R.drawable.stat_sys_download)
      .setContentTitle("Phone Agent")
      .setContentText("Загрузка файла…")
      .setOngoing(true)
      .build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(43, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
    } else {
      startForeground(43, notification)
    }
  }

  private fun updateNotification(written: Long, total: Long) {
    try {
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val text = if (total > 0) {
        "Загружено ${formatMb(written)} из ${formatMb(total)}"
      } else {
        "Загружено ${formatMb(written)}"
      }
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(this, "downloads")
      } else {
        @Suppress("DEPRECATION")
        Notification.Builder(this)
      }
      val notification = builder
        .setSmallIcon(android.R.drawable.stat_sys_download)
        .setContentTitle("Phone Agent")
        .setContentText(text)
        .setProgress(if (total > 0) 100 else 0, if (total > 0) ((written * 100) / total).toInt() else 0, total <= 0)
        .setOngoing(true)
        .build()
      manager.notify(43, notification)
    } catch (_: Exception) {
      // Progress notification is best-effort; the download itself continues.
    }
  }

  private fun formatMb(bytes: Long): String {
    val mb = bytes / (1024.0 * 1024.0)
    return "%.1f МБ".format(mb)
  }
}
