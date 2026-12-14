import { requireNativeModule } from 'expo-modules-core';

let native = null;
try {
  native = requireNativeModule('DeviceTools');
} catch {
  native = null;
}

/**
 * Thin JS wrapper over the Android `DeviceTools` native module. Every call is
 * local to the device; the app layer decides which results the model may see
 * and what needs user confirmation first.
 */
export const deviceTools = {
  isAvailable() {
    return native !== null;
  },
  deviceReport() {
    if (!native) throw new Error('Device tools are unavailable in this build.');
    return native.deviceReport();
  },
  hasAllFilesAccess() {
    return native ? native.hasAllFilesAccess() === true : false;
  },
  requestAllFilesAccess() {
    return native ? native.requestAllFilesAccess() === true : false;
  },
  canWriteSystemSettings() {
    return native ? native.canWriteSystemSettings() === true : false;
  },
  requestWriteSystemSettings() {
    return native ? native.requestWriteSystemSettings() === true : false;
  },
  setSystemSetting(name, value) {
    if (!native) throw new Error('Device tools are unavailable in this build.');
    return native.setSystemSetting(name, value);
  },
  openUri(uri) {
    if (!native) return false;
    return native.openUri(uri) === true;
  },
  launchApp(packageName) {
    if (!native) return { ok: false, error: 'unavailable' };
    return native.launchApp(packageName);
  },
  closeApp(packageName) {
    if (!native) return { ok: false, error: 'unavailable' };
    return native.closeApp(packageName);
  },
  goHome() {
    return native ? native.goHome() === true : false;
  },
  uninstallApp(packageName) {
    return native ? native.uninstallApp(packageName) === true : false;
  },
};
