import { requireNativeModule } from 'expo-modules-core';

let native = null;
try {
  native = requireNativeModule('ScreenTools');
} catch {
  native = null;
}

/**
 * On-device screen recognition: the Android system dialog grants a one-shot
 * screen capture, one frame is OCR'd with the bundled ML Kit model (Latin +
 * Cyrillic) and the text is returned to the chat. Nothing leaves the device.
 */
export const screenTools = {
  isAvailable() {
    return native !== null;
  },
  async captureScreenText() {
    if (!native) throw new Error('Screen recognition is unavailable in this build.');
    return native.captureScreenText();
  },
};
