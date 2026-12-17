package expo.modules.screentools

/**
 * One pending screen-capture request at a time. The module registers a
 * callback, the consent activity and the capture service complete it exactly
 * once; every later call observes an empty bridge and fails fast.
 */
object ScreenCaptureBridge {
  interface Pending {
    fun succeed(value: Map<String, Any?>)
    fun fail(message: String)
  }

  @Volatile
  var pending: Pending? = null

  fun succeed(value: Map<String, Any?>) {
    val request = pending
    pending = null
    request?.succeed(value)
  }

  fun fail(message: String) {
    val request = pending
    pending = null
    request?.fail(message)
  }
}
