package expo.modules.screentools

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

/**
 * Reads what is currently on the screen: the user grants a one-shot Android
 * screen-capture permission in the system dialog, one frame is captured into
 * app memory, recognized on-device (ML Kit, Latin + Cyrillic) and returned as
 * text. The frame can be kept as a PNG in app storage. Nothing is uploaded.
 */
class ScreenToolsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ScreenTools")

    Function("isAvailable") {
      true
    }

    AsyncFunction("captureScreenText") Coroutine {
      val reactContext = appContext.reactContext
        ?: return@Coroutine mapOf("ok" to false, "error" to "no-context")

      val result = withTimeoutOrNull(45_000) {
        suspendCancellableCoroutine<Map<String, Any?>> { continuation ->
          ScreenCaptureBridge.pending = object : ScreenCaptureBridge.Pending {
            override fun succeed(value: Map<String, Any?>) {
              if (continuation.isActive) continuation.resume(value)
            }

            override fun fail(message: String) {
              if (continuation.isActive) {
                continuation.resume(mapOf("ok" to false, "error" to message))
              }
            }
          }
          val launched = try {
            val intent = Intent(reactContext, ScreenCaptureActivity::class.java)
              .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            Handler(Looper.getMainLooper()).post {
              try {
                reactContext.startActivity(intent)
              } catch (_: Exception) {
                ScreenCaptureBridge.fail("consent-activity-unavailable")
              }
            }
            true
          } catch (_: Exception) {
            false
          }
          if (!launched) {
            ScreenCaptureBridge.pending = null
            if (continuation.isActive) {
              continuation.resume(mapOf("ok" to false, "error" to "consent-activity-unavailable"))
            }
          }
        }
      } ?: mapOf("ok" to false, "error" to "timeout")

      result
    }
  }
}
