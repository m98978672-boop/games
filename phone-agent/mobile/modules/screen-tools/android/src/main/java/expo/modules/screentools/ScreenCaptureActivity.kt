package expo.modules.screentools

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle

/**
 * Transparent activity that only shows the Android screen-capture consent
 * dialog and hands the one-shot grant to the capture service.
 */
class ScreenCaptureActivity : Activity() {
  companion object {
    const val REQUEST_CODE = 7311
    const val EXTRA_RESULT_CODE = "capture-result-code"
    const val EXTRA_RESULT_DATA = "capture-result-data"
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    try {
      val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
      startActivityForResult(manager.createScreenCaptureIntent(), REQUEST_CODE)
    } catch (_: Exception) {
      ScreenCaptureBridge.fail("consent-dialog-unavailable")
      finish()
    }
  }

  @Deprecated("Deprecated in Java")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode == REQUEST_CODE && resultCode == RESULT_OK && data != null) {
      try {
        val serviceIntent = Intent(this, ScreenCaptureService::class.java)
          .putExtra(EXTRA_RESULT_CODE, resultCode)
          .putExtra(EXTRA_RESULT_DATA, data)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          startForegroundService(serviceIntent)
        } else {
          startService(serviceIntent)
        }
      } catch (_: Exception) {
        ScreenCaptureBridge.fail("capture-service-unavailable")
      }
    } else {
      ScreenCaptureBridge.fail("capture-permission-denied")
    }
    finish()
  }
}
