# Phone Agent Mobile

Cross-platform Expo native shell for the platform-neutral orchestration core in `../core/`. The vertical slices run on Android and iOS: an encrypted local queue, a dedicated chat screen with message bubbles, a draggable floating chat bubble over other apps (Android), a user-imported GGUF model runtime, confirmed allowlisted device actions (open settings/link/map, dial, alarm, calendar, device report, shared-storage file read/write, app source inspection, brightness/volume/timeout settings), and one narrow native action: opening the OS share sheet after a separate in-app confirmation.

## Run / build

```sh
cd phone-agent/mobile
npm ci
npm start
```

This app uses SQLCipher and `llama.rn` native code, so **Expo Go is not sufficient**. Build a custom development client or native project:

```sh
npm run android   # requires Android SDK + Java
npm run ios       # requires macOS + Xcode
npm run export:native  # JS bundle check for both targets; not a native compile
```

The app currently targets iOS 16.4+ (Expo SDK 58 baseline). Android uses the SDK default minimum. The exact supported devices and OS versions still need to be checked on hardware. Expo generated the temporary identifiers `com.anonymous.phoneagent` for both platforms; choose a permanent unique Android package name and iOS bundle identifier before any release build.

`llama.rn` downloads its prebuilt Android/iOS artifacts from GitHub in its install lifecycle. If that download is blocked by certificate/network policy, keep TLS verification enabled and fix the build environment rather than bypassing certificate checks. This sandbox's normal install hit a certificate verification error; the JS packages were installed with lifecycle scripts disabled for bundle/tests, so native inference has **not** been built or exercised here.

## Included flow

1. On first launch, the app opens the SQLCipher database. Its random key is stored with `expo-secure-store`; if the protected key is malformed or the database cannot be decrypted, the app fails closed and does not overwrite the queue.
2. The user selects a local `.gguf` file. The app checks the actual file size and rejects files at or above **40,000,000,000 bytes**. It does not download model weights. Imported model files live in the app cache to avoid large device backups; the OS may clear the cache, in which case the model must be selected again.
3. The user chooses a recognized open license and enters the source/model-card URL, then confirms they checked both the source model and the quantized GGUF. The app validates the HTTPS URL, license allowlist, explicit confirmation and file-size bound. **It cannot independently verify a model card or license offline**; the confirmation is a user/operator assertion, not cryptographic proof.
4. Text inference is routed only to the local device worker and remains `local-only`. The current llama.cpp wrapper uses a conservative CPU configuration (`n_gpu_layers: 0`, 2,048 context tokens, at most 512 generated tokens). Speed, RAM and battery need measurement on target phones; acceleration is not enabled by this configuration.
5. “Share text” is a separate native action. The exact text is previewed in the queue, the user must approve it, and only then does Android/iOS show its share UI. Phone Agent does not select a recipient; the user can dismiss the system sheet.
6. On restart, tasks found in `running` state become `blocked` for review; the app will not replay a possibly completed native action automatically.
7. The assistant can keep a **memory diary** of durable facts the user wants remembered. Entries are stored encrypted in the same SQLCipher database, are listed and deletable in the settings tab, and are injected only into local prompts — the cloud route never receives the diary. Writing an entry goes through the same confirmation card as every state-changing action.

## Android preview updates

- Android checks the public GitHub Releases API for prereleases in `m98978672-boop/games` on each fresh app launch. While the process stays alive, foreground-return checks are throttled to once per six hours; the in-app **Check for updates** button can run one immediately.
- Only tags matching `phone-agent-preview-<run>-<attempt>` that contain the expected `PhoneAgent-Android-preview.apk` asset are considered. A newer preview opens a confirmation dialog; the APK is then **downloaded automatically**, verified against that release's `SHA256SUMS.txt`, and shown with one **Install update** button that opens the Android system installer — the user still approves the installation in the system dialog, and an unverified file is never handed to the installer. Failures offer retry and the release page. Phone Agent never installs anything silently.
- The GitHub preview workflow sets Android `versionCode` from the tag (`run * 1000 + attempt`) so each successive run and retry can be installed over the previous APK. It also verifies the SHA-256 hash of Expo's sideload debug keystore against the established value; a changed signing key makes Android reject an in-place update. These are debug/sideload builds, not production signing.
- This updater is Android-only. GitHub's APK cannot update the iOS app; iOS distribution and updates need a separate channel.

## Safety / current limits

- No cloud worker is configured in the app, no prompt is uploaded, and the generic HTTP worker in the core is not wired to this UI.
- No model weights are bundled. `llama.rn` is an MIT-licensed runtime binding; each GGUF model has its own license and must be checked separately.
- Only the app's text sharing action is connected. There is no arbitrary Accessibility/UI control, contacts access, calendar write, or autonomous action execution.
- User queue/config records are stored in SQLCipher; the database key is kept in Keychain/Keystore. Android app backup is disabled to avoid restoring an encrypted database without its protected key. Model files are in cache and are not part of the durable queue.
- The previously published `phone-agent-preview-10-1` used the Android Debug build variant, which expects Metro and produced the shown “Unable to load script” screen when Metro was absent. The updated workflow successfully published `phone-agent-preview-11-1` as a standalone Android Release-variant APK and verified its embedded JavaScript bundle. A physical-device install test is still pending; native builds are not compiled locally here (no Java/Android SDK/Xcode; the earlier `llama.rn` artifact download failed TLS verification).

See [`../README.md`](../README.md), [`../ARCHITECTURE.md`](../ARCHITECTURE.md), and [`../WORKER_PROTOCOL.md`](../WORKER_PROTOCOL.md) for the broader project scope and the still-unconnected GPU gateway.
