package expo.modules.screentools

import android.accessibilityservice.AccessibilityService
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Reads the text of the active window and taps controls by their labels.
 * The user enables this service once in Settings → Accessibility; everything
 * it reads or taps goes through explicit in-app confirmations in the chat and
 * is processed on the device only.
 */
class ScreenReaderService : AccessibilityService() {

  companion object {
    @Volatile
    private var instance: ScreenReaderService? = null

    fun isEnabled(): Boolean = instance != null

    /** Text of the active window (UI labels, messages, inputs) plus the foreground package. */
    fun readScreen(): Map<String, Any?>? {
      val service = instance ?: return null
      val root = service.rootInActiveWindow ?: return null
      val out = StringBuilder()
      collectText(root, out, 0)
      val text = out.toString().trim()
      return mapOf(
        "text" to text,
        "packageName" to (root.packageName?.toString() ?: ""),
      )
    }

    /**
     * Tap the control whose visible label contains [query]; if the matching
     * node itself is not clickable, its closest clickable ancestor is tapped.
     */
    fun clickByText(query: String): Map<String, Any?> {
      val service = instance ?: return mapOf("ok" to false, "error" to "accessibility-disabled")
      val root = service.rootInActiveWindow ?: return mapOf("ok" to false, "error" to "no-active-window")
      val needle = query.trim().lowercase()
      if (needle.isEmpty()) return mapOf("ok" to false, "error" to "empty-target")
      val target = findNodeByText(root, needle, 0) ?: return mapOf("ok" to false, "error" to "text-not-found")
      val matched = target.text?.toString() ?: target.contentDescription?.toString() ?: ""
      var node: AccessibilityNodeInfo? = target
      var clicked = false
      while (node != null) {
        if (node.isClickable) {
          clicked = node.performAction(AccessibilityNodeInfo.ACTION_CLICK)
          break
        }
        node = node.parent
      }
      val result = mutableMapOf<String, Any?>(
        "ok" to clicked,
        "clickedText" to matched,
        "packageName" to (root.packageName?.toString() ?: ""),
      )
      if (!clicked) result["error"] = "could-not-tap"
      return result
    }

    /**
     * Type [text] into an input field: the focused editable field, the first
     * editable field, or — when [label] is given — the editable field near the
     * control whose visible label contains [label].
     */
    fun typeText(text: String, label: String): Map<String, Any?> {
      val service = instance ?: return mapOf("ok" to false, "error" to "accessibility-disabled")
      val root = service.rootInActiveWindow ?: return mapOf("ok" to false, "error" to "no-active-window")
      val needle = label.trim().lowercase()
      val target = if (needle.isNotEmpty()) {
        findEditableForLabel(root, needle, 0)
      } else {
        findFocusedEditable(root, 0) ?: findFirstEditable(root, 0)
      } ?: return mapOf(
        "ok" to false,
        "error" to if (needle.isNotEmpty()) "field-not-found" else "no-editable-field",
      )
      try {
        target.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        val args = Bundle()
        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
        val ok = target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
        val result = mutableMapOf<String, Any?>(
          "ok" to ok,
          "typedLength" to text.length,
          "field" to (target.text?.toString() ?: target.contentDescription?.toString() ?: ""),
          "packageName" to (root.packageName?.toString() ?: ""),
        )
        if (!ok) result["error"] = "could-not-type"
        return result
      } finally {
        target.recycle()
      }
    }

    /** Global navigation keys: back, home, recents, notifications. */
    fun pressKey(key: String): Map<String, Any?> {
      val service = instance ?: return mapOf("ok" to false, "error" to "accessibility-disabled")
      val action = when (key.trim().lowercase()) {
        "back" -> AccessibilityService.GLOBAL_ACTION_BACK
        "home" -> AccessibilityService.GLOBAL_ACTION_HOME
        "recents" -> AccessibilityService.GLOBAL_ACTION_RECENTS
        "notifications" -> AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS
        else -> return mapOf("ok" to false, "error" to "unsupported-key")
      }
      val ok = service.performGlobalAction(action)
      val result = mutableMapOf<String, Any?>("ok" to ok, "key" to key)
      if (!ok) result["error"] = "could-not-press"
      return result
    }

    /** Scroll the active window ("down" reveals content below, "up" goes back). */
    fun scrollScreen(direction: String): Map<String, Any?> {
      val service = instance ?: return mapOf("ok" to false, "error" to "accessibility-disabled")
      val root = service.rootInActiveWindow ?: return mapOf("ok" to false, "error" to "no-active-window")
      val target = findScrollable(root, 0)
        ?: return mapOf("ok" to false, "error" to "no-scrollable")
      try {
        val forward = !direction.trim().lowercase().startsWith("up")
        val action = if (forward) {
          AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
        } else {
          AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
        }
        val ok = target.performAction(action)
        val result = mutableMapOf<String, Any?>(
          "ok" to ok,
          "direction" to direction,
          "packageName" to (root.packageName?.toString() ?: ""),
        )
        if (!ok) result["error"] = "could-not-scroll"
        return result
      } finally {
        target.recycle()
      }
    }

    private fun isEditable(node: AccessibilityNodeInfo): Boolean =
      node.isEditable || node.className?.toString()?.contains("EditText") == true

    private fun findFocusedEditable(node: AccessibilityNodeInfo, depth: Int): AccessibilityNodeInfo? {
      if (depth > 30) return null
      if (node.isFocused && isEditable(node)) return AccessibilityNodeInfo.obtain(node)
      for (index in 0 until node.childCount) {
        val child = node.getChild(index) ?: continue
        try {
          val found = findFocusedEditable(child, depth + 1)
          if (found != null) return found
        } finally {
          child.recycle()
        }
      }
      return null
    }

    private fun findFirstEditable(node: AccessibilityNodeInfo, depth: Int): AccessibilityNodeInfo? {
      if (depth > 30) return null
      if (isEditable(node)) return AccessibilityNodeInfo.obtain(node)
      for (index in 0 until node.childCount) {
        val child = node.getChild(index) ?: continue
        try {
          val found = findFirstEditable(child, depth + 1)
          if (found != null) return found
        } finally {
          child.recycle()
        }
      }
      return null
    }

    private fun findEditableForLabel(node: AccessibilityNodeInfo, needle: String, depth: Int): AccessibilityNodeInfo? {
      if (depth > 30) return null
      val text = node.text?.toString()?.lowercase()
      val description = node.contentDescription?.toString()?.lowercase()
      val matches = (text?.contains(needle) == true) || (description?.contains(needle) == true)
      if (matches) {
        if (isEditable(node)) return AccessibilityNodeInfo.obtain(node)
        val inside = findFirstEditable(node, 0)
        if (inside != null) return inside
        val parent = node.parent
        if (parent != null) {
          try {
            val sibling = findFirstEditable(parent, 0)
            if (sibling != null) return sibling
          } finally {
            parent.recycle()
          }
        }
      }
      for (index in 0 until node.childCount) {
        val child = node.getChild(index) ?: continue
        try {
          val found = findEditableForLabel(child, needle, depth + 1)
          if (found != null) return found
        } finally {
          child.recycle()
        }
      }
      return null
    }

    private fun findScrollable(node: AccessibilityNodeInfo, depth: Int): AccessibilityNodeInfo? {
      if (depth > 30) return null
      if (node.isScrollable || node.className?.toString()?.contains("WebView") == true) {
        return AccessibilityNodeInfo.obtain(node)
      }
      for (index in 0 until node.childCount) {
        val child = node.getChild(index) ?: continue
        try {
          val found = findScrollable(child, depth + 1)
          if (found != null) return found
        } finally {
          child.recycle()
        }
      }
      return null
    }

    private fun collectText(node: AccessibilityNodeInfo, out: StringBuilder, depth: Int) {
      if (depth > 30 || out.length > 30_000) return
      val text = node.text?.toString()
      val description = node.contentDescription?.toString()
      if (!text.isNullOrBlank()) {
        out.append(text.trim()).append('\n')
      }
      if (!description.isNullOrBlank() && description != text) {
        out.append(description.trim()).append('\n')
      }
      for (index in 0 until node.childCount) {
        val child = node.getChild(index) ?: continue
        try {
          collectText(child, out, depth + 1)
        } finally {
          child.recycle()
        }
      }
    }

    private fun findNodeByText(node: AccessibilityNodeInfo, needle: String, depth: Int): AccessibilityNodeInfo? {
      if (depth > 30) return null
      val text = node.text?.toString()?.lowercase()
      val description = node.contentDescription?.toString()?.lowercase()
      if ((text?.contains(needle) == true) || (description?.contains(needle) == true)) {
        return AccessibilityNodeInfo.obtain(node)
      }
      for (index in 0 until node.childCount) {
        val child = node.getChild(index) ?: continue
        try {
          val found = findNodeByText(child, needle, depth + 1)
          if (found != null) return found
        } finally {
          child.recycle()
        }
      }
      return null
    }
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    instance = this
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    // The service only answers on-demand reads; it never streams events.
  }

  override fun onInterrupt() {
  }

  override fun onDestroy() {
    instance = null
    super.onDestroy()
  }
}
