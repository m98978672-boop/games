# Phone Agent Mobile

Cross-platform Expo native shell for the platform-neutral orchestration core in `../core/`. The first vertical slice runs on Android and iOS and implements an encrypted local queue, a user-imported GGUF model runtime, and one narrow native action: opening the OS share sheet after a separate in-app confirmation.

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

## Safety / current limits

- No cloud worker is configured in the app, no prompt is uploaded, and the generic HTTP worker in the core is not wired to this UI.
- No model weights are bundled. `llama.rn` is an MIT-licensed runtime binding; each GGUF model has its own license and must be checked separately.
- Only the app's text sharing action is connected. There is no arbitrary Accessibility/UI control, contacts access, calendar write, or autonomous action execution.
- User queue/config records are stored in SQLCipher; the database key is kept in Keychain/Keystore. Android app backup is disabled to avoid restoring an encrypted database without its protected key. Model files are in cache and are not part of the durable queue.
- The native targets have not been compiled or run on physical phones in this workspace (no Java/Android SDK/Xcode and the llama.rn artifact download failed TLS verification).

See [`../README.md`](../README.md), [`../ARCHITECTURE.md`](../ARCHITECTURE.md), and [`../WORKER_PROTOCOL.md`](../WORKER_PROTOCOL.md) for the broader project scope and the still-unconnected GPU gateway.
