import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));

test('native module sources exist and are not hidden by .gitignore', () => {
  const required = [
    'modules/floating-chat/android/build.gradle',
    'modules/floating-chat/android/src/main/AndroidManifest.xml',
    'modules/floating-chat/android/src/main/java/expo/modules/floatingchat/FloatingChatModule.kt',
    'modules/floating-chat/android/src/main/java/expo/modules/floatingchat/FloatingChatService.kt',
    'modules/device-tools/android/build.gradle',
    'modules/device-tools/android/src/main/AndroidManifest.xml',
    'modules/device-tools/android/src/main/java/expo/modules/devicetools/DeviceToolsModule.kt',
    'modules/screen-tools/android/build.gradle',
    'modules/screen-tools/android/src/main/AndroidManifest.xml',
    'modules/screen-tools/android/src/main/java/expo/modules/screentools/ScreenToolsModule.kt',
    'modules/screen-tools/android/src/main/java/expo/modules/screentools/ScreenCaptureActivity.kt',
    'modules/screen-tools/android/src/main/java/expo/modules/screentools/ScreenCaptureService.kt',
    'modules/screen-tools/android/src/main/java/expo/modules/screentools/ScreenReaderService.kt',
    'modules/screen-tools/android/src/main/res/xml/screen_reader_service_config.xml',
    'modules/screen-tools/android/src/main/res/values/strings.xml',
    'modules/download-tools/android/build.gradle',
    'modules/download-tools/android/src/main/AndroidManifest.xml',
    'modules/download-tools/android/src/main/java/expo/modules/downloadtools/DownloadToolsModule.kt',
    'modules/download-tools/android/src/main/java/expo/modules/downloadtools/DownloadService.kt',
    'modules/download-tools/android/src/main/java/expo/modules/downloadtools/DownloadBridge.kt',
    'modules/download-tools/android/src/main/res/xml/download_tools_filepaths.xml',
  ];
  for (const rel of required) {
    assert.ok(existsSync(join(root, rel)), `missing native module file: ${rel}`);
  }

  const gitignore = readFileSync(join(root, '.gitignore'), 'utf8');
  const lines = gitignore.split('\n').map((line) => line.trim()).filter(Boolean);
  for (const line of lines) {
    // A bare android/ or ios/ rule would silently exclude modules/*/android
    // sources from every commit — only anchored prebuild-output rules are ok.
    assert.ok(
      line.startsWith('/') || !/^(android|ios)\/?$/.test(line),
      `.gitignore rule "${line}" must be anchored to the app root (/android/, /ios/)`,
    );
  }
});

