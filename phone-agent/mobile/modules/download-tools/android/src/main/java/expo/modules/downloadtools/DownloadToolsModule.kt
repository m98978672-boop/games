package expo.modules.downloadtools

import android.content.Intent
import android.os.Build
import android.os.SystemClock
import androidx.core.content.FileProvider
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import kotlin.coroutines.resume

/**
 * Background-capable file engine: HTTPS downloads that continue in a foreground
 * service while the app is minimized, extraction of the model bundled into the
 * APK, and content:// URIs (via FileProvider) so the system can open files the
 * bot works with. Nothing here uploads anything anywhere.
 */
class DownloadToolsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DownloadTools")
    Events("downloadProgress")

    Function("isAvailable") {
      true
    }

    Function("hasBundledAsset") { assetName: String ->
      try {
        appContext.reactContext?.assets?.open(assetName)?.close()
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("getContentUri") { path: String ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("no-context")
      val authority = "${context.packageName}.downloadtools.fileprovider"
      FileProvider.getUriForFile(context, authority, File(DownloadBridge.toFilePath(path))).toString()
    }

    AsyncFunction("startDownload").SuspendBody<Any?, String, String, String, Double> { url, destination, expectedSha256, expectedBytes ->
      val reactContext = appContext.reactContext
        ?: return@SuspendBody mapOf("ok" to false, "error" to "no-context")
      if (DownloadBridge.pending != null) {
        return@SuspendBody mapOf("ok" to false, "error" to "download-busy")
      }
      DownloadBridge.cancelRequested = false
      suspendCancellableCoroutine<Map<String, Any?>> { continuation ->
        DownloadBridge.pending = object : DownloadBridge.Pending {
          override fun succeed(value: Map<String, Any?>) {
            if (continuation.isActive) continuation.resume(value)
          }

          override fun fail(message: String) {
            if (continuation.isActive) continuation.resume(mapOf("ok" to false, "error" to message))
          }

          override fun progress(written: Long, total: Long) {
            sendEvent("downloadProgress", mapOf("bytesWritten" to written, "bytesExpected" to total))
          }
        }
        val started = try {
          val intent = Intent(reactContext, DownloadService::class.java)
            .putExtra(DownloadService.EXTRA_URL, url)
            .putExtra(DownloadService.EXTRA_DESTINATION, DownloadBridge.toFilePath(destination))
            .putExtra(DownloadService.EXTRA_EXPECTED_SHA256, expectedSha256)
            .putExtra(DownloadService.EXTRA_EXPECTED_BYTES, expectedBytes.toLong())
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            reactContext.startForegroundService(intent)
          } else {
            reactContext.startService(intent)
          }
          true
        } catch (_: Exception) {
          false
        }
        if (!started) {
          DownloadBridge.pending = null
          if (continuation.isActive) {
            continuation.resume(mapOf("ok" to false, "error" to "download-service-unavailable"))
          }
        }
      }
    }

    Function("cancelDownload") {
      DownloadBridge.cancelRequested = true
    }

    AsyncFunction("extractBundledAsset").SuspendBody<Any?, String, String, Double> { assetName, destination, expectedBytes ->
      withContext(Dispatchers.IO) {
        val destPath = DownloadBridge.toFilePath(destination)
        val target = File(destPath)
        val part = File("$destPath.part")
        try {
          val context = appContext.reactContext
            ?: return@withContext mapOf("ok" to false, "error" to "no-context")
          target.parentFile?.mkdirs()
          val total = expectedBytes.toLong()
          context.assets.open(assetName).use { input ->
            FileOutputStream(part).use { output ->
              val buffer = ByteArray(256 * 1024)
              var written = 0L
              var sinceNotify = SystemClock.elapsedRealtime()
              while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                output.write(buffer, 0, read)
                written += read
                val now = SystemClock.elapsedRealtime()
                if (now - sinceNotify >= 400) {
                  sinceNotify = now
                  sendEvent("downloadProgress", mapOf("bytesWritten" to written, "bytesExpected" to total))
                }
              }
              output.flush()
            }
          }
          sendEvent("downloadProgress", mapOf("bytesWritten" to part.length(), "bytesExpected" to total))
          if (target.exists()) target.delete()
          if (!part.renameTo(target)) {
            part.copyTo(target, overwrite = true)
            part.delete()
          }
          mapOf("ok" to true, "path" to target.absolutePath, "bytes" to target.length())
        } catch (error: Exception) {
          part.delete()
          mapOf("ok" to false, "error" to (error.message ?: "extract-failed"))
        }
      }
    }
  }
}
