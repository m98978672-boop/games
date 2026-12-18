import { requireNativeModule } from 'expo-modules-core';

let native = null;
try {
  native = requireNativeModule('DownloadTools');
} catch {
  native = null;
}

/**
 * Background-capable file engine. Downloads run in an Android foreground
 * service, so they keep going while the app is minimized, resume after an
 * interruption (HTTP Range) and are verified before use. Also extracts the
 * model bundled into the APK and provides content:// URIs for opening files.
 */
export const downloadTools = {
  isAvailable() {
    return native !== null;
  },

  hasBundledAsset(assetName) {
    if (!native) return false;
    try {
      return native.hasBundledAsset(String(assetName)) === true;
    } catch {
      return false;
    }
  },

  getContentUri(path) {
    if (!native) throw new Error('File downloads are unavailable in this build.');
    return native.getContentUri(String(path));
  },

  onProgress(onProgress) {
    if (!native || typeof onProgress !== 'function' || typeof native.addListener !== 'function') {
      return { remove() {} };
    }
    return native.addListener('downloadProgress', (payload) => {
      onProgress({
        phase: 'download',
        bytesWritten: Number(payload?.bytesWritten ?? 0),
        bytesExpected: Number(payload?.bytesExpected ?? 0),
      });
    });
  },

  async startDownload({ url, destination, expectedSha256 = '', expectedBytes = 0, onProgress } = {}) {
    if (!native) throw new Error('File downloads are unavailable in this build.');
    if (typeof url !== 'string' || !/^https:\/\//i.test(url)) {
      throw new Error('Only HTTPS downloads are allowed.');
    }
    if (typeof destination !== 'string' || !destination.trim()) {
      throw new TypeError('A destination path is required.');
    }
    const subscription = this.onProgress(onProgress);
    try {
      return await native.startDownload(url, destination, String(expectedSha256 ?? ''), Number(expectedBytes) || 0);
    } finally {
      subscription.remove?.();
    }
  },

  cancel() {
    try {
      native?.cancelDownload?.();
    } catch {
      // Cancellation is best-effort.
    }
  },

  async extractBundledAsset({ assetName, destination, expectedBytes = 0, onProgress } = {}) {
    if (!native) throw new Error('File downloads are unavailable in this build.');
    const subscription = this.onProgress(onProgress);
    try {
      return await native.extractBundledAsset(String(assetName), String(destination), Number(expectedBytes) || 0);
    } finally {
      subscription.remove?.();
    }
  },
};
