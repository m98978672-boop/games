package expo.modules.devicetools

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Read-only device inspection plus explicitly-granted write surfaces
 * (all-files access for the shared storage and the system-settings write
 * permission), app control (launch, background close, home, uninstall) and a
 * generic URI opener. Everything is reported to the JS side; the app layer
 * still requires in-app user confirmation before any of it is used on behalf
 * of the model.
 */
class DeviceToolsModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("DeviceTools")

    Function("deviceReport") { buildReport() }

    Function("hasAllFilesAccess") { hasAllFilesAccess() }

    Function("requestAllFilesAccess") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return@Function false
      val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION).apply {
        data = android.net.Uri.parse("package:${context.packageName}")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      try {
        context.startActivity(intent)
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("canWriteSystemSettings") { Settings.System.canWrite(context) }

    Function("requestWriteSystemSettings") {
      val intent = Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS).apply {
        data = android.net.Uri.parse("package:${context.packageName}")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      try {
        context.startActivity(intent)
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("setSystemSetting") { name: String, value: Int ->
      applySystemSetting(name, value)
    }

    Function("openUri") { uri: String ->
      val intent = Intent.parseUri(uri, Intent.URI_INTENT_SCHEME).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        selector = null
      }
      try {
        context.startActivity(intent)
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("launchApp") { packageName: String ->
      val intent = context.packageManager.getLaunchIntentForPackage(packageName)
        ?: return@Function mapOf("ok" to false, "error" to "app-not-found")
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        context.startActivity(intent)
        mapOf("ok" to true)
      } catch (_: Exception) {
        mapOf("ok" to false, "error" to "launch-failed")
      }
    }

    Function("closeApp") { packageName: String ->
      val installed = try {
        context.packageManager.getPackageInfo(packageName, 0)
        true
      } catch (_: Exception) {
        false
      }
      if (!installed) return@Function mapOf("ok" to false, "error" to "app-not-found")
      val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      try {
        manager.killBackgroundProcesses(packageName)
        mapOf("ok" to true, "method" to "background-processes")
      } catch (_: Exception) {
        mapOf("ok" to false, "error" to "close-failed")
      }
    }

    Function("goHome") {
      val intent = Intent(Intent.ACTION_MAIN).apply {
        addCategory(Intent.CATEGORY_HOME)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      try {
        context.startActivity(intent)
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("uninstallApp") { packageName: String ->
      val intent = Intent(Intent.ACTION_DELETE).apply {
        data = android.net.Uri.parse("package:$packageName")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      try {
        context.startActivity(intent)
        true
      } catch (_: Exception) {
        false
      }
    }
  }

  private fun hasAllFilesAccess(): Boolean {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      Environment.isExternalStorageManager()
    } else {
      context.checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) ==
        PackageManager.PERMISSION_GRANTED
    }
  }

  private fun batteryInfo(): Map<String, Any?> {
    val batteryManager = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
    val percent = batteryManager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
    val sticky = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
    val status = sticky?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
    val charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL
    val plugged = sticky?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
    return mapOf(
      "percent" to if (percent in 0..100) percent else null,
      "charging" to charging,
      "onWiredPower" to (plugged != 0),
    )
  }

  private fun storageInfo(path: java.io.File): Map<String, Any?> {
    return try {
      val stat = StatFs(path.absolutePath)
      mapOf(
        "totalBytes" to stat.totalBytes,
        "freeBytes" to stat.availableBytes,
      )
    } catch (_: Exception) {
      mapOf("totalBytes" to null, "freeBytes" to null)
    }
  }

  private fun memoryInfo(): Map<String, Any?> {
    val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    val info = ActivityManager.MemoryInfo()
    manager.getMemoryInfo(info)
    return mapOf(
      "totalBytes" to info.totalMem,
      "freeBytes" to info.availMem,
      "lowMemory" to info.lowMemory,
    )
  }

  private fun networkType(): String {
    val manager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val network = manager.activeNetwork ?: return "none"
    val caps = manager.getNetworkCapabilities(network) ?: return "none"
    return when {
      caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
      caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
      caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
      caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> "vpn"
      else -> "other"
    }
  }

  private fun installedApps(): Map<String, Any?> {
    val packageManager = context.packageManager
    val apps = packageManager.getInstalledApplications(PackageManager.GET_META_DATA)
    val entries = apps.map { info ->
      val label = try {
        packageManager.getApplicationLabel(info).toString()
      } catch (_: Exception) {
        info.packageName
      }
      mapOf(
        "name" to label,
        "package" to info.packageName,
        "system" to ((info.flags and ApplicationInfo.FLAG_SYSTEM) != 0),
      )
    }.sortedWith(compareBy<Map<String, Any?>>({ (it["system"] as? Boolean) == true }, { it["name"] as? String ?: "" }))
    return mapOf(
      "count" to entries.size,
      "apps" to entries.take(120),
    )
  }

  private fun buildReport(): Map<String, Any?> {
    val metrics = context.resources.displayMetrics
    return mapOf(
      "generatedAt" to System.currentTimeMillis(),
      "device" to mapOf(
        "manufacturer" to Build.MANUFACTURER,
        "model" to Build.MODEL,
        "androidVersion" to Build.VERSION.RELEASE,
        "sdkInt" to Build.VERSION.SDK_INT,
        "screenWidthPx" to metrics.widthPixels,
        "screenHeightPx" to metrics.heightPixels,
        "density" to metrics.density.toDouble(),
      ),
      "battery" to batteryInfo(),
      "storage" to mapOf(
        "internal" to storageInfo(Environment.getDataDirectory()),
        "shared" to storageInfo(Environment.getExternalStorageDirectory()),
      ),
      "memory" to memoryInfo(),
      "network" to mapOf("type" to networkType()),
      "apps" to installedApps(),
      "permissions" to mapOf(
        "allFilesAccess" to hasAllFilesAccess(),
        "writeSystemSettings" to Settings.System.canWrite(context),
      ),
    )
  }

  private fun applySystemSetting(name: String, value: Int): Map<String, Any?> {
    when (name) {
      "brightness" -> {
        if (value !in 0..255) throw IllegalArgumentException("brightness must be 0..255")
        if (!Settings.System.canWrite(context)) throw SecurityException("The system-settings write permission is not granted.")
        Settings.System.putInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
        Settings.System.putInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, value)
      }
      "screen_timeout" -> {
        if (value < 15_000 || value > 600_000) throw IllegalArgumentException("screen_timeout must be 15000..600000 ms")
        if (!Settings.System.canWrite(context)) throw SecurityException("The system-settings write permission is not granted.")
        Settings.System.putInt(context.contentResolver, Settings.System.SCREEN_OFF_TIMEOUT, value)
      }
      "media_volume", "ring_volume", "alarm_volume", "notification_volume" -> {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val stream = when (name) {
          "media_volume" -> AudioManager.STREAM_MUSIC
          "ring_volume" -> AudioManager.STREAM_RING
          "alarm_volume" -> AudioManager.STREAM_ALARM
          else -> AudioManager.STREAM_NOTIFICATION
        }
        val max = audio.getStreamMaxVolume(stream)
        if (value < 0 || value > max) throw IllegalArgumentException("volume must be 0..$max")
        audio.setStreamVolume(stream, value, 0)
      }
      else -> throw IllegalArgumentException("Unsupported setting: $name")
    }
    return mapOf("setting" to name, "value" to value)
  }
}