test('native module classes and functions match what the JS layer requires', () => {
  const floating = readFileSync(
    join(root, 'modules/floating-chat/android/src/main/java/expo/modules/floatingchat/FloatingChatModule.kt'),
    'utf8',
  );
  for (const symbol of ['class FloatingChatModule', 'isOverlayPermissionGranted', 'showBubble', 'hideBubble', 'FloatingChatService']) {
    assert.ok(floating.includes(symbol), `FloatingChatModule.kt must define ${symbol}`);
  }
  const service = readFileSync(
    join(root, 'modules/floating-chat/android/src/main/java/expo/modules/floatingchat/FloatingChatService.kt'),
    'utf8',
  );
  assert.ok(service.includes('phoneagent://chat'));

  const tools = readFileSync(
    join(root, 'modules/device-tools/android/src/main/java/expo/modules/devicetools/DeviceToolsModule.kt'),
    'utf8',
  );
  for (const symbol of [
    'class DeviceToolsModule',
    'deviceReport',
    'hasAllFilesAccess',
    'requestAllFilesAccess',
    'canWriteSystemSettings',
    'requestWriteSystemSettings',
    'setSystemSetting',
    'openUri',
    'launchApp',
    'closeApp',
    'goHome',
    'uninstallApp',
  ]) {
    assert.ok(tools.includes(symbol), `DeviceToolsModule.kt must define ${symbol}`);
  }

  const floatingConfig = JSON.parse(readFileSync(join(root, 'modules/floating-chat/expo-module.config.json'), 'utf8'));
  assert.deepEqual(floatingConfig.android.modules, ['expo.modules.floatingchat.FloatingChatModule']);
  const toolsConfig = JSON.parse(readFileSync(join(root, 'modules/device-tools/expo-module.config.json'), 'utf8'));
  assert.deepEqual(toolsConfig.android.modules, ['expo.modules.devicetools.DeviceToolsModule']);

  const screen = readFileSync(
    join(root, 'modules/screen-tools/android/src/main/java/expo/modules/screentools/ScreenToolsModule.kt'),
    'utf8',
  );
  for (const symbol of ['class ScreenToolsModule', 'ScreenTools', 'captureScreenText', 'tapScreenText', 'isAccessibilityEnabled', 'isAvailable', 'ScreenCaptureActivity', 'SuspendBody']) {
    assert.ok(screen.includes(symbol), `ScreenToolsModule.kt must define ${symbol}`);
  }
  const screenReader = readFileSync(
    join(root, 'modules/screen-tools/android/src/main/java/expo/modules/screentools/ScreenReaderService.kt'),
    'utf8',
  );
  for (const symbol of ['class ScreenReaderService', 'AccessibilityService', 'readScreen', 'clickByText', 'ACTION_CLICK']) {
    assert.ok(screenReader.includes(symbol), `ScreenReaderService.kt must define ${symbol}`);
  }
  const screenService = readFileSync(
    join(root, 'modules/screen-tools/android/src/main/java/expo/modules/screentools/ScreenCaptureService.kt'),
    'utf8',
  );
  for (const symbol of ['class ScreenCaptureService', 'MediaProjection', 'TextRecognition', 'FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION']) {
    assert.ok(screenService.includes(symbol), `ScreenCaptureService.kt must define ${symbol}`);
  }
  const screenConfig = JSON.parse(readFileSync(join(root, 'modules/screen-tools/expo-module.config.json'), 'utf8'));
  assert.deepEqual(screenConfig.android.modules, ['expo.modules.screentools.ScreenToolsModule']);

  const download = readFileSync(
    join(root, 'modules/download-tools/android/src/main/java/expo/modules/downloadtools/DownloadToolsModule.kt'),
    'utf8',
  );
  for (const symbol of ['class DownloadToolsModule', 'DownloadTools', 'startDownload', 'extractBundledAsset', 'hasBundledAsset', 'getContentUri', 'cancelDownload', 'SuspendBody', 'DownloadBridge.toFilePath']) {
    assert.ok(download.includes(symbol), `DownloadToolsModule.kt must define ${symbol}`);
  }
  const downloadService = readFileSync(
    join(root, 'modules/download-tools/android/src/main/java/expo/modules/downloadtools/DownloadService.kt'),
    'utf8',
  );
  for (const symbol of ['class DownloadService', 'FOREGROUND_SERVICE_TYPE_DATA_SYNC', 'Range', 'SHA-256', 'renameTo', 'DownloadBridge.toFilePath', 'catch (reason: IllegalStateException)']) {
    assert.ok(downloadService.includes(symbol), `DownloadService.kt must define ${symbol}`);
  }
  const downloadBridge = readFileSync(
    join(root, 'modules/download-tools/android/src/main/java/expo/modules/downloadtools/DownloadBridge.kt'),
    'utf8',
  );
  assert.ok(downloadBridge.includes('fun toFilePath'), 'DownloadBridge.kt must normalize file:// URIs to filesystem paths');
  const downloadWrapper = readFileSync(join(root, 'src/device/download-tools.mjs'), 'utf8');
  assert.ok(downloadWrapper.includes('toNativePath'), 'the JS wrapper must normalize destinations at the bridge boundary');
  const downloadConfig = JSON.parse(readFileSync(join(root, 'modules/download-tools/expo-module.config.json'), 'utf8'));
  assert.deepEqual(downloadConfig.android.modules, ['expo.modules.downloadtools.DownloadToolsModule']);
});
