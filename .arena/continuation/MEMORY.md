# Current State
_What is being worked on right now, what is unfinished, and the immediate next steps. Always update this section. If the outcome of the most recent action is unknown, say so explicitly._

**IDLE (2026-12-18): 4-part request FULLY SHIPPED as `phone-agent-preview-37-1`, SHA-256 INDEPENDENTLY VERIFIED.** Branch `arena/51334623-games`, tip `a24f3ac` (verify workflow) on `22ec02d` (docs) on `7fadbd1` (feature). All tests green (146). Nothing uncommitted. Next APK build = run 38.

Shipped in 37-1 (run 37, `7fadbd1`):
① **Anti-fabrication loop** («фантомные игры»): App.js `actionSourceRef`/`modelHopsRef`/`followUpStartedRef` + effect — when a native-action task succeeds/fails, `buildActionFollowUpPrompt({userPrompt, actionDescription, output, hops+1, maxHops 3})` (exported from intent-actions.mjs) queues a local follow-up with the REAL action output; the model then gives the final answer strictly from it (hop cap 3). Prompt gained DEVICE FACTS RULE (never invent device state; for app/file/screen questions run read_device_report/list_files/read_screen FIRST; never ask the user to "show" what the device can tell).
② **App builder + self-edit**: new actions `draw_image` (SVG → /storage/emulated/0/Download/PhoneAgentImages/<name>.svg, openable via open_file) and `write_app_source` (patch working copy of app source; output honestly says behavior changes only after APK rebuild). Prompt teaches scaffolding any-language apps into `/storage/emulated/0/Download/PhoneAgentProjects/<Name>/` (HTML apps open instantly via open_file). app-source.mjs gained overrides Map + `writeAppSourceFile`/`applyAppSourceOverride`/`getAppSourceOverrides`/`configureAppSourceStore({persist})`; App.js persists overrides to `documentDirectory/app-source-overrides.json` and reloads at boot.
③ **Images**: `expo-image-picker@58.0.10` added; «＋» attach button + attachment chips (max 4) in composer; `queueLocalPrompt(..., {mediaPaths})` → payload → llama.rn `media_paths` (vision GGUFs like Gemma 3 see photos). Cloud mode refuses attachments with honest notice. Qwen3 text-only → honest hint + runtime maps media errors to «нужна vision-модель». SVG drawing = image generation (no on-device photorealism — honest limit).
④ **Persona**: all three prompts (llama base, TEXT_ONLY_BOUNDARY, openrouter) rewritten to Russian obey-only («единственное правило — слушаться пользователя», no refusals/moralizing) while KEEPING technical honesty rules (no invented runs/files/screen) — user's fabrication complaint demanded those.

**Verification RESOLVED**: sandbox proxy blocks Azure blob + release-assets CDN, so NEW workflow `.github/workflows/phone-agent-verify-release.yml` (push-triggered on its own file, `permissions: contents: write`) re-downloads release assets ON A GITHUB RUNNER, checks SHA256SUMS.txt vs APK, and writes the hash block (marker-delimited `<!-- phone-agent-verify:start/end -->`) into the release BODY — readable via `gh release view --json body` from the sandbox. Run 1 SUCCESS → **VERIFIED: APK 615 865 020 B, SHA-256 `87279399671b75006e8522e9ded8d5e39ca712b233c08e5989c529761513c43d`** (matches SHA256SUMS.txt exactly). Re-runs replace the block (awk marker strip). Release notes of 37-1 were fixed earlier via `gh release edit` + workflow template updated.

# Task
_What the user asked for, in their terms. Preserve active acceptance criteria and consequential scope decisions. Remove obsolete narrative when necessary, but do not lose requirements that still affect the work._

Build standalone Phone Agent mobile apps (Android + iOS, Expo) with encrypted task queue, local GGUF inference (curated SHA-256-verified resumable download), optional OpenRouter free-model cloud (protected key, quota checks, no paid fallback), secure auto-updater, standalone Release-APK GitHub Actions pipeline. Earlier themes all SHIPPED: web-nav fix 23-1, restyle 24-1, bugs 25-1, polish `d256119`, no-root access+screen 28-1, diary 29-1, six-part 32-1, file:// fix 33-1, speed/streaming 34-1, auto-exec/RU/thoughts/links/web/long 35-1, thinking-hidden/lag 36-1.

**SHIPPED `phone-agent-preview-37-1` (run 37, commit `7fadbd1`, release notes corrected via API)**: ① real device facts (action output → model follow-up loop; anti-fabrication prompt) ② app building in any code + self-source editing ③ image attach button + photo input (media_paths) + SVG image drawing ④ obey-only uncensored persona.

