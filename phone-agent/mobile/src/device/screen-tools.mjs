import { requireNativeModule } from 'expo-modules-core';

let native = null;
try {
  native = requireNativeModule('ScreenTools');
} catch {
  native = null;
}

/**
 * Screen understanding fully on-device: the interface text (Cyrillic and not
 * only) is read structurally through the accessibility service the user once
 * enables; a screenshot consented in the Android system dialog is OCR'd with
 * the bundled ML Kit model for images, canvases and games. Taps go through
 * clickable controls by their visible labels. Nothing leaves the device.
 */
export const screenTools = {
  isAvailable() {
    return native !== null;
  },
  isAccessibilityEnabled() {
    return native ? native.isAccessibilityEnabled() === true : false;
  },
  async captureScreenText() {
    if (!native) throw new Error('Screen recognition is unavailable in this build.');
    return native.captureScreenText();
  },
  async tapScreenText(text) {
    if (!native) throw new Error('Screen recognition is unavailable in this build.');
    return native.tapScreenText(String(text ?? ''));
  },
  async typeText(text, label = '') {
    if (!native) throw new Error('Screen recognition is unavailable in this build.');
    return native.typeText(String(text ?? ''), String(label ?? ''));
  },
  async pressKey(key) {
    if (!native) throw new Error('Screen recognition is unavailable in this build.');
    return native.pressKey(String(key ?? ''));
  },
  async scrollScreen(direction) {
    if (!native) throw new Error('Screen recognition is unavailable in this build.');
    return native.scrollScreen(String(direction ?? 'down'));
  },
};
