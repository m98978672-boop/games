package expo.modules.floatingchat

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Minimal Android-only module that keeps a floating chat bubble over other
 * apps. Tapping the bubble opens the Phone Agent chat through the
 * `phoneagent://chat` deep link; the bubble itself performs no other actions.
 */
class FloatingChatModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FloatingChat")

    Function("isOverlayPermissionGranted") {
      val context = appContext.reactContext ?: return@Function false
      Settings.canDrawOverlays(context)
    }

    Function("showBubble") {
      val context = appContext.reactContext ?: return@Function false
      if (!Settings.canDrawOverlays(context)) return@Function false
      val intent = Intent(context, FloatingChatService::class.java).apply {
        action = FloatingChatService.ACTION_SHOW
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
      true
    }

    Function("hideBubble") {
      val context = appContext.reactContext ?: return@Function false
      val intent = Intent(context, FloatingChatService::class.java).apply {
        action = FloatingChatService.ACTION_HIDE
      }
      context.startService(intent)
      true
    }
  }
}
