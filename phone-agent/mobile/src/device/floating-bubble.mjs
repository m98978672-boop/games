import { requireNativeModule } from 'expo-modules-core';

let native = null;
try {
  native = requireNativeModule('FloatingChat');
} catch {
  native = null;
}

export const floatingBubble = {
  isAvailable() {
    return native !== null;
  },
  isOverlayPermissionGranted() {
    return native ? native.isOverlayPermissionGranted() === true : false;
  },
  showBubble() {
    return native ? native.showBubble() === true : false;
  },
  hideBubble() {
    return native ? native.hideBubble() === true : false;
  },
};