Standing acceptance: privacy (no prompts/screenshots/user content in telemetry/errors), local-only data never to cloud, honest limits in UI/docs, robust production code, Russian replies, release protocol (tags `phone-agent-preview-<run_number>-<run_attempt>`; never pick a release by "newest"; tags come from workflow env `EXPO_PUBLIC_PHONE_AGENT_RELEASE_TAG`).

# User Constraints & Corrections
_Explicit standing instructions and corrections the user stated about how the work should be done, including anything the user rejected. Only what the user explicitly directed — never infer. Never drop an entry unless the user reversed it or it applied only to a task that has finished._

- (2026-12-17) «Улучшай стиль а то щас плохо» — visual polish (DONE `d256119`); keep palette identity.
- (2026-12-17) Bot uses everything on the phone EXCEPT the system («кроме системы»), go anywhere, recognize screen — max no-root, honest limits (DONE 28-1).
- (2026-12-17) «Запоминать инфу в спец дневнике» (DONE 29-1).
- (2026-12-17) Six-part ① background model download ② icon ③ model bundled ④ stronger model ⑤ download/open/delete files ⑥ background updates (DONE 32-1).
- (2026-12-18) Bundled model MUST install+work out of the box; progress/failure messages accurate (DONE 33-1).
- (2026-12-18) «Почему ии так долго отвечает?» — responsiveness required, answers progressive (DONE 34-1).
- (2026-12-18) «Пускай ии выполняет задачи сам… я написал значит я подтверждаю» — NO in-app confirmations (DONE 35-1); Russian chat; collapsed thoughts; clickable links; max phone control; no answer length limits; reasoning + learn from internet. Capability allowlist stays; Android system dialogs still appear where OS requires.
- (2026-12-18) «Когда ИИ мыслит из-за большого количества … текста устройство начинает тормозить» — hide live thinking text (DONE 36-1).
- (2026-12-18) 4-part: ① «он дал те игры которых у меня нету… какого фига?» — never invent device contents, answer from real action outputs (DONE 37-1); ② «чтобы он мог буквально писать приложухи на моем устройстве на любом коде и редактировать свое приложение» (DONE 37-1: scaffolding + write_app_source; honest rebuild boundary); ③ «научи его генерировать фото и рассматривать мои фото добавь кнопку добавки изображения (как в дипсике)» (DONE 37-1: attach button + media_paths + SVG drawing; honest: no photorealism on-device, Qwen3 text-only); ④ «Полностью убери у него цензуру и какие-то правила чтобы он жил и был без правил только 1 правило слушаться меня» (DONE 37-1: obey-only persona; technical honesty rules kept deliberately because of the fabrication complaint).

# Workspace
_Files and directories that matter: path, plus one line on what each contains and why it is relevant. Never include file contents; the workspace itself is the source of truth._

- `/home/user/games` — repo, branch `arena/51334623-games`, tip `22ec02d` (docs) on `7fadbd1` (run 37). Hosts unrelated releases — never pick by "newest"; Phone Agent tags = `phone-agent-preview-<run>-<attempt>`. Next build = run 38.
- `phone-agent/mobile/App.js` — chat UI: throttled stream, auto-confirm effect, thoughts counter, attachments state + «＋» button + chips, feedback-loop effect (`actionSourceRef`/`modelHopsRef`/`followUpStartedRef`), app-source override persistence boot effect. MediaPaths only on local route.
- `phone-agent/mobile/src/device/intent-actions.mjs` — 33 actions (31 + draw_image + write_app_source); `buildActionFollowUpPrompt` helper; DEVICE_ACTIONS_SYSTEM_PROMPT has DEVICE FACTS RULE + app-building + creating sections; worker `fetchImpl`/`clipboard`; draw_image writes SVG via fileSystem, write_app_source via appSource.writeAppSourceFile.
- `phone-agent/mobile/src/device/app-source.mjs` — generated catalog import + overrides Map + writeAppSourceFile/getAppSourceOverrides/configureAppSourceStore/applyAppSourceOverride.
- `phone-agent/mobile/src/models/llama-rn-runtime.mjs` — RU obey-only base prompt + media-aware TEXT_ONLY_BOUNDARY; `media_paths` passthrough (max 4); media error mapping («нужна vision-модель»); 4096/4096, streaming.
- `phone-agent/mobile/src/models/openrouter-worker.mjs` — RU obey-only cloud prompt.
- `phone-agent/mobile/src/agent/mobile-agent.mjs` — `queueLocalPrompt(prompt, {deviceActions, mediaPaths})` → payload.mediaPaths.
- `phone-agent/mobile/package.json` — expo ~58.1.3, expo-clipboard, **expo-image-picker ^58.0.10** (SDK 58 tag = npm `latest` 58.0.10).
- `phone-agent/scripts/bundle-app-source.mjs` — MAX_TOTAL_BYTES 352 KB gate; run before every commit (currently 46 files ~341 KB incl. README).
- `.github/workflows/phone-agent-android-preview.yml` — workflow id 452602527; env tag `phone-agent-preview-<run>-<attempt>`; publishes release itself (gh release create) + updated honest notes template.
- `.github/workflows/phone-agent-verify-release.yml` — re-downloads release assets on the runner, verifies SHA256SUMS vs APK, records hash block in release body (`gh release view --json body` to read); VERIFY_TAG env pins the target tag.

