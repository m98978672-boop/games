package expo.modules.downloadtools

/**
 * One active download at a time. The module registers a pending request, the
 * foreground service reports progress and completes it exactly once. A cancel
 * flag makes the service stop at the next chunk and keep the partial file so
 * the next attempt resumes where it stopped.
 */
object DownloadBridge {
  interface Pending {
    fun succeed(value: Map<String, Any?>)
    fun fail(message: String)
    fun progress(written: Long, total: Long)
  }

  @Volatile
  var pending: Pending? = null

  @Volatile
  var cancelRequested: Boolean = false

  fun succeed(value: Map<String, Any?>) {
    val request = pending
    pending = null
    cancelRequested = false
    request?.succeed(value)
  }

  fun fail(message: String) {
    val request = pending
    pending = null
    cancelRequested = false
    request?.fail(message)
  }

  fun progress(written: Long, total: Long) {
    pending?.progress(written, total)
  }
}
