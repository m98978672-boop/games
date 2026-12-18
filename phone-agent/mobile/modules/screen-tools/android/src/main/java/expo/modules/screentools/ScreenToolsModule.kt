package expo.modules.screentools

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

/**
 * Screen understanding: the interface text (including Cyrillic) is read
 * structurally through the accessibility service; a screenshot captured with
 * the one-shot Android consent is OCR'd on-device (bundled ML Kit) to cover
 * images, canvases and games. Taps go through clickable controls by label.
 * Nothing is uploaded anywhere.
 */
class ScreenToolsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ScreenTools")

    Function("isAvailable") {
      true
    }

    Function("isAccessibilityEnabled") {
      ScreenReaderService.isEnabled()
    }

    AsyncFunction("captureScreenText").SuspendBody<Any?> {
      val reactContext = appContext.reactContext
        ?: return@SuspendBody mapOf("ok" to false, "error" to "no-context")

      val screen = withContext(Dispatchers.IO) {
        try {
          ScreenReaderService.readScreen()
        } catch (_: Exception) {
          null
        }
      }

      val capture = withTimeoutOrNull(45_000) {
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

      val uiText = (screen?.get("text") as? String)?.trim() ?: ""
      val ocrText = (capture["text"] as? String)?.trim() ?: ""
      val captureOk = capture["ok"] == true
      val merged = if (uiText.isNotEmpty()) uiText else ocrText
      if (!captureOk && uiText.isEmpty()) {
        return@SuspendBody mapOf(
          "ok" to false,
          "error" to (capture["error"] as? String ?: "capture-failed"),
          "accessibilityEnabled" to ScreenReaderService.isEnabled(),
        )
      }
      mapOf(
        "ok" to true,
        "text" to merged,
        "uiText" to uiText,
        "ocrText" to ocrText,
        "packageName" to ((screen?.get("packageName") as? String) ?: ""),
        "imagePath" to ((capture["imagePath"] as? String) ?: ""),
        "width" to (capture["width"] ?: 0),
        "height" to (capture["height"] ?: 0),
        "accessibilityEnabled" to ScreenReaderService.isEnabled(),
      )
    }

    AsyncFunction("tapScreenText").SuspendBody<Any?, String> { text ->
      withContext(Dispatchers.IO) {
        try {
          ScreenReaderService.clickByText(text)
        } catch (_: Exception) {
          mapOf("ok" to false, "error" to "tap-failed")
        }
      }
    }
    AsyncFunction("typeText").SuspendBody<Any?, String, String> { text, label ->
      withContext(Dispatchers.IO) {
        try {
          ScreenReaderService.typeText(text, label)
        } catch (_: Exception) {
          mapOf("ok" to false, "error" to "type-failed")
        }
      }
    }
    AsyncFunction("pressKey").SuspendBody<Any?, String> { key ->
      withContext(Dispatchers.IO) {
        try {
          ScreenReaderService.pressKey(key)
        } catch (_: Exception) {
          mapOf("ok" to false, "error" to "press-failed")
        }
      }
    }
    AsyncFunction("scrollScreen").SuspendBody<Any?, String> { direction ->
      withContext(Dispatchers.IO) {
        try {
          ScreenReaderService.scrollScreen(direction)
        } catch (_: Exception) {
          mapOf("ok" to false, "error" to "scroll-failed")
        }
      }
    }
  }
}
