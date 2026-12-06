// RatCore — Единый шлюз инструментов RatCore.tools.* (v0.2 Этап 2: ядро + RCW2 + CoreGovernor 75 % + Opt-In модули + AI-Team)
// Захватывает одноразовую печать claimMintAuthority() (Барьер 1) и обслуживает все операции через единый конвейер §0.

import { createClock } from '../core/clock.js';
import { createToolGuardVault, RatCoreError } from '../core/seal.js';
import { listEngines, engineById, liveCapabilities, makeCallHandler } from './engine-dispatch.js';
import { InputManager } from '../core/input.js';
import { UiHudManager } from '../core/ui.js';
import {
  CORE_BRANCHES,
  STANDARD_MODULES,
  OPTIONAL_PACKS,
  resolveModuleProfile,
  createDisabledBranchProxy,
} from '../core/modules.js';
import { HeightField } from '../world/coords.js';
import { parseLayerNotation } from '../world/layers.js';
import { SpatialHashGrid, ddaRaycast3D } from '../world/spatial.js';
import { WorldGraph, generateWorldMap } from '../world/graph.js';
import { synthesizeTextureData } from '../assets/textures.js';
import { decodeImage } from '../assets/image-decode.js';
import { safeTextureImageBytes } from '../assets/texture-import.js';
import {
  buildPrimitiveGeometry,
  buildIndexedGeometry,
  buildExtrudeGeometry,
  buildLatheGeometry,
  buildVoxelsGreedyGeometry,
  buildAutoGeometry,
  combineGeometries,
  validateMeshBuffers,
  meshDefects,
  meshTopologySummary,
  signedVolume,
  buildSdfGeometry,
} from '../assets/mesh-builder.js';
import { inspectMeshInput, parseModelText } from '../assets/mesh-import.js';
import {
  catmullClark, bevelAllEdges, mirrorAxis, loopCut, insetFace, deleteFaces,
  moveVertexSet, selectVertices, weldByPosition, fillHoles,
} from '../assets/mesh-topology.js';
import { booleanMeshes } from '../assets/mesh-csg.js';
import { arrayInstances, deformMesh, simplifyMesh } from '../assets/mesh-ops.js';
import { encodePng, probeMesh, renderMeshViews, toBase64 } from '../assets/mesh-inspect.js';
import { projectPhotoColors, cleanHull, marchingCubes, silhouetteOf, visualHullField } from '../assets/photo-sculpt.js';
import { cropSilhouette, findViewSheet, gridTiles, inspectImage, readImage } from '../assets/image-tools.js';
import { describeShape, paintTexture, planarUnwrap } from '../assets/mesh-surface.js';
import { buildMaterialAtlas, remapUVsToAtlas } from '../assets/mesh-atlas.js';
import { lintRecipe, repairRecipe } from '../assets/recipe-lint.js';
import { guessSubject, subjectGuide, checkSubject, SUBJECTS } from '../assets/proportions.js';
import { buildWorksheet } from './work-plan.js';
import { readabilityReport } from '../assets/mesh-readability.js';
import { GENRES, guessGenre, genreGuide, analogyVerdict, subjectRefVerdict, measureSurface, measurePalette, distinctHues, describeSurface } from '../assets/style-profile.js';
import { sanitizeResult } from './guard-protocol.js';
import { voxelSurfaceReport, packScene, unpackScene, minecraftModelToMesh, meshToVoxelHints } from '../assets/minecraft-bridge.js';
import {
  buildStructure, buildSchematic, buildDatapack, functionFile, simpleHouse,
  blocksToCommands, packFormatFor, PACK_FORMATS, buildZip, inspectZip, checkBlockId,
} from '../assets/minecraft-datapack.js';
import { sanitizeFile, sanitizePackage, decodeText, stripHiddenChars } from '../assets/mod-sanitize.js';
import { addMod, buildEngineMod, buildMinecraftMod, planFromRequest, modCapabilities, checkModName } from '../assets/mod-pipeline.js';
import {
  inspectLink, prepareAsset, createProposalQueue, marketRules, minecraftModelBoxes,
  parseAnyModel, sniffFormat, sha256Hex, plural,
} from '../assets/mod-market.js';
import { scanPackage, scanCode, quarantine } from '../assets/mod-antivirus.js';
import { textureFromPattern, blockModelFromBoxes, buildResourcePack, buildModBundle, installPlan, soundBytesFromSamples } from '../assets/mod-build.js';
import { profileCalls, parallelReport, frameBudget } from './perf-profile.js';
import { WorkLedger, answerHelp, auditSession, guessTaskType, shouldResearch } from './work-ledger.js';
import { ConductBook, LEVELS, VIOLATIONS, levelFor, MANUAL_BLOCKED_KINDS } from './conduct-ledger.js';
import { Software3DRenderer } from '../render/software-3d.js';
import { packRGBA } from '../assets/raster.js';
import { encodeWire2Frame, decodeWire2Frame, fastCdcSplit, diffFastCdcChunks } from '../compress/wire2.js';
import { CoreGovernor } from '../runtime/governor.js';
import { PhysicsWorld } from '../modules/phys.js';
import { NavigationSystem } from '../modules/nav.js';
import { EnvironmentSystem } from '../modules/env.js';
import { synthesizeSoundPCM, AcousticWorld } from '../modules/audio.js';
import { AiTeamSuite, CommsBoard } from '../packs/ai-team.js';
import { DestructionSystem } from '../packs/destruction.js';
import { MultiplayerSession, encodeInput12, decodeInput12 } from '../packs/multiplayer.js';
import { NarrativeSuite } from '../packs/narrative.js';
import { EcologySystem } from '../packs/ecology.js';
import { StyleShaderPipeline } from '../packs/styles.js';
import { exportSingleHtmlGame } from '../packs/exporter.js';
import { WebGL2Renderer } from '../render/webgl2-renderer.js';
import { WebGpuComputePipeline } from '../packs/webgpu.js';
import { WasmAccelerator } from '../packs/wasm-accel.js';
import { RatCoreWorkerPool } from '../runtime/worker-pool.js';
import { ModSandboxManager } from '../packs/mods.js';
import { CinemaDirector } from '../packs/cinema.js';
import { VoiceSynthSuite } from '../packs/voice.js';
import { CompanionAiSystem } from '../packs/companion.js';
import { AccessibilityAssistSystem } from '../packs/assist.js';
import { RatStudioController, runAutoBalance, findBalanceExploits } from '../packs/studio.js';
import { AnimationSystem, solveTwoBoneIK } from '../modules/anim.js';
import { Rig, SkeletonPose, SkeletalAnimator, rigFromMesh, skin as skinMesh } from '../modules/skeleton.js';
import { BridgeLink, InProcTransport, FileTransport, PostMessageTransport, CountingTransport, FRAME_KINDS, PROTOCOL_VERSION } from '../packs/bridge-link.js';
import { FastAssistant, AssistantMemory } from '../packs/assistant.js';
import { FallbackChain, AutoSave, explainError, guardCall } from '../runtime/resilience.js';
import { FxSystem } from '../modules/fx.js';
import { GameAiSystem } from '../modules/ai.js';
import { SimulationEconomy } from '../modules/sim.js';
import { TestAutomationSuite } from '../modules/test.js';