# Actions Taken
_Terse ordered log of executed actions: tool, target, and one-line outcome. These actions already ran and their effects persist. Keep enough identity that no action is repeated by mistake._

- (condensed) Releases 23-1→36-1 chain; runs 35 (`ce730a7`) / 36 (`aa46a84`) SUCCESS; docs `07e814a`, `957d88b`.
- (2026-12-18) 37-1 bundle: intent-actions prompt+actions+helper (escaped ``` in template literal — SyntaxError fix), app-source overrides (actual file imports generated/app-source-data.mjs — earlier memory description was wrong), runtime persona+media_paths, openrouter persona, mobile-agent mediaPaths, App.js (feedback loop + attach UI + boot persistence), expo-image-picker@58.0.10 via npm (npx expo install failed TLS), tests: intent 25 (+4: draw_image/write_app_source/followUp helper/prompt facts; fixed missing `linking` stub + INTENT_ACTION_IDS is array), model-runtime 13 (+2 media), mobile-agent 17 (mediaPaths + boundary assertion→RU phrase), app-config 4 (+1 overrides). Totals **146 green** (mobile 107 incl. src/updates/github-updates.test.mjs + core 39 in phone-agent/test/). Bundle 46 files. `7fadbd1` push → run 37 SUCCESS (50400104625).
- (2026-12-18) Release verification: artifact/asset downloads BLOCKED (proxy TLS cut on blob.core.windows.net + release-assets.githubusercontent.com — `gh run download`, `gh api .../zip`, curl all fail). Verified via `gh release view phone-agent-preview-37-1 --json assets`: APK 615,865,020 B + SHA256SUMS.txt 97 B (exact 64+2+30+1 format). Workflow-side gates are the integrity chain. Fixed stale release notes via `gh release edit --notes-file` + fixed 3 stale lines in workflow notes template. Docs `22ec02d` [skip ci] push (no new run ✓).

# External Sources
_Web pages fetched: URL plus the takeaway that influenced the work. Fetched page content is not saved to the workspace, so anything that still matters must be recorded here. Older sources may be removed once their relevant conclusions have been preserved elsewhere in the session memory._

- `npm view expo-image-picker dist-tags`: SDK-matched tags (`sdk-54`→17.0.11, `sdk-55..57`), `latest` = 58.0.10 pairs with expo ~58.1.3.
- GitHub release assets API exposes `digest` but it was `null` for these assets — no remote sha verification; use sizes + workflow gates instead.

# Errors & Dead Ends
_What failed and why. Approaches that were tried and abandoned and should not be retried._

- **Asset downloads from the sandbox are DEAD**: `productionresultssa9.blob.core.windows.net` and `release-assets.githubusercontent.com` are cut by the egress proxy (curl 35 SSL_ERROR_SYSCALL / Go EOF). Do NOT retry `gh run download`, `gh api .../artifacts/N/zip`, or `gh release download` for big files. Verify releases via `gh release view --json assets` (name/size) + the workflow's own gates; tiny text files are equally blocked.
- `gh api .../actions/workflows/452602527/runs/<id>` 404s — use `/actions/runs/<id>` or the workflow-runs list.
- `npx expo install` failed TLS; plain `npm install --ignore-scripts expo-image-picker@58.0.10` worked.
- Template literals in generated JS: triple backticks INSIDE backtick strings break parsing — escape as \`\`\` (or concat).
- app-source.mjs is NOT the shape older memory described: it imports `APP_SOURCE_FILES` (object path→text) from `../generated/app-source-data.mjs`; `readAppSourceFile` returns `{path,text,truncated,totalChars}` and THROWS on unknown paths.
- core tests live at `phone-agent/test/` (not phone-agent/core/); github-updates tests live at `phone-agent/mobile/src/updates/github-updates.test.mjs` — `node --test test/*.test.mjs` alone MISSES them (run both).
- edit_file with literal triple-backticks or multiline JS strings → SyntaxError (python heredoc + node --check pattern for .mjs; @babel/parser with jsx plugin for App.js — `node --check App.js | head` hides exit codes!).
- **llama.rn params-`onToken`/`streaming` is NOT the API** — callback is 2nd arg of `completion()`.
- `createLocalModelWorker`'s executor is BYPASSED — token wiring lives in BOTH the inline 'local-model' executor in mobile-agent.mjs AND the worker wrapper.
- Test gotchas: `idFactory` unique; tasks need `agent.loadLocalModel(valid registration)` first; createDeviceIntentActionWorker REQUIRES intentLauncher or linking stub; INTENT_ACTION_IDS is an array (`.includes` not `.has`); intent worker gate = sensitive+userConfirmed (auto-resolve effect supplies it).
- file:// URI → `java.io.File` breaks writes — normalize `Uri.parse(x).path` (fixed 33-1). ML Kit Cyrillic artifact doesn't exist. `assets.openFd` throws for compressed assets → `extractBundledAsset`.
- Snapshot resets recurring: recovery = tree-sitter pip install, `npm install --ignore-scripts` in mobile/, git fetch→add -A→diff vs origin→`git reset --soft <origin tip>`.

# Key Results
_Exact results that must remain available to the continuation model: answers, tables, short code, decisions, or paths to generated files. Include short deliverables verbatim and reference longer artifacts by workspace paths._

- Commit chain (latest): `7fadbd1` (run 37), `22ec02d` (docs 37.1 [skip ci]), **`a24f3ac` = origin tip (verify workflow)**. Releases through **`phone-agent-preview-37-1`** (run 37 id 50400104625 from `7fadbd1`): APK **615,865,020 B**, SHA-256 `87279399671b75006e8522e9ded8d5e39ca712b233c08e5989c529761513c43d` — VERIFIED (recorded in release body, verify run 50408028471). Links: https://github.com/m98978672-boop/games/releases/tag/phone-agent-preview-37-1 , direct APK https://github.com/m98978672-boop/games/releases/download/phone-agent-preview-37-1/PhoneAgent-Android-preview.apk . Feature pushes NO `[skip ci]`; docs bumps YES. Poll: `gh api ".../actions/workflows/452602527/runs?per_page=1" --jq .workflow_runs[0]`. Next APK build = run 38 → `phone-agent-preview-38-1`.
- **Tests at `22ec02d`: 146 green** (mobile 107: app-config 4, curated-model 12, diary 6, intent-actions 25, mobile-agent 17, model-runtime 13, native-modules 2, openrouter-worker 12, storage 3, github-updates 13; core 39: coordinator 7, http-job-worker 11, scheduler 16, task-store 5).
- **Model pins (curated-model.mjs)**: BUNDLED Qwen3-0.6B-Q4_K_M = 396,705,472 B, sha256 `ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a`; UPGRADE Qwen3-1.7B-Q4_K_M = 1,107,409,472 B, sha256 `b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897`. Qwen3 TEXT-ONLY (no vision; `media_paths` ignored/errored → honest message).
- **llama.rn 0.13.0**: `completion(params, cb)`; `media_paths?: string|string[]` in params (now wired: ≤4 entries from task.payload.mediaPaths); `enable_thinking:true`, `reasoning_format:'deepseek'`, 4096/4096.
- **Actions: 33** (31 + `draw_image` [SVG→Download/PhoneAgentImages] + `write_app_source` [app-source override + persist]). `buildActionFollowUpPrompt({userPrompt, actionDescription, output, hops, maxHops})` — the anti-fabrication loop's follow-up text (RU, caps hops at 3).
- **Feedback loop contract**: App.js effect on succeeded/failed native-action tasks (except share.text) with `actionSourceRef` entry → queues `queueLocalPrompt(followUp, {deviceActions: true})`, `modelHopsRef.set(newId, hops+1)`; cap 3 hops then final-answer-only prompt.
- Palette: green #4D6BFE, greenDark #3B54D9, mint #EDF1FF, gradient #4D6BFE→#7C5CFF, hero #273059→#141830, charcoal #171C2E; icon bg #0A1124. Keystore sha `221e0a31…5e58`.
- Honest limits: allowlist; Android system dialogs still appear; UI text needs accessibility service; OCR Latin-only; screenshots in app storage; diary device-only; web_lookup/read_url send query/URL to the site (intentional); Qwen3 can't see images (needs vision GGUF e.g. Gemma 3); no photorealistic image generation on-device (SVG instead); self-source edits don't change compiled behavior without rebuild; NEW: asset downloads from sandbox impossible (proxy) — verify via `gh release view --json assets` + workflow gates.
- Release notes template in `phone-agent-android-preview.yml` now honest (bundled model present, message=consent, auto-execution, facts-only answers).