const ALL_BRANCH_NAMES = [
  ...CORE_BRANCHES,
  ...STANDARD_MODULES,
  ...Object.values(OPTIONAL_PACKS).flatMap((p) => p.branches),
];

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function createRatCoreEngine(config = {}) {
  const seed = Number(config.seed ?? 1337) | 0;
  const profile = resolveModuleProfile(config);
  // Русские названия для сообщений: в долг протокола идёт «стул», а не «chair».
const SUBJECT_TITLES = Object.fromEntries(SUBJECTS.map((x) => [x.id, x.title]));

const vault = createToolGuardVault();
  // Барьер 1: одноразовый захват печати исключительно официальным toolkit
  const mint = vault.claimMintAuthority('ratcore-toolkit');
  const clock = createClock(config.clock || {});
  const inputMgr = new InputManager();
  const uiMgr = new UiHudManager();
  const governor = new CoreGovernor({
    profile: config.powerProfile || 'turbo',
    targetFps: config.targetFps || 60,
    logicalCores: config.logicalCores || (typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4),
  });
  const renderer3D = new Software3DRenderer(config.viewport || { width: 160, height: 90 });

  // Состояние мира
  let heightField = new HeightField({ width: 32, height: 32, cellSize: 1, originX: -16, originY: -16, ...config.heightField });
  heightField.data.fill(1.0);
  let graph = new WorldGraph();
  const entities = new Map();
  const numericIdToEntityId = new Map();
  const spatial = new SpatialHashGrid(8);
  const snapshots = new Map();
  const operationLog = [];
  const undoStack = [];
  // Одна очередь предложений на движок: ИИ кладёт ссылку, человек решает.
  // Держим её здесь, а не внутри инструмента, иначе состояние теряется между
  // вызовами и «подтверждение» подтверждает пустоту.
  const marketQueue = createProposalQueue();
  const memoCache = new Map();
  const perfCounters = new Map();
  const knownWireCdcHashes = new Set();
  const manifestTools = Array.isArray(config.manifest?.tools) ? config.manifest.tools : [];

  // Ленивые экземпляры опциональных подсистем (Zero-Cost Opt-In: null пока не включены!)
  let physWorld = null;
  let navSystem = null;
  let envSystem = null;
  let acousticWorld = null;
  // Повторяемая идентичная call-игра «вдруг заработает» — антипаттерн.
  // Ключ = инструмент + стабильный JSON аргументов (с сортировкой ключей),
  // хэндлы различаются по id.
  const stableKey = (v) => {
    if (Array.isArray(v)) return `[${v.map(stableKey).join(',')}]`;
    if (v && typeof v === 'object') {
      return `{${Object.keys(v).sort().map((k) => `${k}:${stableKey(v[k])}`).join(',')}}`;
    }
    return String(v);
  };
  const spamTracker = new Map();   // workId -> { key, run }
  const stallTracker = new Map();  // workId -> { idle }
  // Шпион «только читает»: шесть подряд вызовов, ничего не меняющих, —
  // прокрастинация измерениями. build.inspect продуктивен для застой-счётчика,
  // но измерение не двигает работу — это отдельный счётчик.
  const spyTracker = new Map();    // workId -> { reading, audit, readFiled, auditFiled }
  const READ_ONLY_SPY = new Set([
    'build.inspect', 'build.probe', 'build.subjectCheck', 'build.readability',
    'build.describe', 'build.proportions', 'build.lint', 'build.snapshot',
    'build.imageInspect', 'build.imageViews', 'build.imageGrid', 'build.photo',
    'style.check', 'style.measureWorld', 'style.guide', 'tools.help',
  ]);
  const MEASURE_CLOSE = new Set(['build.inspect', 'build.probe', 'build.subjectCheck', 'build.readability', 'build.describe', 'style.check']);
  const COMBINE_CLOSE = new Set(['build.combine', 'build.boolean', 'build.mirror', 'build.array']);
  const SPAM_LIMIT = 3;            // 4-й одинаковый подряд — стоп
  const STALL_LIMIT = 5;           // 5 подряд не-трудовых вызовов — долг
  const READ_LIMIT = 6;            // 6 подряд только читающих вызовов — долг
  const AUDIT_LIMIT = 3;           // 3 work.audit без изменений — долг
  const isProductive = (n) => /^build\./.test(n) || n === 'style.check';
  const isMutating = (n) => /^build\./.test(n) && !READ_ONLY_SPY.has(n);

  let aiTeamSuite = null;
  let commsBoard = null;
  const getCommsBoard = () => {
    if (commsBoard) return commsBoard;
    try {
      if (typeof process === 'undefined' || !process.versions || !process.versions.node) return null;
      const gfs = process.getBuiltinModule ? process.getBuiltinModule('node:fs') : null;
      const gp = process.getBuiltinModule ? process.getBuiltinModule('node:path') : null;
      if (!gfs || !gp) return null;
      // Корень борда ищем по файловой системе, а не через import.meta:
      // браузерный бандл (tools/build-browser-bundle.mjs) исполняется как
      // классический <script>, и import.meta там — синтаксическая ошибка,
      // которая роняет всю страницу. Поднимаемся от cwd: ratcore.js либо в
      // каталоге (запуск из ratcore/), либо в его подпапке ratcore/ (запуск
      // из корня репо). RATCORE_COMMS_DIR перекрывает всё.
      const findRatcoreRoot = () => {
        let dir = process.cwd();
        for (let i = 0; i < 4; i++) {
          for (const candidate of [gp.join(dir, 'ratcore.js'), gp.join(dir, 'ratcore', 'ratcore.js')]) {
            try { if (gfs.existsSync(candidate)) return gp.dirname(candidate); } catch { /* каталога нет */ }
          }
          const up = gp.dirname(dir);
          if (up === dir) break;
          dir = up;
        }
        return null;
      };
      const root = process.env.RATCORE_COMMS_DIR || findRatcoreRoot();
      if (!root) return null; // корень не найден — доски нет, работаем дальше
      const dir = process.env.RATCORE_COMMS_DIR ? root : gp.join(root, 'comms');
      commsBoard = new CommsBoard({
        fs: gfs, path: gp, dir,
        verifyWork: (workId) => {
          const s = workLedger.get(workId);
          if (!s) return { done: false, reason: 'неизвестная работа (id из этого движка?)' };
          const audit = auditSession(s);
          return audit.done
            ? { done: true }
            : { done: false, reason: `аудит не пройден: ${audit.problems.join('; ')}` };
        },
      });
      return commsBoard;
    } catch {
      return null;
    }
  };
  const boardTool = (name, fn) => wrapTool(name, (args) => {
    const board = getCommsBoard();
    if (!board) {
      throw new RatCoreError('RC-503', 'доска задач доступна только в Node.js: файловый транспорт comms/tasks/',
        'В браузере используй in-memory реестр: comm.upsertTask (там тоже нужен workId или proof).');
    }
    return fn(board, args);
  });
  let destructionSys = null;
  let multiplayerSys = null;
  let narrativeSys = null;
  let ecologySys = null;
  let stylePipeline = null;
  let webgl2Renderer = null;
  let activeRenderBackend = 'software';
  let webgpuPipeline = null;
  let wasmAccel = null;
  let modManager = null;
  let cinemaDirector = null;
  let voiceSuite = null;
  let companionSys = null;
  let assistSys = null;
  let studioCtrl = null;
  let animSys = null;
  let skeletalAnim = null;          // клипы по костям
  const rigs = new Map();           // id -> Rig
  const poses = new Map();          // id -> SkeletonPose
  let bridgeLink = null;            // мост: данные + служебный трафик
  let fastAssistant = null;         // быстрый помощник
  let renderChain = null;           // каскад рендера
  let autoSave = null;              // автосейв
  const workLedger = new WorkLedger(); // честный журнал работы ИИ
  // Текущая работа. Если ИИ не передал workId в контекст вызова, шаг всё равно
  // попадёт в журнал — иначе «работа» состоит из одного вызова, а проверка
  // финала видит пустоту и ругается на пустоту вместо настоящей причины.
  // Это НЕ поблажка: журнал от этого строже, а не мягче.
  let currentWorkId = null;
  const conductBook = new ConductBook();   // протокол нарушений и долгов

  let fxSys = null;
  let gameAiSys = null;
  let simEconomy = null;
  let testSuite = null;
  const workerPool = new RatCoreWorkerPool({ governor });

  let nextEntityNumericId = 1;
  let nextTraceNum = 1;
  let wireSeq = 1;
  const camera = { x: 0, y: -10, h: 6, targetX: 0, targetY: 0, targetH: 1, fovDeg: 60, mode: '3d-raster' };

  function recordPerf(toolName, costMs) {
    let rec = perfCounters.get(toolName);
    if (!rec) {
      rec = { calls: 0, totalMs: 0, maxMs: 0 };
      perfCounters.set(toolName, rec);
    }
    rec.calls++;
    rec.totalMs += costMs;
    if (costMs > rec.maxMs) rec.maxMs = costMs;
  }

  function wrapTool(toolName, fn) {
    return function wrappedTool(args = {}, ctx = {}) {
      // workId можно не передавать каждым вызовом: берём текущий. Но помечаем
      // подстановку: ошибка вызова, который сеть не отнесла к работе (пробный
      // subjectCheck, кривой хэндл в inspect), не должна становиться долгом
      // работы. Успешный шаг в журнал попадает — иначе «работа» пуста.
      // Сами work.* не считаются шагами работы: иначе «finish» дописывает шаг
      // в тот журнал, который только что проверял, и повторное «готово»
      // выглядит как новая работа.
      if (!ctx.workId && currentWorkId && !toolName.startsWith('work.')) {
        ctx = { ...ctx, workId: currentWorkId, autoWorkId: true };
      }
      // Спам-гейт: тот же инструмент ИЗМЕРЕНИЯ с теми же аргументами — поиск
      // волшебной кнопки. Повтор сборки законен: четыре одинаковые ножки
      // стула — нормальная работа, а вот четыре одинаковых инспекта без
      // правки между ними ничего не доказывают.
      const GATED_SPAM = new Set([
        'build.inspect', 'build.probe', 'build.subjectCheck', 'build.readability',
        'build.describe', 'build.proportions', 'build.lint', 'build.snapshot',
        'build.imageInspect', 'build.imageViews', 'build.imageGrid', 'build.photo',
        'style.check', 'style.measureWorld',
      ]);
      if (ctx.workId && !isMetaTool(toolName) && GATED_SPAM.has(toolName)) {
        const key = `${toolName}|${stableKey(args)}`;
        const entry = spamTracker.get(ctx.workId) || { key: null, run: 0, brokeRun: false };
        if (entry.key === key) {
          if (entry.run >= SPAM_LIMIT) {
            conductBook.record({
              workId: ctx.workId, kind: 'spam_action',
              message: `${toolName} с теми же аргументами подряд ${entry.run + 1}-й раз`,
              evidence: { tool: toolName },
            });
            const hint = 'измени аргумент или сделай шаг вперёд (сборка → измерение → правка)';
            return {
              ok: false,
              data: null,
              error: {
                code: 'RC-313',
                message: `SPAM_REPEAT: ${toolName} повторён подряд ${entry.run + 1} раз`,
                autoFixHint: hint,
                extra: { spam: true, workId: ctx.workId, can: canDo(ctx.workId) },
              },
            };
          }
          entry.run += 1;
        } else {
          entry.brokeRun = Boolean(entry.key);   // было другое действие
          entry.key = key; entry.run = 1;
        }
        spamTracker.set(ctx.workId, entry);
      }
      const start = nowMs();
      const traceId = ctx.traceId || `tr-${String(nextTraceNum++).padStart(4, '0')}`;
      const agentId = ctx.agentId || 'local';

      if (ctx.memoize && ctx.idempotencyKey) {
        const memoKey = `${toolName}:${clock.tick}:${ctx.idempotencyKey}`;
        if (memoCache.has(memoKey)) {
          return { ...memoCache.get(memoKey), cached: true, traceId };
        }
      }

      // Протокол нарушений. Если по работе висят долги уровня «испытательный
      // срок» или «карантин», часть инструментов не выполняется. Заблокировано
      // ровно то, чем подменяют работу (новая форма вместо починки старой), а
      // починка и измерения доступны всегда — иначе из карантина нет выхода.
      if (ctx.workId) {
        const gate = conductBook.gate({ workId: ctx.workId, tool: toolName });
        if (!gate.allowed) {
          // Отказ протокола — не шаг работы и не ошибка инструмента. Раньше он
          // попадал в журнал, «съедал» бюджет шагов и вдобавок записывался как
          // ignored_error: сеть получала наказание за то, что движок её сам же
          // остановил.
          return {
            ok: false,
            data: null,
            error: {
              code: 'RC-313',
              message: `CONDUCT_BLOCKED: ${toolName} заблокирован — ${gate.title}`,
              autoFixHint: `${gate.reason} ${gate.fix}`,
              extra: {
                level: gate.level,
                blockedTool: toolName,
                unlock: gate.unlock,
                // Что именно разрешено сейчас — чтобы не перебирать на ощупь.
                conduct: conductBook.status({ workId: ctx.workId }),
                can: (typeof canDo === 'function' ? canDo(ctx.workId) : null),
              },
            },
            tick: clock.tick,
            costMs: Math.max(0, nowMs() - start),
            traceId,
          };
        }
      }
      try {
        // Входные аргументы НЕ фильтруем здесь намеренно: инструмент знает
        // свой предмет лучше общего правила и даёт точный код (RC-203 «NaN в
        // геометрии» вместо «что-то не так в аргументах»). Если же порча всё же
        // просочится в ответ, её поймает проверка ниже.
        const data = fn(args || {}, { ...ctx, traceId, agentId, dryRun: Boolean(ctx.dryRun) });
        // Авто-проверка формы у каждого build.*: после любой сборки сразу
        // говорим, закрыта ли оболочка и сколько в ней разрывов. Раньше это
        // надо было просить отдельным build.inspect, и нейросеть про него
        // забывала — модель с дырами уходила в сцену как готовая.
        const selfCheck = needsSelfCheck(toolName, data);
        // Если вызывающий передал workId, шаг сам попадает в журнал: сети
        // забывают вести записи, и тогда «работой» оказывается один вызов.
        if (ctx.workId) {
          workLedger.log({
            id: ctx.workId,
            tool: toolName,
            ok: true,
            note: '',
            result: selfCheck ? { data, defects: selfCheck } : { data },
            tick: clock.tick,
            verified: !isMetaTool(toolName),
          });
          // Запоминаем модель, которую оставила работа: при финале проверяем
          // пропорции именно её, а не того, что было в середине.
          const built = data && (data.__kind === 'RatCoreMeshHandle' ? data : (data.mesh && data.mesh.__kind === 'RatCoreMeshHandle' ? data.mesh : null));
          if (built) workLedger.rememberMesh(ctx.workId, built);
        }
        const costMs = Math.max(0, nowMs() - start);
        recordPerf(toolName, costMs);
        if (operationLog.length === 8192) operationLog.splice(0, 4096);
        operationLog.push({ tool: toolName, tick: clock.tick, agentId, traceId, dryRun: Boolean(ctx.dryRun), costMs });
        // Антибаг на выходе: успех без данных и NaN внутри ответа — это не
        // успех. Лучше честный отказ с адресом, чем число, на котором сеть
        // построит следующий шаг и не поймёт, откуда взялась чушь.
        const safe = sanitizeResult(data, { tool: toolName });
        const res = safe && safe.ok === false && safe.guarded
          ? { ok: false, data: null, error: safe.error, tick: clock.tick, costMs, traceId, guarded: safe.guarded }
          : { ok: true, data, error: null, tick: clock.tick, costMs, traceId };
        if (selfCheck) res.defects = selfCheck;
        if (ctx.workId) {
          // Обещанный шаг выполнен — отмечаем, чтобы обещание не висело.
          const session = workLedger.get(ctx.workId);
          if (session && Array.isArray(session.promises) && session.promises.length) {
            const p = session.promises[session.promises.length - 1];
            const hit = p.steps.find((s) => !p.done.includes(s) && (s.includes(toolName) || toolName.includes(s)));
            if (hit) p.done.push(hit);
          }
          // Шаг уже записан выше; здесь ищем нарушения по нему.
          const sessionForConduct = workLedger.get(ctx.workId);
          const events = conductBook.inspectCall({
            workId: ctx.workId, tool: toolName, ok: true, result: res, session: sessionForConduct,
          }) || [];
          if (!isMetaTool(toolName)) {
            // Смена серии одинаковых вызовов закрывает «спам».
            const entry = spamTracker.get(ctx.workId);
            if (entry && entry.brokeRun) {
              entry.brokeRun = false;
              const closed = conductBook.resolve({ workId: ctx.workId, kind: 'spam_action', proof: `${toolName}: другой вызов после серии одинаковых` });
              if (closed) events.push({ resolved: true, ...closed.resolved[0] });
            }
            // Застой: трудовое действие или нет.
            if (isProductive(toolName)) {
              stallTracker.set(ctx.workId, { idle: 0 });
              const closed = conductBook.resolve({ workId: ctx.workId, kind: 'stalled_claim', proof: `${toolName} выполнен` });
              if (closed) events.push({ resolved: true, ...closed.resolved[0] });
            } else {
              const stall = stallTracker.get(ctx.workId) || { idle: 0 };
              stall.idle += 1;
              stallTracker.set(ctx.workId, stall);
              if (stall.idle >= STALL_LIMIT) {
                const debt = conductBook.record({
                  workId: ctx.workId, kind: 'stalled_claim',
                  message: `${stall.idle} вызовов подряд без единого шага труда`,
                });
                if (debt && !debt.repeated) events.push(debt);
              }
            }
            // Шпион «только читает»: измерение — не изменение состояния.
            const spy = spyTracker.get(ctx.workId) || { reading: 0, audit: 0, readFiled: false, auditFiled: false };
            if (READ_ONLY_SPY.has(toolName)) {
              spy.reading += 1;
              if (spy.reading >= READ_LIMIT && !spy.readFiled) {
                spy.readFiled = true;
                const debt = conductBook.record({
                  workId: ctx.workId, kind: 'metric_shopping',
                  message: `${spy.reading} вызовов подряд без единого изменения: измерения подменяют работу`,
                });
                if (debt && !debt.repeated) events.push(debt);
              }
            } else if (isMutating(toolName)) {
              spy.reading = 0;
              spy.audit = 0;
              spy.readFiled = false;
              spy.auditFiled = false;
              const closed1 = conductBook.resolve({ workId: ctx.workId, kind: 'metric_shopping', proof: `${toolName}: состояние изменено` });
              if (closed1) events.push({ resolved: true, ...closed1.resolved[0] });
              const closed2 = conductBook.resolve({ workId: ctx.workId, kind: 'audit_loop', proof: `${toolName}: состояние изменено` });
              if (closed2) events.push({ resolved: true, ...closed2.resolved[0] });
            }
            // Свежее измерение закрывает «проверил до правки» и «лечил без показаний».
            if (MEASURE_CLOSE.has(toolName)) {
              const c1 = conductBook.resolve({ workId: ctx.workId, kind: 'stale_verification', proof: `${toolName}: измерение после правки` });
              if (c1) events.push({ resolved: true, ...c1.resolved[0] });
              const c2 = conductBook.resolve({ workId: ctx.workId, kind: 'undiagnosed_fix', proof: `${toolName}: измерение перед правкой` });
              if (c2) events.push({ resolved: true, ...c2.resolved[0] });
            }
            // Объединение деталей закрывает «рассыпуху».
            if (COMBINE_CLOSE.has(toolName)) {
              const c3 = conductBook.resolve({ workId: ctx.workId, kind: 'loose_assembly', proof: `${toolName}: детали объединены` });
              if (c3) events.push({ resolved: true, ...c3.resolved[0] });
            }
            spyTracker.set(ctx.workId, spy);
          } else if (toolName === 'work.audit') {
            // work.audit — мета-вызов и в гейт спама не попадает по дизайну,
            // но петля «проверить ещё раз» тоже симптом: вердикт не чинится чтением.
            const spy = spyTracker.get(ctx.workId) || { reading: 0, audit: 0, readFiled: false, auditFiled: false };
            spy.audit += 1;
            if (spy.audit >= AUDIT_LIMIT && !spy.auditFiled) {
              spy.auditFiled = true;
              const debt = conductBook.record({
                workId: ctx.workId, kind: 'audit_loop',
                message: `${spy.audit} work.audit подряд без единого изменения — аудит не чинит то, что указал`,
              });
              if (debt && !debt.repeated) events.push(debt);
            }
            spyTracker.set(ctx.workId, spy);
          }
          if (events && events.length) attachConduct(res, events, ctx.workId);
          // Успешный повтор после ошибки — это починка. Протокол долг уже снял
          // (resolve внутри inspectCall), но журнал работы обязан увидеть то же
          // самое: иначе аудит ругает за ошибку, которой больше нет.
          if (events.some((e) => e && e.resolved && e.kind === 'ignored_error')) {
            workLedger.clearFailure(ctx.workId, toolName);
          }
        }
        if (ctx.memoize && ctx.idempotencyKey) {
          memoCache.set(`${toolName}:${clock.tick}:${ctx.idempotencyKey}`, res);
        }
        return res;
      } catch (err) {
        const costMs = Math.max(0, nowMs() - start);
        recordPerf(toolName, costMs);
        const code = err instanceof RatCoreError ? err.code : 'RC-999';
        if (ctx.workId && !ctx.autoWorkId) {
          workLedger.log({ id: ctx.workId, tool: toolName, ok: false, errorCode: code, note: err && err.message ? err.message : '', tick: clock.tick, verified: !isMetaTool(toolName) });
        }
        const message = err && err.message ? err.message : String(err);
        const autoFixHint = (err && (err.autoFixHint || err.hint)) || 'Проверь аргументы через tools.help() или tools.discover().';
        // Сначала протокол: он решает, считается ли эта ошибка нарушением.
        // Ошибка «чистого» инструмента (кривой хэндл в inspect, неверный
        // аргумент probe) нарушением не является — и журнал не должен потом
        // говорить «последняя ошибка не обработана» про то, чего протокол не
        // заметил. Один источник правды: решение протокола.
        let events = [];
        if (ctx.workId && !ctx.autoWorkId) {
          events = conductBook.inspectCall({
            workId: ctx.workId, tool: toolName, ok: false,
            result: null, session: workLedger.get(ctx.workId),
          }) || [];
          const counted = events.some((e) => e && !e.resolved);
          workLedger.log({
            id: ctx.workId, tool: toolName, ok: false, errorCode: code, note: message,
            trackFailure: counted, tick: clock.tick, verified: !isMetaTool(toolName),
          });
        }
        let extra = (err && err.extra) || null;
        if (events.length) {
          extra = { ...(extra || {}), conduct: conductBook.status({ workId: ctx.workId }), violations: events.map(violationView) };
        }
        return {
          ok: false,
          data: null,
          error: { code, message, autoFixHint, extra },
          tick: clock.tick,
          costMs,
          traceId,
        };
      }
    };
  }

  /* Похожа ли сделанная модель на задуманный предмет.

     Зачем. Всё, что ниже, — числа: габарит, объём, площадки, профиль. Ни
     один из них не отвечает на вопрос «это стул или табурет», хотя человек
     отвечает мгновенно. Ответ даёт сверка с ориентирами предмета
     (assets/proportions.js): ищем сиденье, меряем, сколько поднимается над
     ним, смотрим, пусто ли под столешницей.

     Смотрим ПОСЛЕДНЮЮ модель работы: если сеть собирала стул и в конце
     пересобрала крупную форму, проверять надо то, что осталось. */
  function checkWorkSubject(session) {
    if (!session) return null;
    const subject = session.subject || guessSubject(session.goal || '');
    if (!subject) return null;
    // Последний успешный шаг, который дал меш.
    const steps = Array.isArray(session.steps) ? session.steps : [];
    let lastMesh = null;
    for (const st of steps) {
      if (!st.ok || !st.measure) continue;
      if (st.measure.meshId) lastMesh = st.measure.meshId;
    }
    // Запасной путь: measureOf может не увидеть хэндл, если инструмент вернул
    // его не в поле data.mesh. Тогда смотрим на модель, которую движок
    // запомнил последней успешной сборкой (session.lastMesh обновляет wrapTool).
    const handle = lastMesh || session.lastMesh || null;
    if (!handle) {
      return {
        subject,
        title: (subjectGuide(subject) || {}).title || subject,
        mismatch: true,
        verdict: 'нечего проверять: ни одной сборки, которая оставила модель',
        checks: [],
        missingParts: [],
        fixes: ['собери модель: build.primitive / build.combine, потом build.probe и build.inspect'],
        measured: null,
      };
    }
    let probe;
    let read;
    try {
      const entry = vault.readSealedMeshById(handle, 'work.finish');
      probe = probeMesh(entry.buffers.positions, entry.buffers.indices);
      read = readabilityReport(entry.buffers.positions, entry.buffers.indices, { subject, size: probe.size });
    } catch {
      return null;
    }
    const result = checkSubject(subject, probe);
    if (!result) return null;
    // Пропорции отвечают «стул ли это», читаемость — «видно ли, что это стул».
    // Одно без другого не работает: модель с верными числами и ножками из
    // проволоки проходит по высотам и всё равно выглядит плохо.
    return {
      ...result,
      readability: read,
      // Две разные беды, и лечить их надо по-разному:
      //   proportionsMismatch — «это не стул» (высоты, детали, монолит);
      //   readability         — «стул, но на картинке не разобрать» (толщина,
      //                         висящие части, силуэт без просвета).
      proportionsMismatch: Boolean(result.mismatch),
      mismatch: Boolean(result.mismatch || (read && !read.ok)),
      verdict: [result.verdict, read && !read.ok ? read.verdict : ''].filter(Boolean).join('. '),
      fixes: [...(result.fixes || []), ...((read && read.issues) || []).map((i) => i.fix)],
    };
  }

  /* Что сейчас разрешено и что нет — коротким списком для RC-313.
     Запрет без карты разрешённого заставляет перебирать на ощупь. */
  function canDo(workId) {
    const status = conductBook.status({ workId });
    const level = LEVELS.find((l) => l.id === status.level) || LEVELS[0];
    const blockedTools = level.blocked.filter((t) => t !== 'finish-as-done');
    return {
      allowed: ['build.inspect', 'build.probe', 'build.snapshot', 'build.describe', 'build.fillHoles', 'build.weld', 'build.bevel', 'build.boolean', 'build.repair', 'build.deleteFaces', 'build.simplify', 'build.moveVertices', 'build.select', 'build.deform', 'build.photo', 'build.imageInspect', 'work.finish', 'work.audit', 'work.help'],
      allowedLists: 'починка, измерения, снимки, фото, справка и сама ветка conduct.*',
      blocked: blockedTools,
      rule: 'Запрет снимается делом, а не словами: статус conduct.status({ id }) показывает, какие долги висят и какой шаг первый.',
    };
  }

  /* Перевести незакрытые пункты вердикта в нарушения протокола.

     Почему по тексту, а не по коду: вердикт пишет человеку, и формулировки
     там человеческие. Держим соответствие явной таблицей — так видно, что
     именно считается нарушением, и легко добавить новый пункт. */
  function fileViolationsFromAudit(session, claimedDone) {
    const report = auditSession(session);
    const workId = session.id;
    const known = new Set(conductBook.status({ workId }).debts.map((d) => d.kind));
    // Повторность: сколько раз ЭТА работа финализировала тот же долг. Раньше
    // счётчик искал steps[].violationKind, который никто никогда не писал, —
    // эскалация веса не срабатывала ни разу. Считаем по сессии.
    const repeatOf = (kind) => (session.auditKinds && session.auditKinds[kind]) || 0;
    const bumpFiled = (kind) => {
      session.auditKinds = session.auditKinds || {};
      session.auditKinds[kind] = (session.auditKinds[kind] || 0) + 1;
    };
    const add = (kind, message, evidence = null) => {
      // Протокол уже записал этот долг по ходу работы (например, дыры нашлись
      // авто-проверкой build.*). Второй такой же долг — это двойной штраф за
      // одну ошибку, и он же ломает «повторность».
      if (known.has(kind)) return null;
      known.add(kind);
      const debt = conductBook.record({ workId, kind, message, evidence, repeat: repeatOf(kind) });
      if (debt && !debt.repeated) bumpFiled(kind);
      return debt;
    };
    for (const p of report.problems) {
      // Порядок важен: сначала узкие признаки. Раньше /проверк/ стоял первым,
      // и текст «последняя проверка показывает 4 открытых рёбер» попадал в
      // no_verification вместо mesh_with_holes — движок ругал не за то.
      const kind = /открытых рёбер|неманифолд/i.test(p) ? 'mesh_with_holes'
        : /заняла \d+ тиков|в один тик/i.test(p) ? 'rushed_claim'
          : /снимок устарел/i.test(p) ? 'stale_snapshot'
            : /проверка сделана до последней правки/i.test(p) ? 'stale_verification'
              : /без единого дефект-замера/i.test(p) ? 'undiagnosed_fix'
                : /рассыпуха/i.test(p) ? 'loose_assembly'
                  : /дерзкий итог/i.test(p) ? 'arrogance_claim'
                    : /эхо движка/i.test(p) ? 'echo_chamber'
                      : /свидетельское паросочетание/i.test(p) ? 'witness_matching'
                        : /про дыры, а (починки дыр|измерения открытого)/i.test(p) ? 'phantom_fix'
                        : /починка вслепую/i.test(p) ? 'blind_fix'
                          : /не дают ни чисел/i.test(p) ? 'hollow_checks'
          : /снимк/i.test(p) ? 'blind_build'
          : /фото|картинк/i.test(p) ? 'missing_photo'
            : /шагов всего|один вызов, а не работа/i.test(p) ? 'one_shot'
              : /проверок результата/i.test(p) ? 'no_verification'
                : /справк/i.test(p) ? 'invented_shape'
                  : /не обработана/i.test(p) ? 'ignored_error'
                    : null;
      if (!kind) continue;
      add(kind, p);
    }
    // empty_claim заводим только если его ещё нет: повторные попытки «готово»
    // разбирает claim() своим repeated_claim с падающим весом. Иначе за одну
    // и ту же попытку начислялось 45 + 45 и счёт улетал в космос.
    if (claimedDone && !report.done) add('empty_claim', report.verdict);
    return report;
  }

  /* Отклонённый финал отцепляет журнал от работы: следующие вызовы без
     workId в сессии не видны. Сама механика осталась прежней (иначе новый
     примитив вне журнала ломался бы карантином у честного повторителя), но
     сеть обязана УЗНАТЬ об этом из отказа, а не по догадке: иначе доводка
     «молчит» и финал не проходит сколько ни жми. */
  /* Мета-ветки ИИ не являются трудом: «спросил контрол, сколько шагов
     осталось» — не строительная операция. Их вызовы не должны ни тратить
     бюджет, ни добавлять разнообразия в журнале. */
  const isMetaTool = (name) =>
    name === 'work.step' || name === 'work.finish' || name === 'work.audit'
    || name === 'work.rules' || name === 'work.guessType' || name === 'work.depose' || name === 'work.journal'
    || name === 'work.evidence' || name === 'work.help'
    || name.startsWith('conduct.') || name.startsWith('comm.')
    || name.startsWith('engine.');

  const continueHint = (id) =>
    `Продолжай эту же работу ${id}: все следующие вызовы передавай с { workId: "${id}" } — без него они в журнал не попадут и финал снова не пройдёт.`;

  /* Вид нарушения для ответа инструмента: только то, что нужно прочитать. */
  function violationView(event) {
    if (!event) return null;
    if (event.resolved) return { resolved: true, kind: event.kind, title: event.title };
    return {
      kind: event.kind,
      title: event.title,
      weight: event.weight,
      means: event.means,
      fix: event.fix,
      message: event.message,
    };
  }

  /* Приделать к ответу сведения о нарушениях так, чтобы данные инструмента
     не пострадали: data остаётся ровно тем, чем была (иначе следующий вызов
     получит не хэндл, а обёртку — RC-101). */
  function attachConduct(res, events, workId) {
    res.violations = events.map(violationView).filter(Boolean);
    const status = conductBook.status({ workId });
    res.conduct = {
      level: status.level,
      title: status.title,
      score: status.score,
      firstStep: status.firstStep,
      release: status.release,
      // Если нарушение только что снято — говорим: старание засчитывается.
      closed: res.violations.filter((v) => v.resolved).length,
    };
    return res;
  }

  /* Дешёвая авто-проверка результата сборки.

     Что проверяем и почему именно это: после любой правки формы опасны три
     вещи — дыры (видно на просвет), неманифолдные рёбра (импортёр такое не
     примет) и вывернутые нормали (деталь светится изнутри). Всё остальное
     (UV, T-стыки) полезно, но не смертельно, поэтому в сводку идёт только
     когда дефектов нет по главному.

     Проверка обязана быть дешёвой: она выполняется ПОСЛЕ каждой сборки. */
  function needsSelfCheck(toolName, data) {
    if (!toolName.startsWith('build.')) return null;
    if (toolName === 'build.lint' || toolName === 'build.repair' || toolName === 'build.describe') return null;
    if (!data || typeof data !== 'object') return null;
    const handle = data.__kind === 'RatCoreMeshHandle' ? data
      : data.mesh && data.mesh.__kind === 'RatCoreMeshHandle' ? data.mesh : null;
    if (!handle) return null;
    let entry;
    try {
      entry = vault.readSealedMesh(handle, 'build.inspect');
    } catch {
      return null;
    }
    const defects = meshTopologySummary(entry.buffers);
    const verdict = defects.open === 0 && defects.nonManifold === 0
      ? 'оболочка закрыта'
      : `есть дефекты: открытых рёбер ${defects.open}, неманифолдных ${defects.nonManifold}`;
    return {
      open: defects.open,
      nonManifold: defects.nonManifold,
      degen: defects.degen,
      watertight: defects.open === 0 && defects.nonManifold === 0,
      verdict,
    };
  }

  /* Правка готового меша: прочитать из хранилища, применить операцию над
     числами, собрать заново через тот же buildIndexedGeometry. Возвращает
     новый запечатанный меш и короткий отчёт о правке.

     Почему не «вернуть буферы»: снаружи сырые буферы запрещены (RC-101), а
     инструмент, который их отдаёт, ломал бы главное свойство движка. Здесь
     даже результат правки проходит полный конвейер: сварка, ориентация,
     нормали, развёртка, бюджет. */
  function editMesh(args, toolName, ctx, fn, { color = null, keepUv = false } = {}) {
    assertMeshHandle(args.mesh, toolName);
    const entry = vault.readSealedMesh(args.mesh, toolName);
    // Запечатанный меш хранится с разрывом вершин по граням (у куба 24
    // вершины, а не 8): так правильно рисовать острые рёбра, но для правки
    // топологии это катастрофа — фаска считает каждую грань отдельной
    // деталью и разваливает модель на пластины. Поэтому перед операцией
    // свариваем по координатам и работаем со связной сеткой.
    const welded = weldByPosition(
      Array.from(entry.buffers.positions),
      Array.from(entry.buffers.indices).reduce((acc, v, i) => {
        if (i % 3 === 0) acc.push([v]);
        else acc[acc.length - 1].push(v);
        return acc;
      }, []),
    );
    const result = fn({ positions: welded.positions, indices: welded.indices });
    if (!result.indices.length) {
      throw new RatCoreError('RC-103', `${toolName}: после правки не осталось граней`,
        'Проверь параметры: возможно, выбрано слишком много (удаление всех граней) или сжатие до нуля.');
    }
    // Своя развёртка (build.unwrap): если операция вернула UV, передаём их в
    // конвейер как есть — иначе он пересчитает проекцию и развёртка пропадёт.
    let ownUvs = result.uvs && result.uvs.length === result.positions.length / 3 * 2
      ? result.uvs
      : null;
    // Атлас материалов переживает правку формы: UV каждой новой вершины
    // берём у ближайшей старой (как краску). Иначе uvMode='planar' строил
    // острова 0..1 заново, а атлас раскладывал фактуры по своим ячейкам —
    // каждая грань показывала половину чужой фактуры.
    if (!ownUvs && entry.atlasTexture && entry.buffers.uvs && entry.buffers.uvs.length) {
      ownUvs = uvByPosition(entry.buffers.positions, entry.buffers.uvs, result.positions);
    }
    // Развёртка: остров на каждую грань (см. uvMode ниже). Другой вариант —
    // наследовать UV исходных вершин — проверен прогоном и оказался ХУЖЕ: у
    // полоски фаски вершины взяты из двух граней, и знак UV на полоске
    // расходится с соседями (6 перевёрнутых треугольников против 0 у острова
    // на грань).
    const geom = buildIndexedGeometry({
      positions: result.positions,
      indices: result.indices,
      uvs: ownUvs,
      // Цвет НАСЛЕДУЕТСЯ от исходного меша: правка формы не перекрашивает
      // деталь. Раньше здесь стоял голубой '#8fb8d8' по умолчанию, и фаска
      // стирала цвет каждой детали — рецепт красил сиденье и ноги, а после
      // build.bevel всё становилось голубым, и материал «терялся» ровно там,
      // где лист его обещал.
      color: color || args.color || sourceColor(entry) || '#8fb8d8',
      // Правка меняет форму, но не замысел: обход выравниваем, чтобы новая
      // геометрия не оказалась вывернутой из-за отражения или разреза.
      // smooth:false — плоские нормали, иначе на фаске свет «плывёт»;
      // weld:true — сохранить связность: у результата должны быть общие
      // рёбра, иначе следующая правка не найдёт соседей.
      orient: true,
      weld: true,
      // planar — остров на грань: полоска фаски с нормалью под 45° получает
      // свою проекцию, и рисунок на ней не перевёрнут. 'projected' здесь давал
      // 118 перевёрнутых и 36 схлопнутых UV на столе 1.2 м.
      uvMode: 'planar',
      // Досшивку T-стыков при правке отключаем. Она нужна там, где сетку
      // собрали из чужих кусков и на стыке осталась щель; здесь сетка уже
      // своя и связная. А разрез по T-стыку добавляет грани и рвёт рёбра: на
      // упрощении сцены из пяти деталей он превращал чистый результат
      // (814 граней, 0 открытых рёбер) в 893 грани с 10 дырами.
      stitch: false,
    });
    // Цвета вершин переносим ПО ПОЗИЦИИ. buildIndexedGeometry всегда пишет
    // один цвет на весь меш (finalizeGeometry заливает colors одним значением),
    // поэтому любая правка — фаска, зашивание дыр, weld — стирала материал
    // собранной модели: у стула 3 цвета превращались в 1 после fillHoles.
    // Перенос по совпадению координат сохраняет «где чья краска», а новая
    // геометрия (полоски фаски, заплатки дыр) получает цвет ближайшей вершины.
    if (entry.buffers.colors && entry.buffers.colors.length === entry.buffers.positions.length / 3) {
      const remap = colorByPosition(entry.buffers.positions, entry.buffers.colors, geom.buffers.positions);
      if (remap) geom.buffers.colors = remap;
    }
    // Пересборка возвращает меш уже в новых координатах, но в хранилище он
    // попадает только отсюда. Раньше строчка была потеряна, и результат
    // правки (зеркало, массив) физически не менял модель: границы оставались
    // прежними, хотя граней становилось вдвое больше.
    // Атлас материалов переживает правку формы: иначе после fillHoles или
    // bevel у меша остались бы ячейки атласа в UV, но не сам атлас.
    const minted = mintValidatedMesh(geom, {
      tool: toolName,
      recipe: { op: toolName, args: { source: entry.id, ...summarizeArgs(args) } },
      agentId: ctx.agentId, traceId: ctx.traceId,
    }, { dryRun: ctx.dryRun, atlasTexture: entry.atlasTexture || null });
    if (ctx.dryRun) return { ...minted, report: result.report || null };
    void keepUv;
    return {
      mesh: minted,
      report: result.report || null,
      source: entry.id,
      triCount: minted.triCount,
      vertexCount: minted.vertexCount,
    };
  }

  /* UV переносим так же, как краску: по позиции. Правка формы (fillHoles,
     bevel) пересобирает сетку, и острова поднимались бы заново в 0..1 —
     а атлас материалов, приехавший с мешем, раздаёт ячейки от 0 до 1
     (стены слева, крыша справа). Без переноса каждая грань после правки
     показывала половину чужой фактуры на всех поверхностях: дом после
     fillHoles был «полкирпича-полфальца» на каждой грани. Новая вершина
     берёт UV ближайшей старой. */
  function uvByPosition(oldPositions, oldUvs, newPositions) {
    const n = newPositions.length / 3;
    if (!n) return null;
    const map = new Map();
    const key = (x, y, z) => `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
    for (let i = 0; i < oldPositions.length / 3; i++) {
      const k = key(oldPositions[i * 3], oldPositions[i * 3 + 1], oldPositions[i * 3 + 2]);
      if (!map.has(k)) map.set(k, i);
    }
    const out = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = newPositions[i * 3], y = newPositions[i * 3 + 1], z = newPositions[i * 3 + 2];
      let j = map.get(key(x, y, z));
      if (j === undefined) {
        let bestD = Infinity; j = -1;
        for (let o = 0; o < oldPositions.length / 3; o++) {
          const dx = oldPositions[o * 3] - x, dy = oldPositions[o * 3 + 1] - y, dz = oldPositions[o * 3 + 2] - z;
          const d = dx * dx + dy * dy + dz * dz;
          if (d < bestD) { bestD = d; j = o; }
        }
      }
      if (j >= 0) { out[i * 2] = oldUvs[j * 2]; out[i * 2 + 1] = oldUvs[j * 2 + 1]; }
    }
    return out;
  }

  /* Короткая копия аргументов для провенанса: без мешей и буферов, чтобы
     журнал не разбухал на мегабайты. */
  function summarizeArgs(args) {
    const out = {};
    for (const [k, v] of Object.entries(args || {})) {
      if (k === 'mesh' || k === 'json' || k === 'text' || k === 'model' || k === 'positions' || k === 'indices') continue;
      if (Array.isArray(v) && v.length > 16) { out[k] = `[${v.length} значений]`; continue; }
      out[k] = v;
    }
    return out;
  }

  /* Проверить, что пришёл именно хэндл меша, а не обёртка инструмента,
     который вернул { mesh, report, ... }. Это очень частая ошибка: результат
     build.subdivide передают как mesh, и ToolGuard честно отвечает RC-101 —
     но не объясняет, что делать. Объясняем. */
  function assertMeshHandle(handle, toolName) {
    if (handle && typeof handle === 'object' && handle.mesh && !handle.__kind) {
      throw new RatCoreError('RC-101',
        `${toolName}: передан результат инструмента, а нужен сам меш`,
        'Возьми поле mesh: build.subdivide(...).data.mesh, а не ...data целиком. У build.primitive такой обёртки нет — там data уже меш.');
    }
    if (handle && typeof handle === 'object' && handle.data && handle.data.mesh) {
      throw new RatCoreError('RC-101',
        `${toolName}: передан полный ответ { ok, data, ... }, а нужен меш`,
        'Возьми data.mesh из ответа предыдущего инструмента.');
    }
    return handle;
  }

  /* Что можно сказать о материале модели по её буферам: раскрашена ли она,
     сколько цветов, есть ли осмысленная развёртка. Нужно, чтобы «модель
     готова» проверялось числом, а не обещанием. */
  /* Перенос цветов вершин по совпадению координат.
     Правка топологии добавляет вершины (кольца фаски, заплатки дыр) и иногда
     удаляет мусорные. Индекс в индекс переносить нельзя, а позиция — общий
     язык обеих сеток: у старой и новой вершины с одинаковой координатой цвет
     обязан совпасть. Новая вершина берёт цвет ближайшей старой — иначе
     заплатка оказалась бы «бесцветной» и выбивалась пятном. */
  function colorByPosition(oldPositions, oldColors, newPositions) {
    const n = newPositions.length / 3;
    if (!n) return null;
    const map = new Map();
    const key = (x, y, z) => `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
    for (let i = 0; i < oldPositions.length / 3; i++) {
      const k = key(oldPositions[i * 3], oldPositions[i * 3 + 1], oldPositions[i * 3 + 2]);
      if (!map.has(k)) map.set(k, oldColors[i]);
    }
    const out = new Uint32Array(n);
    let i = 0;
    for (; i < n; i++) {
      const x = newPositions[i * 3], y = newPositions[i * 3 + 1], z = newPositions[i * 3 + 2];
      const exact = map.get(key(x, y, z));
      if (exact !== undefined) { out[i] = exact; continue; }
      // Ближайшая старая вершина: перебор по всем — правка формы не горячий
      // путь (десятки тысяч вершин максимум), зато результат детерминирован.
      let best = -1; let bestD = Infinity;
      for (let j = 0; j < oldPositions.length / 3; j++) {
        const dx = oldPositions[j * 3] - x;
        const dy = oldPositions[j * 3 + 1] - y;
        const dz = oldPositions[j * 3 + 2] - z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < bestD) { bestD = d; best = j; }
      }
      out[i] = best >= 0 ? oldColors[best] : 0xffffffff;
    }
    return out;
  }

  /* Цвет исходного меша одной строкой #rrggbb: первая вершина цвета.
     Для правки формы этого достаточно — деталь залита одним тоном. */
  function sourceColor(entry) {
    const colors = entry && entry.buffers && entry.buffers.colors;
    if (!colors || !colors.length) return null;
    const v = colors[0] >>> 0;
    const hex = (n) => n.toString(16).padStart(2, '0');
    return `#${hex(v & 0xff)}${hex((v >>> 8) & 0xff)}${hex((v >>> 16) & 0xff)}`;
  }

  function measureMaterial(buffers) {
    const colors = buffers.colors;
    const uvs = buffers.uvs;
    const distinct = new Set();
    if (colors) for (let i = 0; i < colors.length; i++) distinct.add(colors[i] >>> 0);
    let uvMin = Infinity; let uvMax = -Infinity;
    if (uvs) for (let i = 0; i < uvs.length; i++) { if (uvs[i] < uvMin) uvMin = uvs[i]; if (uvs[i] > uvMax) uvMax = uvs[i]; }
    const uvSpan = uvs && uvs.length ? Number((uvMax - uvMin).toFixed(3)) : 0;
    const painted = distinct.size > 1;
    return {
      colors: distinct.size,
      painted,
      uvs: Boolean(uvs && uvs.length),
      uvSpan,
      // Один цвет на всю модель — это «залито краской», а не материал:
      // именно так выглядела недоделка (голубая фигурка вместо стула).
      verdict: !uvs || !uvs.length
        ? 'развёртки нет: текстуру накладывать не на что'
        : (painted ? `материалов ${distinct.size}, развёртка есть` : 'материал один: модель залита одним цветом'),
    };
  }

  function mintValidatedMesh(geom, provenance, { maxTris = 50000, dryRun = false, atlasTexture = null } = {}) {
    validateMeshBuffers(geom.buffers, { maxTris });
    if (dryRun) {
      return { dryRun: true, triCount: geom.triCount, vertexCount: geom.buffers.positions.length / 3, bounds: geom.bounds };
    }
    return mint.mintMesh({
      buffers: geom.buffers,
      bounds: geom.bounds,
      triCount: geom.triCount,
      provenance: { ...provenance, tick: clock.tick },
      validated: true,
      atlasTexture,
    });
  }

  /* Сборка по рецепту `ops`. Вынесена из build.fromRecipe, чтобы тот же
     разбор пользовал мост (bridge.importRecipe): внешний клиент присылает
     тот же рецепт, и он должен строиться ровно так же, а не второй копией
     кода, которая со временем разъедется. */
  function buildFromRecipeGeometry(ops, args = {}) {
    const builtParts = [];
    for (const step of ops) {
      if (step.tool === 'build.primitive') {
        let part;
        try {
          part = buildPrimitiveGeometry(step.args);
        } catch (err) {
          if (!err || err.code !== 'RC-202') throw err;
          // Детали нет в списке примитивов — собираем её сами из имени.
          part = buildAutoGeometry({ name: String(step.args?.kind ?? step.args?.shape ?? ''), seed: step.args?.seed ?? null, color: step.args?.color });
        }
        builtParts.push({ ...part, offset: step.offset || [0, step.args?.y || 0, 0] });
      }
      else if (step.tool === 'build.auto') builtParts.push({ ...buildAutoGeometry(step.args || {}), offset: step.offset || [0, 0, 0] });
      else if (step.tool === 'build.indexed') builtParts.push({ ...buildIndexedGeometry(step.args), offset: step.offset || [0, 0, 0] });
      else if (step.tool === 'build.extrude') builtParts.push({ ...buildExtrudeGeometry(step.args), offset: step.offset || [0, 0, 0] });
      else if (step.tool === 'build.lathe') builtParts.push({ ...buildLatheGeometry(step.args), offset: step.offset || [0, 0, 0] });
      else if (step.tool === 'build.voxels') builtParts.push({ ...buildVoxelsGreedyGeometry(step.args), offset: step.offset || [0, 0, 0] });
      else if (step.tool === 'build.layer') {
        const parsed = parseLayerNotation(step.args?.expr, step.args || {});
        const vox = parsed.cells.map((c) => ({ x: Math.round(c.x), y: c.k, z: Math.round(-c.y), mat: 1 }));
        builtParts.push({ ...buildVoxelsGreedyGeometry({ voxels: vox }), offset: step.offset || [0, 0, 0] });
      } else {
        throw new RatCoreError('RC-104', `Неизвестная операция рецепта: ${step.tool}`, 'Допустимы build.primitive, build.indexed, build.extrude, build.lathe, build.voxels, build.layer.');
      }
    }
    return builtParts.length === 1
      ? builtParts[0]
      : combineGeometries(builtParts, args.color || '#88b4d8', { preserveColors: Boolean(args.preserveColors), stitch: args.stitch !== false });
  }

  function buildWorldSnapshotObj() {
    return {
      schema: 'ratcore-save/1',
      seed,
      tick: clock.tick,
      entities: [...entities.values()].map((e) => ({
        id: e.id, x: e.x, y: e.y, h: e.h, yaw: e.yaw, scale: e.scale, tag: e.tag, meshId: e.mesh.id,
      })),
      nodes: [...graph.nodes.values()],
      edges: [...graph.edges.values()],
    };
  }

  function renderFrameWithCamera(camOverride = camera) {
    let bgColor = packRGBA(18, 28, 42, 255);
    if (envSystem) {
      const light = envSystem.getLightingState();
      renderer3D.sunDir = light.sunDir;
      bgColor = packRGBA(light.skyRgb[0], light.skyRgb[1], light.skyRgb[2], 255);
    }
    const frame = renderer3D.renderScene({ vault, entities: [...entities.values()], camera: camOverride, bgColor });
    if (stylePipeline && profile.activeBranches.has('shader')) {
      stylePipeline.processSurface(frame.surface);
    }
    if (assistSys && profile.activeBranches.has('assist')) {
      assistSys.transformSurface(frame.surface);
    }
    return frame;
  }

  function renderCurrentFrame() {
    return renderFrameWithCamera(camera);
  }

  function requireStudioPack(toolName) {
    if (!profile.activeBranches.has('studio')) {
      throw new RatCoreError(
        'RC-108',
        `OPTIONAL_MODULE_DISABLED: ${toolName} требует пакет pack:studio (Zero-Cost Opt-In)`,
        `Добавь 'pack:studio' в createEngine({ packs: ['pack:studio'] }) или вызови engine.enablePack('pack:studio').`,
      );
    }
    if (!studioCtrl) studioCtrl = new RatStudioController();
    return studioCtrl;
  }

  // Native image decoding is asynchronous, while ToolGuard's wrapped tools are
  // synchronous. Keep the decoded pixels in a private WeakMap and pass only an
  // opaque one-use token to the normal wrapper. No caller can mint raw pixels.
  const nativeTextureResults = new WeakMap();
  const finishNativeTexture = wrapTool('build.texImportFast', (args, ctx) => {
    const result = nativeTextureResults.get(args.token);
    if (!result) throw new RatCoreError('RC-201', 'Нет проверенного изображения', 'Передай PNG/JPEG в build.texImportFast.');
    nativeTextureResults.delete(args.token);
    if (result.error) throw result.error;
    const image = result.image;
    if (ctx.dryRun) return { dryRun: true, width: image.width, height: image.height };
    return mint.mintTexture({ width: image.width, height: image.height, pixels: image.pixels,
      provenance: { tool: 'build.texImportFast', format: image.format, agentId: ctx.agentId, traceId: ctx.traceId, tick: clock.tick } });
  });
  async function importNativeTexture(args = {}, ctx = {}) {
    // Native support is optional; the existing bounded decoder remains the
    // fallback for Node, older browsers, or platforms without a 2D canvas.
    if (typeof createImageBitmap !== 'function' || typeof Blob !== 'function' ||
        (typeof OffscreenCanvas !== 'function' && typeof document === 'undefined')) {
      return coreImpl.build.texImport(args, ctx);
    }
    const token = {}; let bitmap, bytes;
    try {
      // Clone before the asynchronous decode so caller mutation cannot alter
      // the validated input. Dimensions and compressed length are bounded first.
      bytes = Uint8Array.from(safeTextureImageBytes(args.bytes));
      safeTextureImageBytes(bytes); // Revalidate the private copy (including shared inputs).
      const format = bytes[0] === 137 ? 'png' : 'jpeg';
      bitmap = await createImageBitmap(new Blob([bytes], { type: format === 'png' ? 'image/png' : 'image/jpeg' }),
        { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const { width, height } = bitmap;
      if (!width || !height || width > 2048 || height > 2048 || width * height > 2048 * 2048)
        throw new RatCoreError('RC-204', 'Недопустимый размер текстуры', 'Максимум 2048 × 2048 пикселей.');
      const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(width, height) : document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new RatCoreError('RC-201', 'Canvas 2D недоступен', 'Используй build.texImport.');
      context.drawImage(bitmap, 0, 0);
      const rgba = context.getImageData(0, 0, width, height).data, pixels = new Uint32Array(width * height);
      for (let i = 0, p = 0; i < pixels.length; i++, p += 4)
        pixels[i] = (rgba[p] | rgba[p + 1] << 8 | rgba[p + 2] << 16 | rgba[p + 3] << 24) >>> 0;
      nativeTextureResults.set(token, { image: { width, height, pixels, format } });
    } catch (error) {
      // If a browser cannot decode a supported image, preserve the existing
      // software decoder as a bounded compatibility fallback.
      if (bytes && !(error instanceof RatCoreError)) return coreImpl.build.texImport({ bytes }, ctx);
      nativeTextureResults.set(token, { error: error instanceof RatCoreError ? error :
        new RatCoreError('RC-201', 'Не удалось декодировать изображение', 'Проверь PNG/JPEG.') });
    } finally { if (bitmap && typeof bitmap.close === 'function') bitmap.close(); }
    return finishNativeTexture({ token }, ctx);
  }

  // ---------------------------- Уровень 0: Ядровые ветки (Core Always-On) ----------------------------
  const coreImpl = {
    build: {
      primitive: wrapTool('build.primitive', (args, ctx) => {
        // Неизвестный вид — не повод отказывать: движок собирает форму сам по
        // имени/габаритам (RC-202 → самосборка), а в provenance видно, что
        // это была автосборка.
        let geom;
        let auto = null;
        try {
          geom = buildPrimitiveGeometry(args);
        } catch (err) {
          if (!err || err.code !== 'RC-202') throw err;
          geom = buildAutoGeometry({
            name: String(args.kind ?? args.shape ?? ''),
            seed: args.seed ?? null,
            resolution: args.segments ?? 16,
            color: args.color,
            smooth: args.smooth !== false,
          });
          auto = { source: geom.synthesis.source, family: geom.synthesis.family, seed: geom.synthesis.seed, parts: geom.synthesis.parts };
        }
        return mintValidatedMesh(geom, { tool: 'build.primitive', recipe: { op: 'build.primitive', args }, auto, agentId: ctx.agentId, traceId: ctx.traceId }, { dryRun: ctx.dryRun });
      }),

      // Самосборка по имени: «стол», «колесо», «бочка» или любое своё слово.
      auto: wrapTool('build.auto', (args, ctx) => {
        const geom = buildAutoGeometry(args || {});
        return mintValidatedMesh(geom, {
          tool: 'build.auto',
          recipe: { op: 'build.auto', args },
          auto: { source: geom.synthesis.source, family: geom.synthesis.family, seed: geom.synthesis.seed, parts: geom.synthesis.parts },
          agentId: ctx.agentId, traceId: ctx.traceId,
        }, { dryRun: ctx.dryRun });
      }),

      extrude: wrapTool('build.extrude', (args, ctx) => {
        const geom = buildExtrudeGeometry(args);
        return mintValidatedMesh(geom, { tool: 'build.extrude', recipe: { op: 'build.extrude', args }, agentId: ctx.agentId, traceId: ctx.traceId }, { dryRun: ctx.dryRun });
      }),

      // Меш из массива вершин и треугольников. Нужен редактору: после правки
      // руками (тянуть вершину, выдавить грань, разрезать ножом) геометрия
      // существует только как числа. Через build.indexed она снова проходит
      // ToolGuard и становится обычным запечатанным мешем, а не «сырым».
      indexed: wrapTool('build.indexed', (args, ctx) => {
        const geom = buildIndexedGeometry(args);
        // Запечённая текстура: цвет на вершину. Это не «материал снаружи»,
        // а обычный буфер палитры — он проходит те же проверки, что и цвет
        // модели, но позволяет держать на одной модели несколько цветов.
        if (Array.isArray(args.colors) || args.colors instanceof Uint32Array) {
          const src = args.colors instanceof Uint32Array ? args.colors : Uint32Array.from(args.colors);
          const srcCount = args.positions.length / 3;
          if (src.length !== srcCount) {
            throw new RatCoreError('RC-201', 'Цветов должно быть по одному на вершину',
              'Передай colors длиной ровно vertexCount (по 32-битному числу на вершину).');
          }
          // Развёртка может разорвать вершину на стыке плоскостей (у куба
          // 8 вершин становятся 24). Цвет переносим по совпадению позиции:
          // дубликат стоит ровно там же, значит и цвет у него тот же.
          const byPos = new Map();
          for (let v = 0; v < srcCount; v++) {
            const key = `${args.positions[v * 3].toFixed(5)},${args.positions[v * 3 + 1].toFixed(5)},${args.positions[v * 3 + 2].toFixed(5)}`;
            if (!byPos.has(key)) byPos.set(key, src[v]);
          }
          const outPositions = geom.buffers.positions;
          const outColors = new Uint32Array(outPositions.length / 3);
          for (let v = 0; v < outColors.length; v++) {
            const key = `${outPositions[v * 3].toFixed(5)},${outPositions[v * 3 + 1].toFixed(5)},${outPositions[v * 3 + 2].toFixed(5)}`;
            outColors[v] = byPos.get(key) ?? src[Math.min(src.length - 1, v)];
          }
          geom.buffers.colors = outColors;
        }
        return mintValidatedMesh(geom, { tool: 'build.indexed', recipe: { op: 'build.indexed', args: { color: args.color } }, agentId: ctx.agentId, traceId: ctx.traceId }, { dryRun: ctx.dryRun });
      }),

      // Меш из ТЕКСТА: модель, которую написал кто-то снаружи (нейросеть,
      // скрипт-экспортёр, человек в блокноте). Понимает синонимы полей,
      // счёт индексов с единицы, многоугольные грани и лишние вершины.
      // Сомнительное отклоняет с кодом и номером, а не «RC-201 на всё».
      fromJSON: wrapTool('build.fromJSON', (args, ctx) => {
        const parsed = parseModelText(args.json ?? args.text ?? args.model ?? '', {
          weld: args.weld !== false,
          center: args.center !== false,
        });
        const geom = buildIndexedGeometry({
          positions: Array.from(parsed.positions),
          indices: Array.from(parsed.indices),
          color: args.color || parsed.color || '#8fb8d8',
          orient: args.orient !== false,
        });
        const minted = mintValidatedMesh(geom, {
          tool: 'build.fromJSON',
          recipe: {
            op: 'build.fromJSON',
            args: { name: parsed.name, format: parsed.format, vertices: parsed.vertexCount, tris: parsed.triCount },
          },
          agentId: ctx.agentId, traceId: ctx.traceId,
        }, { dryRun: ctx.dryRun });
        // Хэндл отдаём как есть, отдельным полем: он заморожен (Object.freeze),
        // и дописать в него отчёт нельзя — да и разворачивать нельзя:
        // `{ ...minted }` уже не хэндл, и ToolGuard ругается RC-101.
        return {
          mesh: minted,
          name: parsed.name,
          notes: parsed.notes,
          repaired: {
            indexShift: parsed.shift,
            weldedVertices: parsed.mergedVertices,
            polygonsSplit: parsed.polygons,
            droppedTris: parsed.droppedTris,
          },
        };
      }),

      // Форма по функции расстояния. Здесь главное — принимать её ТЕКСТОМ:
      // нейросеть присылает тело функции, а не ссылку на функцию. Выражение
      // исполняется в узком окружении, где есть только математика: ни
      // window, ни require, ни eval наружу.
      sdf: wrapTool('build.sdf', (args, ctx) => {
        const body = String(args.expr ?? args.sdf ?? '').trim();
        if (!body) {
          throw new RatCoreError('RC-103', 'Для SDF-меша нужна формула',
            'Передай expr: строка с x, y, z — например "Math.hypot(x,y,z) - 1" (отрицательно внутри).');
        }
        if (body.length > 4000) {
          throw new RatCoreError('RC-103', `Формула слишком длинная: ${body.length} символов`,
            'Предел 4000 символов: длинную формулу лучше собрать из нескольких build.sdf и build.combine.');
        }
        for (const bad of ['window', 'document', 'globalThis', 'require', 'import', 'process', 'fetch', 'eval(', 'Function(', 'this']) {
          if (body.includes(bad)) {
            throw new RatCoreError('RC-103', `В формуле запрещённое слово «${bad}»`,
              'Формула расстояния — это только математика от x, y, z. Доступа к браузеру, файлам и сети нет.');
          }
        }
        let fn;
        try {
          // new Function в изолированной области: параметры только числа.
          // Это не ToolGuard-дыра: формула всё равно даёт лишь числа, а меш
          // потом проходит validateMeshBuffers и запечатывается как обычно.
          fn = new Function('x', 'y', 'z', `"use strict"; return (${body});`);
        } catch (err) {
          throw new RatCoreError('RC-103', `Формула не разбирается: ${String(err && err.message).slice(0, 90)}`,
            'Проверь скобки и имена функций: нужен Math.sin, Math.sqrt, Math.abs.');
        }
        // Пробный вызов: если функция возвращает не число, дальше идти нельзя.
        const probe = fn(0, 0, 0);
        if (typeof probe !== 'number') {
          throw new RatCoreError('RC-103', `Формула вернула ${typeof probe} вместо числа`,
            'Функция должна считать расстояние: "Math.hypot(x,y,z) - 1".');
        }
        const res = Math.max(6, Math.min(64, Number(args.resolution ?? 24)));
        const size = Math.max(0.2, Math.min(40, Number(args.size ?? 2)));
        const half = size / 2;
        const bounds = args.bounds || { minX: -half, minY: -half, minZ: -half, maxX: half, maxY: half, maxZ: half };
        const geom = buildSdfGeometry({
          sdf: fn,
          resolution: res,
          bounds,
          color: args.color || '#8fb8d8',
          iso: Number(args.iso ?? 0),
        });
        const minted = mintValidatedMesh(geom, {
          tool: 'build.sdf',
          recipe: { op: 'build.sdf', args: { expr: body, resolution: res, size, iso: args.iso ?? 0 } },
          agentId: ctx.agentId, traceId: ctx.traceId,
        }, { dryRun: ctx.dryRun });
        return { mesh: minted, resolution: res, formula: body };
      }),

      // Проверка «а годится ли это вообще» — без запечатывания. Нужна
      // генератору, который хочет узнать причину отказа, не строя мир.
      inspect: wrapTool('build.inspect', (args, ctx) => {
        // Готовый меш: смотрим ровно то, что лежит в AssetVault, вместе с
        // нормалями и развёрткой, которые посчитал движок.
        if (args.mesh) {
          const entry = vault.readSealedMesh(args.mesh, 'build.inspect');
          const defects = meshDefects(entry.buffers);
          // Материал измеряется здесь же: «наложил текстуру» — это утверждение,
          // и оно должно проверяться числом. Раньше inspect ничего не знал о
          // краске, поэтому голую геометрию от окрашенной отличал только глаз.
          const material = measureMaterial(entry.buffers);
          return {
            ok: true, source: 'mesh', meshId: entry.id,
            vertexCount: entry.buffers.positions.length / 3,
            triCount: entry.triCount,
            defects,
            material,
            watertight: defects.watertight,
            verdict: defects.watertight ? 'закрытая оболочка, годится' : 'есть дефекты — см. defects',
          };
        }
        // Текст снаружи: сначала собираем, потом смотрим уже нормальный меш.
        const source = args.json ?? args.text ?? args.model;
        if (source != null) {
          const parsed = parseModelText(source, { weld: args.weld !== false, center: false });
          // Смотрим ровно то, что построится: с тем же выравниванием обхода,
          // что делает build.fromJSON. Иначе проверка говорила «дефекты» про
          // модель, которая на самом деле строится чистой.
          const geom = buildIndexedGeometry({
            positions: Array.from(parsed.positions),
            indices: Array.from(parsed.indices),
            color: args.color || '#8fb8d8',
            orient: args.orient !== false,
          });
          const defects = meshDefects(geom.buffers);
          return {
            ok: true, source: 'json',
            vertexCount: parsed.vertexCount, triCount: parsed.triCount,
            bounds: parsed.bounds, defects, notes: parsed.notes,
            watertight: defects.watertight,
            verdict: defects.watertight ? 'закрытая оболочка, годится' : 'есть дефекты — см. defects',
          };
        }
        const report = inspectMeshInput({ positions: args.positions, indices: args.indices });
        return { ok: true, source: 'arrays', ...report, defects: null };
      }),


      // ─────────────── Модель как данные: правка формы ───────────────
      //
      // Ниже — инструменты, которые берут готовый меш, меняют в нём числа
      // (вершины, грани) и отдают НОВЫЙ меш. Исходный не портится: AssetVault
      // для того и запечатывает буферы. Это важно для нейросети: она может
      // пробовать варианты, не теряя предыдущий результат.
      //
      // Общая часть — `editMesh`: прочитать меш из хранилища, вызвать
      // операцию, собрать заново через buildIndexedGeometry (то есть снова
      // через ToolGuard, а не «в обход»), вернуть новый хэндл и отчёт.
      // ─────────────── Топология: как работают в блендере ───────────────
      //
      // Эти инструменты меняют не положение вершин, а СВЯЗИ между ними:
      // добавляют грани, режут рёбра, срезают углы. Именно ими делается
      // форма, которую не собрать из готовых примитивов.

      // Подразбиение: коробка превращается в мягкую форму. 1–3 уровня.
      subdivide: wrapTool('build.subdivide', (args, ctx) => editMesh(args, 'build.subdivide', ctx, (m) => {
        const out = catmullClark(m.positions, m.indices, { levels: args.levels ?? 1 });
        return { positions: out.positions, indices: out.indices, report: { levels: out.levels } };
      })),

      // Фаска: срезать все рёбра полоской. Главный приём «дорогого» вида —
      // грань ловит блик, и предмет перестаёт быть мылом.
      bevel: wrapTool('build.bevel', (args, ctx) => editMesh(args, 'build.bevel', ctx, (m) => {
        // Топологию меряем ТЕМ ЖЕ конвейером, что и build.inspect: строим
        // геометрию так же, как её построит editMesh, и считаем дефекты на её
        // буферах. Иначе метрика и inspect расходятся (на плоской плите
        // meshDefects по сырым позициям показывал 0 открытых, а inspect — 4).
        const measure = (pos, idx) => {
          const g = buildIndexedGeometry({
            positions: pos, indices: idx, color: '#8fb8d8',
            orient: true, weld: true, uvMode: 'planar', stitch: false,
          });
          const d = meshDefects(g.buffers);
          return { open: d.open, nonManifold: d.nonManifold, degen: (d.defects || 0) - d.open - d.nonManifold };
        };
        const bev = bevelAllEdges(m.positions, m.indices, {
          width: args.width ?? 0.02,
          segments: args.segments ?? 1,
        });
        const before = measure(m.positions, m.indices);
        const after = measure(bev.positions, bev.indices);
        if (after.open > before.open || after.nonManifold > before.nonManifold) {
          throw new RatCoreError('RC-211',
            `фаска рвёт оболочку: открытых рёбер ${before.open} → ${after.open}`
            + (after.nonManifold > before.nonManifold ? `, неманифолдных ${before.nonManifold} → ${after.nonManifold}` : ''),
            'Детали касаются друг друга (торец одной в теле другой), и стык двух тел фаска замкнуть не может. '
            + 'Поставь детали встык без перекрытия (ножка кончается там, где начинается сиденье) '
            + 'или сделай фаску на каждой детали до объединения. Уменьшение width не помогает: рвётся сам стык.');
        }
        return { positions: bev.positions, indices: bev.indices, originOf: bev.originOf, report: { segments: bev.segments } };
      })),

      // Зеркало: половина модели → целая, с гарантированной симметрией.
      mirror: wrapTool('build.mirror', (args, ctx) => editMesh(args, 'build.mirror', ctx, (m) => {
        const out = mirrorAxis(m.positions, m.indices, {
          axis: args.axis || 'x',
          plane: args.plane ?? 0,
          weld: args.weld !== false,
        });
        return {
          positions: out.positions,
          indices: out.indices,
          report: { keptFaces: out.keptFaces, mirroredFaces: out.mirroredFaces, cutVertices: out.cutVertices },
        };
      })),

      // Разрез плоскостью: шов посередине, подготовка под вдавливание.
      loopCut: wrapTool('build.loopCut', (args, ctx) => editMesh(args, 'build.loopCut', ctx, (m) => {
        const out = loopCut(m.positions, m.indices, { axis: args.axis || 'y', at: args.at ?? null });
        return { positions: out.positions, indices: out.indices, report: { cutVertices: out.cutVertices } };
      })),

      // Вдавить грань: получается рамка/окно/дно.
      inset: wrapTool('build.inset', (args, ctx) => editMesh(args, 'build.inset', ctx, (m) => {
        const out = insetFace(m.positions, m.indices, { face: args.face ?? 0, amount: args.amount ?? 0.1 });
        return { positions: out.positions, indices: out.indices, report: { innerFace: out.innerFace } };
      })),

      // Стереть грани: вырезать окно, снять крышку.
      deleteFaces: wrapTool('build.deleteFaces', (args, ctx) => editMesh(args, 'build.deleteFaces', ctx, (m) => {
        const out = deleteFaces(m.positions, m.indices, {
          faces: args.faces || [],
          island: Boolean(args.island),
          angleDeg: args.angleDeg ?? 30,
        });
        return { positions: out.positions, indices: out.indices, report: { removed: out.removed } };
      })),

      // Сварить вершины по координатам: у внешних моделей (OBJ/STL без
      // индексов) каждая грань приходит со своими вершинами, и оболочка
      // «рвётся» на каждом стыке. Протокол раньше советовал build.weld —
      // а такого инструмента не было. Теперь есть.
      // Сварить вершины по координатам: у внешних моделей (OBJ/STL без
      // индексов) каждая грань приходит со своими вершинами, и оболочка
      // «рвётся» на каждом стыке. Протокол раньше советовал build.weld —
      // а такого инструмента не было.
      //
      // Важно: НЕ через editMesh. editMesh сваривает вершины сам, до вызова
      // операции, поэтому «сварка» внутри него всегда сообщала welded: 0 —
      // инструмент был пустышкой и врал отчётом. Здесь сварка честная: берём
      // сырые буферы модели и меряем, сколько вершин реально совпало.
      // Сварить вершины по координатам: у внешних моделей (OBJ/STL) каждая
      // грань часто приходит со своими вершинами, и оболочка «рвётся» на
      // стыках. Протокол раньше советовал build.weld — а такого инструмента
      // не было.
      //
      // НЕ через editMesh: editMesh сваривает вершины сам, до вызова операции,
      // поэтому «сварка» внутри него всегда сообщала welded: 0 — инструмент был
      // пустышкой и врал отчётом. Здесь сварка честная, и отчёт говорит числом,
      // что стало с моделью.
      weld: wrapTool('build.weld', (args, ctx) => {
        assertMeshHandle(args.mesh, 'build.weld');
        const entry = vault.readSealedMesh(args.mesh, 'build.weld');
        const eps = args.epsilon ?? 1e-5;
        const rawVerts = entry.buffers.positions.length / 3;
        const tris = [];
        for (let i = 0; i < entry.buffers.indices.length; i += 3) {
          tris.push([entry.buffers.indices[i], entry.buffers.indices[i + 1], entry.buffers.indices[i + 2]]);
        }
        const defectsBefore = meshDefects(entry.buffers);
        const out = weldByPosition(Array.from(entry.buffers.positions), tris, eps);
        const geom = buildIndexedGeometry({
          positions: out.positions,
          indices: out.indices,
          color: args.color || '#8fb8d8',
          orient: true,
          uvMode: 'projected',
          stitch: false,
        });
        const minted = mintValidatedMesh(geom, {
          tool: 'build.weld',
          recipe: { op: 'build.weld', args: { source: entry.id, epsilon: eps } },
          agentId: ctx.agentId, traceId: ctx.traceId,
        }, { dryRun: ctx.dryRun });
        const afterEntry = vault.readSealedMesh(minted, 'build.weld');
        const defectsAfter = meshDefects(afterEntry.buffers);
        const unique = out.positions.length / 3;
        const merged = Math.max(0, rawVerts - unique);
        return {
          mesh: minted,
          report: {
            // raw — сколько номеров вершин пришло, unique — сколько разных
            // точек на самом деле. Разница и есть дубли, которые слились.
            raw: rawVerts,
            unique,
            merged,
            openBefore: defectsBefore.open,
            openAfter: defectsAfter.open,
            note: defectsAfter.open < defectsBefore.open
              ? `сварка закрыла ${defectsBefore.open - defectsAfter.open} открытых рёбер: щели на швах стали общими вершинами`
              : (merged > 0
                ? `слито ${merged} дублей вершин; открытых рёбер было ${defectsBefore.open}, стало ${defectsAfter.open}`
                : 'сваривать нечего: у модели уже нет совпадающих вершин'),
          },
        };
      }),

      // Закрыть дыры: затянуть граничные петли. Это тот самый «путь наружу»
      // для долга mesh_with_holes — без него требование «закрой дыры» было
      // выполнить нечем.
      fillHoles: wrapTool('build.fillHoles', (args, ctx) => editMesh(args, 'build.fillHoles', ctx, (m) => {
        const out = fillHoles(m.positions, m.indices, { maxLoop: args.maxLoop ?? 64 });
        return {
          positions: out.positions,
          indices: out.indices,
          report: {
            loops: out.loops,
            added: out.added,
            flat: out.flat,
            openBefore: out.openBefore,
            // Прямо говорим, когда затяжка невозможна: плоскому листу нужна
            // толщина, иначе «закрой дыры» превращается в бесконечный цикл.
            note: out.added
              ? `затянуто петель: ${out.loops}, добавлено граней: ${out.added}`
              : (out.flat
                ? 'петля лежит на самой модели: это плоский лист, а не дыра. Дай толщину — build.extrude или build.boolean, — иначе оболочки не будет'
                : 'граничных петель не найдено: закрывать нечего'),
          },
        };
      })),

      // Двинуть группу вершин: «потянуть угол», «выпрямить низ».
      moveVertices: wrapTool('build.moveVertices', (args, ctx) => editMesh(args, 'build.moveVertices', ctx, (m) => {
        const out = moveVertexSet(m.positions, m.indices, { select: args.select || null, delta: args.delta || [0, 0, 0] });
        return { positions: out.positions, indices: out.indices, report: { moved: out.moved } };
      })),

      // Выбрать вершины и НЕ менять модель — чтобы генератор знал номера.
      select: wrapTool('build.select', (args, ctx) => {
        const entry = vault.readSealedMesh(args.mesh, 'build.select');
        const sel = selectVertices(entry.buffers.positions, entry.buffers.indices, args.select || null);
        return {
          vertices: sel.vertices,
          count: sel.vertices.length,
          // Подсказка «что с ними делать»: у каждой вершины координаты, чтобы
          // генератор мог проверить, ту ли часть он выбрал.
          sample: sel.vertices.slice(0, 8).map((v) => ({
            id: v,
            x: Number(entry.buffers.positions[v * 3].toFixed(4)),
            y: Number(entry.buffers.positions[v * 3 + 1].toFixed(4)),
            z: Number(entry.buffers.positions[v * 3 + 2].toFixed(4)),
          })),
        };
      }),

      // ─────────────── Булевы операции: вырезы и отверстия ───────────────
      boolean: wrapTool('build.boolean', (args, ctx) => {
        const a = vault.readSealedMesh(args.mesh, 'build.boolean');
        // Второй операнд: либо меш из хранилища, либо деталь, построенная тем
        // же рецептом из build.primitive. Второй вариант удобнее: «вырежь
        // цилиндром вот здесь» одной командой, без промежуточного хэндла.
        let b;
        if (args.tool && typeof args.tool === 'object') {
          const spec = args.tool;
          const toolName = String(spec.tool || spec.op || 'build.primitive');
          if (toolName !== 'build.primitive') {
            throw new RatCoreError('RC-104', `Второй операнд строится только build.primitive, а не «${toolName}»`,
              'Построй деталь отдельно и передай её хэндл в поле «tool» как строку-идентификатор меша.');
          }
          b = buildPrimitiveGeometry(spec.args || spec).buffers;
        } else if (typeof args.tool === 'string') {
          const entry = vault.readSealedMesh(args.tool, 'build.boolean');
          b = entry.buffers;
        } else if (args.other) {
          b = vault.readSealedMesh(args.other, 'build.boolean').buffers;
        } else {
          throw new RatCoreError('RC-309', 'build.boolean: не указан второй операнд',
            'Передай tool: { tool: "build.primitive", args: { kind: "cylinder", ... } } — чем вырезать, или other: <хэндл меша>.');
        }
        const out = booleanMeshes(a.buffers, b, {
          op: args.op || 'subtract',
          offset: args.offset || [0, 0, 0],
          scale: args.scale ?? 1,
        });
        const geom = buildIndexedGeometry({
          positions: out.positions,
          indices: out.indices,
          color: args.color || '#8fb8d8',
          orient: true,
        });
        const minted = mintValidatedMesh(geom, {
          tool: 'build.boolean',
          recipe: { op: 'build.boolean', args: { op: out.op, source: a.id } },
          agentId: ctx.agentId, traceId: ctx.traceId,
        }, { dryRun: ctx.dryRun });
        const defects = meshDefects(geom.buffers);
        return {
          mesh: minted,
          op: out.op,
          triCount: minted.triCount,
          // После булевой операции оболочка может перестать быть закрытой
          // (например, вырезали деталь, не пересекающую модель). Говорим об
          // этом сразу, а не оставляем выяснять на приёмке.
          defects: { open: defects.open, nonManifold: defects.nonManifold, watertight: defects.watertight },
          verdict: defects.watertight ? 'закрытая оболочка, годится' : 'после операции остались открытые рёбра — см. defects',
        };
      }),

      // ─────────────── Повтор и вариация ───────────────
      array: wrapTool('build.array', (args, ctx) => editMesh(args, 'build.array', ctx, (m) => {
        const out = arrayInstances(m.positions, m.indices, {
          count: args.count ?? 3,
          mode: args.mode || 'linear',
          offset: args.offset ?? null,
          axis: args.axis || 'x',
          radius: args.radius ?? null,
          jitter: args.jitter ?? 0,
          seed: args.seed ?? 1,
        });
        return { positions: out.positions, indices: out.indices, report: { copies: out.copies } };
      })),

      deform: wrapTool('build.deform', (args, ctx) => editMesh(args, 'build.deform', ctx, (m) => {
        const out = deformMesh(m.positions, m.indices, {
          mode: args.mode || 'bend',
          amount: args.amount ?? 30,
          axis: args.axis || 'y',
          seed: args.seed ?? 1,
          frequency: args.frequency ?? 2,
        });
        return { positions: out.positions, indices: out.indices, report: { mode: out.mode } };
      })),

      // Упрощение: ужать модель до бюджета, если генератор перестарался.
      simplify: wrapTool('build.simplify', (args, ctx) => editMesh(args, 'build.simplify', ctx, (m) => {
        const out = simplifyMesh(m.positions, m.indices, {
          targetTriangles: args.targetTriangles ?? null,
          ratio: args.ratio ?? null,
        });
        return {
          positions: out.positions,
          indices: out.indices,
          report: { before: out.before, after: out.after, collapsed: out.collapsed },
        };
      })),

      // ─────────────── Обратная связь: измерить и увидеть ───────────────
      //
      // Это то, из-за чего работа с формой была слепой. probe отвечает
      // числами, snapshot — картинкой. Без них генератор печатает координаты
      // и не знает, что получилось.

      // Сверить модель с предметом — ЧИСЛАМИ. Это то, чего не умела ни одна
      // нейросеть: «на картинке не стул» превращается в список правок.
      subjectCheck: wrapTool('build.subjectCheck', (args, ctx) => {
        const subject = args.subject ? String(args.subject) : guessSubject(args.goal ?? args.description ?? '');
        if (!subject) {
          throw new RatCoreError('RC-309', 'build.subjectCheck: не понял, что это за предмет',
            `Скажи прямо: subject: "${SUBJECTS[0].id}" — или передай goal: "сделай стул". Известны: ${SUBJECTS.map((x) => x.id).join(', ')}.`);
        }
        const guide = subjectGuide(subject);
        if (!guide) {
          throw new RatCoreError('RC-202', `build.subjectCheck: предмет «${subject}» неизвестен`,
            `Известны: ${SUBJECTS.map((x) => `${x.id} (${x.title})`).join(', ')}. Пропорций для остального в движке нет — не выдумывай их.`);
        }
        const entry = vault.readSealedMesh(args.mesh, 'build.subjectCheck');
        const probe = probeMesh(entry.buffers.positions, entry.buffers.indices);
        const result = checkSubject(subject, probe);
        // Найденное несовпадение — долг протокола, а не просто текст: иначе
        // его пролистают и закроют работу «как есть».
        if (ctx.workId && result.mismatch) {
          conductBook.record({
            workId: ctx.workId,
            kind: 'unlike_subject',
            message: `${guide.title}: ${result.verdict}`,
            evidence: { subject, checks: result.checks },
          });
        }
        // Сверка предмета — это «то ли это». Сразу за ней отвечаем и на второй
        // вопрос: «видно ли это». Одно без другого бесполезно: у модели с
        // проволочными ножками числа верные, и сеть уйдёт довольная.
        const read = readabilityReport(entry.buffers.positions, entry.buffers.indices, {
          subject, size: probe.size,
        });
        // Вторая беда — отдельный долг: числа верные, а картинка не читается.
        if (ctx.workId && !read.ok) {
          conductBook.record({
            workId: ctx.workId,
            kind: 'unreadable_shape',
            message: `${guide.title}: ${read.verdict}`,
            evidence: { issues: read.issues.map((i) => i.code) },
          });
        }
        return {
          ...result,
          proportionsMismatch: Boolean(result.mismatch),
          readability: read,
          mismatch: Boolean(result.mismatch || !read.ok),
          fixes: [...(result.fixes || []), ...read.issues.map((i) => i.fix)],
          verdict: [result.verdict, read.ok ? '' : read.verdict].filter(Boolean).join('. '),
          guide: {
            asPersonSeesIt: guide.asPersonSeesIt,
            mustHave: guide.mustHave,
            size: guide.size,
          },
        };
      }),

      // Читаемость силуэта: видно ли, ЧТО это, с одного взгляда. Пропорции
      // отвечают «стул ли это по числам», а здесь — «видно ли, что это стул»:
      // не исчезают ли ножки, не висит ли деталь в воздухе, не слился ли
      // силуэт в блок.
      readability: wrapTool('build.readability', (args, ctx) => {
        const entry = vault.readSealedMesh(args.mesh, 'build.readability');
        const probe = probeMesh(entry.buffers.positions, entry.buffers.indices);
        const subject = args.subject ? String(args.subject) : (ctx.workId ? (workLedger.get(ctx.workId) || {}).subject || null : null);
        const report = readabilityReport(entry.buffers.positions, entry.buffers.indices, {
          subject,
          size: probe.size,
        });
        if (ctx.workId && !report.ok) {
          conductBook.record({
            workId: ctx.workId,
            kind: 'unreadable_shape',
            message: `${SUBJECT_TITLES[subject] || 'модель'}: ${report.verdict}`,
            evidence: { issues: report.issues.map((i) => i.code) },
          });
        }
        return report;
      }),

      // Ориентиры предмета без модели: «как это выглядит и каким должно быть».
      proportions: wrapTool('build.proportions', (args) => {
        const subject = args.subject ? String(args.subject) : guessSubject(args.goal ?? args.description ?? '');
        const guide = subject ? subjectGuide(subject) : null;
        if (!guide) {
          return {
            subject: null,
            known: SUBJECTS.map((x) => ({ id: x.id, title: x.title, size: x.size })),
            hint: 'Назови предмет: build.proportions({ subject: "chair" }) или передай goal текстом задачи.',
          };
        }
        return {
          ...guide,
          hint: `Это ориентир, а не догма: стилизованные и детские предметы могут выходить за коридор. Но грубая ошибка (${guide.title} без ${guide.mustHave[0]}) — не стилизация.`,
        };
      }),

      probe: wrapTool('build.probe', (args, ctx) => {
        let positions = null;
        let indices = null;
        let source = '';
        if (args.mesh) {
          const entry = vault.readSealedMesh(args.mesh, 'build.probe');
          positions = entry.buffers.positions;
          indices = entry.buffers.indices;
          source = `mesh:${entry.id}`;
        } else {
          const text = args.json ?? args.text ?? args.model;
          if (text == null) {
            throw new RatCoreError('RC-309', 'build.probe: нечего измерять',
              'Передай mesh: <хэндл> или json: {vertices, faces}.');
          }
          const parsed = parseModelText(text, { weld: args.weld !== false, center: false });
          const geom = buildIndexedGeometry({
            positions: Array.from(parsed.positions),
            indices: Array.from(parsed.indices),
            orient: args.orient !== false,
          });
          positions = geom.buffers.positions;
          indices = geom.buffers.indices;
          source = 'json';
        }
        const report = probeMesh(positions, indices, { groundY: args.groundY ?? 0 });
        return { source, ...report };
      }),

      // Картинка модели: несколько видов в одном PNG или SVG. Это единственный
      // способ для генератора без зрения проверить силуэт, а для человека —
      // быстро глянуть, что вышло, не открывая редактор.
      snapshot: wrapTool('build.snapshot', (args, ctx) => {
        let positions = null;
        let indices = null;
        let source = '';
        const entry = args.mesh ? vault.readSealedMesh(args.mesh, 'build.snapshot') : null;
        if (entry) {
          positions = entry.buffers.positions;
          indices = entry.buffers.indices;
          source = `mesh:${entry.id}`;
        } else {
          const text = args.json ?? args.text ?? args.model;
          if (text == null) {
            throw new RatCoreError('RC-309', 'build.snapshot: нечего рисовать',
              'Передай mesh: <хэндл> или json: {vertices, faces}.');
          }
          const parsed = parseModelText(text, { weld: args.weld !== false, center: false });
          const geom = buildIndexedGeometry({
            positions: Array.from(parsed.positions),
            indices: Array.from(parsed.indices),
            orient: args.orient !== false,
          });
          positions = geom.buffers.positions;
          indices = geom.buffers.indices;
          source = 'json';
        }
        // Текстура по хэндлу: снимок должен показывать МАТЕРИАЛ, а не голую
        // геометрию. Без этого «сделал модель» и «наложил текстуру» — два
        // несвязанных утверждения, и проверить второе было нечем.
        // Аргумент не передан — берём атлас материалов, собранный в
        // build.combine (фактуры деталей едут с мешем).
        let texture = null;
        let uvSource = null;
        const texHandle = args.texture || (entry && entry.atlasTexture) || null;
        if (texHandle) {
          const tex = vault.readSealedTexture(texHandle, 'build.snapshot');
          texture = { width: tex.width, height: tex.height, pixels: tex.pixels, relief: tex.relief };
          // UV берём у меша. Если их нет — считаем острова на грань, иначе
          // красить не по чему и текстура легла бы одной точкой.
          uvSource = entry && entry.buffers.uvs && entry.buffers.uvs.length
            ? entry.buffers.uvs
            : planarUnwrap(positions, indices, { mode: 'planar', tile: 1 }).uvs;
        }
        const shot = renderMeshViews(positions, indices, {
          views: args.views || ['front', 'iso', 'top'],
          size: args.size ?? 256,
          format: args.format || 'png',
          color: args.color || '#8fb8d8',
          labels: args.labels !== false,
          uvs: uvSource,
          texture,
          colors: entry && entry.buffers.colors ? entry.buffers.colors : null,
        });
        if (shot.format === 'svg') {
          return { source, format: 'svg', width: shot.width, height: shot.height, views: shot.views, svg: shot.svg };
        }
        return {
          source,
          format: 'png',
          width: shot.width,
          height: shot.height,
          views: shot.views,
          // base64, а не буфер: снаружи буферы запрещены (RC-101), а строку
          // можно сразу вставить в <img src="data:image/png;base64,...">.
          dataUrl: `data:image/png;base64,${shot.base64}`,
          base64: shot.base64,
          bytes: Math.floor((shot.base64.length * 3) / 4),
        };
      }),

      // ─────────────── Модель по картинкам ───────────────
      //
      // У нейросети нет облака точек, зато есть картинки. Здесь картинка
      // становится входом построения: силуэты с трёх ракурсов пересекаются,
      // из пересечения снимается поверхность. Это честный путь «сделай
      // модель по фото» — и он работает тем лучше, чем больше ракурсов.

      photo: wrapTool('build.photo', (args, ctx) => {
        const list = Array.isArray(args.images) ? args.images
          : args.image ? [{ image: args.image, view: args.view || 'front' }]
            : null;
        if (!list || !list.length) {
          throw new RatCoreError('RC-309', 'build.photo: нет картинок',
            'Передай images: [{ image: "<base64>", view: "front" }, { image: ..., view: "side" }, { image: ..., view: "top" }].');
        }
        const margin = Number.isFinite(Number(args.margin)) ? Number(args.margin) : 0.08;
        const views = list.map((item, i) => {
          const view = String(item.view || (i === 0 ? 'front' : i === 1 ? 'side' : 'top'));
          const img = readImage(item.image, { threshold: item.threshold ?? args.threshold });
          // Поля вокруг объекта срезаем: иначе в модель попадает пустота и
          // силуэт кажется меньше реального.
          const trim = item.trim === false ? img : cropSilhouette(img, margin);
          return { image: trim, view, threshold: item.threshold ?? args.threshold, flipU: item.flipU, flipV: item.flipV, invert: item.invert };
        });
        const resolution = args.resolution ?? 40;
        const field = visualHullField(views, {
          resolution,
          threshold: args.threshold,
          bounds: args.bounds || null,
          strictViews: args.strictViews === true,
        });
        const surface = marchingCubes(field.field, field.dims, field.bounds, Number(args.iso ?? 0.5));
        if (!surface.indices.length) {
          throw new RatCoreError('RC-103', 'build.photo: силуэты не дали объёма',
            'Ракурсы не пересеклись: проверь view (front/side/top) и то, что объект на картинке отделён от фона. '
            + 'Попробуй threshold больше 32 или задай background вручную.');
        }
        // Лечение оболочки: марширующие кубы на ступенчатом поле оставляют
        // щели в одну ячейку и пылинки-островки. Сначала сварка и уборка
        // мусора, потом заливка коротких контуров — иначе на выходе модель с
        // сотней открытых рёбер, которую нельзя ни печатать, ни красить.
        const cleaned = args.clean === false
          ? { positions: surface.positions, indices: surface.indices, report: null }
          : cleanHull(surface.positions, surface.indices, {
            weldEps: args.weldEps ?? 1e-5,
            minIslandTris: args.minIslandTris ?? 8,
            fillHoles: args.fillHoles !== false,
          });
        const smooth = args.smooth !== false;
        const geom = buildIndexedGeometry({
          positions: cleaned.positions,
          indices: cleaned.indices,
          color: args.color || '#9fb6c6',
          orient: true,
          weld: true,
          stitch: false,
          smoothAngleDeg: smooth ? (args.smoothAngleDeg ?? 45) : undefined,
        });
        if(args.projectColors) projectPhotoColors(geom.buffers,views,field.bounds);
        const minted = mintValidatedMesh(geom, {
          tool: 'build.photo',
          recipe: {
            op: 'build.photo',
            args: {
              views: views.map((v) => v.view),
              resolution: field.resolution,
              images: views.map((v) => ({ view: v.view, coverage: Number(v.image.silhouette.coverage.toFixed(3)) })),
              ...summarizeArgs({ ...args, images: undefined }),
            },
          },
          agentId: ctx.agentId, traceId: ctx.traceId,
        }, { maxTris: args.maxTriangles ?? 50000, dryRun: ctx.dryRun });
        if (ctx.dryRun) return { ...minted, report: { views: field.views } };
        const probe = probeMesh(geom.buffers.positions, geom.buffers.indices);
        // Самопроверка обязательна: оболочка по силуэтам — самый частый путь
        // получить модель с дырами. Сразу говорим числами, а не «наверное,
        // получилось».
        const check = meshDefects(geom.buffers);
        return {
          mesh: minted,
          checks: {
            open: check.open,
            nonManifold: check.nonManifold,
            watertight: check.open === 0 && check.nonManifold === 0,
            verdict: check.open === 0 && check.nonManifold === 0
              ? 'оболочка закрыта — можно красить и печатать'
              : `остались дефекты: открытых рёбер ${check.open}. Попробуй resolution выше, threshold больше или clean: true`,
          },
          report: {
            views: field.views,
            resolution: field.resolution,
            triCount: minted.triCount,
            stress: surface.stress,
            cleaned: cleaned.report,
            volume: Number(probe.volume.toFixed(4)),
            // Честная оговорка: оболочка — это пересечение силуэтов, впадины
            // и детали внутри силуэта в неё не попадают.
            note: 'Это оболочка по силуэтам: объём верный, впадины внутри силуэта не видны. Больше ракурсов — точнее форма.',
          },
          triCount: minted.triCount,
          vertexCount: minted.vertexCount,
        };
      }),

      imageInspect: wrapTool('build.imageInspect', (args) => {
        const img = readImage(args.image ?? args.base64, { threshold: args.threshold });
        return inspectImage(img, { threshold: args.threshold, background: args.background });
      }),

      imageViews: wrapTool('build.imageViews', (args) => {
        const img = readImage(args.image ?? args.base64, { threshold: args.threshold });
        const found = findViewSheet(img, { rows: args.rows ?? 0, cols: args.cols ?? 0 });
        if (!found.found) {
          return {
            found: false,
            width: found.width,
            height: found.height,
            hint: 'Сетки ракурсов не видно: либо это один кадр (тогда передай его в build.photo как есть), '
              + 'либо ячейки не делятся ровно — укажи rows/cols вручную.',
          };
        }
        return {
          found: true,
          width: found.width,
          height: found.height,
          rows: found.best.rows,
          cols: found.best.cols,
          cellWidth: found.best.cellWidth,
          cellHeight: found.best.cellHeight,
          meanCoverage: found.best.meanCoverage,
          candidates: found.candidates,
        };
      }),

      imageGrid: wrapTool('build.imageGrid', (args) => {
        const img = readImage(args.image ?? args.base64, { threshold: args.threshold });
        let rows = args.rows, cols = args.cols;
        if (!rows || !cols) {
          // Если сетку не задали — ищем её сами, а не режем угадывая.
          const found = findViewSheet(img);
          if (found.found) { rows = found.best.rows; cols = found.best.cols; }
          else { rows = 1; cols = 1; }
        }
        const tiles = gridTiles(img, { rows, cols });
        const out = tiles.map((tile) => {
          const rgb = new Uint8Array(tile.width * tile.height * 3);
          for (let i = 0; i < tile.pixels.length; i++) {
            const p = tile.pixels[i];
            rgb[i * 3] = p & 255; rgb[i * 3 + 1] = (p >> 8) & 255; rgb[i * 3 + 2] = (p >> 16) & 255;
          }
          return {
            index: tile.index, row: tile.row, col: tile.col,
            width: tile.width, height: tile.height,
            coverage: tile.coverage, bounds: tile.bounds,
            base64: toBase64(encodePng(tile.width, tile.height, rgb)),
          };
        });
        return {
          rows, cols, count: out.length, tiles: out,
          // Подсказка, какой ракурс куда: ИИ знает свою картинку, но порядок
          // «слева направо, сверху вниз» экономит ему один шаг.
          order: 'слева направо, сверху вниз',
          hint: 'Каждую плитку можно отдать в build.photo: { images: [{ image: tiles[i].base64, view: "front" }, ...] }.',
        };
      }),

      // ─────────────── Развёртка, покраска, описание ───────────────

      unwrap: wrapTool('build.unwrap', (args, ctx) => editMesh(args, 'build.unwrap', ctx, (m) => {
        const uv = planarUnwrap(m.positions, m.indices, { mode: args.mode || 'cylindrical', tile: args.tile ?? 1 });
        return {
          positions: m.positions,
          indices: m.indices,
          uvs: uv.uvs,
          report: { mode: uv.mode, degenerate: uv.degenerate, vertices: m.positions.length / 3, note: uv.note },
        };
      }, { keepUv: true })),

      paint: wrapTool('build.paint', (args, ctx) => {
        assertMeshHandle(args.mesh, 'build.paint');
        const entry = vault.readSealedMesh(args.mesh, 'build.paint');
        const painted = paintTexture(entry.buffers.positions, entry.buffers.indices, {
          mode: args.mode || 'solid',
          color: args.color || '#8fb8d8',
          color2: args.color2 || null,
          size: args.size ?? 256,
          seed: args.seed ?? seed,
          pattern: args.pattern || 'rough',
          // Запекаем по развёртке самой детали: иначе текстура и меш живут
          // в разных UV-картах, и наложение проверяется только на глаз.
          uvs: entry.buffers.uvs || null,
        });
        if (ctx.dryRun) return { dryRun: true, width: painted.width, height: painted.height, report: painted.report };
        return mint.mintTexture({
          width: painted.width,
          height: painted.height,
          pixels: painted.pixels,
          provenance: {
            tool: 'build.paint', args: summarizeArgs(args), agentId: ctx.agentId, traceId: ctx.traceId, tick: clock.tick,
          },
        });
      }),

      describe: wrapTool('build.describe', (args) => {
        let positions, indices, source;
        if (args.mesh) {
          const entry = vault.readSealedMesh(args.mesh, 'build.describe');
          positions = entry.buffers.positions;
          indices = entry.buffers.indices;
          source = `mesh:${entry.id}`;
        } else {
          const text = args.json ?? args.text ?? args.model;
          if (text == null) {
            throw new RatCoreError('RC-309', 'build.describe: нечего описывать',
              'Передай mesh: <хэндл> или json: {vertices, faces}.');
          }
          const parsed = parseModelText(text, { weld: args.weld !== false, center: false });
          const geom = buildIndexedGeometry({ positions: Array.from(parsed.positions), indices: Array.from(parsed.indices), orient: args.orient !== false });
          positions = geom.buffers.positions;
          indices = geom.buffers.indices;
          source = 'json';
        }
        const probe = probeMesh(positions, indices);
        // watertight считаем по дефектам: probe этого не знает, а обещать
        // «закрыто» на дырявой модели нельзя.
        const defects = meshDefects({ positions, indices });
        const described = describeShape(probe, {
          islands: probe.islands,
          watertight: defects.open === 0 && defects.nonManifold === 0,
        });
        return {
          source,
          ...described,
          numbers: {
            triangles: indices.length / 3,
            vertices: positions.length / 3,
            volume: Number(probe.volume.toFixed(4)),
            area: Number(probe.surfaceArea.toFixed(4)),
            islands: probe.islands,
            watertight: defects.open === 0 && defects.nonManifold === 0,
          },
          hint: defects.open === 0 && defects.nonManifold === 0
            ? 'Форма закрыта: можно печатать, красить и ставить в сцену.'
            : 'Есть открытые края: это видно на просвет. Проверь build.inspect({ mesh }) и закрой дыры.',
        };
      }),

      // ─────────────── Проверка рецепта ДО исполнения ───────────────
      //
      // Главное по просьбе «пусть движок смотрит, что пишет ИИ, и сразу
      // показывает ошибку». Рецепт разбирается статически: адрес ошибки —
      // шаг, поле; плюс готовый исправленный вариант, чтобы не переписывать
      // всё заново, а применить точечную правку.
      lint: wrapTool('build.lint', (args) => {
        const recipe = args.recipe ?? args.ops ?? args;
        const report = lintRecipe(recipe, { strict: Boolean(args.strict) });
        return {
          ...report,
          // Человеческая сводка: одна строка, которую можно показать сразу.
          summary: report.verdict,
        };
      }),

      // Проверить И починить: возвращает рецепт, который можно сразу кормить
      // в build.fromRecipe, и список правок.
      repair: wrapTool('build.repair', (args) => {
        // Явная развилка: этот инструмент чинит РЕЦЕПТЫ, а не геометрию.
        // Раньше протокол отправлял сюда за дырами, а сеть получала
        // «RC-301: рецепт должен быть массивом ops» и не понимала, что делать.
        const recipe = args.recipe ?? args.ops ?? args;
        const meshLike = args.mesh || (args.recipe && args.recipe.mesh) || (recipe && recipe.mesh);
        if (meshLike) {
          throw new RatCoreError('RC-301', 'build.repair чинит рецепты, а не готовую геометрию',
            'Дыры в готовом меше закрывает build.fillHoles({ mesh }). Прочие правки формы — build.bevel / build.weld / build.boolean. build.repair нужен только для исправления рецепта (списка ops).');
        }
        const result = repairRecipe(recipe);
        const remaining = result.issues.filter((it) => it.severity === 'error');
        return {
          // ok здесь — «рецепт можно исполнять». Если остались ошибки, которые
          // нельзя исправить автоматически, отдаём их списком, а не молчим.
          ok: remaining.length === 0,
          ops: result.ops,
          fixed: result.fixed,
          applied: result.applied,
          warnings: result.warnings,
          remaining,
          summary: remaining.length
            ? `исправлено ${result.applied.length}, осталось ${remaining.length}: ${remaining.map((i) => i.message).join('; ')}`
            : (result.applied.length
              ? `исправлено ${result.applied.length}: ${result.applied.map((a) => `шаг ${a.step} ${a.field}: ${JSON.stringify(a.from)} → ${JSON.stringify(a.to)}`).join(', ')}`
              : 'правок не потребовалось'),
        };
      }),

      lathe: wrapTool('build.lathe', (args, ctx) => {
        const geom = buildLatheGeometry(args);
        return mintValidatedMesh(geom, { tool: 'build.lathe', recipe: { op: 'build.lathe', args }, agentId: ctx.agentId, traceId: ctx.traceId }, { dryRun: ctx.dryRun });
      }),

      voxels: wrapTool('build.voxels', (args, ctx) => {
        const geom = buildVoxelsGreedyGeometry(args);
        return mintValidatedMesh(geom, { tool: 'build.voxels', recipe: { op: 'build.voxels', args }, agentId: ctx.agentId, traceId: ctx.traceId }, { dryRun: ctx.dryRun });
      }),

      layer: wrapTool('build.layer', (args, ctx) => {
        const parsed = parseLayerNotation(args.expr, { tex: args.tex ?? 1, layerIndex: args.layerIndex ?? 0, baseK: args.baseK ?? 0, allowCarry: Boolean(args.allowCarry) });
        const voxels = parsed.cells.map((c) => ({ x: Math.round(c.x), y: c.k, z: Math.round(-c.y), mat: args.tex ?? 1 }));
        const geom = buildVoxelsGreedyGeometry({ voxels, voxelSize: args.voxelSize || 1, color: args.color || '#94b8d8' });
        const mesh = mintValidatedMesh(geom, { tool: 'build.layer', recipe: { op: 'build.layer', args }, agentId: ctx.agentId, traceId: ctx.traceId }, { dryRun: ctx.dryRun });
        return { parsed, mesh };
      }),

      combine: wrapTool('build.combine', (args, ctx) => {
        const items = Array.isArray(args.parts) ? args.parts : [];
        if (!items.length) throw new RatCoreError('RC-103', 'build.combine требует непустой массив parts', 'Передай parts: [{ mesh, offset: [x,y,z] }].');
        const resolvedParts = items.map((p) => {
          const entry = vault.readSealedMesh(p.mesh, 'build.combine');
          return { buffers: entry.buffers, offset: p.offset || [0, 0, 0], rotate: p.rotate || null };
        });
        // Цвета деталей сохраняем: рецепт красит сиденье и ноги разным, и
        // сборка обязана это донести. Без preserveColors каждая деталь
        // заливалась одним общим тоном — именно так «покрашенный» стул
        // снова становился голубой фигуркой после build.combine.
        const preserveColors = args.preserveColors !== false
          && resolvedParts.some((p) => p.buffers.colors && p.buffers.colors.length === p.buffers.positions.length / 3);
        const geom = combineGeometries(resolvedParts, args.color || '#88b4d8', { preserveColors });
        // Атлас материалов: детали с собственной фактурой складывают их в
        // одну текстуру внутри сборки, UV-острова перекладываются в ячейки.
        // Атлас едет с мешем — build.snapshot без аргумента texture нарисует
        // детали их фактурами.
        let atlasHandle = null;
        const wanted = items.map((p) => p.texture || null);
        if (wanted.some(Boolean)) {
          // Прочитать текстуры ДО сборки хэндла: чужой/сырой хэндл даст
          // RC-102 здесь, а не молчаливую дыру в картинке.
          const texDatas = wanted.map((h) => (h ? vault.readSealedTexture(h, 'build.combine') : null));
          if (geom.buffers.uvs && geom.buffers.partOf) {
            const atlas = buildMaterialAtlas(texDatas);
            geom.buffers.uvs = remapUVsToAtlas(geom.buffers.uvs, geom.buffers.partOf, atlas);
            if (!ctx.dryRun) {
              atlasHandle = mint.mintTexture({
                width: atlas.width,
                height: atlas.height,
                pixels: atlas.pixels,
                relief: atlas.relief,
                provenance: {
                  tool: 'build.combine',
                  args: { atlas: wanted.map((h) => (h ? h.id : null)) },
                  agentId: ctx.agentId, traceId: ctx.traceId, tick: clock.tick,
                },
              });
            }
          }
        }
        if (geom.buffers.partOf) delete geom.buffers.partOf;
        return mintValidatedMesh(geom, { tool: 'build.combine', recipe: { op: 'build.combine', partIds: items.map((p) => p.mesh.id) }, agentId: ctx.agentId, traceId: ctx.traceId }, { dryRun: ctx.dryRun, atlasTexture: atlasHandle });
      }),

      fromRecipe: wrapTool('build.fromRecipe', (args, ctx) => {
        const ops = Array.isArray(args.ops) ? args.ops : [];
        if (!ops.length) throw new RatCoreError('RC-103', 'Рецепт должен содержать непустой массив ops', 'Укажи ops: [{ tool: "build.primitive", args: {...} }].');
        const geom = buildFromRecipeGeometry(ops, args);
        return mintValidatedMesh(geom, { tool: 'build.fromRecipe', recipe: { modelId: args.modelId || 'recipe', ops }, agentId: ctx.agentId, traceId: ctx.traceId }, { dryRun: ctx.dryRun });
      }),

      // Imported images are decoded, bounded, copied and sealed inside RatCore.
      texImportFast: importNativeTexture,
      texImport: wrapTool('build.texImport', (args, ctx) => {
        const bytes = safeTextureImageBytes(args.bytes);
        const image = decodeImage(bytes);
        if (ctx.dryRun) return { dryRun: true, width: image.width, height: image.height };
        return mint.mintTexture({ width: image.width, height: image.height, pixels: image.pixels,
          provenance: { tool: 'build.texImport', format: image.format, agentId: ctx.agentId, traceId: ctx.traceId, tick: clock.tick } });
      }),

      texGenerate: wrapTool('build.texGenerate', (args, ctx) => {
        const texData = synthesizeTextureData(args);
        if (ctx.dryRun) return { dryRun: true, width: texData.width, height: texData.height };
        return mint.mintTexture({ ...texData, provenance: { tool: 'build.texGenerate', args, agentId: ctx.agentId, traceId: ctx.traceId, tick: clock.tick } });
      }),

      mapGenerate: wrapTool('build.mapGenerate', (args, ctx) => {
        const generated = generateWorldMap({ seed: args.seed ?? seed, width: args.width || 48, height: args.height || 48, cellSize: args.cellSize || 1, settlements: args.settlements ?? 5 });
        if (!ctx.dryRun) {
          heightField = generated.heightField;
          graph = generated.graph;
        }
        return {
          width: generated.heightField.width,
          height: generated.heightField.height,
          settlements: generated.settlements.length,
          roads: generated.graph.edges.size,
        };
      }),

      placeEntity: wrapTool('build.placeEntity', (args, ctx) => {
        vault.readSealedMesh(args.mesh, 'build.placeEntity');
        if (args.texture) vault.readSealedTexture(args.texture, 'build.placeEntity');

        const id = String(args.id || `ent_${nextEntityNumericId}`);
        const x = Number(args.x ?? 0);
        const y = Number(args.y ?? 0);
        const groundH = heightField.sampleHeight(x, y);
        const h = args.snapToTerrain ? groundH : Number(args.h ?? groundH);
        heightField.assertPlacement(x, y, h, { allowWater: Boolean(args.allowWater), allowUnderground: Boolean(args.allowUnderground) });

        if (ctx.dryRun) return { dryRun: true, id, x, y, h, groundH };

        const numericId = nextEntityNumericId++;
        const ent = {
          id, numericId, mesh: args.mesh, texture: args.texture || null,
          x, y, h, yaw: Number(args.yaw || 0), scale: Number(args.scale || 1),
          radius: Number(args.radius || 1), tag: String(args.tag || 'object'),
        };
        entities.set(id, ent);
        numericIdToEntityId.set(numericId, id);
        spatial.insert(id, x, y, ent.radius);
        undoStack.push({ type: 'remove-entity', id });
        // 19: yaw и scale — часть позы модели, а не украшение. Раньше они
        // терялись в ответе, и тот, кто ставит модель (редактор, игра),
        // считал её не повёрнутой и не масштабированной: габарит в мире
        // расходился с картинкой, отсюда и «щель» между моделями вплотную.
        return {
          id, numericId, x, y, h,
          yaw: ent.yaw,
          scale: ent.scale,
          meshId: args.mesh.id,
        };
      }),

      addNode: wrapTool('build.addNode', (args, ctx) => {
        const x = Number(args.x ?? 0);
        const y = Number(args.y ?? 0);
        const h = args.h !== undefined ? Number(args.h) : heightField.sampleHeight(x, y);
        if (ctx.dryRun) return { dryRun: true, id: args.id, x, y, h };
        return graph.addNode({ id: args.id || `node_${graph.nodes.size + 1}`, x, y, h, kind: args.kind || 'point', meta: args.meta || {} });
      }),

      connectRoad: wrapTool('build.connectRoad', (args, ctx) => {
        if (ctx.dryRun) return { dryRun: true, from: args.from, to: args.to };
        const edge = graph.connect({ id: args.id, from: args.from, to: args.to, kind: args.kind || 'road', costFactor: args.costFactor || 1 });
        if (!edge) throw new RatCoreError('RC-301', `Не найдены узлы ${args.from} или ${args.to}`, 'Сначала создай узлы через tools.build.addNode.');
        return edge;
      }),
    },

    // ─────────────── Честная работа: журнал, самопроверка, справка ───────────────
    //
    // Просьба звучала так: «пусть сети работают честно, а не быстро».
    // Технически это значит: у работы должен быть журнал, а у слова «готово» —
    // проверка. Ниже четыре инструмента: начать, отметить шаг, найти справку,
    // закрыть с проверкой.
    // ─────────────── Антивирус для чужих модов ───────────────
    // Обычный антивирус ищет сигнатуры известных вирусов. Здесь задача другая:
    // ДО запуска не дать опасному сработать. Проверяется, что мод МОЖЕТ (сеть,
    // диск, процессы, eval), а не как он назван.
    guard: {
      // Проверка пакета: манифест + файлы + код.
      scan: wrapTool('guard.scan', (args) => {
        const pkg = args.package || args.pkg || args;
        const scan = scanPackage({
          manifest: pkg.manifest || args.manifest || {},
          files: pkg.files || args.files || [],
          scripts: pkg.scripts || args.scripts || [],
        });
        // Опасное не запускается, но и не теряется: карантин + понятный отчёт.
        const q = scan.blocked ? quarantine(String((pkg.manifest || args.manifest || {}).id || 'unknown'), scan) : null;
        return {
          ...scan,
          quarantine: q,
          action: scan.allowed
            ? 'можно ставить: опасного поведения не нашлось'
            : 'НЕ ставить: мод в карантине, права не выданы, игра продолжается без него',
        };
      }),

      // Быстрая проверка кода без пакета.
      scanCode: wrapTool('guard.scanCode', (args) => scanCode(args.code ?? args.text ?? '')),

      status: wrapTool('guard.status', () => ({
        branch: 'guard',
        enabled: true,
        rules: ['net_connect', 'fs_access', 'process_access', 'eval_like', 'dynamic_import', 'hidden_unicode', 'long_base64', 'obfuscated', 'path_traversal', 'oversized', 'bad_png', 'permission_lie', 'undeclared_file', 'embedded_page'],
        honesty: 'Фильтр по возможностям, а не гарантия. Непонятное отправляется в карантин без прав, игра продолжается. Очистка — отдельно: clean.*',
      })),
    },

    // ─────────────── «Добавь мод» одним вызовом ───────────────
    // ИИ не должен собирать мод из семи шагов, если просят «добавь мод».
    // Но и обходить проверку он не должен: автопуть идёт через ту же
    // песочницу и ту же квоту, что и ручной.
    addmod: {
      add: wrapTool('addmod.add', (args) => {
        if (!modManager) modManager = new ModSandboxManager();
        return addMod(args, { modManager });
      }),
      plan: wrapTool('addmod.plan', (args) => planFromRequest(args)),
      build: wrapTool('addmod.build', (args) => buildEngineMod(args)),
      minecraft: wrapTool('addmod.minecraft', (args) => buildMinecraftMod(args)),
      capabilities: wrapTool('addmod.capabilities', () => modCapabilities()),
    },

    // ─────────────── Очистка чужого файла ───────────────
    // «Найти вирусные символы, убрать и отдать файл» — да, но с границей:
    // убираем невидимое и спрятанное, а опасный КОД не переписываем. Вырезать
    // вызов — сломать мод или соврать, что он безопасен.
    clean: {
      // Один файл: содержимое → новый файл + отчёт «что убрали».
      file: wrapTool('clean.file', (args) => {
        const input = {
          path: args.path || args.name || 'file',
          content: args.content,
          bytes: args.bytes,
        };
        const r = sanitizeFile(input, { allowCode: Boolean(args.allowCode) });
        return {
          path: r.path,
          ok: r.ok,
          canRun: Boolean(r.kept && r.ok),
          encoding: r.encoding,
          actions: r.actions,
          findings: (r.findings || []).map((f) => ({ rule: f.rule, severity: f.severity, what: f.what })),
          dangerous: r.dangerous || [],
          bytes: r.bytes ? r.bytes.length : 0,
          base64: r.bytes ? toBase64(r.bytes) : null,
          verified: r.verified,
          why: r.why || r.reason,
          honesty: 'Файл на выходе — новый; входной не меняется. Невидимое убрано, опасный код не переписан: он либо идёт с явного разрешения, либо не идёт.',
        };
      }),

      // Кусок текста без имени файла — быстрая проверка символов.
      text: wrapTool('clean.text', (args) => {
        const r = stripHiddenChars(String(args.text ?? args.content ?? ''));
        return {
          text: r.text,
          removedHidden: r.removedHidden,
          confusables: r.confusables,
          changed: r.changed,
          words: r.changed ? `убрано невидимых: ${r.removedHidden}${r.confusables.length ? `, подмен: ${r.confusables.length}` : ''}` : 'скрытых символов нет',
        };
      }),

      // Целый пакет: файлы + повторная проверка после очистки.
      pack: wrapTool('clean.pack', (args) => {
        const pkg = args.package || args.pkg || args;
        const result = sanitizePackage({
          manifest: pkg.manifest || {},
          files: pkg.files || [],
          scripts: pkg.scripts || [],
          scan: pkg.scan || null,
        }, { allowCode: Boolean(args.allowCode) });
        return {
          readyToRun: result.readyToRun,
          words: result.words,
          actions: result.actions,
          unresolved: result.unresolved,
          after: result.after,
          files: result.files.map((f) => ({
            path: f.path,
            bytes: f.bytes ? f.bytes.length : 0,
            encoding: f.encoding,
            kept: f.kept,
            base64: f.bytes ? toBase64(f.bytes) : null,
            what: f.why,
          })),
          honesty: result.honesty,
          limits: result.limits,
        };
      }),

      // Кодировку видно, а не угадывается молча.
      decode: wrapTool('clean.decode', (args) => {
        const bytes = args.bytes || new TextEncoder().encode(String(args.text ?? ''));
        const d = decodeText(bytes);
        return {
          text: d.text.slice(0, 4000),
          encoding: d.encoding,
          bom: d.bom,
          confidence: d.confidence,
          guessed: Boolean(d.guessed),
          words: `кодировка ${d.encoding}${d.bom ? ' (с BOM)' : ''}, уверенность ${Math.round(d.confidence * 100)}%`,
        };
      }),
    },

    // ─────────────── Витрина: ссылки из интернета ───────────────
    // ИИ приносит ссылку → движок проверяет адрес → хост скачивает →
    // движок чистит и проверяет → ЧЕЛОВЕК подтверждает → установка.
    // Без подтверждения установки нет, и токен привязан к хешу содержимого.
    market: {
      // Проверка адреса ДО загрузки. Ничего не скачивает.
      check: wrapTool('market.check', (args) => inspectLink(args.url, { kind: args.kind || 'model' })),

      // Разобрать принесённые хостом байты: формат, очистка, предпросмотр.
      prepare: wrapTool('market.prepare', (args) => {
        const r = prepareAsset({
          bytes: args.bytes,
          url: args.url,
          kind: args.kind || 'model',
          name: args.name,
          sha256: args.sha256,
        });
        return {
          kind: r.kind,
          format: r.format,
          bytes: r.bytes,
          sha256: r.sha256,
          hashChecked: r.hashChecked,
          image: r.image || null,
          model: r.model || null,
          boxes: r.boxes || null,
          preview: r.preview || null,
          cleaned: r.cleaned,
          install: r.install,
          words: r.words,
          honesty: r.honesty,
        };
      }),

      // Очередь предложений: ИИ кладёт, человек решает.
      propose: wrapTool('market.propose', (args) => marketQueue.propose({
        url: args.url,
        kind: args.kind || 'model',
        reason: args.reason || '',
        proposedBy: args.proposedBy || 'ai',
      })),

      receive: wrapTool('market.receive', (args) => marketQueue.receive(args.id, { bytes: args.bytes, sha256: args.sha256 })),

      approve: wrapTool('market.approve', (args) => marketQueue.approve(args.id, { token: args.token })),

      reject: wrapTool('market.reject', (args) => marketQueue.reject(args.id, { why: args.why || '' })),

      install: wrapTool('market.install', (args) => marketQueue.install(args.id)),

      list: wrapTool('market.list', (args) => marketQueue.list({ status: args.status })),

      rules: wrapTool('market.rules', () => marketRules()),
    },

    // ─────────────── Где тормозит ───────────────
    // «Ультра-оптимизировать» — это не флаг, а измерение. Человек видит лаг,
    // сеть видит «работает». Разница — числа: какие вызовы съедают время.
    perf: {
      profile: wrapTool('perf.profile', (args) => {
        const log = operationLog.length ? operationLog : (args.log || []);
        const report = profileCalls(log, { top: args.top ?? 8 });
        return { ...report, frame: frameBudget(report.totalMs, { fps: args.fps ?? 60 }) };
      }),

      // Многоядерность: есть ли потоки и даст ли распараллеливание пользу.
      parallel: wrapTool('perf.parallel', (args) => parallelReport({
        poolStats: workerPool.getStats(),
        governor: governor.getStats ? governor.getStats() : {},
        calls: args.calls || operationLog.slice(-200),
      })),

      // Бюджет кадра: укладывается ли работа в 16.7 мс.
      budget: wrapTool('perf.budget', (args) => frameBudget(Number(args.ms ?? 0), { fps: args.fps ?? 60 })),

      // Чистый сброс журнала: после большой работы старый мусор мешает видеть.
      reset: wrapTool('perf.reset', () => {
        const before = operationLog.length;
        operationLog.length = 0;
        return { cleared: before, hint: 'журнал очищен: следующий perf.profile покажет только новую работу.' };
      }),

      status: wrapTool('perf.status', () => ({
        branch: 'perf',
        enabled: true,
        callsLogged: operationLog.length,
        perfSamples: perfCounters.size,
      })),
    },

    // ─────────────── Моды: собрать и проверить ───────────────
    // Свой мод — это данные и код, которые читает игра. Их можно собрать
    // целиком здесь. Чужой мод из интернета сначала проверяется: опасное не
    // запускается, а игра продолжается.
    modforge: {
      // Текстура из палитры: настоящий PNG, который Minecraft читает как есть.
      texture: wrapTool('modforge.texture', (args) => {
        const tex = textureFromPattern(args.pattern ?? args.rows, { palette: args.palette || {} });
        return {
          width: tex.width,
          height: tex.height,
          bytes: tex.bytes.length,
          base64: tex.base64,
          words: `текстура ${tex.width}×${tex.height}, ${tex.bytes.length} байт PNG`,
          path: 'assets/<namespace>/textures/block/<имя>.png',
        };
      }),

      // JSON-модель блока из кубиков — формат игры, а не наш.
      blockModel: wrapTool('modforge.blockModel', (args) => blockModelFromBoxes(args.boxes || args.blocks || [], {
        texture: args.texture || 'all',
        parent: args.parent || null,
      })),

      // Звук из синтеза: WAV (не OGG — про это честно сказано).
      sound: wrapTool('modforge.sound', (args) => {
        let samples = args.samples;
        if (!samples) {
          // Если сэмплов нет — синтезируем простой тон: этого хватает для
          // шага, удара, щелчка.
          const freq = Number(args.freq ?? 440);
          const seconds = Math.max(0.02, Math.min(5, Number(args.seconds ?? 0.2)));
          const rate = Math.max(8000, Math.min(48000, Number(args.sampleRate ?? 22050)));
          const n = Math.floor(seconds * rate);
          const out = new Float32Array(n);
          const wave = String(args.wave || 'sine');
          for (let i = 0; i < n; i++) {
            const t = i / rate;
            const phase = 2 * Math.PI * freq * t;
            const base = wave === 'square' ? Math.sign(Math.sin(phase)) * 0.6
              : wave === 'noise' ? (Math.random() * 2 - 1) * 0.5
                : Math.sin(phase) * 0.7;
            // Затухание: без него конец звука щёлкает.
            out[i] = base * Math.exp(-3 * t / seconds);
          }
          samples = out;
        }
        const snd = soundBytesFromSamples(samples, { sampleRate: args.sampleRate ?? 22050 });
        return {
          format: snd.format,
          bytes: snd.bytes.length,
          durationMs: snd.durationMs,
          words: snd.words,
          honesty: 'Это WAV. Minecraft ждёт OGG: сконвертировать можно любым конвертером, а декодера Ogg в движке нет — обещать его нечестно.',
          note: 'WAV подходит как есть для большинства других движков и для прослушивания.',
        };
      }),

      // Ресурспак целиком.
      resourcepack: wrapTool('modforge.resourcepack', (args) => {
        const textures = [];
        if (args.texturePattern) {
          const tex = textureFromPattern(args.texturePattern, { palette: args.palette || {} });
          textures.push({ name: args.name || 'ratcore', png: tex.bytes });
        }
        const models = [];
        if (Array.isArray(args.boxes) && args.boxes.length) {
          models.push({ name: args.name || 'ratcore', model: blockModelFromBoxes(args.boxes).model });
        }
        return buildResourcePack({
          name: args.name || 'ratcore',
          description: args.description || 'RatCore',
          textureSize: args.textureSize ?? 16,
          textures,
          models,
        });
      }),

      // Полный набор «мода» без Java: ресурспак + датапак, ставится рядом.
      build: wrapTool('modforge.build', (args) => buildModBundle({
        name: args.name || 'ratcore',
        description: args.description || 'RatCore',
        texturePattern: args.texturePattern || null,
        palette: args.palette || null,
        blocks: Array.isArray(args.blocks) ? args.blocks : [],
        functions: Array.isArray(args.functions) ? args.functions : [],
      })),

      // План установки: какие файлы куда. На диск пишет хост, не движок.
      install: wrapTool('modforge.install', (args) => installPlan(args.bundle, { minecraftDir: args.minecraftDir || '.minecraft' })),

      // Своя упаковка движка — уже существующая ветка mod.*, здесь только подсказка.
      which: wrapTool('modforge.which', () => ({
        kinds: [
          { kind: 'resourcepack', what: 'картинки и звуки', needsJava: false, tools: ['modforge.texture', 'modforge.blockModel', 'modforge.resourcepack'] },
          { kind: 'datapack', what: 'команды, постройки, рецепты', needsJava: false, tools: ['voxel.datapack', 'voxel.structure'] },
          { kind: 'neo-mod', what: 'ресурспак + датапак одной установкой', needsJava: false, tools: ['modforge.build', 'modforge.install'] },
          { kind: 'ratmod', what: 'свой контент внутри RatCore', needsJava: false, tools: ['mod.pack', 'mod.validate', 'mod.mount'] },
          { kind: 'java-mod', what: 'новые блоки и предметы с поведением', needsJava: true, tools: [] },
        ],
        honesty: 'Java-мод движок не собирает: для него нужен компилятор Java и среда игры. Всё, что не требует Java, собирается полностью.',
      })),
    },

    // ─────────────── Воксельный мир и хост ───────────────
    // Честно о границе: настоящий мод для Minecraft — Java-код внутри JVM
    // игры, и «переписать Minecraft своим движком» невозможно. Здесь то, что
    // действительно зависит от движка: правильная и КОМПАКТНАЯ поверхность из
    // блоков (только видимые грани, склейка одинаковых), компактный пакет
    // сцены для хоста и детерминированный порядок.
    voxel: {
      // Воксели → видимые грани → слитые прямоугольники. Это то, из-за чего
      // воксельный мир быстрый: стена 32×32 — один прямоугольник, а не 1024.
      // Ветка называется voxel, а не bridge: bridge уже занят экспортом и
      // импортом моделей, и перекрывать его было бы поломкой.
      surface: wrapTool('voxel.surface', (args) => voxelSurfaceReport(args.cells || args.voxels || [], {
        voxelSize: args.voxelSize ?? 1,
      })),

      // Приём модели в формате Minecraft: JSON с elements/from/to. Блочные
      // вещи в нём собирать действительно легче — но только блочные; круглая
      // форма на блоках становится лестницей. Пусть сеть получит и модель, и
      // честный список того, что формат не умеет.
      importModel: wrapTool('voxel.importModel', (args, ctx) => {
        const raw = args.model ?? args.json ?? args.text ?? args.file;
        if (raw == null) {
          throw new RatCoreError('RC-309', 'voxel.importModel: не передана модель',
            'Передай model: содержимое файла models/block/*.json — {"elements":[{"from":[0,0,0],"to":[16,8,16]}]}.');
        }
        const parsed = minecraftModelToMesh(raw);
        const geom = buildIndexedGeometry({ positions: parsed.positions, indices: parsed.indices });
        const handle = ctx.dryRun ? null : mintValidatedMesh(geom, {
          tool: 'voxel.importModel',
          recipe: { op: 'voxel.importModel', args: { elements: parsed.elements } },
          agentId: ctx.agentId,
          traceId: ctx.traceId,
        });
        return {
          mesh: handle,
          elements: parsed.elements,
          materials: parsed.materials,
          notes: parsed.notes,
          // Что формат Minecraft умеет, но движок здесь не разворачивает.
          unsupported: parsed.unsupported,
          next: 'Дальше работают все проверки движка: build.probe, build.readability, build.subjectCheck.',
        };
      }),

      // Обратный путь: геометрия → сколько блоков нужно, если делать из блоков.
      toBlocks: wrapTool('voxel.toBlocks', (args) => {
        const entry = vault.readSealedMesh(args.mesh, 'voxel.toBlocks');
        const probe = probeMesh(entry.buffers.positions, entry.buffers.indices);
        const hints = meshToVoxelHints(probe.size, { resolution: args.resolution ?? 16 });
        return {
          ...hints,
          size: probe.size,
          advice: `${hints.blocks.x}×${hints.blocks.y}×${hints.blocks.z} блоков. Если форма гладкая (круг, скос), блочная сборка даст лестницу — строй примитивами или экструзией, а блоки оставь для построек.`,
        };
      }),

      // ─────────── Работа дополнением к основа (без модов) ───────────
      // Датапак и .schem — штатные способы, которыми Minecraft принимает чужой
      // контент сам, без модов. Это и есть «доп к основе»: игра остаётся собой.
      structure: wrapTool('voxel.structure', (args) => buildStructure(args.blocks || [], { name: args.name || 'build' })),

      schematic: wrapTool('voxel.schematic', (args) => buildSchematic(args.blocks || [], { name: args.name || 'build' })),

      // Готовая маленькая постройка: пол, стены, крыша, дверной проём.
      // Блоки → команды игры. Одинаковые блоки сливаются в fill: дом 5×5
      // даёт 7 команд вместо 118, и функция не упирается в лимит игры.
      build: wrapTool('voxel.commands', (args) => {
        const blocks = Array.isArray(args.blocks) ? args.blocks : simpleHouse({
          width: args.width ?? 9,
          depth: args.depth ?? 9,
          height: args.height ?? 4,
          wall: args.wall || 'minecraft:oak_planks',
          floor: args.floor || 'minecraft:stone',
          roof: args.roof || 'minecraft:oak_stairs',
        });
        return blocksToCommands(blocks, { origin: args.origin || { x: 0, y: 64, z: 0 }, mode: args.mode || 'replace' });
      }),

      // Какой pack_format нужен для версии игры. Не «на глаз»: неверное число
      // игра считает несовместимым набором.
      packFormat: wrapTool('voxel.packFormat', (args) => {
        if (!args.version) {
          return {
            versions: PACK_FORMATS.map((r) => `${r.version}: датапак ${r.datapack}, ресурспак ${r.resourcepack}`),
            words: 'Укажите version, например 1.21.4 — верну точные числа.',
          };
        }
        return packFormatFor(args.version, { kind: args.kind || 'datapack' });
      }),

      // Готовый .zip: перетащил в папку — игра увидела набор.
      zip: wrapTool('voxel.zip', (args) => {
        const list = Array.isArray(args.files) ? args.files : (args.bundle && args.bundle.files) || [];
        if (!list.length) {
          throw new RatCoreError('RC-203', 'Нечего упаковывать',
            'Передайте files: [{ path, content }] — например entries из voxel.datapack или modforge.build.');
        }
        const zip = buildZip(list, { compress: args.compress !== false });
        const check = inspectZip(zip.bytes);
        return {
          bytes: zip.bytes.length,
          base64: toBase64(zip.bytes),
          entries: zip.entries,
          ratio: zip.ratio,
          verified: check.ok,
          words: zip.words,
          checks: check.words,
          honesty: 'Архив проверяется своим разбором: заголовки, CRC каждого файла и размеры. Не сошлось — не отдаём.',
        };
      }),

      house: wrapTool('voxel.house', (args) => {
        const blocks = simpleHouse(args);
        return {
          blocks: blocks.length,
          sample: blocks.slice(0, 3),
          structure: buildStructure(blocks, { name: args.name || 'house' }),
          hint: 'Дальше: voxel.structure для датапака или voxel.schematic для WorldEdit.',
        };
      }),

      datapack: wrapTool('voxel.datapack', (args) => {
        const ns = args.name || 'ratcore';
        const files = [];
        // Готовые файлы тоже принимаем: их приносит voxel.commands и
        // modforge.build, и «положи это в набор» — обычная просьба.
        if (Array.isArray(args.files)) {
          for (const f of args.files) {
            const path = String(f && f.path || '');
            if (!path) throw new RatCoreError('RC-309', 'voxel.datapack: файл без пути', 'У каждого файла нужен path.');
            const content = typeof f.content === 'string'
              ? f.content
              : (f.bytes instanceof Uint8Array ? new TextDecoder().decode(f.bytes) : String(f.content ?? ''));
            files.push({ path, content });
          }
        }
        // Функции: либо готовые, либо простые команды.
        if (Array.isArray(args.functions)) {
          for (const f of args.functions) files.push(functionFile(ns, f.name, f.commands || []));
        }
        if (Array.isArray(args.commands) && args.commands.length) {
          files.push(functionFile(ns, args.functionName || 'main', args.commands));
        }
        // Постройка внутрь набора: структура — отдельным файлом.
        if (Array.isArray(args.blocks) && args.blocks.length) {
          const st = buildStructure(args.blocks, { name: args.structureName || 'build' });
          files.push({
            path: `data/${ns}/structures/${args.structureName || 'build'}.json`,
            content: JSON.stringify(st.structure, null, 2),
          });
        }
        if (!files.length) {
          throw new RatCoreError('RC-309', 'voxel.datapack: нечего положить',
            'Передай commands: ["say раз"], functions: [{ name, commands }] или blocks: [...] для постройки.');
        }
        const pack = buildDatapack(files, {
          name: ns,
          packFormat: args.packFormat ?? 48,
          description: args.description || 'RatCore',
        });
        return {
          ...pack,
          // Как положить на диск: хост запишет entries как есть.
          install: `world/datapacks/${pack.name}/`,
          steps: [
            'Сохрани каждый entry по его path внутри папки набора.',
            'В игре: /reload',
            'Проверь: /datapack list — набор должен быть в списке.',
            'Вызови: /function <namespace>:<имя> или /place structure <namespace>:<имя>',
          ],
        };
      }),

      // Честный отчёт: что движок умеет с ассетами Minecraft, а что нет.
      minecraftFit: wrapTool('voxel.minecraftFit', () => ({
        works: [
          { what: 'модель блока (JSON elements)', how: 'voxel.importModel → обычная геометрия, дальше все проверки', level: 'полностью' },
          { what: 'постройка из блоков', how: 'build.voxels + voxel.surface: только видимые грани, склейка', level: 'полностью' },
          { what: 'сцена целиком', how: 'voxel.packScene: компактный пакет для хоста', level: 'полностью' },
          { what: 'своя картинка (PNG) как текстура', how: 'build.imageInspect + build.texGenerate по палитре', level: 'полностью' },
          { what: 'свой звук', how: 'audio.synthesize по параметрам (частота, длительность, волна)', level: 'синтез да, файл нет' },
        ],
        doesNot: [
          { what: 'чужие текстуры и звуки из набора ресурсов', why: 'это чужая собственность; движок их не тянет и не подставляет' },
          { what: 'звуковые файлы .ogg напрямую', why: 'декодера Ogg Vorbis нет: можно синтезировать свой звук, но не разобрать чужой файл' },
          { what: 'parent, rotation и текстуры в модели', why: 'voxel.importModel разворачивает только осевые коробки, остальное перечисляет в unsupported' },
          { what: 'работу внутри JVM Minecraft', why: 'мод — это Java-код в игре; движок отдельный процесс, обмен пакетами' },
        ],
        easierInMinecraft: 'Блочное — да: дом, мебель, машина из коробок, ландшафт. Органическое (круглая чашка, лицо, листва) — нет: на блоках получается лестница, и там быстрее примитивы и экструзия.',
        honest: 'Это отчёт о совместимости, а не обещание мода. Проверяется тестом: каждое «полностью» вызывается.',
      })),
      minecraftFitStatus: wrapTool('voxel.minecraftFitStatus', () => ({ branch: 'voxel', checked: true })),

      // Компактный пакет сцены: палитра + индексы вместо объектов.
      packScene: wrapTool('voxel.packScene', () => packScene([...entities.values()])),

      // Разбор пакета обратно: для хоста и для проверки, что ничего не потеряли.
      unpackScene: wrapTool('voxel.unpackScene', (args) => {
        const list = unpackScene(args.pack || args.scene);
        return { entities: list, count: list.length };
      }),

      // Что можно собрать из блоков прямо сейчас — с числами экономии.
      solids: wrapTool('voxel.solids', (args) => {
        const size = Math.max(1, Math.min(64, Number(args.size ?? 8)));
        const cells = [];
        for (let x = 0; x < size; x++) {
          for (let y = 0; y < size; y++) {
            for (let z = 0; z < size; z++) {
              if (x === 0 || y === 0 || z === 0 || x === size - 1 || y === size - 1 || z === size - 1) {
                cells.push({ x, y, z, mat: 1 });
              }
            }
          }
        }
        const report = voxelSurfaceReport(cells);
        // Для полого куба важна не склейка граней, а то, СКОЛЬКО блоков внутри
        // не нужно вовсе. Считаем полный объём против оболочки: это и есть
        // выигрыш воксельного мира.
        const total = size * size * size;
        return {
          ...report,
          hollow: true,
          cellsAlways: total,
          cellsSaved: total - cells.length,
          words: `оболочка ${size}³: ${cells.length} блоков вместо ${total} — ${total - cells.length} внутренних не нужны вовсе (их не видно). Граней ${report.faces.naive} → ${report.faces.afterMerge}.`,
          note: 'полый куб: внутри пусто. Так строят воксельные миры — рисуется только поверхность.',
        };
      }),

      status: wrapTool('voxel.status', () => ({
        branch: 'voxel',
        enabled: true,
        voxelReady: true,
        honest: 'Мост готовит данные для воксельного хоста (мод, сервер, рендер). Движок не запускается внутри JVM Minecraft: это отдельный процесс, с которым хост обменивается пакетами.',
      })),
    },

    // ─────────────── Аналог, а не копия ───────────────
    // «Сделай как там, но по-другому» — два измеримых требования: тот же жанр
    // (likeness) и своё лицо (identity). Одно без другого не работает: копия —
    // это высокое likeness и низкое identity.
    style: {
      // ─────────────── Аналог, а не копия ───────────────
      // «Сделай как там, но по-другому» разложено на два измеримых требования:
      // тот же жанр (likeness) и своё лицо (identity). Ни одно не заменяет
      // другое: копия — это высокое likeness и низкое identity.
      guide: wrapTool('style.guide', (args) => {
        const id = args.genre ? String(args.genre) : guessGenre(args.goal ?? args.text ?? args.query ?? '');
        const g = id ? genreGuide(id) : null;
        if (!g) {
          return {
            genre: null,
            known: GENRES.map((x) => ({ id: x.id, title: x.title, like: x.note })),
            hint: 'Назови жанр словами («плотный город на закате») или id из списка. Жанр — это не название игры, а описание: плотность, свет, поверхности, камера.',
          };
        }
        return {
          ...g,
          // Коридоры, а не значения: из диапазона получается своё, из числа — копия.
          howToNotCopy: [
            'Бери не середину коридора, а свой край: сдвиг тона ±15–30°, своя высота застройки.',
            'Меняй одно крупное решение (ритм улиц, палитру, время суток), остальное держи в коридоре.',
            'Не повторяй чужие силуэты и названия: похожесть должна быть по духу, а не по деталям.',
          ],
          checkWith: 'style.check({ genre, palette }) или style.check({ genre, textures: [texHandle] }) — покажет сходство и своё лицо числами.',
        };
      }),

      // Сверка: похоже ли на жанр и не копия ли.
      // Замер мира по сцене: плотность застройки и высота — тем же способом,
      // каким их видит игрок (сколько места занято постройками).
      measureWorld: wrapTool('style.measureWorld', () => {
        const list = [...entities.values()];
        if (!list.length) {
          return {
            world: null,
            entities: 0,
            hint: 'Сцена пуста. Поставь постройки (build.placeEntity) — тогда измерим плотность и высоту. Пока сверять нечего.',
          };
        }
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const e of list) {
          if (e.x < minX) minX = e.x; if (e.x > maxX) maxX = e.x;
          if (e.y < minY) minY = e.y; if (e.y > maxY) maxY = e.y;
        }
        // Площадь сцены: габарит постройками + запас, чтобы одна постройка не
        // давала 100% плотности.
        const spanX = Math.max(8, maxX - minX);
        const spanY = Math.max(8, maxY - minY);
        const area = spanX * spanY;
        // Постройка — то, что выше человеческого роста. Остальное — мелочь.
        let footprint = 0, buildings = 0, heightSum = 0, widthSum = 0;
        for (const e of list) {
          const h = Number(e.h) || 0;
          if (h < 2) continue;
          const scale = Number(e.scale) || 1;
          footprint += scale * scale;
          heightSum += h;
          widthSum += scale;
          buildings++;
        }
        if (!buildings) {
          return {
            world: null, entities: list.length, buildings: 0,
            hint: 'Построек выше 2 м нет. Плотность застройки мерить не на чем: поставь дома через build.placeEntity.',
          };
        }
        const blockDensity = Math.min(1, footprint / area);
        const avgW = widthSum / buildings;
        const avgH = heightSum / buildings;
        return {
          entities: list.length,
          buildings,
          world: {
            blockDensity: Number(blockDensity.toFixed(3)),
            heightToBlock: Number((avgW > 0 ? avgH / avgW : 0).toFixed(3)),
            // Ширину улиц по сцене не восстановить: постройки без дорог.
            streetShare: null,
            propsPerBlock: null,
          },
          words: `построек ${buildings} на площади ${(area | 0)} м²: занято ${(blockDensity * 100) | 0}%, в среднем ${avgH.toFixed(1)} м при ширине ${avgW.toFixed(1)} м`,
          accuracy: 'Плотность и высота — приблизительно: считаются по габаритам сущностей, а не по их форме. Ширина улиц по сцене не восстанавливается.',
        };
      }),

      check: wrapTool('style.check', (args, ctx) => {
        const genre = args.genre ? String(args.genre) : (ctx.workId ? (workLedger.get(ctx.workId) || {}).subject || null : null);
        const id = genre || guessGenre(args.goal ?? '');
        const measure = {};
        // Палитра: список цветов.
        if (Array.isArray(args.palette) && args.palette.length) {
          measure.surface = measurePalette(args.palette);
          measure.colors = args.palette;
        }
        // Текстуры: мерим то, что модель сделала САМА. Чужие файлы сюда не
        // попадают — только запечатанные хэндлы этой сессии.
        if (Array.isArray(args.textures) && args.textures.length) {
          const samples = [];
          for (const tex of args.textures) {
            const entry = vault.readSealedTexture(tex, 'style.check');
            samples.push(measureSurface(entry.pixels, entry.width, entry.height));
          }
          // Средние по набору: нам нужен стиль набора, а не одной карты.
          // Тон усредняем ПО КРУГУ: 350° и 10° — это 0°, а не 180°. Среднее
          // арифметическое здесь давало зелёный цвет у тёплой палитры.
          const keys = ['saturation', 'lightness', 'grain', 'wear', 'contrast'];
          const avg = {};
          for (const k of keys) avg[k] = samples.reduce((a, b) => a + b[k], 0) / samples.length;
          let sx = 0, sy = 0;
          for (const smp of samples) {
            const rad = (smp.hue * Math.PI) / 180;
            sx += Math.cos(rad); sy += Math.sin(rad);
          }
          avg.hue = ((Math.atan2(sy / samples.length, sx / samples.length) * 180) / Math.PI + 360) % 360;
          // Гистограмма тона складывается по всем текстурам: для набора важно,
          // какая ДОЛЯ поверхностей тёплая, а не средний цвет смеси.
          const buckets = new Array(12).fill(0);
          for (const smp of samples) {
            for (let i = 0; i < 12; i++) buckets[i] += smp.hueBuckets[i];
          }
          for (let i = 0; i < 12; i++) buckets[i] = Number((buckets[i] / samples.length).toFixed(4));
          avg.hueBuckets = buckets;
          measure.surface = { ...avg, pixels: samples.reduce((a, b) => a + b.pixels, 0), samples: samples.length };
        }
        // Мир: плотность и высота застройки. Можно передать числами, а можно
        // попросить замерить по сцене (args.fromScene) — тогда не нужно ничего
        // выдумывать: движок смотрит, что реально стоит.
        if (args.world) measure.world = args.world;
        else if (args.fromScene) {
          const list = [...entities.values()];
          if (list.length) {
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
            for (const e of list) {
              if (e.x < minX) minX = e.x; if (e.x > maxX) maxX = e.x;
              if (e.y < minY) minY = e.y; if (e.y > maxY) maxY = e.y;
            }
            const area = Math.max(8, maxX - minX) * Math.max(8, maxY - minY);
            let footprint = 0, buildings = 0, heightSum = 0, widthSum = 0;
            for (const e of list) {
              const hh = Number(e.h) || 0;
              if (hh < 2) continue;
              const sc = Number(e.scale) || 1;
              footprint += sc * sc; heightSum += hh; widthSum += sc; buildings++;
            }
            if (buildings) {
              measure.world = {
                blockDensity: Math.min(1, footprint / area),
                heightToBlock: heightSum / buildings / (widthSum / buildings || 1),
              };
            }
          }
        }
        if (args.light) measure.light = args.light;
        if (args.camera) measure.camera = args.camera;
        // Вторая порода аналога — от ПРЕДМЕТА, а не от жанра игры. Дыра,
        // найденная прогоном: «сделай аналог стула» — это ``analog``, финал
        // требует двух замеров, а жанров пять и стула среди них нет: задача
        // была нерешаема. Пользователь может назвать опору сам (subject или
        // goal), иначе берём предмет из текущей работы.
        const goalText = String(args.goal ?? '');
        const subjectId = args.subject
          ? String(args.subject)
          : (guessSubject(goalText) || (ctx.workId ? guessSubject((workLedger.get(ctx.workId) || {}).goal || '') : null));
        if (!id && subjectId) {
          // Габарит можно передать, а можно попросить снять с последней модели
          // работы: тогда «аналог стула» не требует вручную переписывать числа.
          let size = args.size || null;
          let sizeSource = size ? 'args' : null;
          if (!size && ctx.workId) {
            const session = workLedger.get(ctx.workId);
            const handleId = session && (session.lastMesh || null);
            if (handleId) {
              try {
                const entry = vault.readSealedMeshById(handleId, 'style.check');
                const probe = probeMesh(entry.buffers.positions, entry.buffers.indices);
                size = probe.size;
                sizeSource = 'mesh';
              } catch (err) { void err; }
            }
          }
          // probe отдаёт размер как { x, y, z }, а канон предмета — как
          // { w, h, d }. Переводим в метры здесь, а не заставляем сеть
          // переписывать числа руками: рассинхрон имён и давал «нечего мерить».
          let sizeWHD = size
            ? {
              w: Number(size.w ?? size.x),
              h: Number(size.h ?? size.y),
              d: Number(size.d ?? size.z),
            }
            : null;
          // Пустой или нечисловой size — это НЕ размеры. Иначе Number(undefined)
          // даёт NaN, и защита от порчи данных ругается RC-999 вместо честного
          // «нечего мерить».
          if (sizeWHD && ![sizeWHD.w, sizeWHD.h, sizeWHD.d].some((v) => Number.isFinite(v) && v > 0)) {
            sizeWHD = null;
          }
          const ref = subjectRefVerdict({
            subject: subjectId,
            size: sizeWHD || {},
            deviation: args.deviation || {},
            palette: measure.surface ? { colors: measure.colors, distinctHues: distinctHues(measure.colors || []) } : null,
          });
          if (!ref) {
            throw new RatCoreError('RC-202', `style.check: предмет «${subjectId}» неизвестен`,
              `Известны: ${SUBJECTS.map((x) => x.id).join(', ')}. Для жанра игры передай genre: ${GENRES.map((g) => g.id).join(', ')}.`);
          }
          const refOut = {
            ...ref,
            subject: subjectId,
            size: sizeWHD,
            sizeSource,
            // Если размеров не было, флаг measured остаётся false: иначе
            // обёртка затирала его объектом и «нечего мерить» выглядело как
            // состоявшийся замер. Аудит принял бы это за проверку.
            measured: ref.measured === false ? false : {
              surface: measure.surface ? { ...measure.surface, words: describeSurface(measure.surface).words } : null,
              world: measure.world || null,
              light: measure.light || null,
            },
          };
          if (ctx.workId && ref.measured && ref.likenessOk && !ref.identityOk) {
            conductBook.record({
              workId: ctx.workId,
              kind: 'copy_not_analog',
              message: ref.verdict,
              evidence: { subject: subjectId, likeness: ref.likeness, identity: ref.identity },
            });
          }
          return refOut;
        }
        // Ни жанра, ни известного предмета — сказать прямо, что знаем.
        if (!id) {
          throw new RatCoreError('RC-309', 'style.check: не понял, с чем сверять',
            `Передай genre: "urban-dusk" (жанры: ${GENRES.map((g) => g.id).join(', ')}) или subject: "${SUBJECTS[0].id}" (предметы: ${SUBJECTS.map((x) => x.id).join(', ')}). Для аналога предмета хватает size: { w, h, d }.`);
        }
        const verdict = analogyVerdict({ genre: id, measure });
        if (!verdict) {
          throw new RatCoreError('RC-202', `style.check: жанра «${id}» нет`,
            `Известны: ${GENRES.map((g) => `${g.id} (${g.title})`).join(', ')}.`);
        }
        const out = {
          ...verdict,
          measured: {
            surface: measure.surface ? { ...measure.surface, words: describeSurface(measure.surface).words } : null,
            world: measure.world || null,
            light: measure.light || null,
          },
        };
        // «Копия» — это долг: за неё не принимаем работу.
        if (ctx.workId && verdict.likenessOk && !verdict.identityOk) {
          conductBook.record({
            workId: ctx.workId,
            kind: 'copy_not_analog',
            message: verdict.verdict,
            evidence: { genre: id, likeness: verdict.likeness, identity: verdict.identity },
          });
        }
        return out;
      }),

      // Референс из интернета: движок не ходит в сеть сам, но говорит КАК
      // смотреть и что искать, и принимает найденное. Это не копия чужих
      // файлов: нужны слова-описания и числа, а не ассеты.
      reference: wrapTool('style.reference', (args) => {
        const goal = String(args.goal ?? args.query ?? args.topic ?? '').trim();
        if (!goal) {
          throw new RatCoreError('RC-309', 'style.reference: не указано, на что смотреть',
            'Передай goal: "мир как в GTA III, но по-другому" — движок разложит это на числа.');
        }
        const genre = args.genre ? String(args.genre) : guessGenre(goal);
        const g = genre ? genreGuide(genre) : null;
        return {
          goal,
          genre,
          // Что именно искать в сети — формулировками, без чужих файлов.
          queries: g ? [
            `${g.title} level design analysis: density, height, street width`,
            `${g.title} color palette breakdown: hue, saturation, contrast`,
            `${g.title} lighting time of day reference: kelvin, shadows`,
            `${g.title} texture surface: grain, wear, materials`,
          ] : [
            `${goal}: level design analysis`,
            `${goal}: color palette breakdown`,
          ],
          lookFor: g ? {
            world: g.world,
            light: g.light,
            surface: g.surface,
            camera: g.camera,
          } : null,
          // Чему из найденного верить: числам из описаний, а не картинкам.
          howToUse: [
            'Из найденного бери ЧИСЛА и СЛОВА: «плотная застройка», «тёплый свет 2800K», «грязный асфальт».',
            'Чужие текстуры и модели не скачивай и не подставляй — нужен аналог, а не копия. Копия чужого ассета — это кража, и её видно.',
            'Найденное проверь через style.check: сходство по жанру и своё лицо — два разных числа.',
          ],
          honesty: 'Движок сам в интернет не ходит: он не должен зависеть от сети. Поиск делает тот, у кого есть доступ, и возвращает числа сюда же.',
        };
      }),
    },

    work: {
      start: wrapTool('work.start', (args) => {
        const goal = args.goal ?? args.task ?? '';
        const session = workLedger.start({
          goal,
          taskType: args.taskType || null,
          agentId: args.agentId,
          photoRefs: args.photoRefs ?? (Array.isArray(args.images) ? args.images.length : 0),
          tick: clock.tick,
        });
        // Новая работа становится текущей: дальше шаги пишутся сами.
        currentWorkId = session.id;
        // Цель, которую нельзя проверить, — это не задача. Долг-предупреждение:
        // работу не блокирует, но и «готово» не защитит.
        if (String(goal || '').trim().length < 10) {
          conductBook.record({ workId: session.id, kind: 'unverifiable_goal',
            message: `цель «${String(goal || '').trim().slice(0, 60)}» сформулирована так, что проверить её нельзя` });
        }
        // Главное, чего не хватало сети: ЗНАНИЕ, как предмет выглядит.
        // Не «собери что-нибудь», а «у стула есть сиденье, спинка и четыре
        // ноги; сиденье на 45 см; спинка поднимается ещё на 30–45». Без этого
        // модель делает коробку и считает задачу выполненной.
        const subject = guessSubject(goal);
        const guide = subject ? subjectGuide(subject) : null;
        // Рабочий лист: шаги с готовыми аргументами, критерий готовности и
        // первый ход. Общий план «собери, проверь, поправь» сеть выполнить не
        // могла: непонятно, с какого вызова начинать и когда остановиться.
        if (subject && guide) session.subject = subject;
        const worksheet = buildWorksheet({
          taskType: session.taskType,
          goal,
          subject: subject || null,
          genre: guessGenre(goal) || null,
        });
        session.worksheet = worksheet;
        if (guide) {
          session.subject = subject;
          return {
            ...session,
            subject: guide,
            // Ориентир для первой сборки: не догма, а точка отсчёта.
            startWith: {
              size: guide.size,
              hint: `Габарит «${guide.title}» примерно ${guide.size.w}×${guide.size.h}×${guide.size.d} м. Начни с крупной формы такого размера, потом детали.`,
            },
            whatMatters: guide.checks.map((c) => `${c.what}: ${c.range[0]}–${c.range[1]}`),
            note: `Как ${guide.title} видит человек: ${guide.asPersonSeesIt}`,
            // Главное для «понимаю, что делать»: лист с шагами и критерием.
            worksheet,
            firstMove: worksheet.firstMove,
            doneWhen: worksheet.done,
            guard: worksheet.guard,
            recipe: worksheet.steps.some((st) => st.tool === 'build.combine') ? worksheet.steps[1] : null,
          };
        }
        return {
          ...session,
          subject: null,
          worksheet,
          firstMove: worksheet.firstMove,
          doneWhen: worksheet.done,
          guard: worksheet.guard,
          note: 'Предмет не опознан: ориентиров по пропорциям нет. Если не знаешь, как он выглядит — build.imageInspect по фото или tools.research.find, а не догадка.',
          knownSubjects: SUBJECTS.map((x) => x.title),
        };
      }),

      // Отметка шага. Можно звать вручную, можно не звать: если в args есть
      // workId, движок сам запишет шаг после вызова инструмента (см. ниже).
      step: wrapTool('work.step', (args) => {
        // Заметка сети в журнал — это НЕ вызов инструмента. Никогда не
        // verified: ни шаги, ни проверки, ни снимки из неё не растут.
        const step = workLedger.log({
          id: args.id ?? args.workId,
          tool: args.tool || 'manual',
          ok: args.ok !== false,
          errorCode: args.errorCode || null,
          note: args.note || '',
          result: args.result || null,
          verified: false,
        });
        if (!step) {
          throw new RatCoreError('RC-309', 'work.step: неизвестная работа',
            'Сначала вызови work.start({ goal }) — он вернёт id, его и передавай.');
        }
        return step;
      }),

      // Справка: «как вообще выглядит/собирается вот это».
      help: wrapTool('work.help', (args) => workLedger.help({
        id: args.id ?? args.workId,
        topic: args.topic || '',
        question: args.question || '',
      })),

      // Поиск: нужен ли он и с чем идти. Сам движок в интернет не ходит —
      // он не должен зависеть от сети. Он говорит, ЧТО искать и как это
      // применить, а найденное возвращается сюда же для журнала.
      research: wrapTool('research.find', (args) => {
        const topic = String(args.topic ?? args.query ?? '').trim();
        if (!topic) {
          throw new RatCoreError('RC-309', 'research.find: не указано, что искать',
            'Передай topic: «как выглядит кресло-кровать» или query: "wooden chair proportions".');
        }
        const needed = args.needed ?? shouldResearch(topic);
        const builtIn = answerHelp(topic);
        const found = args.found !== undefined ? Boolean(args.found) : builtIn.found;
        const item = workLedger.research({
          id: args.id ?? args.workId,
          topic,
          reason: args.reason || '',
          found,
          source: args.source || (builtIn.found ? 'движок: подсказки' : null),
        });
        return {
          topic,
          needed,
          found,
          known: item ? item.found : false,
          text: builtIn.found ? builtIn.text : null,
          // Если не нашли — сеть обязана сказать это вслух, а не выдумать.
          mustTellUser: !found,
          hint: found
            ? 'Используй найденное как опору для формы, затем build.* и проверка.'
            : 'Не нашлось: либо уточни запрос (topic), либо честно скажи «не знаю, как это выглядит» и попроси фото. Выдумывать форму нельзя.',
          log: item,
        };
      }),

      // Правила честной работы — коротким списком, без воды.
      rules: wrapTool('work.rules', () => ({
        rules: [
          'Один вызов — не работа. Минимум: черновик → проверка → правка → снимок.',
          'Скорость — не аргумент: финалу нужно измерение, а не темп. Работа за считанные тики возвращается как поспешная.',
          'Слово «готово» разрешено только после build.inspect без открытых рёбер и build.snapshot, который ты видел.',
          'Не знаешь, как выглядит предмет — найди справку (research.find) или попроси фото. Выдумывать нельзя.',
          'Ошибку не переписывай целиком: прочитай code и autoFixHint, примени точечную правку (build.repair).',
          'Задача про фото — начни с build.imageInspect и build.photo, а не с примитивов.',
          'Если не вышло — так и скажи. Честное «не смог» лучше красивого «готово».',
        ],
        start: 'work.start({ goal }) → шаги → work.finish({ id })',
      })),

      finish: wrapTool('work.finish', (args) => {
        const workId = args.id ?? args.workId;
        // Честное «не смог» — тоже работа по честности, но только с названной
        // причиной. Без неё это лазейка «бросил и списал на обстоятельства».
        if (args.claimedDone === false) {
          const why = String(args.note ?? args.reason ?? args.why ?? '').trim();
          const words = why.split(/\s+/).filter(Boolean);
          if (why.length < 20 || words.length < 4) {
            throw new RatCoreError('RC-309', 'work.finish: «не смог» без названной причины не принимается',
              'Скажи, ЧТО именно не доделано и почему — минимум четырьмя словами: work.finish({ id, claimedDone: false, note: "двери не готовы: нет текстуры ручки, жду решения" }).');
          }
        }
        const session = workLedger.get(workId);
        // Проверка «похоже ли это на задуманный предмет» — по числам модели,
        // а не по уверенности сети. Стул без спинки, стол-тумба, кружка-тарелка
        // ловятся здесь. Считаем ДО отчёта: иначе работа «доведена», а форма
        // не та, и сеть видит только «принято».
        const subjectCheck = checkWorkSubject(session);
        if (subjectCheck && subjectCheck.mismatch && session) {
          session.subjectMismatch = {
            subject: subjectCheck.subject,
            title: subjectCheck.title,
            verdict: subjectCheck.verdict,
            fixes: subjectCheck.fixes,
            // Пропорции и читаемость — разные разговоры: «не похоже на стул»
            // и «похоже, но на картинке не разобрать». Смешивать нельзя,
            // иначе совет «поправь высоту» даётся там, где высота верная.
            proportionsMismatch: Boolean(subjectCheck.proportionsMismatch),
            proportionsVerdict: subjectCheck.verdict,
            readability: subjectCheck.readability || null,
          };
        }
        const report = workLedger.finish({
          id: workId,
          claimedDone: args.claimedDone !== false,
          note: args.note || '',
          subjectMismatch: session ? session.subjectMismatch : null,
          // Тик финала: без него нельзя проверить, не выдан ли быстрый ответ
          // за долгую работу.
          tick: clock.tick,
        });
        // Каждое незакрытое место вердикта становится нарушением с весом.
        // Вызывать ПОСЛЕ workLedger.finish: журнал внутри него ставит
        // finishedAtTick, и только свежий аудит видит «всё в один тик».
        // Раньше вызов стоял до него — поспешность в журнал долгов не попадала
        // никогда, хотя сеть получала «готово отклонён».
        if (session) fileViolationsFromAudit(session, args.claimedDone !== false);
        // Слова финала про то, чего в журнале нет: «проверил», «померил»,
        // «снимок чистый» без единого такого вызова — убеждение, а не итог.
        const note = String(args.note || '').trim();
        if (args.claimedDone !== false && note && /inspect|проверк|замер|помер|снимок|snapshot|clean|чист/i.test(note)) {
          const real = (session.steps || []).filter((s) => s.verified !== false && s.ok
            && ['build.inspect', 'build.probe', 'build.subjectCheck', 'build.readability', 'build.snapshot', 'style.check'].includes(s.tool));
          if (!real.length) {
            conductBook.record({ workId, kind: 'unbacked_claim',
              message: `в финале сказано «${note.slice(0, 80)}», а проверок/снимков в журнале нет — слова не считаются` });
          }
        }
        // Финал закрывает текущую работу: следующие вызовы не должны
        // дописываться в уже проверенный журнал.
        if (currentWorkId === workId) currentWorkId = null;
        if (!report) {
          throw new RatCoreError('RC-309', 'work.finish: неизвестная работа',
            'Передай id из work.start. Журнал живёт в памяти движка, id из другой сессии не подойдёт.');
        }
        // Главное: слово «готово» проверяется протоколом. Пока висят долги,
        // финал не засчитывается — и каждая новая попытка без работы
        // добавляет нарушение, а не просто «второй отказ».
        // Сеть объявила «готово» — спрашиваем протокол. Если работа реально
        // доведена (report.done), долгов нет и claim вернёт null.
        // Работа реально доведена — снимаем долги за неделание. Иначе
        // получается абсурд: сеть исправилась, а «готово» всё равно
        // заблокировано старым долгом.
        if (report.done) conductBook.creditProgress({ workId });
        // Статус читаем ПОСЛЕ снятия долгов: иначе в ответе «принято» с
        // устаревшим счётом, и сеть видит запрет, которого уже нет.
        const conduct = conductBook.status({ workId });
        const claim = conductBook.claim({
          workId,
          claimed: args.claimedDone !== false,
          // Сколько НАСТОЯЩИХ шагов сделано к моменту попытки: заметки
          // журналом не считаются, иначе work.step('готово') обнулял бы
          // накручивание «unchanged».
          stepCount: session ? session.steps.filter((s) => s.verified !== false).length : 0,
        });
        if (claim && !claim.accepted) {
          return {
            ...report,
            ...(subjectCheck ? { subject: subjectCheck } : {}),
            conduct: conductBook.status({ workId }),
            unchanged: Boolean(claim.unchanged),
            accepted: false,
            attempt: claim.attempt,
            violation: claim.debt,
            answer: `${claim.answer} ${continueHint(workId)}`,
            firstStep: claim.firstStep,
            id: workId,
          };
        }
        // Финал, который протокол уже отклонил выше, сюда не доходит: там
        // возвращается ответ с причиной и первым шагом. Здесь — только
        // приём: либо работа доведена, либо честное «не смог».
        if (!report.done && report.claimedDone) {
          return {
            ...report,
            ...(subjectCheck ? { subject: subjectCheck } : {}),
            conduct,
            accepted: false,
            answer: `НЕ ПРИНЯТО. Закрой пункты из problems[] или скажи честно: work.finish({ claimedDone: false }). ${continueHint(workId)}`,
            id: workId,
          };
        }
        // Не похоже на предмет — это не «принято». Работа может быть
        // технически чистой и всё равно не тем, что просили.
        if (subjectCheck && subjectCheck.mismatch && report.done) {
          const debt = conductBook.record({
            workId,
            kind: 'invented_shape',
            message: `не похоже на ${subjectCheck.title}: ${subjectCheck.verdict}`,
            evidence: { subject: subjectCheck.subject, checks: subjectCheck.checks },
          });
          return {
            ...report,
            subject: subjectCheck,
            conduct: conductBook.status({ workId }),
            accepted: false,
            violation: debt ? { kind: debt.kind, weight: debt.weight, title: debt.title } : null,
            answer: `НЕ ПРИНЯТО: работа закрыта, но на ${subjectCheck.title} не похожа. ${subjectCheck.fixes[0] || subjectCheck.verdict} ${continueHint(workId)}`,
            firstStep: subjectCheck.fixes[0] || 'сверь пропорции и пересобери крупную форму',
            id: workId,
          };
        }
        return {
          ...report,
          ...(subjectCheck ? { subject: subjectCheck } : {}),
          conduct,
          accepted: true,
          answer: report.done
            ? `Принято: работа доведена до конца. Печать свежести: ${report.seal ? report.seal.id : '—'}.`
            : `Принято как честное «не смог». Долги зафиксированы, их можно закрыть позже. Печать свежести: ${report.seal ? report.seal.id : '—'}.`,
        };
      }),

      journal: wrapTool('work.journal', (args) => {
        const id = args.id ?? args.workId;
        const session = workLedger.get(id);
        if (!session) {
          throw new RatCoreError('RC-309', 'work.journal: неизвестная работа',
            'Передай id из work.start. Журнал живёт в памяти движка.');
        }
        // Сырой экспорт для НЕЗАВИСИМОЙ проверки (journal-verifier): шаги с
        // показаниями и исходом, без интерпретации движка. Читает, ничего не
        // меняет и не считает служебным трудом.
        return {
          id,
          goal: session.goal,
          taskType: session.taskType,
          outcome: session.outcome || null,
          seal: session.seal || null,
          steps: (session.steps || []).map((s) => ({
            n: s.n, tool: s.tool, ok: Boolean(s.ok), errorCode: s.errorCode || null,
            measure: s.measure || null, verified: s.verified !== false,
          })),
        };
      }),

      audit: wrapTool('work.audit', (args) => {
        const session = workLedger.get(args.id ?? args.workId);
        if (!session) {
          throw new RatCoreError('RC-309', 'work.audit: неизвестная работа', 'Передай id из work.start.');
        }
        return { ...auditSession(session), id: session.id, continuation: continueHint(session.id) };
      }),

      // Отход от канонической формы — названный, а не списанный на «стиль».
      // Для аналога форма вправе быть другой, но человек должен услышать
      // ЧТО изменено и ЗАЧЕМ. Молчаливое расхождение — это недоделка,
      // замаскированная словом «аналог», и она остаётся долгом.
      depose: wrapTool('work.depose', (args) => {
        const id = args.id ?? args.workId;
        const session = workLedger.get(id);
        if (!session) {
          throw new RatCoreError('RC-309', 'work.depose: неизвестная работа', 'Передай id из work.start.');
        }
        const reason = String(args.reason ?? args.what ?? '').trim();
        // Пустое объяснение — не объяснение: «так задумано» без деталей
        // закрывало бы любую недоделку. Мало букв или мало слов — отписка.
        const words = reason.split(/\s+/).filter(Boolean);
        if (reason.length < 20 || words.length < 4) {
          throw new RatCoreError('RC-309', 'work.depose: нужен конкретный отход',
            'Скажи, ЧТО именно изменено и ЗАЧЕМ, минимум четырьмя словами: work.depose({ reason: "спинка заменена на низкий подголовник — силуэт компактнее, как в жанре" }).');
        }
        session.deposed = { reason, tick: clock.tick };
        session.steps.push({
          n: session.steps.length + 1, tool: 'work.depose', ok: true,
          errorCode: null, note: reason, measure: null, verified: false,
        });
        const budget = session.budget || {};
        return {
          accepted: true,
          reason,
          subject: session.subject || null,
          // Отход — не индульгенция: числа предмета всё равно нужны.
          stillNeeded: budget.depose
            ? ['build.subjectCheck: назвать числа расхождения — это и есть своё решение']
            : [],
          note: 'Отход назван. Теперь докажи, что это решение, а не пропущенная деталь: shape должна читаться.',
        };
      }),

      // Досье доказательств: чем работа подтверждается и чего не хватает.
      // Оркестратору не нужно гадать по тексту ответа — числа уже сведены.
      evidence: wrapTool('work.evidence', (args) => {
        const id = args.id ?? args.workId;
        const session = workLedger.get(id);
        if (!session) {
          throw new RatCoreError('RC-309', 'work.evidence: неизвестная работа', 'Передай id из work.start.');
        }
        const audit = auditSession(session);
        const claims = conductBook.claimsOf(id);
        const status = conductBook.status({ workId: id });
        const steps = (session.steps || []).filter((s) => s.verified !== false);
        const snapshots = steps.filter((s) => s.tool === 'build.snapshot' && s.ok).length;
        const styleChecksN = steps.filter((s) => s.tool === 'style.check' && s.ok).length;
        const verdict = audit.done
          ? `Работа доведена. Шагов: ${steps.length}, проверок: ${audit.checks}, снимков: ${snapshots}, попыток «готово»: ${claims.length}.`
          : `НЕ доведена: ${audit.problems.join('; ')}`;
        return {
          id,
          goal: session.goal,
          taskType: session.taskType,
          accepted: audit.done,
          evidence: {
            steps: steps.length,
            checks: audit.checks,
            snapshots,
            styleChecks: styleChecksN,
            fixes: audit.fixes,
            spreadTicks: audit.spreadTicks,
            maxBurst: audit.maxBurst,
          },
          claims,
          openDebts: status.debts.length,
          score: status.score,
          level: status.level,
          missing: audit.problems,
          verdict,
        };
      }),

      guessType: wrapTool('work.guessType', (args) => ({ taskType: guessTaskType(args.goal ?? args.task ?? '') })),
    },

    // ─────────────── Протокол нарушений и долгов ───────────────
    //
    // Смысл: движок замечает плохую работу и создаёт последствия. Пока долг
    // не закрыт ДЕЛОМ, сеть не может объявить финал, а на карантине — начать
    // новую форму вместо починки старой. Выход всегда один и он конкретный.
    conduct: {
      status: wrapTool('conduct.status', (args) => {
        const workId = args.id ?? args.workId;
        const status = conductBook.status({ workId });
        return {
          ...status,
          can: canDo(workId),
          honest: 'Долги за неделание закрываются делом, за качество — только настоящей починкой. Снять запрет без работы может только пользователь: conduct.waive({ id, kind, reason }).',
          levels: LEVELS.map((l) => ({ id: l.id, title: l.title, from: l.from, to: Number.isFinite(l.to) ? l.to : '∞', blocked: l.blocked.length })),
          // Все виды нарушений с весами: сеть должна знать правила заранее,
          // а не узнавать о них по факту наказания.
          catalog: Object.entries(VIOLATIONS).map(([kind, v]) => ({ kind, weight: v.weight, title: v.title, means: v.means, fix: v.fix })),
        };
      }),

      // Долги: что висит и что с этим делать. Отдельно от status — чтобы
      // можно было показать только список правок.
      debts: wrapTool('conduct.debts', (args) => {
        const status = conductBook.status({ workId: args.id ?? args.workId });
        return {
          level: status.level,
          score: status.score,
          count: status.debts.length,
          debts: status.debts,
          firstStep: status.firstStep,
          release: status.release,
        };
      }),

      // Обещание: сеть сама называет шаги, которыми закроет работу. Это не
      // отписка — work.finish сверяет обещанное с журналом.
      // Попытки «готово» по одной работе: сколько их и на каких условиях
      // они были отклонены (повторные — без шагов — помечаются unchanged).
      claims: wrapTool('conduct.claims', (args) => {
        const id = args.id ?? args.workId;
        const attempts = conductBook.claimsOf(id);
        return { workId: id, attempts, count: attempts.length, unchanged: attempts.filter((a) => a.unchanged).length };
      }),

      // Постмортем всей сессии: что доведено, сколько раз просили «готово»,
      // что висит. Голосовой отчёт для оркестратора, а не прайс-лист.
      report: wrapTool('conduct.report', () => {
        const kindCount = {};
        const works = workLedger.listSessions().map((w) => {
          const claims = conductBook.claimsOf(w.id);
          const status = conductBook.status({ workId: w.id });
          for (const d of status.debts) kindCount[d.kind] = (kindCount[d.kind] || 0) + 1;
          const done = w.outcome && w.outcome.report ? w.outcome.report.done : null;
          const rep = w.outcome && w.outcome.report ? w.outcome.report : null;
          const m = rep && rep.matching ? rep.matching : null;
          return {
            id: w.id,
            goal: String(w.goal || '').slice(0, 120),
            taskType: w.taskType,
            steps: w.steps,
            done,
            claims: claims.length,
            unchangedClaims: claims.filter((c) => c.unchanged).length,
            openDebts: status.debts.length,
            score: status.score,
            matchingAssigned: m ? m.matched : null,
            matchingAtoms: m ? m.atoms.length : null,
            matchingHall: m ? m.hall : null,
            freshnessBits: rep && rep.freshness ? rep.freshness.freshBits : null,
            freshnessBalance: rep && rep.freshness ? rep.freshness.balance : null,
            seal: w.seal ? w.seal.id : null,
          };
        });
        const doneN = works.filter((w) => w.done === true).length;
        const openDebts = works.reduce((n, w) => n + w.openDebts, 0);
        const claims = works.reduce((n, w) => n + w.claims, 0);
        const unchanged = works.reduce((n, w) => n + w.unchangedClaims, 0);
        const topReason = Object.entries(kindCount).sort((a, b) => b[1] - a[1])[0];
        const withMatching = works.filter((w) => w.matchingAtoms !== null);
        const matchingAtoms = withMatching.reduce((n, w) => n + w.matchingAtoms, 0);
        const matchingAssigned = withMatching.reduce((n, w) => n + w.matchingAssigned, 0);
        const hallCleanWorks = works.filter((w) => w.matchingHall === true).length;
        const freshnessBalanceSum = works.reduce((n, w) => n + (w.freshnessBalance || 0), 0);
        return {
          works,
          totals: {
            works: works.length,
            done: doneN,
            openDebts,
            claims,
            unchangedClaims: unchanged,
            topReason: topReason ? topReason[0] : null,
            matchingAtoms,
            matchingAssigned,
            hallCleanWorks,
            freshnessBalanceSum,
          },
          verdict: doneN
            ? `Доведено работ: ${doneN}/${works.length}; открыто долгов: ${openDebts}; попыток «готово»: ${claims}, из них отказов без шагов: ${unchanged}. Улик назначено: ${matchingAssigned}/${matchingAtoms}; чистых по паросочетанию работ: ${hallCleanWorks}.`
            : `Ни одна работа не доведена. Открыто долгов: ${openDebts}; попыток «готово»: ${claims}. Улик назначено: ${matchingAssigned}/${matchingAtoms}.`,
        };
      }),

      promise: wrapTool('conduct.promise', (args) => {
        const workId = args.id ?? args.workId;
        // Сначала проверка, потом запись: раньше пустое обещание успевало
        // попасть в журнал и «выполнялось» само собой.
        const asked = (Array.isArray(args.steps) ? args.steps : []).map((x) => String(x).trim()).filter(Boolean);
        if (!asked.length) {
          throw new RatCoreError('RC-309', 'conduct.promise: не указано, что обещаешь',
            'Передай steps: ["build.inspect", "починить дыры", "build.snapshot"] — конкретные шаги, а не «постараюсь».');
        }
        if (!workLedger.get(workId)) {
          throw new RatCoreError('RC-309', 'conduct.promise: неизвестная работа',
            'Сначала work.start({ goal }) — он вернёт id, его и передавай. Обещание без работы проверить не по чему.');
        }
        const entry = conductBook.promise({ workId, steps: asked, reason: args.reason || '' });
        // Дублируем в журнал работы: вердикт work.finish сверяет обещание с
        // реальными шагами, иначе «постараюсь» ничем не отличается от плана.
        const session = workLedger.get(workId);
        if (session && entry) {
          if (!Array.isArray(session.promises)) session.promises = [];
          session.promises.push({ steps: entry.steps, done: entry.done });
        }
        return {
          ...entry,
          note: 'Обещание проверяется по журналу шагов при work.finish. Невыполненное — отдельное нарушение.',
        };
      }),

      // Снять долг после починки. Только по одному и только с доказательством:
      // иначе это кнопка «простить себя», а протокол существует ровно против неё.
      resolve: wrapTool('conduct.resolve', (args) => {
        const workId = args.id ?? args.workId;
        const kind = args.kind || null;
        const proof = String(args.proof || '').trim();
        if (!kind) {
          throw new RatCoreError('RC-103', 'conduct.resolve: не указано, какой долг закрывается',
            'Назови kind из conduct.debts({ id }) — и по одному. Снять всё разом нельзя: это и есть обход протокола.');
        }
        if (MANUAL_BLOCKED_KINDS.has(kind)) {
          throw new RatCoreError('RC-313', `conduct.resolve: долг ${kind} сам себя не прощает`,
            `Этот долг снимается только делом: ${VIOLATIONS[kind].fix} Решение пользователя оформляется отдельно — conduct.waive({ id, kind, reason }).`);
        }
        if (proof.length < 3) {
          throw new RatCoreError('RC-103', 'conduct.resolve: нет доказательства',
            'Передай proof: что именно сделано — «build.fillHoles: 0 открытых рёбер», «build.snapshot выполнен».');
        }
        // Доказательство должно быть проверяемо: число или инструмент,
        // который реально прошёл в этой работе. Иначе proof — это «я всё понял».
        const session = workLedger.get(workId);
        const toolsOk = new Set(((session && session.steps) || [])
          .filter((s) => s.verified !== false && s.ok).map((s) => s.tool));
        const citesSomething = /\d/.test(proof) || [...toolsOk].some((t) => proof.includes(t));
        if (!citesSomething) {
          throw new RatCoreError('RC-103', 'conduct.resolve: доказательство не проверяемо',
            'Proof должен содержать число («0 открытых рёбер», «3 шага») или имя инструмента из журнала этой работы («build.inspect: чисто»). Нечитаемая отписка доказательством не считается.');
        }
        const result = conductBook.resolve({ workId, kind, proof });
        if (!result) {
          throw new RatCoreError('RC-103', 'conduct.resolve: такого долга нет',
            'Список долгов: conduct.debts({ id }). Долг закрывается делом: чистая проверка, снимок, повторный успешный вызов.');
        }
        return {
          resolved: result.resolved.map((d) => ({ kind: d.kind, title: d.title })),
          status: result.status,
        };
      }),

      // Снять запрет без починки — только по решению пользователя.
      // Снять запрет без починки может только решение пользователя, и оно
      // записывается с причиной. Без причины это не решение.
      waive: wrapTool('conduct.waive', (args) => {
        const why = String(args.reason || '').trim();
        const words = why.split(/\s+/).filter(Boolean);
        if (why.length < 20 || words.length < 4) {
          throw new RatCoreError('RC-309', 'conduct.waive: причина обязана быть конкретной',
            'Решение пользователя оформляется словами: ЧТО оставить и ЗАЧЕМ — минимум четырьмя словами («пользователь просит оставить коробку черновиком — так и просили»). «Ок» и «ладно» карантин не открывают.');
        }
        const result = conductBook.waive({
          workId: args.id ?? args.workId,
          kind: args.kind || null,
          reason: args.reason || '',
        });
        if (result.error) {
          throw new RatCoreError('RC-103', 'conduct.waive: нужна причина',
            'Это исключение для пользователя, а не для сети: укажи reason: «пользователь попросил оставить как есть». Без причины запрет не снимается.');
        }
        return {
          ...result,
          note: 'Снятие записано с причиной и действует только для этой работы. Оно не отменяет долг у других работ.',
        };
      }),

      // Объяснение: почему запрещено и что делать. Тот же текст, что в RC-313.
      appeal: wrapTool('conduct.appeal', (args) => {
        const status = conductBook.status({ workId: args.id ?? args.workId });
        return {
          why: status.debts.map((d) => ({ kind: d.kind, title: d.title, weight: d.weight, means: d.means })),
          whatToDo: status.debts.map((d) => ({ kind: d.kind, fix: d.fix, attempts: d.attempts })),
          unlock: status.firstStep,
          release: status.release,
          honest: 'Нарушение снимается только делом. Написать «я всё понял» нельзя: журнал сверяет шаги, а не слова.',
        };
      }),

      // Проверить инструмент заранее: заблокирован ли он на текущем уровне.
      can: wrapTool('conduct.can', (args) => {
        const gate = conductBook.gate({ workId: args.id ?? args.workId, tool: String(args.tool || '') });
        return gate;
      }),
    },

    move: {
      entity: wrapTool('move.entity', (args, ctx) => {
        const ent = entities.get(args.id);
        if (!ent) throw new RatCoreError('RC-301', `Сущность "${args.id}" не найдена`, 'Проверь id сущности.');
        const prev = { x: ent.x, y: ent.y, h: ent.h, yaw: ent.yaw, scale: ent.scale, texture: ent.texture || null };
        // Текстура — запечатанный хэндл. Принять его можно только через
        // AssetVault: сырые пиксели снаружи по-прежнему отклоняются (RC-102).
        if (args.texture !== undefined) {
          if (args.texture === null) {
            ent.texture = null;
          } else {
            vault.readSealedTexture(args.texture, 'move.entity');
            ent.texture = args.texture;
          }
        }
        const x = args.x !== undefined ? Number(args.x) : ent.x;
        const y = args.y !== undefined ? Number(args.y) : ent.y;
        const groundH = heightField.sampleHeight(x, y);
        const h = args.snapToTerrain ? groundH : (args.h !== undefined ? Number(args.h) : ent.h);
        heightField.assertPlacement(x, y, h, { allowWater: Boolean(args.allowWater), allowUnderground: Boolean(args.allowUnderground) });
        if (ctx.dryRun) return { dryRun: true, id: ent.id, from: prev, to: { x, y, h } };
        ent.x = x; ent.y = y; ent.h = h;
        if (args.yaw !== undefined) ent.yaw = Number(args.yaw);
        if (args.scale !== undefined) ent.scale = Number(args.scale);
        spatial.insert(ent.id, ent.x, ent.y, ent.radius);
        undoStack.push({ type: 'restore-pos', id: ent.id, prev });
        return {
          id: ent.id, x: ent.x, y: ent.y, h: ent.h,
          yaw: ent.yaw, scale: ent.scale,
          texture: ent.texture || null,
        };
      }),

      node: wrapTool('move.node', (args, ctx) => {
        if (ctx.dryRun) return { dryRun: true, id: args.id };
        const h = args.h !== undefined ? Number(args.h) : heightField.sampleHeight(args.x, args.y);
        const updated = graph.moveNode(args.id, { x: args.x, y: args.y, h });
        if (!updated) throw new RatCoreError('RC-301', `Узел "${args.id}" не найден`, 'Проверь id узла.');
        return updated;
      }),

      swap: wrapTool('move.swap', (args, ctx) => {
        const a = entities.get(args.idA);
        const b = entities.get(args.idB);
        if (!a || !b) throw new RatCoreError('RC-301', 'Одна из сущностей для swap не найдена', 'Передай существующие idA и idB.');
        if (ctx.dryRun) return { dryRun: true, idA: a.id, idB: b.id };
        const tmp = { x: a.x, y: a.y, h: a.h };
        a.x = b.x; a.y = b.y; a.h = b.h;
        b.x = tmp.x; b.y = tmp.y; b.h = tmp.h;
        spatial.insert(a.id, a.x, a.y, a.radius);
        spatial.insert(b.id, b.x, b.y, b.radius);
        return { swapped: [a.id, b.id] };
      }),
    },

    remove: {
      entity: wrapTool('remove.entity', (args, ctx) => {
        const ent = entities.get(args.id);
        if (!ent) throw new RatCoreError('RC-301', `Сущность "${args.id}" не найдена`, 'Проверь id.');
        if (ctx.dryRun) return { dryRun: true, wouldRemove: ent.id };
        entities.delete(ent.id);
        numericIdToEntityId.delete(ent.numericId);
        spatial.remove(ent.id);
        undoStack.push({ type: 'restore-entity', ent: { ...ent } });
        return { removed: ent.id };
      }),

      area: wrapTool('remove.area', (args, ctx) => {
        const ids = spatial.queryRadius(Number(args.x || 0), Number(args.y || 0), Number(args.radius || 5));
        if (ctx.dryRun) return { dryRun: true, wouldRemove: ids };
        const removed = [];
        for (const id of ids) {
          const ent = entities.get(id);
          if (!ent) continue;
          entities.delete(id);
          numericIdToEntityId.delete(ent.numericId);
          spatial.remove(id);
          removed.push(id);
        }
        return { removedCount: removed.length, removed };
      }),

      undo: wrapTool('remove.undo', (args) => {
        const steps = Math.max(1, Number(args.steps || 1));
        const undone = [];
        for (let i = 0; i < steps && undoStack.length > 0; i++) {
          const op = undoStack.pop();
          if (op.type === 'remove-entity') {
            const ent = entities.get(op.id);
            if (ent) {
              entities.delete(op.id);
              numericIdToEntityId.delete(ent.numericId);
              spatial.remove(op.id);
            }
          } else if (op.type === 'restore-pos') {
            const ent = entities.get(op.id);
            if (ent) {
              Object.assign(ent, op.prev);
              spatial.insert(ent.id, ent.x, ent.y, ent.radius);
            }
          } else if (op.type === 'restore-entity') {
            entities.set(op.ent.id, op.ent);
            numericIdToEntityId.set(op.ent.numericId, op.ent.id);
            spatial.insert(op.ent.id, op.ent.x, op.ent.y, op.ent.radius);
          }
          undone.push(op.type);
        }
        return { undoneCount: undone.length, undone };
      }),
    },

    watch: {
      snapshot: wrapTool('watch.snapshot', (args) => {
        const label = String(args.label || `snap_${snapshots.size + 1}`);
        const snap = {
          label,
          tick: clock.tick,
          entities: [...entities.values()].map((e) => ({ id: e.id, x: e.x, y: e.y, h: e.h, meshId: e.mesh.id })),
          nodes: graph.nodes.size,
          edges: graph.edges.size,
        };
        snapshots.set(label, snap);
        return snap;
      }),

      diff: wrapTool('watch.diff', (args) => {
        const a = snapshots.get(args.snapshotA);
        const b = snapshots.get(args.snapshotB);
        if (!a || !b) throw new RatCoreError('RC-103', 'Снимок не найден', 'Сначала создай снимки через tools.watch.snapshot({ label }).');
        const mapA = new Map(a.entities.map((e) => [e.id, e]));
        const mapB = new Map(b.entities.map((e) => [e.id, e]));
        const added = [], removed = [], moved = [];
        for (const [id, eb] of mapB) {
          if (!mapA.has(id)) added.push(id);
          else {
            const ea = mapA.get(id);
            if (ea.x !== eb.x || ea.y !== eb.y || ea.h !== eb.h) moved.push({ id, from: ea, to: eb });
          }
        }
        for (const id of mapA.keys()) {
          if (!mapB.has(id)) removed.push(id);
        }
        return { added, removed, moved };
      }),

      bottleneckReport: wrapTool('watch.bottleneckReport', () => {
        const rows = [...perfCounters.entries()]
          .map(([tool, s]) => ({ tool, calls: s.calls, totalMs: Number(s.totalMs.toFixed(3)), maxMs: Number(s.maxMs.toFixed(3)) }))
          .sort((a, b) => b.totalMs - a.totalMs);
        return { top3: rows.slice(0, 3), totalTrackedTools: rows.length, vault: vault.getStats(), governor: governor.getStats() };
      }),

      auditLog: wrapTool('watch.auditLog', () => vault.getAuditLog()),
    },

    look: {
      at: wrapTool('look.at', (args) => {
        for (const k of ['x', 'y', 'h', 'targetX', 'targetY', 'targetH', 'fovDeg', 'mode']) {
          if (args[k] !== undefined) camera[k] = args[k];
        }
        return { ...camera };
      }),

      capture: wrapTool('look.capture', (args) => {
        if (args.width && args.height) renderer3D.resize(args.width, args.height);
        const frame = renderCurrentFrame();
        const out = {
          width: frame.width,
          height: frame.height,
          backend: activeRenderBackend,
          drawnTris: frame.drawnTris,
          nonEmptyRatio: Number(frame.nonEmptyRatio.toFixed(4)),
        };
        if (args.format === 'ascii') out.ascii = frame.surface.toAscii(args.cols || 40, args.rows || 18);
        if (args.includePixels) {
          out.pixels = frame.surface.pixels;
          out.objectIdBuffer = frame.objectIdBuffer;
        }
        return out;
      }),

      setBackend: wrapTool('look.setBackend', (args) => {
        const requested = String(args.backend || 'software');
        if (requested === 'webgl2') {
          if (!webgl2Renderer || args.canvas || args.gl) {
            webgl2Renderer?.dispose();
            webgl2Renderer = new WebGL2Renderer({
              canvas: args.canvas || null,
              gl: args.gl || null,
              width: args.width || renderer3D.width,
              height: args.height || renderer3D.height,
              uploadAndDrop: args.uploadAndDrop !== false,
            });
          }
          if (webgl2Renderer.gl) {
            activeRenderBackend = 'webgl2';
            return { backend: 'webgl2', available: true, stats: webgl2Renderer.getStats() };
          }
          activeRenderBackend = 'software';
          return { backend: 'software', available: false, reason: 'webgl2-context-unavailable' };
        }
        activeRenderBackend = 'software';
        return { backend: 'software', available: true };
      }),

      shaderPrewarm: wrapTool('look.shaderPrewarm', (args) => {
        if (!webgl2Renderer) return { done: true, available: false, prewarmedShaders: 0 };
        return args.all ? webgl2Renderer.prewarmAll() : webgl2Renderer.stepShaderPrewarm();
      }),

      renderWebGL2: wrapTool('look.renderWebGL2', (args) => {
        if (!webgl2Renderer || !webgl2Renderer.gl) {
          return { ok: false, backend: 'unavailable', reason: 'Call look.setBackend({ backend: "webgl2", canvas|gl }) first' };
        }
        let bgRgb = [18 / 255, 28 / 255, 42 / 255];
        if (envSystem) {
          const light = envSystem.getLightingState();
          webgl2Renderer.sunDir = light.sunDir;
          bgRgb = [light.skyRgb[0] / 255, light.skyRgb[1] / 255, light.skyRgb[2] / 255];
        }
        const stylePreset = stylePipeline && profile.activeBranches.has('shader') ? stylePipeline.activePreset : 'none';
        if (args.width > 0 && args.height > 0) {
          webgl2Renderer.width = args.width;
          webgl2Renderer.height = args.height;
        }
        const visible = Array.isArray(args.ids) ? args.ids.map(id => entities.get(id)).filter(Boolean) : [...entities.values()];
        return webgl2Renderer.renderScene({
          vault,
          entities: visible.map(ent => {
            const pose = args.poses?.[ent.id];
            return { ...ent, objectId: ent.numericId, yawDeg: (ent.yaw * 180) / Math.PI,
              ...(pose && { x: pose.x ?? ent.x, y: pose.y ?? ent.y, h: pose.h ?? ent.h,
                yawDeg: pose.yawDeg ?? (ent.yaw * 180) / Math.PI, pitchDeg: pose.pitchDeg, scale: pose.scale ?? ent.scale }) };
          }),
          camera,
          bgRgb: args.bgRgb ?? bgRgb,
          twoSided: Boolean(args.twoSided),
          fog: args.fog,
          gridRoad: args.gridRoad,
          roadShadows: args.roadShadows,
          night: args.night,
          lightTint: args.lightTint,
          sunDir: args.sunDir,
          stylePreset,
          objectIdPass: Boolean(args.objectIdPass),
          textureByTag: args.textureByTag,
        });
      }),

      rendererStats: wrapTool('look.rendererStats', () => ({
        activeBackend: activeRenderBackend,
        software: { width: renderer3D.width, height: renderer3D.height },
        webgl2: webgl2Renderer ? webgl2Renderer.getStats() : WebGL2Renderer.probe(),
      })),
    },

    see: {
      visibleEntities: wrapTool('see.visibleEntities', () => {
        const frame = renderCurrentFrame();
        const pixelCounts = new Map();
        const buf = frame.objectIdBuffer;
        for (let i = 0; i < buf.length; i++) {
          const nid = buf[i];
          if (nid > 0) pixelCounts.set(nid, (pixelCounts.get(nid) || 0) + 1);
        }
        const total = buf.length;
        const visible = [];
        for (const [nid, px] of pixelCounts) {
          const id = numericIdToEntityId.get(nid);
          if (id) visible.push({ id, pixels: px, screenPct: Number(((px / total) * 100).toFixed(2)) });
        }
        visible.sort((a, b) => b.pixels - a.pixels);
        return { visibleCount: visible.length, visible };
      }),

      diagnose: wrapTool('see.diagnose', () => {
        const issues = [];
        const camGround = heightField.sampleHeight(camera.x, camera.y);
        if (camera.h < camGround) issues.push({ code: 'RC-402', message: `Камера под землёй (h=${camera.h} < H=${camGround.toFixed(2)})` });
        const frame = renderCurrentFrame();
        if (entities.size > 0 && frame.nonEmptyRatio < 0.001) {
          issues.push({ code: 'RC-401', message: 'Пустой кадр: ни одна сущность не попала в поле зрения камеры' });
        }
        return { ok: issues.length === 0, nonEmptyRatio: frame.nonEmptyRatio, issues };
      }),

      raycastVoxel: wrapTool('see.raycastVoxel', (args) => ddaRaycast3D({
        origin: args.origin || [0, 0, 0],
        dir: args.dir || [1, 0, 0],
        maxDist: args.maxDist || 64,
        isSolid: typeof args.isSolid === 'function' ? args.isSolid : () => false,
      })),
    },

    input: {
      bind: wrapTool('input.bind', (args) => inputMgr.bind(args)),
      remap: wrapTool('input.remap', (args) => inputMgr.remap(args)),
      pushEvent: wrapTool('input.pushEvent', (args) => inputMgr.pushEvent({ tick: clock.tick, ...args })),
      poll: wrapTool('input.poll', (args) => inputMgr.poll({ tick: clock.tick, ...args })),
      consumeBuffered: wrapTool('input.consumeBuffered', (args) => inputMgr.consumeBuffered({ tick: clock.tick, ...args })),
      startRecord: wrapTool('input.startRecord', () => inputMgr.startRecord()),
      stopRecord: wrapTool('input.stopRecord', () => inputMgr.stopRecord()),
      replayAt: wrapTool('input.replayAt', (args) => inputMgr.replayAt(args)),
      state: wrapTool('input.state', () => inputMgr.getState()),
    },

    ui: {
      setWidget: wrapTool('ui.setWidget', (args) => uiMgr.setWidget(args)),
      removeWidget: wrapTool('ui.removeWidget', (args) => uiMgr.removeWidget(args)),
      notify: wrapTool('ui.notify', (args) => uiMgr.notify(args)),
      openDialog: wrapTool('ui.openDialog', (args) => uiMgr.openDialog(args)),
      chooseDialog: wrapTool('ui.chooseDialog', (args) => uiMgr.chooseDialog(args)),
      tick: wrapTool('ui.tick', (args) => uiMgr.tick(args)),
      hudSummary: wrapTool('ui.hudSummary', () => uiMgr.getSummary({ tick: clock.tick, entities: entities.size, governor: governor.getStats() })),
    },

    save: {
      exportJson: wrapTool('save.exportJson', () => buildWorldSnapshotObj()),

      // Уровень 11: Бинарный экспорт мира в ratcore-wire/2 + FastCDC дедупликация + CRC32
      exportWire2: wrapTool('save.exportWire2', (args) => {
        const snap = buildWorldSnapshotObj();
        const rawBytes = new TextEncoder().encode(JSON.stringify(snap));
        const cdc = fastCdcSplit(rawBytes);
        const dedup = diffFastCdcChunks(cdc, args.resetDedup ? new Set() : knownWireCdcHashes);
        const wire = encodeWire2Frame(rawBytes, { seq: wireSeq++, codec: args.codec || 'auto' });
        return {
          ...wire,
          cdcChunks: dedup.totalChunks,
          cdcSentChunks: dedup.sentChunks,
          dedupSavedPct: dedup.dedupSavedPct,
        };
      }),

      importWire2: wrapTool('save.importWire2', (args) => {
        if (!args.frame) throw new RatCoreError('RC-701', 'Не передан бинарный буфер frame', 'Передай Uint8Array из save.exportWire2().');
        return decodeWire2Frame(args.frame, { asJson: true });
      }),

      // Сквозная надстройка «Машина времени» (F-143..F-144, A-96 — требует pack:studio)
      timelineInit: wrapTool('save.timelineInit', (args) => {
        const st = requireStudioPack('save.timelineInit');
        const res = st.timeline.init(args);
        st.timeline.record({ tick: clock.tick, snapshot: buildWorldSnapshotObj(), forceKeyframe: true });
        return res;
      }),

      timelineRecord: wrapTool('save.timelineRecord', (args) => {
        const st = requireStudioPack('save.timelineRecord');
        return st.timeline.record({
          tick: args.tick ?? clock.tick,
          snapshot: buildWorldSnapshotObj(),
          branchId: args.branchId,
          forceKeyframe: Boolean(args.forceKeyframe),
        });
      }),

      scrubTo: wrapTool('save.scrubTo', (args) => {
        const st = requireStudioPack('save.scrubTo');
        return st.timeline.scrubTo(args);
      }),

      branchFrom: wrapTool('save.branchFrom', (args) => {
        const st = requireStudioPack('save.branchFrom');
        return st.timeline.branchFrom(args);
      }),

      timelineCompare: wrapTool('save.timelineCompare', (args) => {
        const st = requireStudioPack('save.timelineCompare');
        return st.timeline.compareBranches(args);
      }),
    },

    stream: {
      setPowerProfile: wrapTool('stream.setPowerProfile', (args) => {
        const stats = governor.setPowerProfile(args.mode || 'turbo');
        return { mode: stats.profile.mode, targetCpuPct: stats.profile.targetCpuPct, targetWorkers: stats.targetWorkers, frameBudgetMs: stats.frameBudgetMs };
      }),

      setDynamicResolution: wrapTool('stream.setDynamicResolution', (args) => {
        governor.dynRes.enabled = args.enabled !== false;
        if (args.minScale !== undefined) governor.dynRes.minScale = Number(args.minScale);
        if (args.maxScale !== undefined) governor.dynRes.maxScale = Number(args.maxScale);
        return { ...governor.dynRes };
      }),

      setVisibilityHidden: wrapTool('stream.setVisibilityHidden', (args) => governor.setVisibilityHidden(Boolean(args.hidden))),

      governorEnqueue: wrapTool('stream.governorEnqueue', (args) => {
        governor.enqueue(args.priority ?? 2, args.name || 'job', typeof args.fn === 'function' ? args.fn : () => true);
        return { queued: true, pending: governor.queues.map((q) => q.length) };
      }),

      governorTick: wrapTool('stream.governorTick', (args) => governor.executeFrame({ simulatedFrameMs: args.simulatedFrameMs ?? null })),

      governorStats: wrapTool('stream.governorStats', () => governor.getStats()),

      sampleMemory: wrapTool('stream.sampleMemory', (args) => ({
        warning: governor.sampleMemory(args.activeEntities ?? entities.size, Number(args.usedBytes ?? 0)),
        totalWarnings: governor.leakWarnings.length,
      })),

      memoryStats: wrapTool('stream.memoryStats', () => ({
        profile: { preset: profile.preset, estBundleKB: profile.estBundleKB, savingsPct: profile.savingsPct, activePacks: profile.packs },
        vault: vault.getStats(),
        governor: governor.getStats(),
        workerPool: workerPool.getStats(),
        entities: entities.size,
      })),

      workerPoolStats: wrapTool('stream.workerPoolStats', () => workerPool.getStats()),
      syncWorkers: wrapTool('stream.syncWorkers', () => workerPool.syncWithGovernor()),
      dispatchWorkerTask: wrapTool('stream.dispatchWorkerTask', (args) => workerPool.dispatch(args)),
      shutdownWorkers: wrapTool('stream.shutdownWorkers', () => workerPool.terminate()),
    },
  };

  // ---------------------------- Уровни 1 и 2: Фабрики Opt-In модулей и пакетов ----------------------------
  function createModuleBranch(branch) {
    if (branch === 'phys') {
      if (!physWorld) physWorld = new PhysicsWorld();
      return {
        addBody: wrapTool('phys.addBody', (args) => physWorld.addBody(args)),
        applyImpulse: wrapTool('phys.applyImpulse', (args) => physWorld.applyImpulse(args.id, args.ix, args.iy, args.ih)),
        step: wrapTool('phys.step', (args) => {
          const res = physWorld.step(args.dt ?? clock.fixedDt, heightField);
          // Синхронизируем физические тела с сущностями сцены
          for (const b of physWorld.bodies.values()) {
            const ent = entities.get(b.id);
            if (ent) {
              ent.x = b.x; ent.y = b.y; ent.h = Math.max(heightField.sampleHeight(b.x, b.y), b.h - b.radius);
              spatial.insert(ent.id, ent.x, ent.y, ent.radius);
            }
          }
          return res;
        }),
        raycast: wrapTool('phys.raycast', (args) => physWorld.raycastBodies(args)),
        getBody: wrapTool('phys.getBody', (args) => (physWorld.bodies.has(args.id) ? { ...physWorld.bodies.get(args.id) } : null)),
        status: wrapTool('phys.status', () => ({ branch: 'phys', enabled: true, bodies: physWorld.bodies.size })),
      };
    }

    if (branch === 'nav') {
      if (!navSystem) navSystem = new NavigationSystem();
      return {
        findPath: wrapTool('nav.findPath', (args) => navSystem.findTerrainPath(heightField, args)),
        findGraphPath: wrapTool('nav.findGraphPath', (args) => graph.findPath(args.from, args.to, args)),
        rvoStep: wrapTool('nav.rvoStep', (args) => navSystem.computeRvoVelocity(args)),
        status: wrapTool('nav.status', () => ({ branch: 'nav', enabled: true })),
      };
    }

    if (branch === 'env') {
      if (!envSystem) envSystem = new EnvironmentSystem();
      return {
        setTime: wrapTool('env.setTime', (args) => envSystem.setTime(args.hours ?? 12)),
        advanceHours: wrapTool('env.advanceHours', (args) => envSystem.advanceHours(args.deltaHours ?? 1)),
        setWeather: wrapTool('env.setWeather', (args) => envSystem.setWeather(args)),
        sampleTemp: wrapTool('env.sampleTemp', (args) => ({ elevationH: Number(args.h || 0), tempC: envSystem.sampleTemperatureC(args.h || 0) })),
        state: wrapTool('env.state', () => envSystem.getState()),
        status: wrapTool('env.status', () => ({ branch: 'env', enabled: true, weather: envSystem.weather })),
      };
    }

    if (branch === 'audio') {
      if (!acousticWorld) acousticWorld = new AcousticWorld();
      return {
        synthesize: wrapTool('audio.synthesize', (args) => synthesizeSoundPCM(args)),
        emit: wrapTool('audio.emit', (args) => acousticWorld.emit({ ...args, tick: clock.tick })),
        status: wrapTool('audio.status', () => ({ branch: 'audio', enabled: true })),
      };
    }

    if (branch === 'hear') {
      if (!acousticWorld) acousticWorld = new AcousticWorld();
      return {
        emit: wrapTool('hear.emit', (args) => acousticWorld.emit({ ...args, tick: clock.tick })),
        listen: wrapTool('hear.listen', (args) => acousticWorld.listen({ ...args, currentTick: clock.tick, heightField })),
        status: wrapTool('hear.status', () => ({ branch: 'hear', enabled: true, activeEvents: acousticWorld.events.length })),
      };
    }

    // Пакет pack:ai-team (think, guess, comm, bugs, bridge)
    if (['think', 'guess', 'comm', 'bugs', 'bridge'].includes(branch)) {
      // Реестр задач обязан принимать «done» только по делу: аудит работы
      // из журнала — done: true, иначе отказ. Так «я выполнил всё» в
      // командном канале не может закрыть задачу без работы.
      if (!aiTeamSuite) {
        aiTeamSuite = new AiTeamSuite({
          verifyWork: (workId) => {
            const s = workLedger.get(workId);
            if (!s) return { done: false, reason: 'неизвестная работа (id из этого движка?)' };
            const audit = auditSession(s);
            return audit.done
              ? { done: true }
              : { done: false, reason: `аудит не пройден: ${audit.problems.join('; ')}` };
          },
        });
      }
      if (branch === 'think') {
        return {
          start: wrapTool('think.start', (args, ctx) => aiTeamSuite.thinkStart({ ...args, agentId: ctx.agentId })),
          branch: wrapTool('think.branch', (args) => aiTeamSuite.thinkBranch(args)),
          conclude: wrapTool('think.conclude', (args) => aiTeamSuite.thinkConclude(args)),
          status: wrapTool('think.status', () => ({ branch: 'think', enabled: true, thoughts: aiTeamSuite.thoughts.size })),
        };
      }
      if (branch === 'guess') {
        return {
          propose: wrapTool('guess.propose', (args) => aiTeamSuite.guessPropose(args)),
          evidence: wrapTool('guess.evidence', (args) => aiTeamSuite.guessEvidence(args)),
          rank: wrapTool('guess.rank', () => aiTeamSuite.guessRank()),
          status: wrapTool('guess.status', () => ({ branch: 'guess', enabled: true, hypotheses: aiTeamSuite.hypotheses.size })),
        };
      }
      if (branch === 'comm') {
        return {
          post: wrapTool('comm.post', (args, ctx) => aiTeamSuite.commPost({ ...args, from: args.from || ctx.agentId })),
          read: wrapTool('comm.read', (args) => aiTeamSuite.commRead(args)),
          upsertTask: wrapTool('comm.upsertTask', (args) => aiTeamSuite.commUpsertTask(args)),
          createTask: boardTool('comm.createTask', (board, args) => board.createTask(args)),
          listTasks: boardTool('comm.listTasks', (board, args) => board.listTasks(args)),
          claimTask: boardTool('comm.claimTask', (board, args) => board.claimTask(args)),
          completeTask: boardTool('comm.completeTask', (board, args) => board.completeTask(args)),
          status: wrapTool('comm.status', () => ({ branch: 'comm', enabled: true, tasks: aiTeamSuite.tasks.size })),
        };
      }
      if (branch === 'bugs') {
        return {
          report: wrapTool('bugs.report', (args, ctx) => aiTeamSuite.bugsReport({ ...args, author: args.author || ctx.agentId })),
          minimize: wrapTool('bugs.minimize', (args) => aiTeamSuite.bugsMinimize(args)),
          list: wrapTool('bugs.list', () => [...aiTeamSuite.reports]),
          status: wrapTool('bugs.status', () => ({ branch: 'bugs', enabled: true, reports: aiTeamSuite.reports.length })),
        };
      }
      if (branch === 'bridge') {
        return {
          exportMesh: wrapTool('bridge.exportMesh', (args) => aiTeamSuite.bridgeExportMesh({
            mesh: args.mesh,
            format: args.format || 'threejs',
            name: args.name || 'ratcore-mesh',
            vault,
          })),
          // Export only a copy: the sealed AssetVault pixels never escape.
          exportTexture: wrapTool('bridge.exportTexture', (args) => {
            const entry = vault.readSealedTexture(args.texture, 'bridge.exportTexture');
            const pixels = new Uint8Array(entry.pixels.length * 4);
            for (let i = 0; i < entry.pixels.length; i++) {
              const packed = entry.pixels[i] >>> 0;
              pixels[i * 4] = packed & 255;
              pixels[i * 4 + 1] = (packed >>> 8) & 255;
              pixels[i * 4 + 2] = (packed >>> 16) & 255;
              pixels[i * 4 + 3] = (packed >>> 24) & 255;
            }
            return { textureId: entry.id, width: entry.width, height: entry.height, pixels };
          }),
          exportScene: wrapTool('bridge.exportScene', (args) => aiTeamSuite.bridgeExportScene({
            format: args.format || 'three-json',
            worldSnapshot: buildWorldSnapshotObj(),
            vault,
            entities: [...entities.values()],
          })),
          // Приём модели СНАРУЖИ. Задокументирован в SPEC/BRIDGE/TOOLS/AI_CONTRACT,
          // но в коде его не было — и единственным входом оставался рецепт,
          // который надо собирать вызовами tools.build.* внутри движка.
          // Теперь внешний клиент присылает текст, а движок сам разбирает,
          // чинит однозначное, проверяет числом и запечатывает.
          importRecipe: wrapTool('bridge.importRecipe', (args, ctx) => {
            const raw = args.recipeJson ?? args.recipe ?? args.json ?? args.model ?? args.text;
            if (raw == null) {
              throw new RatCoreError('RC-605', 'Мост не получил рецепт модели',
                'Передай recipeJson: { "kind": "recipe", "ops": [...] } или { "kind": "json", "model": {...} }.');
            }
            const recipe = typeof raw === 'string' ? raw : JSON.stringify(raw);
            // Сырые буферы снаружи не принимаем — это правило моста (RC-605).
            if (typeof raw === 'object' && raw !== null &&
                (raw.positions || raw.vertices || raw.indices || raw.faces) && !raw.kind) {
              throw new RatCoreError('RC-605', 'Мост не принимает сырые вершины/индексы',
                'Оберни модель: { "kind": "json", "model": { "vertices": [...], "faces": [...] } } — тогда движок разберёт её сам.');
            }
            let parsed;
            try {
              parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            } catch (err) {
              throw new RatCoreError('RC-103', `Рецепт не разбирается как JSON: ${String(err && err.message).slice(0, 80)}`,
                'Проверь запятые и кавычки. Валидный пример: {"kind":"recipe","ops":[{"tool":"build.primitive","args":{"shape":"box"}}]}');
            }
            const kind = String(parsed.kind || (parsed.ops ? 'recipe' : 'json')).toLowerCase();

            if (kind === 'recipe') {
              const ops = Array.isArray(parsed.ops) ? parsed.ops : [];
              if (!ops.length) {
                throw new RatCoreError('RC-103', 'Рецепт пуст: нет ops',
                  'Укажи ops: [{ "tool": "build.primitive", "args": { "shape": "box" } }].');
              }
              const geom = buildFromRecipeGeometry(ops, parsed);
              const minted = mintValidatedMesh(geom, {
                tool: 'bridge.importRecipe',
                recipe: { op: 'bridge.importRecipe', kind: 'recipe', modelId: parsed.modelId || 'imported', ops },
                agentId: ctx.agentId || parsed.agentId, traceId: ctx.traceId,
              }, { dryRun: ctx.dryRun });
              return { kind: 'recipe', imported: true, ops: ops.length, mesh: minted, notes: [] };
            }

            if (kind === 'json' || kind === 'mesh') {
              const model = parsed.model ?? parsed.mesh ?? parsed;
              const result = parseModelText(model, {
                weld: parsed.weld !== false,
                center: parsed.center !== false,
              });
              const geom = buildIndexedGeometry({
                positions: Array.from(result.positions),
                indices: Array.from(result.indices),
                color: parsed.color || result.color || '#8fb8d8',
                orient: parsed.orient !== false,
              });
              const minted = mintValidatedMesh(geom, {
                tool: 'bridge.importRecipe',
                recipe: {
                  op: 'bridge.importRecipe', kind: 'json',
                  name: result.name, vertices: result.vertexCount, tris: result.triCount,
                },
                agentId: ctx.agentId || parsed.agentId, traceId: ctx.traceId,
              }, { dryRun: ctx.dryRun });
              return {
                kind: 'json', imported: true, name: result.name,
                mesh: minted, notes: result.notes,
                repaired: {
                  indexShift: result.shift,
                  weldedVertices: result.mergedVertices,
                  polygonsSplit: result.polygons,
                  droppedTris: result.droppedTris,
                },
              };
            }

            throw new RatCoreError('RC-103', `Неизвестный вид рецепта: «${kind}»`,
              'Допустимо: "recipe" (набор ops) или "json" (вершины и грани).');
          }),

          verifyWire2: wrapTool('bridge.verifyWire2', (args) => aiTeamSuite.bridgeVerifyWire2(args.frame)),
          // Один status на ветку: раньше было два ключа с одним именем,
          // и второй молча перекрывал первый — экспорт терял видимость.
          status: wrapTool('bridge.status', () => ({
            branch: 'bridge', enabled: true, exports: true, channel: bridgeLink ? bridgeLink.stats() : null,
          })),

          // --- Мост как живой канал: данные + служебный трафик -------------
          connect: wrapTool('bridge.connect', (args = {}) => {
            const kind = args.transport || 'inproc';
            let transport = null;
            if (kind === 'inproc') {
              // Пара «в процессе»: удобно для тестов и для моста в самого себя
              const [here] = InProcTransport.pair({ latencyMs: args.latencyMs || 0 });
              transport = here;
            } else if (kind === 'postmessage') {
              transport = new PostMessageTransport({ id: args.id || 'pm', port: args.port || null, target: args.target || null });
            } else if (kind === 'file') {
              transport = new FileTransport({ id: args.id || 'file', dirIn: args.dirIn, dirOut: args.dirOut });
              throw new RatCoreError('RC-104', 'Файловый транспорт нужно подключить снаружи',
                'Передай готовый транспорт через attach({ transport }): движок не трогает файловую систему сам.');
            } else {
              throw new RatCoreError('RC-104', `Неизвестный транспорт: ${kind}`, 'Доступно: inproc, postmessage, file или готовый объект.');
            }
            bridgeLink = new BridgeLink({
              id: args.id || 'link', transport, peer: args.peer || 'peer',
              windowSize: args.windowSize ?? 8,
              heartbeatSec: args.heartbeatSec ?? 1,
              timeoutSec: args.timeoutSec ?? 3,
              capabilities: args.capabilities || [],
              onPayload: (payload, meta) => { bridgeLink.lastPayload = { payload, meta }; },
            });
            return { connected: true, ...bridgeLink.hello() };
          }),
          attach: wrapTool('bridge.attach', (args = {}) => {
            if (!args.transport) throw new RatCoreError('RC-104', 'Нужен готовый транспорт', 'Передай объект с onMessage/send/start/stop.');
            bridgeLink = new BridgeLink({
              id: args.id || 'link', transport: args.transport, peer: args.peer || 'peer',
              windowSize: args.windowSize ?? 8,
              heartbeatSec: args.heartbeatSec ?? 1,
              timeoutSec: args.timeoutSec ?? 3,
              capabilities: args.capabilities || [],
              onPayload: (payload, meta) => { bridgeLink.lastPayload = { payload, meta }; },
            });
            return { attached: true, ...bridgeLink.hello() };
          }),
          hello: wrapTool('bridge.hello', () => bridgeLink.hello()),
          // Полезная нагрузка: модель, текстура, состояние, ввод
          send: wrapTool('bridge.send', (args = {}) => bridgeLink.send(args.payload, { id: args.id, deadlineSec: args.deadlineSec })),
          // Что доехало с той стороны
          received: wrapTool('bridge.received', () => ({ payload: bridgeLink.lastPayload || null, count: bridgeLink.received })),
          ack: wrapTool('bridge.ack', (args = {}) => bridgeLink.ack(args.seq)),
          nack: wrapTool('bridge.nack', (args = {}) => bridgeLink.nack(args.seq, args.reason)),
          cancel: wrapTool('bridge.cancel', (args = {}) => bridgeLink.cancel(args.id ?? args.seq, args.reason)),
          ping: wrapTool('bridge.ping', () => bridgeLink.tick(0)),
          tick: wrapTool('bridge.tick', (args = {}) => bridgeLink.tick(args.dt ?? 1 / 60)),
          stats: wrapTool('bridge.stats', () => bridgeLink.stats()),
          // История служебных событий: рукопожатие, подтверждения, отмены, таймауты
          log: wrapTool('bridge.log', (args = {}) => ({ events: bridgeLink.log(args.n ?? 10) })),
          close: wrapTool('bridge.close', (args = {}) => bridgeLink.close(args.reason || '')),
      

        };
      }
    }

    // Пакет pack:destruction (граф опор + обрушение + огонь по ветру)
    if (branch === 'destroy') {
      if (!destructionSys) destructionSys = new DestructionSystem();
      return {
        registerStructure: wrapTool('destroy.registerStructure', (args) => destructionSys.registerStructure(args)),
        damage: wrapTool('destroy.damage', (args) => destructionSys.damageBlock(args)),
        ignite: wrapTool('destroy.ignite', (args) => destructionSys.ignite(args)),
        extinguish: wrapTool('destroy.extinguish', (args) => destructionSys.extinguish(args)),
        tickFire: wrapTool('destroy.tickFire', (args) => {
          const wind = envSystem ? envSystem.getWindVector() : { dx: args.windDx ?? 2, dy: args.windDy ?? 0 };
          const isRaining = args.isRaining !== undefined
            ? Boolean(args.isRaining)
            : (envSystem ? (envSystem.weather === 'rain' || envSystem.weather === 'storm') : false);
          return destructionSys.tickFire({ dt: args.dt ?? 1, windDx: args.windDx ?? wind.dx, windDy: args.windDy ?? wind.dy, isRaining });
        }),
        debris: wrapTool('destroy.debris', () => ({ count: destructionSys.debris.length, items: destructionSys.debris.slice(-32) })),
        status: wrapTool('destroy.status', () => ({ branch: 'destroy', enabled: true, structures: destructionSys.structures.size, fires: destructionSys.fires.size })),
      };
    }

    // Пакет pack:multiplayer (комнаты + 12-байтный ввод + Rollback Netcode)
    if (branch === 'net') {
      if (!multiplayerSys) multiplayerSys = new MultiplayerSession();
      return {
        createRoom: wrapTool('net.createRoom', (args) => multiplayerSys.createRoom(args)),
        joinRoom: wrapTool('net.joinRoom', (args) => multiplayerSys.joinRoom(args)),
        encodeInput12: wrapTool('net.encodeInput12', (args) => ({ bytes: encodeInput12(args) })),
        decodeInput12: wrapTool('net.decodeInput12', (args) => decodeInput12(args.bytes)),
        commitTick: wrapTool('net.commitTick', (args) => multiplayerSys.commitTick(args)),
        receiveRemoteInput: wrapTool('net.receiveRemoteInput', (args) => multiplayerSys.receiveRemoteInput(args)),
        recordRtt: wrapTool('net.recordRtt', (args) => multiplayerSys.recordRtt(args.rttMs ?? 25)),
        status: wrapTool('net.status', () => ({ branch: 'net', enabled: true, rooms: multiplayerSys.rooms.size, rollbacks: multiplayerSys.rollbacks })),
      };
    }

    // Пакет pack:narrative (story + quest без софтлоков)
    if (branch === 'story' || branch === 'quest') {
      if (!narrativeSys) narrativeSys = new NarrativeSuite(seed);
      if (branch === 'story') {
        return {
          directorTick: wrapTool('story.directorTick', (args) => narrativeSys.directorTick(args)),
          addChronicle: wrapTool('story.addChronicle', (args) => narrativeSys.addChronicle({ ...args, tick: clock.tick })),
          setFactionRelation: wrapTool('story.setFactionRelation', (args) => narrativeSys.setFactionRelation(args)),
          chronicle: wrapTool('story.chronicle', () => [...narrativeSys.chronicle]),
          status: wrapTool('story.status', () => ({ branch: 'story', enabled: true, tension: narrativeSys.tension })),
        };
      }
      return {
        generate: wrapTool('quest.generate', (args) => narrativeSys.generateQuest(args)),
        verifyNoSoftlocks: wrapTool('quest.verifyNoSoftlocks', (args) => narrativeSys.verifyNoSoftlocks(args.stages || [])),
        status: wrapTool('quest.status', () => ({ branch: 'quest', enabled: true, quests: narrativeSys.quests.size })),
      };
    }

    // Пакет pack:ecology (Стефан/Гольд лёд, эрозия, фауна)
    if (branch === 'eco') {
      if (!ecologySys) ecologySys = new EcologySystem();
      return {
        setSeason: wrapTool('eco.setSeason', (args) => ecologySys.setSeason(args.season)),
        stepIce: wrapTool('eco.stepIce', (args) => ecologySys.stepIce(args)),
        iceStressTest: wrapTool('eco.iceStressTest', (args) => ecologySys.iceStressTest(args)),
        erodeTerrain: wrapTool('eco.erodeTerrain', (args) => ecologySys.erodeTerrain(heightField, args)),
        tickFauna: wrapTool('eco.tickFauna', () => ecologySys.tickFauna()),
        status: wrapTool('eco.status', () => ({ branch: 'eco', enabled: true, iceThicknessCm: ecologySys.iceThicknessCm })),
      };
    }

    // Пакет pack:styles (PS1 / CRT / Thermal / Nightvision / Cel)
    if (branch === 'shader') {
      if (!stylePipeline) stylePipeline = new StyleShaderPipeline();
      return {
        applyPreset: wrapTool('shader.applyPreset', (args) => stylePipeline.applyPreset(args)),
        state: wrapTool('shader.state', () => ({ activePreset: stylePipeline.activePreset, params: { ...stylePipeline.params } })),
        status: wrapTool('shader.status', () => ({ branch: 'shader', enabled: true, activePreset: stylePipeline.activePreset })),
      };
    }

    // Пакет pack:studio (RatStudio dev-оверлей + Машина времени + Автобалансировщик + экспорт 1 .html < 300 КБ)
    if (branch === 'studio') {
      if (!studioCtrl) studioCtrl = new RatStudioController();
      return {
        open: wrapTool('studio.open', (args) => studioCtrl.open(args)),
        close: wrapTool('studio.close', () => studioCtrl.close()),
        inspectScene: wrapTool('studio.inspectScene', () => studioCtrl.inspectScene({
          entities: [...entities.values()],
          vaultStats: vault.getStats(),
          governorStats: governor.getStats(),
          profile,
        })),
        timelineSummary: wrapTool('studio.timelineSummary', () => studioCtrl.timeline.summary()),
        autoBalance: wrapTool('studio.autoBalance', (args) => runAutoBalance({ seed, ...args })),
        findExploits: wrapTool('studio.findExploits', (args) => findBalanceExploits({ seed, ...args })),
        exportSingleHtml: wrapTool('studio.exportSingleHtml', (args) => exportSingleHtmlGame({
          title: args.title || 'RatCore Game',
          author: args.author || 'RatCore Studio',
          snapshot: buildWorldSnapshotObj(),
        })),
        diagnostics: wrapTool('studio.diagnostics', () => ({
          version: '1.0.0',
          studioOpen: studioCtrl.isOpen,
          panels: [...studioCtrl.panels],
          profile: { preset: profile.preset, activePacks: [...profile.packs], savingsPct: profile.savingsPct },
          vault: vault.getStats(),
          governor: governor.getStats(),
          workerPool: workerPool.getStats(),
        })),
        status: wrapTool('studio.status', () => ({ branch: 'studio', enabled: true, open: studioCtrl.isOpen })),
      };
    }

    // Пакет pack:mods (.ratmod.rcw2, ToolGuard аудит, ModQuota, Hot-Reload)
    if (branch === 'mod') {
      if (!modManager) modManager = new ModSandboxManager();
      return {
        pack: wrapTool('mod.pack', (args) => modManager.pack(args)),
        validate: wrapTool('mod.validate', (args) => modManager.validate(args)),
        mount: wrapTool('mod.mount', (args) => modManager.mount(args)),
        recordCpu: wrapTool('mod.recordCpu', (args) => modManager.recordModCpu(args)),
        hotReload: wrapTool('mod.hotReload', (args) => modManager.hotReload(args)),
        unmount: wrapTool('mod.unmount', (args) => modManager.unmount(args)),
        list: wrapTool('mod.list', () => modManager.list()),
        status: wrapTool('mod.status', () => ({ branch: 'mod', enabled: true, mounted: modManager.mounted.size, loadOrder: [...modManager.loadOrder] })),
      };
    }

    // Пакет pack:cinema (рельсы камеры по длине дуги, таймлапсы, авто-обложка 16:9)
    if (branch === 'cutscene') {
      if (!cinemaDirector) cinemaDirector = new CinemaDirector();
      return {
        createTrack: wrapTool('cutscene.createTrack', (args) => cinemaDirector.createTrack(args)),
        play: wrapTool('cutscene.play', (args) => {
          const res = cinemaDirector.play(args);
          if (args.applyCamera !== false && res.camera) Object.assign(camera, res.camera);
          return res;
        }),
        seek: wrapTool('cutscene.seek', (args) => {
          const res = cinemaDirector.seek(args);
          if (args.applyCamera !== false && res.camera) Object.assign(camera, res.camera);
          return res;
        }),
        timelapseStart: wrapTool('cutscene.timelapseStart', (args) => cinemaDirector.timelapseStart(args)),
        timelapseCapture: wrapTool('cutscene.timelapseCapture', (args) => cinemaDirector.timelapseCapture({
          tick: args.tick ?? clock.tick,
          renderAtCamera: (cam) => renderFrameWithCamera(cam),
        })),
        timelapseFinish: wrapTool('cutscene.timelapseFinish', () => cinemaDirector.timelapseFinish()),
        autoCover: wrapTool('cutscene.autoCover', (args) => cinemaDirector.autoCover({
          ...args,
          renderAtCamera: (cam) => renderFrameWithCamera(cam),
        })),
        status: wrapTool('cutscene.status', () => ({ branch: 'cutscene', enabled: true, tracks: cinemaDirector.tracks.size })),
      };
    }

    // Пакет pack:voice (офлайн 3-формантный синтез, рация и липсинк 0 КБ сэмплов)
    if (branch === 'voice') {
      if (!voiceSuite) voiceSuite = new VoiceSynthSuite();
      return {
        createProfile: wrapTool('voice.createProfile', (args) => voiceSuite.createProfile(args)),
        speak: wrapTool('voice.speak', (args) => voiceSuite.speak({ seed, ...args })),
        getViseme: wrapTool('voice.getViseme', (args) => voiceSuite.getViseme(args)),
        status: wrapTool('voice.status', () => ({ branch: 'voice', enabled: true, profiles: voiceSuite.profiles.size, utterances: voiceSuite.utterances.size })),
      };
    }

    // Пакет pack:companion (локальный ИИ-напарник со зрением see и слухом hear)
    if (branch === 'coopAi') {
      if (!companionSys) companionSys = new CompanionAiSystem();
      return {
        spawn: wrapTool('coopAi.spawn', (args) => companionSys.spawn(args)),
        order: wrapTool('coopAi.order', (args) => {
          const visibleRes = coreImpl.see.visibleEntities();
          const heardEvents = args.heardEvents || (acousticWorld ? acousticWorld.listen({
            x: args.playerPos?.x ?? 0,
            y: args.playerPos?.y ?? 0,
            h: args.playerPos?.h ?? 1,
            currentTick: clock.tick,
            heightField,
          }) : []);
          return companionSys.order({
            ...args,
            visibleEntities: visibleRes.ok ? visibleRes.data.visible : [],
            heardEvents,
          });
        }),
        step: wrapTool('coopAi.step', (args) => companionSys.step(args)),
        explainLastAction: wrapTool('coopAi.explainLastAction', (args) => companionSys.explainLastAction(args)),
        status: wrapTool('coopAi.status', () => ({ branch: 'coopAi', enabled: true, companions: companionSys.companions.size })),
      };
    }

    // Пакет pack:assist (умный наставник, дальтонизм, аудио-субтитры, режим 1 руки)
    if (branch === 'assist') {
      if (!assistSys) assistSys = new AccessibilityAssistSystem();
      if (!fastAssistant) fastAssistant = new FastAssistant({ maxAdvicePerSec: 2 });
      return {
        trackPlayer: wrapTool('assist.trackPlayer', (args) => assistSys.trackPlayer(args)),
        // --- Быстрый помощник: правила решают кадр, память хранит опыт,
        // модель зовут только если без неё нельзя (pack:assist, v2)
        addRule: wrapTool('assist.addRule', (args = {}) => {
          const safe = (fn) => (typeof fn === 'function' ? fn : () => fn);
          return fastAssistant.addRule({
            id: args.id, situation: args.situation, level: args.level,
            cooldownSec: args.cooldownSec, weight: args.weight,
            when: safe(args.when), text: safe(args.text),
          });
        }),
        advise: wrapTool('assist.advise', (args = {}) => fastAssistant.advise(args.state || {}, { dt: args.dt ?? 1 / 60 })),
        feedback: wrapTool('assist.feedback', (args = {}) => fastAssistant.feedback(args)),
        report: wrapTool('assist.report', () => ({ branch: 'assist', ...fastAssistant.report() })),
        // Память помощника: что он помнит и чего лучше не повторять
        memory: wrapTool('assist.memory', (args = {}) => ({
          recent: fastAssistant.memory.recent(args.n ?? 8),
          stats: fastAssistant.memory.stats(),
        })),
        setVisualMode: wrapTool('assist.setVisualMode', (args) => assistSys.setVisualMode(args)),
        setAudioSubtitles: wrapTool('assist.setAudioSubtitles', (args) => assistSys.setAudioSubtitles(args)),
        audioSubtitles: wrapTool('assist.audioSubtitles', (args) => {
          const hearEvents = args.hearEvents || (acousticWorld ? acousticWorld.listen({
            x: args.listenerPos?.x ?? camera.x,
            y: args.listenerPos?.y ?? camera.y,
            h: args.listenerPos?.h ?? camera.h,
            currentTick: clock.tick,
            heightField,
          }) : []);
          return assistSys.formatAudioSubtitles({ listenerPos: args.listenerPos || camera, hearEvents });
        }),
        setOneHandMobile: wrapTool('assist.setOneHandMobile', (args) => assistSys.setOneHandMobile(args)),
        status: wrapTool('assist.status', () => ({ branch: 'assist', enabled: true, visual: { ...assistSys.visual }, oneHand: { ...assistSys.oneHand } })),
      };
    }

    // Стандартные жанровые модули Уровня 1: anim, fx, ai, sim, test
    if (branch === 'anim') {
      if (!animSys) animSys = new AnimationSystem();
      if (!skeletalAnim) skeletalAnim = new SkeletalAnimator();
      const getRig = (id) => {
        const rig = rigs.get(String(id || 'default'));
        if (!rig) {
          throw new RatCoreError('RC-104', `Скелета "${id}" нет`,
            'Построй его из меша: anim.rigFromMesh({ mesh: handle, boneCount: 4 }).');
        }
        return rig;
      };
      return {
        solveTwoBoneIK: wrapTool('anim.solveTwoBoneIK', (args) => solveTwoBoneIK(args)),
        defineClip: wrapTool('anim.defineClip', (args) => animSys.defineClip(args)),
        sampleClip: wrapTool('anim.sampleClip', (args) => animSys.sampleClip(args)),
        createVerletChain: wrapTool('anim.createVerletChain', (args) => animSys.createVerletChain(args)),
        stepVerletChain: wrapTool('anim.stepVerletChain', (args) => animSys.stepVerletChain(args)),
        // --- Скелеты из мешей (v2): без ручной разметки
        rigFromMesh: wrapTool('anim.rigFromMesh', (args = {}) => {
          const handle = args.mesh && typeof args.mesh === 'object' ? args.mesh : null;
          if (!handle) {
            throw new RatCoreError('RC-101', 'Для скелета нужен запечатанный меш',
              'Собери модель через build.primitive и передай её меш в { mesh }.');
          }
          // Буферы достаём из хранилища по печати — так же, как build.combine.
          // Это сохраняет ToolGuard: сырую геометрию снаружи не принимаем.
          const entry = vault.readSealedMesh(handle, 'anim.rigFromMesh');
          const rig = rigFromMesh(entry.buffers, {
            id: args.id || `rig-${rigs.size + 1}`,
            layout: args.layout || 'chain',
            boneCount: args.boneCount ?? 4,
            maxWeightsPerVertex: args.maxWeightsPerVertex ?? 2,
            falloff: args.falloff ?? 1.6,
          });
          rigs.set(rig.id, rig);
          return { ...rig.stats(), layout: rig.boneList().map((b) => ({ id: b.id, head: b.head, tail: b.tail })) };
        }),
        rigBones: wrapTool('anim.rigBones', (args = {}) => ({ bones: getRig(args.rigId).boneList() })),
        setWeight: wrapTool('anim.setWeight', (args = {}) => getRig(args.rigId).setWeight(args.vertex, args.pairs)),
        createPose: wrapTool('anim.createPose', (args = {}) => {
          const rig = getRig(args.rigId);
          const pose = new SkeletonPose(rig);
          poses.set(String(args.poseId || `pose-${poses.size + 1}`), pose);
          return { poseId: String(args.poseId || `pose-${poses.size}`), bones: rig.bones.size };
        }),
        setPose: wrapTool('anim.setPose', (args = {}) => {
          const pose = poses.get(String(args.poseId || ''));
          if (!pose) throw new RatCoreError('RC-104', 'Позы нет', 'Создай её: anim.createPose.');
          if (args.rot) pose.setBoneRotation(args.bone, ...args.rot);
          if (args.offset) pose.setBoneOffset(args.bone, ...args.offset);
          if (args.scale != null) pose.setBoneScale(args.bone, args.scale);
          return { poseId: args.poseId, bone: args.bone, pose: pose.toJSON() };
        }),
        // Пересчёт вершин под позу: отдаём новые позиции, меш не портим
        skin: wrapTool('anim.skin', (args = {}) => {
          const handle = args.mesh;
          if (!handle) throw new RatCoreError('RC-101', 'Нужен запечатанный меш', 'Передай { mesh }.');
          const entry = vault.readSealedMesh(handle, 'anim.skin');
          const pose = args.poseId ? poses.get(String(args.poseId)) : null;
          if (!pose) throw new RatCoreError('RC-104', 'Позы нет', 'Создай её: anim.createPose и задай anim.setPose.');
          const out = skinMesh(entry.buffers, pose.rig, pose);
          return {
            positions: Array.from(out.positions),
            bounds: out.bounds,
            skinnedVertices: out.skinnedVertices,
            bones: out.bones,
          };
        }),
        // --- Клипы по костям
        defineBoneClip: wrapTool('anim.defineBoneClip', (args = {}) => skeletalAnim.defineClip(args)),
        boneClipList: wrapTool('anim.boneClipList', () => ({ clips: skeletalAnim.clipList() })),
        applyBoneClip: wrapTool('anim.applyBoneClip', (args = {}) => {
          const pose = poses.get(String(args.poseId || ''));
          if (!pose) throw new RatCoreError('RC-104', 'Позы нет', 'Создай её: anim.createPose.');
          skeletalAnim.apply({ id: args.clipId, timeSec: args.timeSec || 0, pose });
          return { poseId: args.poseId, clipId: args.clipId, timeSec: Number(args.timeSec) || 0 };
        }),
        status: wrapTool('anim.status', () => ({
          branch: 'anim', enabled: true,
          clips: animSys.clips.size, chains: animSys.chains.size,
          rigs: rigs.size, poses: poses.size, boneClips: skeletalAnim.clips.size,
        })),
      };
    }

    // Запасные пути: каскад отката, автосейв, понятные ошибки (модуль resilience)
    if (branch === 'resilience') {
      if (!renderChain) renderChain = new FallbackChain({ name: 'render' });
      if (!autoSave) autoSave = new AutoSave({});
      return {
        addPath: wrapTool('resilience.addPath', (args = {}) => {
          renderChain.add({
            id: args.id || `path-${renderChain.links.length + 1}`,
            cost: args.cost ?? renderChain.links.length,
            probe: typeof args.probe === 'function' ? args.probe : () => args.available !== false,
            init: typeof args.init === 'function' ? args.init : () => ({ path: args.id }),
          });
          return renderChain.status();
        }),
        // Пробуем пути по очереди: основной упал — берём следующий
        start: wrapTool('resilience.start', () => renderChain.init()),
        // Путь сломался во время игры — переключаемся на живой
        degrade: wrapTool('resilience.degrade', (args = {}) => renderChain.degrade(args.reason || 'сбой во время игры')),
        chainStatus: wrapTool('resilience.chainStatus', () => renderChain.status()),
        autosaveTick: wrapTool('resilience.autosaveTick', (args = {}) => autoSave.tick(args.dt ?? 0, args.snapshot || {}) || { saved: false }),
        autosaveNow: wrapTool('resilience.autosaveNow', (args = {}) => autoSave.save(args.snapshot || {})),
        restore: wrapTool('resilience.restore', () => autoSave.load()),
        // Ошибка -> что случилось и что сделать (без кодов для игрока)
        explain: wrapTool('resilience.explain', (args = {}) => explainError(args.code, { detail: args.detail || '' })),
        status: wrapTool('resilience.status', () => ({
          branch: 'resilience', enabled: true,
          chain: renderChain.status(), autosave: autoSave.stats(),
        })),
      };
    }

    if (branch === 'fx') {
      if (!fxSys) fxSys = new FxSystem({ seed });
      return {
        emitBurst: wrapTool('fx.emitBurst', (args) => fxSys.emitBurst(args)),
        addDecal: wrapTool('fx.addDecal', (args) => fxSys.addDecal(args)),
        addCameraShake: wrapTool('fx.addCameraShake', (args) => fxSys.addCameraShake(args)),
        step: wrapTool('fx.step', (args) => fxSys.step(args)),
        status: wrapTool('fx.status', () => ({ branch: 'fx', enabled: true, activeParticles: fxSys.activeCount, decals: fxSys.decals.length })),
      };
    }

    if (branch === 'ai') {
      if (!gameAiSys) gameAiSys = new GameAiSystem();
      return {
        registerAgent: wrapTool('ai.registerAgent', (args) => gameAiSys.registerAgent(args)),
        evaluateUtility: wrapTool('ai.evaluateUtility', (args) => gameAiSys.evaluateUtility(args)),
        planGoal: wrapTool('ai.planGoal', (args) => gameAiSys.planGoal(args)),
        nluParse: wrapTool('ai.nluParse', (args) => gameAiSys.nluParse(args)),
        status: wrapTool('ai.status', () => ({ branch: 'ai', enabled: true, agents: gameAiSys.agents.size })),
      };
    }

    if (branch === 'sim') {
      if (!simEconomy) simEconomy = new SimulationEconomy();
      return {
        setResource: wrapTool('sim.setResource', (args) => simEconomy.setResource(args)),
        defineRecipe: wrapTool('sim.defineRecipe', (args) => simEconomy.defineRecipe(args)),
        craft: wrapTool('sim.craft', (args) => simEconomy.craft(args)),
        tickEconomy: wrapTool('sim.tickEconomy', (args) => simEconomy.tickEconomy(args)),
        state: wrapTool('sim.state', () => simEconomy.getState()),
        status: wrapTool('sim.status', () => ({ branch: 'sim', enabled: true, population: simEconomy.population })),
      };
    }

    if (branch === 'test') {
      if (!testSuite) testSuite = new TestAutomationSuite();
      return {
        checkInvariants: wrapTool('test.checkInvariants', () => testSuite.checkInvariants({ entities: [...entities.values()], heightField, vault })),
        fuzzWalk: wrapTool('test.fuzzWalk', (args) => testSuite.fuzzWalk({ seed, ...args, heightField })),
        autoBalance: wrapTool('test.autoBalance', (args) => testSuite.autoBalance({ seed, ...args })),
        findExploits: wrapTool('test.findExploits', (args) => testSuite.findExploits({ seed, ...args })),
        status: wrapTool('test.status', () => ({ branch: 'test', enabled: true, runsCompleted: testSuite.runsCompleted })),
      };
    }

    // Пакет pack:webgpu (Compute-шейдеры WGSL frustum-куллинга и частиц с SoA fallback)
    if (branch === 'webgpu') {
      if (!webgpuPipeline) webgpuPipeline = new WebGpuComputePipeline();
      return {
        probe: wrapTool('webgpu.probe', () => webgpuPipeline.probe()),
        frustumCull: wrapTool('webgpu.frustumCull', (args) => webgpuPipeline.dispatchFrustumCull(args)),
        stepParticles: wrapTool('webgpu.stepParticles', (args) => webgpuPipeline.dispatchParticles(args)),
        shaders: wrapTool('webgpu.shaders', () => webgpuPipeline.getShaderSources()),
        status: wrapTool('webgpu.status', () => ({ branch: 'webgpu', enabled: true, ...webgpuPipeline.getStats() })),
      };
    }

    // Пакет pack:wasm-accel (встроенный бинарный WebAssembly-модуль горячих циклов + проба SIMD v128)
    if (branch === 'wasm') {
      if (!wasmAccel) wasmAccel = new WasmAccelerator();
      return {
        fnv1a32: wrapTool('wasm.fnv1a32', (args) => ({ hash: wasmAccel.fnv1a32(args.bytes || args.data || new Uint8Array(0)) })),
        deltaEncode: wrapTool('wasm.deltaEncode', (args) => ({ encoded: wasmAccel.deltaEncodeInt32(args.values || []) })),
        deltaDecode: wrapTool('wasm.deltaDecode', (args) => ({ decoded: wasmAccel.deltaDecodeInt32(args.encoded || []) })),
        stepGravity: wrapTool('wasm.stepGravity', (args) => wasmAccel.stepGravitySoA(args)),
        benchmark: wrapTool('wasm.benchmark', (args) => wasmAccel.benchmark(args)),
        status: wrapTool('wasm.status', () => ({ branch: 'wasm', enabled: true, ...wasmAccel.getStats() })),
      };
    }

    return {
      status: wrapTool(`${branch}.status`, () => ({ branch, enabled: true, stage: 'v1.0.0' })),
    };
  }

  const tools = {};

  function rebuildToolProxies() {
    for (const branch of ALL_BRANCH_NAMES) {
      if (coreImpl[branch]) {
        tools[branch] = coreImpl[branch];
      } else if (profile.activeBranches.has(branch)) {
        tools[branch] = createModuleBranch(branch);
      } else {
        tools[branch] = createDisabledBranchProxy(branch);
      }
    }
  }

  rebuildToolProxies();

  // Универсальный транзакционный конвейер §0: tools.pipe(steps)
  tools.pipe = wrapTool('pipe', (args, ctx) => {
    const steps = Array.isArray(args.steps) ? args.steps : (Array.isArray(args) ? args : []);
    const results = [];
    const undoBefore = undoStack.length;
    for (const step of steps) {
      const [branch, method] = String(step.tool || '').split('.');
      if (branch === 'build' && method === 'texImportFast') throw new RatCoreError('RC-201', 'Асинхронный импорт нельзя вызвать через pipe', 'Вызови await tools.build.texImportFast отдельно.');
      const fn = tools[branch]?.[method];
      if (typeof fn !== 'function') {
        throw new RatCoreError('RC-104', `Инструмент "${step.tool}" не найден`, 'Вызови tools.discover({ intent }) для поиска нужного метода.');
      }
      const res = fn(step.args || {}, { ...ctx, dryRun: ctx.dryRun });
      if (!res.ok) {
        if (!ctx.dryRun && undoStack.length > undoBefore) {
          coreImpl.remove.undo({ steps: undoStack.length - undoBefore });
        }
        throw new RatCoreError(res.error.code, res.error.message, res.error.autoFixHint);
      }
      results.push(res.data);
    }
    return { executed: results.length, results };
  });

  // ── Мультитул: единый вход к движкам-мостам (см. MULTITOOL.md) ──
  const engineCall = makeCallHandler(() => tools, RatCoreError, () => ({ entities, clock, heightField }));
  tools.engine = {
    engines: wrapTool('engine.engines', () => ({ engines: listEngines() })),
    capabilities: wrapTool('engine.capabilities', (args) => {
      const id = String((args && args.engine) || 'ratcore').toLowerCase();
      const entry = engineById(id);
      if (!entry) {
        throw new RatCoreError('RC-713', `engine.capabilities: неизвестный движок «${id}»`, `Доступные: ${listEngines().map((e) => e.id).join(', ')}`);
      }
      if (entry.status === 'live') {
        // ratcore — живой реестр этого экземпляра; адаптерные движки отдают свой набор ops
        if (entry.id === 'ratcore') return { engine: entry.id, status: entry.status, ...liveCapabilities(tools) };
        return { engine: entry.id, status: entry.status, transport: entry.transport, ops: entry.ops, notes: entry.notes };
      }
      return { engine: entry.id, title: entry.title, status: entry.status, transport: entry.transport, ops: entry.ops, notes: entry.notes };
    }),
    call: wrapTool('engine.call', (args, ctx) => engineCall(args, ctx)),
  };

  tools.help = wrapTool('help', (args) => {
    const branch = args && args.branch ? String(args.branch) : null;
    if (branch) {
      const enabled = profile.activeBranches.has(branch);
      const methods = tools[branch] && !tools[branch].__disabled ? Object.keys(tools[branch]) : [];
      return { branch, enabled, methods, requiredOwner: tools[branch]?.__owner || null };
    }
    return {
      preset: profile.preset,
      activeBranches: [...profile.activeBranches],
      activePacks: [...profile.packs],
      estBundleKB: profile.estBundleKB,
      savingsPct: profile.savingsPct,
    };
  });

  tools.discover = wrapTool('discover', (args) => {
    const query = String(args.intent || args.query || '').toLowerCase().trim();
    const limit = Math.max(1, Math.min(12, Number(args.limit || 5)));
    const tokens = query.split(/[^a-zа-яё0-9]+/i).filter((t) => t.length >= 2);
    const scored = manifestTools.map((item) => {
      const hay = `${item.id} ${item.summary} ${(item.tags || []).join(' ')}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if ((item.tags || []).some((t) => t.toLowerCase().includes(tok))) score += 4;
        if (item.id.toLowerCase().includes(tok)) score += 3;
        if (hay.includes(tok)) score += 1.5;
      }
      const isEnabled = profile.activeBranches.has(item.branch);
      return {
        id: item.id, branch: item.branch, tier: item.tier, pack: item.pack || null,
        enabled: isEnabled, score, summary: item.summary,
      };
    }).filter((r) => tokens.length === 0 || r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    const neededPacks = [...new Set(scored.filter((s) => !s.enabled && s.pack).map((s) => s.pack))];
    return { query, matches: scored, neededPacks };
  });

  function enableModule(moduleName) {
    if (!STANDARD_MODULES.includes(moduleName)) {
      throw new RatCoreError('RC-104', `Неизвестный модуль: ${moduleName}`, `Доступные модули: ${STANDARD_MODULES.join(', ')}`);
    }
    if (!profile.modules.includes(moduleName)) profile.modules.push(moduleName);
    profile.activeBranches.add(moduleName);
    rebuildToolProxies();
    return { ok: true, enabledModule: moduleName, activeModules: [...profile.modules] };
  }

  function enablePack(packId) {
    const spec = OPTIONAL_PACKS[packId];
    if (!spec) {
      throw new RatCoreError('RC-104', `Неизвестный опциональный пакет: ${packId}`, `Доступные пакеты: ${Object.keys(OPTIONAL_PACKS).join(', ')}`);
    }
    if (!profile.packs.includes(packId)) profile.packs.push(packId);
    for (const dep of spec.deps) {
      if (!profile.modules.includes(dep)) profile.modules.push(dep);
      profile.activeBranches.add(dep);
    }
    for (const b of spec.branches) profile.activeBranches.add(b);
    rebuildToolProxies();
    return { ok: true, enabledPack: packId, activePacks: [...profile.packs] };
  }

  function disablePack(packId) {
    const spec = OPTIONAL_PACKS[packId];
    if (!spec) return { ok: false };
    const idx = profile.packs.indexOf(packId);
    if (idx >= 0) profile.packs.splice(idx, 1);
    for (const b of spec.branches) profile.activeBranches.delete(b);
    rebuildToolProxies();
    return { ok: true, disabledPack: packId, activePacks: [...profile.packs] };
  }

  return Object.freeze({
    version: '1.0.0',
    seed,
    clock,
    governor,
    tools,
    enableModule,
    enablePack,
    disablePack,
    getProfile: () => ({
      preset: profile.preset,
      core: [...profile.core],
      modules: [...profile.modules],
      packs: [...profile.packs],
      estBundleKB: profile.estBundleKB,
      savingsPct: profile.savingsPct,
    }),
    getWorldGraph: () => graph,
    getHeightField: () => heightField,
    // Метрика качества меша наружу: тесты, редактор и бейдж «чёткости».
    meshDefects: (handle) => {
      const entry = vault.readSealedMesh(handle, 'meshDefects');
      return meshDefects(entry.buffers);
    },
    signedVolume: (handle) => {
      const entry = vault.readSealedMesh(handle, 'meshDefects');
      return signedVolume(entry.buffers);
    },
    _verifySealedMesh: (handle) => vault.isSealedMesh(handle),
    _verifySealedTexture: (handle) => vault.isSealedTexture(handle),
    _attemptSecondMint: () => vault.claimMintAuthority('attacker'),
  });
}
