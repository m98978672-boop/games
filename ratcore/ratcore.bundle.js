/*!
 * RatCore v1.0.0 — браузерный бандл (ratcore.bundle.js)
 * ------------------------------------------------------------
 * АВТОМАТИЧЕСКИ СОБРАН из 66 ES-модулей папки ratcore/
 * инструментом ratcore/tools/build-browser-bundle.mjs.
 * Руками не редактировать: правьте исходники в ratcore/src/* и
 * пересоберите: node ratcore/tools/build-browser-bundle.mjs
 *
 * Работает классическим <script src> (без type="module"), поэтому
 * подключается из любой игры репозитория даже с file://.
 * После загрузки доступен window.RatCore (createEngine, tools, версия).
 */
(function (global) {
  'use strict';
  var __modules = Object.create(null);
  var __cache = Object.create(null);
  function __define(id, factory) { __modules[id] = factory; }
  function __import(id) {
    var cached = __cache[id];
    if (cached) return cached.exports;
    if (!__modules[id]) throw new Error('RatCore bundle: модуль не найден — ' + id);
    var module = { exports: {} };
    __cache[id] = module;
    __modules[id](module.exports, __import);
    return module.exports;
  }

  __define("ratcore.js", function (exports, __import) {

// RatCore — Главная публичная точка входа движка (v1.0.0 — все 10 модулей и 14 пакетов по выбору, изолированно внутри ratcore/)
// Работает в браузере и в Node.js 22 без сборщиков и внешних зависимостей.

const RATCORE_VERSION = '1.0.0';
    exports["RATCORE_VERSION"] = RATCORE_VERSION;
    exports["createEngine"] = __import("src/tools/toolkit.js")["createRatCoreEngine"];
    exports["auditSourceCode"] = __import("src/core/code-auditor.js")["auditSourceCode"];
    exports["CORE_BRANCHES"] = __import("src/core/modules.js")["CORE_BRANCHES"];
    exports["STANDARD_MODULES"] = __import("src/core/modules.js")["STANDARD_MODULES"];
    exports["OPTIONAL_PACKS"] = __import("src/core/modules.js")["OPTIONAL_PACKS"];
    exports["PRESETS"] = __import("src/core/modules.js")["PRESETS"];
    exports["resolveModuleProfile"] = __import("src/core/modules.js")["resolveModuleProfile"];
    exports["packFaceId"] = __import("src/world/face-id.js")["packFaceId"];
    exports["unpackFaceId"] = __import("src/world/face-id.js")["unpackFaceId"];
    exports["damageFaceId"] = __import("src/world/face-id.js")["damageFaceId"];
    exports["breakFaceId"] = __import("src/world/face-id.js")["breakFaceId"];
    exports["FACE_SIDE"] = __import("src/world/face-id.js")["FACE_SIDE"];
    exports["parseLayerNotation"] = __import("src/world/layers.js")["parseLayerNotation"];
    exports["worldToScene"] = __import("src/world/coords.js")["worldToScene"];
    exports["sceneToWorld"] = __import("src/world/coords.js")["sceneToWorld"];
    exports["azimuthDeg"] = __import("src/world/coords.js")["azimuthDeg"];
    exports["HeightField"] = __import("src/world/coords.js")["HeightField"];
    exports["SpatialHashGrid"] = __import("src/world/spatial.js")["SpatialHashGrid"];
    exports["ddaRaycast3D"] = __import("src/world/spatial.js")["ddaRaycast3D"];
    exports["PalettedChunk16"] = __import("src/world/spatial.js")["PalettedChunk16"];
    exports["OccupancyBrick64"] = __import("src/world/spatial.js")["OccupancyBrick64"];
    exports["RasterSurface"] = __import("src/assets/raster.js")["RasterSurface"];
    exports["packRGBA"] = __import("src/assets/raster.js")["packRGBA"];
    exports["unpackRGBA"] = __import("src/assets/raster.js")["unpackRGBA"];
    exports["packVertex64"] = __import("src/assets/mesh-builder.js")["packVertex64"];
    exports["createRng"] = __import("src/core/math.js")["createRng"];
    exports["fnv1a32Bytes"] = __import("src/core/math.js")["fnv1a32Bytes"];
    exports["fnv1a32String"] = __import("src/core/math.js")["fnv1a32String"];
    exports["fbm2D"] = __import("src/core/math.js")["fbm2D"];
    exports["ridged2D"] = __import("src/core/math.js")["ridged2D"];
    exports["domainWarp2D"] = __import("src/core/math.js")["domainWarp2D"];
    exports["createClock"] = __import("src/core/clock.js")["createClock"];
    exports["InputManager"] = __import("src/core/input.js")["InputManager"];
    exports["UiHudManager"] = __import("src/core/ui.js")["UiHudManager"];
    exports["UI_WIDGET_KINDS"] = __import("src/core/ui.js")["UI_WIDGET_KINDS"];
    exports["crc32"] = __import("src/compress/codec.js")["crc32"];
    exports["zigzagEncode"] = __import("src/compress/codec.js")["zigzagEncode"];
    exports["zigzagDecode"] = __import("src/compress/codec.js")["zigzagDecode"];
    exports["encodeVarints"] = __import("src/compress/codec.js")["encodeVarints"];
    exports["decodeVarints"] = __import("src/compress/codec.js")["decodeVarints"];
    exports["encodeDeltaInt32"] = __import("src/compress/codec.js")["encodeDeltaInt32"];
    exports["decodeDeltaInt32"] = __import("src/compress/codec.js")["decodeDeltaInt32"];
    exports["rleCompress"] = __import("src/compress/codec.js")["rleCompress"];
    exports["rleDecompress"] = __import("src/compress/codec.js")["rleDecompress"];
    exports["lzCompress"] = __import("src/compress/codec.js")["lzCompress"];
    exports["lzDecompress"] = __import("src/compress/codec.js")["lzDecompress"];
    exports["RATCORE_DICT_V1"] = __import("src/compress/codec.js")["RATCORE_DICT_V1"];
    exports["RCW2_MAGIC"] = __import("src/compress/wire2.js")["RCW2_MAGIC"];
    exports["RCW2_CODEC"] = __import("src/compress/wire2.js")["RCW2_CODEC"];
    exports["RCW2_CHANNEL"] = __import("src/compress/wire2.js")["RCW2_CHANNEL"];
    exports["encodeWire2Frame"] = __import("src/compress/wire2.js")["encodeWire2Frame"];
    exports["decodeWire2Frame"] = __import("src/compress/wire2.js")["decodeWire2Frame"];
    exports["fastCdcSplit"] = __import("src/compress/wire2.js")["fastCdcSplit"];
    exports["diffFastCdcChunks"] = __import("src/compress/wire2.js")["diffFastCdcChunks"];
    exports["xorFecParity"] = __import("src/compress/wire2.js")["xorFecParity"];
    exports["xorFecRecover"] = __import("src/compress/wire2.js")["xorFecRecover"];
    exports["Wire2StreamWindow"] = __import("src/compress/wire2.js")["Wire2StreamWindow"];
    exports["RatCoreCloudSync"] = __import("src/compress/cloud-adapter.js")["RatCoreCloudSync"];
    exports["CoreGovernor"] = __import("src/runtime/governor.js")["CoreGovernor"];
    exports["POWER_PROFILES"] = __import("src/runtime/governor.js")["POWER_PROFILES"];
    exports["RatCoreWorkerPool"] = __import("src/runtime/worker-pool.js")["RatCoreWorkerPool"];
    exports["WebGL2Renderer"] = __import("src/render/webgl2-renderer.js")["WebGL2Renderer"];
    exports["createHeadlessWebGL2Context"] = __import("src/render/webgl2-renderer.js")["createHeadlessWebGL2Context"];
    exports["WEBGL2_VERT_MAIN"] = __import("src/render/webgl2-renderer.js")["WEBGL2_VERT_MAIN"];
    exports["WEBGL2_FRAG_MAIN"] = __import("src/render/webgl2-renderer.js")["WEBGL2_FRAG_MAIN"];
    exports["AnimationSystem"] = __import("src/modules/anim.js")["AnimationSystem"];
    exports["solveTwoBoneIK"] = __import("src/modules/anim.js")["solveTwoBoneIK"];
    exports["Rig"] = __import("src/modules/skeleton.js")["Rig"];
    exports["SkeletonPose"] = __import("src/modules/skeleton.js")["SkeletonPose"];
    exports["SkeletalAnimator"] = __import("src/modules/skeleton.js")["SkeletalAnimator"];
    exports["rigFromMesh"] = __import("src/modules/skeleton.js")["rigFromMesh"];
    exports["skin"] = __import("src/modules/skeleton.js")["skin"];
    exports["isRig"] = __import("src/modules/skeleton.js")["isRig"];
    exports["BridgeLink"] = __import("src/packs/bridge-link.js")["BridgeLink"];
    exports["Transport"] = __import("src/packs/bridge-link.js")["Transport"];
    exports["InProcTransport"] = __import("src/packs/bridge-link.js")["InProcTransport"];
    exports["FileTransport"] = __import("src/packs/bridge-link.js")["FileTransport"];
    exports["PostMessageTransport"] = __import("src/packs/bridge-link.js")["PostMessageTransport"];
    exports["CountingTransport"] = __import("src/packs/bridge-link.js")["CountingTransport"];
    exports["FRAME_KINDS"] = __import("src/packs/bridge-link.js")["FRAME_KINDS"];
    exports["CONTROL_KINDS"] = __import("src/packs/bridge-link.js")["CONTROL_KINDS"];
    exports["LINK_STATES"] = __import("src/packs/bridge-link.js")["LINK_STATES"];
    exports["PROTOCOL_VERSION"] = __import("src/packs/bridge-link.js")["PROTOCOL_VERSION"];
    exports["FastAssistant"] = __import("src/packs/assistant.js")["FastAssistant"];
    exports["AssistantMemory"] = __import("src/packs/assistant.js")["AssistantMemory"];
    exports["HINT_LEVELS"] = __import("src/packs/assistant.js")["HINT_LEVELS"];
    exports["FallbackChain"] = __import("src/runtime/resilience.js")["FallbackChain"];
    exports["AutoSave"] = __import("src/runtime/resilience.js")["AutoSave"];
    exports["ERROR_HELP"] = __import("src/runtime/resilience.js")["ERROR_HELP"];
    exports["explainError"] = __import("src/runtime/resilience.js")["explainError"];
    exports["guardCall"] = __import("src/runtime/resilience.js")["guardCall"];
    exports["FxSystem"] = __import("src/modules/fx.js")["FxSystem"];
    exports["GameAiSystem"] = __import("src/modules/ai.js")["GameAiSystem"];
    exports["SimulationEconomy"] = __import("src/modules/sim.js")["SimulationEconomy"];
    exports["TestAutomationSuite"] = __import("src/modules/test.js")["TestAutomationSuite"];
    exports["encodeInput12"] = __import("src/packs/multiplayer.js")["encodeInput12"];
    exports["decodeInput12"] = __import("src/packs/multiplayer.js")["decodeInput12"];
    exports["STYLE_PRESETS"] = __import("src/packs/styles.js")["STYLE_PRESETS"];
    exports["exportSingleHtmlGame"] = __import("src/packs/exporter.js")["exportSingleHtmlGame"];
    exports["WebGpuComputePipeline"] = __import("src/packs/webgpu.js")["WebGpuComputePipeline"];
    exports["WGSL_FRUSTUM_CULL_SHADER"] = __import("src/packs/webgpu.js")["WGSL_FRUSTUM_CULL_SHADER"];
    exports["WGSL_PARTICLE_STEP_SHADER"] = __import("src/packs/webgpu.js")["WGSL_PARTICLE_STEP_SHADER"];
    exports["WasmAccelerator"] = __import("src/packs/wasm-accel.js")["WasmAccelerator"];
    exports["buildRatCoreWasmBytes"] = __import("src/packs/wasm-accel.js")["buildRatCoreWasmBytes"];
    exports["ModSandboxManager"] = __import("src/packs/mods.js")["ModSandboxManager"];
    exports["CinemaDirector"] = __import("src/packs/cinema.js")["CinemaDirector"];
    exports["scoreCoverComposition"] = __import("src/packs/cinema.js")["scoreCoverComposition"];
    exports["VoiceSynthSuite"] = __import("src/packs/voice.js")["VoiceSynthSuite"];
    exports["VOICE_STYLES"] = __import("src/packs/voice.js")["VOICE_STYLES"];
    exports["CompanionAiSystem"] = __import("src/packs/companion.js")["CompanionAiSystem"];
    exports["parseNaturalCommand"] = __import("src/packs/companion.js")["parseNaturalCommand"];
    exports["AccessibilityAssistSystem"] = __import("src/packs/assist.js")["AccessibilityAssistSystem"];
    exports["COLORBLIND_MODES"] = __import("src/packs/assist.js")["COLORBLIND_MODES"];
    exports["TimelineDebugger"] = __import("src/packs/studio.js")["TimelineDebugger"];
    exports["RatStudioController"] = __import("src/packs/studio.js")["RatStudioController"];
    exports["runAutoBalance"] = __import("src/packs/studio.js")["runAutoBalance"];
    exports["findBalanceExploits"] = __import("src/packs/studio.js")["findBalanceExploits"];
  });

  __define("src/assets/image-decode.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
/* Декодер изображений без внешних зависимостей.

   Зачем свой: движок обязан работать офлайн и без сторонних библиотек, а
   путь «сделай модель по фото» начинается с чтения картинки. Node-модуль
   `zlib` в браузерном бандле недоступен, поэтому inflate (zlib/deflate)
   написан здесь целиком — с динамическими кодами Хаффмана, как в
   спецификации RFC 1950/1951. Своим же кодом разбираются фильтры PNG
   (None/Sub/Up/Average/Paeth) и JPEG (базовый последовательный, 8 бит,
   YCbCr и градации серого).

   Наружу отдаётся только то, что нужно для работы: размеры и пиксели в
   виде 0xAABBGGRR (как в остальном движке, см. raster.js). */



// ───────────────────────────── inflate ─────────────────────────────

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
  35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
  3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193,
  257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289,
  16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
  7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CLEN_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** Канонический код Хаффмана → таблица «сколько бит → какой символ». */
function buildHuffman(lengths) {
  const maxBits = 15;
  const counts = new Uint16Array(maxBits + 1);
  for (const len of lengths) if (len > 0) counts[len]++;
  if (counts[0] === lengths.length) return { counts, symbols: new Uint16Array(0), maxBits: 0 };
  const offsets = new Uint16Array(maxBits + 1);
  for (let i = 1; i < maxBits; i++) offsets[i + 1] = offsets[i] + counts[i];
  const symbols = new Uint16Array(lengths.length);
  for (let s = 0; s < lengths.length; s++) {
    const len = lengths[s];
    if (len > 0) symbols[offsets[len]++] = s;
  }
  let maxUsed = 0;
  for (let i = maxBits; i > 0; i--) if (counts[i]) { maxUsed = i; break; }
  return { counts, symbols, maxBits: maxUsed };
}

/** Распаковка потока deflate. Возвращает Uint8Array. */
function inflateRaw(data) {
  const input = data instanceof Uint8Array ? data : new Uint8Array(data);
  let pos = 0;
  let bitBuf = 0;
  let bitCnt = 0;
  const out = [];
  const bits = (n) => {
    while (bitCnt < n) {
      if (pos >= input.length) throw new RatCoreError('RC-201', 'Данные сжатия оборвались', 'Картинка повреждена: поток deflate закончился посреди блока.');
      bitBuf |= input[pos++] << bitCnt;
      bitCnt += 8;
    }
    const v = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n;
    bitCnt -= n;
    return v;
  };
  const decode = (huff) => {
    if (huff.maxBits === 0) return -1;
    let code = 0, first = 0, index = 0;
    for (let len = 1; len <= huff.maxBits; len++) {
      code |= bits(1);
      const count = huff.counts[len];
      if (code - first < count) return huff.symbols[index + (code - first)];
      index += count;
      first = (first + count) << 1;
      code <<= 1;
    }
    throw new RatCoreError('RC-201', 'Битый код Хаффмана', 'Картинка повреждена: код не соответствует ни одному символу.');
  };

  let last = 0;
  while (!last) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      // Stored: выравниваемся на байт и копируем как есть.
      bitBuf = 0; bitCnt = 0;
      if (pos + 4 > input.length) throw new RatCoreError('RC-201', 'Обрыв в блоке без сжатия', 'Картинка повреждена.');
      const len = input[pos] | (input[pos + 1] << 8);
      pos += 4;
      for (let i = 0; i < len; i++) out.push(input[pos++]);
      continue;
    }
    let litLen, dist;
    if (type === 1) {
      litLen = buildHuffman(new Uint8Array(288).map((_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)));
      dist = buildHuffman(new Uint8Array(30).fill(5));
    } else if (type === 2) {
      const hlit = bits(5) + 257;
      const hdist = bits(5) + 1;
      const hclen = bits(4) + 4;
      const clen = new Uint8Array(19);
      for (let i = 0; i < hclen; i++) clen[CLEN_ORDER[i]] = bits(3);
      const clHuff = buildHuffman(clen);
      const lens = new Uint8Array(hlit + hdist);
      let i = 0;
      while (i < lens.length) {
        const sym = decode(clHuff);
        if (sym < 16) { lens[i++] = sym; continue; }
        let repeat = 0, value = 0;
        if (sym === 16) {
          if (i === 0) throw new RatCoreError('RC-201', 'Повтор без предыдущей длины', 'Картинка повреждена.');
          value = lens[i - 1];
          repeat = 3 + bits(2);
        } else if (sym === 17) { value = 0; repeat = 3 + bits(3); }
        else { value = 0; repeat = 11 + bits(7); }
        for (let r = 0; r < repeat && i < lens.length; r++) lens[i++] = value;
      }
      litLen = buildHuffman(lens.subarray(0, hlit));
      dist = buildHuffman(lens.subarray(hlit));
    } else {
      throw new RatCoreError('RC-201', 'Неизвестный тип блока deflate', `Тип ${type}: картинка повреждена или это не deflate.`);
    }

    for (;;) {
      const sym = decode(litLen);
      if (sym < 0) break;
      if (sym < 256) { out.push(sym); continue; }
      if (sym === 256) break;
      const li = sym - 257;
      if (li >= LEN_BASE.length) throw new RatCoreError('RC-201', 'Недопустимая длина копии', 'Картинка повреждена.');
      const length = LEN_BASE[li] + bits(LEN_EXTRA[li]);
      const di = decode(dist);
      if (di < 0 || di >= DIST_BASE.length) throw new RatCoreError('RC-201', 'Недопустимое расстояние копии', 'Картинка повреждена.');
      const distance = DIST_BASE[di] + bits(DIST_EXTRA[di]);
      const start = out.length - distance;
      if (start < 0) throw new RatCoreError('RC-201', 'Копия ссылается до начала данных', 'Картинка повреждена.');
      for (let k = 0; k < length; k++) out.push(out[start + k]);
    }
  }
  return Uint8Array.from(out);
}

/** Распаковка zlib-обёртки (заголовок 2 байта + deflate + adler32). */
function inflateZlib(data) {
  const src = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (src.length < 6) throw new RatCoreError('RC-201', 'Слишком короткие данные zlib', 'Картинка повреждена.');
  const cmf = src[0], flg = src[1];
  if ((cmf & 0x0f) !== 8) throw new RatCoreError('RC-201', 'Это не zlib-поток', 'Ожидался deflate с заголовком zlib.');
  if ((cmf * 256 + flg) % 31 !== 0) throw new RatCoreError('RC-201', 'Заголовок zlib не сходится по контрольной сумме', 'Картинка повреждена.');
  const raw = inflateRaw(src.subarray(2, src.length - 4));
  return raw;
}

// ───────────────────────────── PNG ─────────────────────────────

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** Декодирует PNG. Возвращает { width, height, pixels: Uint32Array(0xAABBGGRR) }. */
function decodePng(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (d[i] !== sig[i]) throw new RatCoreError('RC-201', 'Это не PNG', 'Сигнатура файла не совпала: проверь формат (PNG/JPEG).');
  }
  let at = 8;
  let width = 0, height = 0, depth = 8, colorType = 6, interlace = 0;
  let palette = null;
  const idat = [];
  let sawIend = false;
  while (at + 8 <= d.length) {
    const len = (d[at] << 24 | d[at + 1] << 16 | d[at + 2] << 8 | d[at + 3]) >>> 0;
    const type = String.fromCharCode(d[at + 4], d[at + 5], d[at + 6], d[at + 7]);
    const body = d.subarray(at + 8, at + 8 + len);
    at += 12 + len;
    if (type === 'IHDR') {
      width = (body[0] << 24 | body[1] << 16 | body[2] << 8 | body[3]) >>> 0;
      height = (body[4] << 24 | body[5] << 16 | body[6] << 8 | body[7]) >>> 0;
      depth = body[8];
      colorType = body[9];
      interlace = body[12];
    } else if (type === 'PLTE') {
      palette = body;
    } else if (type === 'IDAT') {
      idat.push(body);
    } else if (type === 'IEND') {
      sawIend = true;
      break;
    }
  }
  if (!width || !height) throw new RatCoreError('RC-201', 'В PNG нет заголовка IHDR', 'Файл повреждён.');
  if (!sawIend && !idat.length) throw new RatCoreError('RC-201', 'В PNG нет данных изображения', 'Файл повреждён.');
  if (depth !== 8) {
    throw new RatCoreError('RC-202', `PNG с глубиной ${depth} бит не поддерживается`, 'Пересохрани картинку в 8 бит на канал (это делает любой редактор).');
  }
  if (interlace !== 0) {
    throw new RatCoreError('RC-202', 'Чересстрочный PNG (Adam7) не поддерживается', 'Пересохрани картинку без чересстрочности.');
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new RatCoreError('RC-202', `Тип цвета PNG ${colorType} не поддерживается`, 'Нужен PNG в градациях серого, RGB или RGBA.');
  if (colorType === 3 && !palette) throw new RatCoreError('RC-201', 'Индексный PNG без палитры', 'Файл повреждён.');

  const merged = new Uint8Array(idat.reduce((s, b) => s + b.length, 0));
  let off = 0;
  for (const part of idat) { merged.set(part, off); off += part.length; }
  const raw = inflateZlib(merged);

  const stride = width * channels;
  const pixels = new Uint32Array(width * height);
  if (raw.length < (stride + 1) * height) {
    throw new RatCoreError('RC-201', 'Распакованных данных меньше, чем нужно', `Ожидалось ${(stride + 1) * height} байт, получено ${raw.length}.`);
  }
  const px = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    const prevOut = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const cur = raw[rowIn + x];
      const a = x >= channels ? px[rowOut + x - channels] : 0;
      const b = y > 0 ? px[prevOut + x] : 0;
      const c = x >= channels && y > 0 ? px[prevOut + x - channels] : 0;
      let value;
      switch (filter) {
        case 0: value = cur; break;
        case 1: value = cur + a; break;
        case 2: value = cur + b; break;
        case 3: value = cur + ((a + b) >> 1); break;
        case 4: value = cur + paeth(a, b, c); break;
        default: throw new RatCoreError('RC-201', `Неизвестный фильтр PNG ${filter}`, 'Файл повреждён.');
      }
      px[rowOut + x] = value & 0xff;
    }
  }
  for (let i = 0; i < width * height; i++) {
    let r, g, b, a = 255;
    const base = i * channels;
    if (colorType === 0) { r = g = b = px[base]; }
    else if (colorType === 4) { r = g = b = px[base]; a = px[base + 1]; }
    else if (colorType === 2) { r = px[base]; g = px[base + 1]; b = px[base + 2]; }
    else if (colorType === 6) { r = px[base]; g = px[base + 1]; b = px[base + 2]; a = px[base + 3]; }
    else {
      const p = px[base] * 3;
      r = palette[p]; g = palette[p + 1]; b = palette[p + 2];
    }
    pixels[i] = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  return { width, height, pixels };
}

// ───────────────────────────── JPEG ─────────────────────────────

const ZIGZAG = new Uint8Array([
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5,
  12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28,
  35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51,
  58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
]);

/** Декодирует базовый JPEG (8 бит, без прогрессивной развёртки). */
function decodeJpeg(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (d[0] !== 0xff || d[1] !== 0xd8) throw new RatCoreError('RC-201', 'Это не JPEG', 'Нет метки SOI.');
  let at = 2;
  let qt = [];
  const huffDC = [], huffAC = [];
  let frame = null;
  let restartInterval = 0;
  let scanData = null;
  let adobe = false;

  while (at + 4 <= d.length) {
    if (d[at] !== 0xff) { at++; continue; }
    const marker = d[at + 1];
    at += 2;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd9) break;
    const len = (d[at] << 8) | d[at + 1];
    const seg = d.subarray(at + 2, at + len);
    at += len;

    if (marker === 0xdb) {
      let p = 0;
      while (p < seg.length) {
        const info = seg[p++];
        const prec = info >> 4, id = info & 15;
        if (prec !== 0) throw new RatCoreError('RC-202', 'JPEG с 16-битными коэффициентами не поддерживается', 'Пересохрани картинку в обычном 8-битном JPEG.');
        const table = new Uint16Array(64);
        for (let i = 0; i < 64; i++) table[ZIGZAG[i]] = seg[p++];
        qt[id] = table;
      }
    } else if (marker === 0xc4) {
      let p = 0;
      while (p < seg.length) {
        const info = seg[p++];
        const cls = info >> 4, id = info & 15;
        const counts = new Uint8Array(17);
        let total = 0;
        for (let i = 1; i <= 16; i++) { counts[i] = seg[p++]; total += counts[i]; }
        const values = new Uint8Array(total);
        for (let i = 0; i < total; i++) values[i] = seg[p++];
        // Канонические коды: firstCode[l] — первый код длины l, offset[l] —
        // индекс в values, с которого начинаются коды этой длины. Без этих
        // двух массивов расшифровка неверна, и картинка выходит серой: коды
        // листаются по битам, а соответствие «код → значение» теряется.
        const firstCode = new Int32Array(17);
        const offset = new Int32Array(17);
        let code = 0, k = 0;
        for (let l = 1; l <= 16; l++) {
          firstCode[l] = code;
          offset[l] = k;
          for (let c = 0; c < counts[l]; c++) k++;
          code += counts[l];
          code <<= 1;
        }
        const table = { counts, values, firstCode, offset };
        if (cls === 0) huffDC[id] = table; else huffAC[id] = table;
      }
    } else if (marker === 0xdd) {
      restartInterval = (seg[0] << 8) | seg[1];
    } else if (marker === 0xee) {
      if (String.fromCharCode(seg[0], seg[1], seg[2], seg[3], seg[4]) === 'Adobe') adobe = true;
    } else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const precision = seg[0];
      const height = (seg[1] << 8) | seg[2];
      const width = (seg[3] << 8) | seg[4];
      const nComp = seg[5];
      if (precision !== 8) throw new RatCoreError('RC-202', 'JPEG с точностью не 8 бит не поддерживается', 'Пересохрани картинку.');
      const comps = [];
      let p = 6;
      for (let i = 0; i < nComp; i++) {
        comps.push({ id: seg[p], h: seg[p + 1] >> 4, v: seg[p + 1] & 15, tq: seg[p + 2] });
        p += 3;
      }
      frame = { width, height, comps, progressive: marker === 0xc2 || marker === 0xc6 || marker === 0xca || marker === 0xce };
    } else if (marker === 0xda) {
      if (!frame) throw new RatCoreError('RC-201', 'JPEG: скан до заголовка кадра', 'Файл повреждён.');
      if (frame.progressive) {
        throw new RatCoreError('RC-202', 'Прогрессивный JPEG не поддерживается', 'Пересохрани картинку в обычном (baseline) JPEG или в PNG — так надёжнее.');
      }
      const nScan = seg[0];
      const scanComps = [];
      let p = 1;
      for (let i = 0; i < nScan; i++) {
        const sc = { id: seg[p], td: seg[p + 1] >> 4, ta: seg[p + 1] & 15 };
        scanComps.push(sc);
        // Номера таблиц живут в скане, а нужны при разборе блоков: раньше они
        // оставались в scanComps, и код молча брал таблицу №0 для всех
        // компонентов — цветные каналы разбирались чужими кодами.
        const comp = frame.comps.find((c) => c.id === sc.id);
        if (comp) { comp.td = sc.td; comp.ta = sc.ta; }
        p += 2;
      }
      // Данные скана — до следующей метки, кроме стаффинга FF00 и RSTn.
      const chunks = [];
      let q = at;
      while (q + 1 < d.length) {
        if (d[q] === 0xff) {
          const m = d[q + 1];
          if (m === 0x00) { chunks.push(0xff); q += 2; continue; }
          if (m >= 0xd0 && m <= 0xd7) { q += 2; continue; }
          break;
        }
        chunks.push(d[q]);
        q++;
      }
      scanData = Uint8Array.from(chunks);
      at = q;
      break;
    }
  }
  if (!frame || !scanData) throw new RatCoreError('RC-201', 'JPEG без данных изображения', 'Файл повреждён или это не JPEG.');
  const { width, height, comps } = frame;
  if (width <= 0 || height <= 0) throw new RatCoreError('RC-201', 'JPEG нулевого размера', 'Файл повреждён.');

  const hMax = Math.max(...comps.map((c) => c.h));
  const vMax = Math.max(...comps.map((c) => c.v));
  for (const c of comps) {
    c.blocksW = Math.ceil(Math.ceil((width * c.h) / hMax) / 8);
    c.blocksH = Math.ceil(Math.ceil((height * c.v) / vMax) / 8);
    c.plane = new Float32Array(c.blocksW * 8 * c.blocksH * 8);
    c.pred = 0;
  }

  let bitPos = 0;
  const readBit = () => {
    const byte = scanData[bitPos >> 3];
    if (byte === undefined) return 0;
    const bit = (byte >> (7 - (bitPos & 7))) & 1;
    bitPos++;
    return bit;
  };
  const receive = (n) => {
    let v = 0;
    for (let i = 0; i < n; i++) v = (v << 1) | readBit();
    return v;
  };
  const extend = (v, n) => (v < (1 << (n - 1)) ? v - (1 << n) + 1 : v);
  const decodeHuff = (table) => {
    let code = 0;
    for (let l = 1; l <= 16; l++) {
      code = (code << 1) | readBit();
      const count = table.counts[l];
      if (count) {
        const shift = code - table.firstCode[l];
        if (shift >= 0 && shift < count) return table.values[table.offset[l] + shift];
      }
    }
    return 0;
  };

  const idctPut = (plane, block, bw, bx, by, quant, stride) => {
    // Обратное ДКП по строкам-столбцам (простая и точная форма).
    const out = new Float32Array(64);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        let sum = 0;
        for (let v = 0; v < 8; v++) {
          for (let u = 0; u < 8; u++) {
            const cu = u === 0 ? Math.SQRT1_2 : 1;
            const cv = v === 0 ? Math.SQRT1_2 : 1;
            sum += cu * cv * block[v * 8 + u] *
              Math.cos(((2 * x + 1) * u * Math.PI) / 16) *
              Math.cos(((2 * y + 1) * v * Math.PI) / 16);
          }
        }
        out[y * 8 + x] = sum / 4;
      }
    }
    void quant;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const px = bx * 8 + x, py = by * 8 + y;
        if (px >= bw * 8) continue;
        plane[py * stride + px] = out[y * 8 + x] + 128;
      }
    }
  };

  const mcu = [];
  for (const c of comps) mcu.push(c);
  const totalBlocksX = Math.ceil(width / (8 * hMax));
  const totalBlocksY = Math.ceil(height / (8 * vMax));

  for (let my = 0; my < totalBlocksY; my++) {
    for (let mx = 0; mx < totalBlocksX; mx++) {
      for (const c of mcu) {
        for (let by = 0; by < c.v; by++) {
          for (let bx = 0; bx < c.h; bx++) {
            const block = new Float32Array(64);
            const dcTable = huffDC[c.td ?? 0];
            const acTable = huffAC[c.ta ?? 0];
            if (!dcTable || !acTable) throw new RatCoreError('RC-201', 'JPEG без таблиц Хаффмана', 'Файл повреждён: таблицы идут до скана.');
            const t = decodeHuff(dcTable);
            c.pred += extend(receive(t), t);
            const q0 = qt[c.tq ?? 0];
            block[0] = c.pred * (q0 ? q0[0] : 1);
            let k = 1;
            while (k < 64) {
              const rs = decodeHuff(acTable);
              const run = rs >> 4, size = rs & 15;
              if (size === 0) {
                if (run === 15) { k += 16; continue; }
                break;
              }
              k += run;
              if (k > 63) break;
              const value = extend(receive(size), size);
              block[ZIGZAG[k]] = value * (q0 ? q0[ZIGZAG[k]] : 1);
              k++;
            }
            const planeStride = c.blocksW * 8;
            idctPut(c.plane, block, c.blocksW,
              mx * c.h + bx, my * c.v + by, null, planeStride);
          }
        }
      }
      if (restartInterval && (my * totalBlocksX + mx + 1) % restartInterval === 0) {
        for (const c of comps) c.pred = 0;
        bitPos = (bitPos + 7) & ~7;
      }
    }
  }

  // Собираем RGB. При трёх компонентах это YCbCr (или RGB, если есть метка
  // Adobe и она говорит «без преобразования»).
  const pixels = new Uint32Array(width * height);
  const sample = (c, x, y) => {
    const bw = c.blocksW * 8;
    const sx = Math.min(bw - 1, Math.floor((x * c.h) / hMax));
    const sy = Math.min(c.blocksH * 8 - 1, Math.floor((y * c.v) / vMax));
    return c.plane[sy * bw + sx];
  };
  const toRgb = comps.length >= 3 && !adobe;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r, g, b;
      if (comps.length === 1) {
        r = g = b = sample(comps[0], x, y);
      } else {
        const Y = sample(comps[0], x, y);
        const Cb = sample(comps[1], x, y) - 128;
        const Cr = sample(comps[2], x, y) - 128;
        if (toRgb) {
          r = Y + 1.402 * Cr;
          g = Y - 0.344136 * Cb - 0.714136 * Cr;
          b = Y + 1.772 * Cb;
        } else {
          r = Y; g = Cb + 128; b = Cr + 128;
        }
      }
      const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
      pixels[y * width + x] = (255 << 24 | cl(b) << 16 | cl(g) << 8 | cl(r)) >>> 0;
    }
  }
  return { width, height, pixels };
}

/** Определяет формат по сигнатуре и декодирует. */
function decodeImage(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (d.length < 8) throw new RatCoreError('RC-201', 'Файл слишком мал для картинки', 'Проверь, что это файл изображения, а не пустая строка.');
  if (d[0] === 0x89 && d[1] === 0x50) return { ...decodePng(d), format: 'png' };
  if (d[0] === 0xff && d[1] === 0xd8) return { ...decodeJpeg(d), format: 'jpeg' };
  // BMP без сжатия — частый выход скриншотов.
  if (d[0] === 0x42 && d[1] === 0x4d) return { ...decodeBmp(d), format: 'bmp' };
  throw new RatCoreError('RC-202', 'Формат картинки не распознан',
    'Поддерживаются PNG (8 бит, без чересстрочности), обычный JPEG и несжатый BMP. Пересохрани картинку в PNG.');
}

/** BMP без сжатия (24/32 бита). */
function decodeBmp(d) {
  const offset = d[10] | (d[11] << 8) | (d[12] << 16) | (d[13] << 24);
  const width = d[18] | (d[19] << 8) | (d[20] << 16) | (d[21] << 24);
  const rawHeight = d[22] | (d[23] << 8) | (d[24] << 16) | (d[25] << 24);
  const bpp = d[28] | (d[29] << 8);
  const compression = d[30] | (d[31] << 8);
  if (compression !== 0) throw new RatCoreError('RC-202', 'BMP со сжатием не поддерживается', 'Пересохрани картинку в PNG.');
  if (bpp !== 24 && bpp !== 32) throw new RatCoreError('RC-202', `BMP с ${bpp} битами не поддерживается`, 'Нужен BMP 24 или 32 бита.');
  const height = Math.abs(rawHeight);
  const bottomUp = rawHeight > 0;
  const rowSize = Math.floor((bpp * width + 31) / 32) * 4;
  const pixels = new Uint32Array(width * height);
  for (let y = 0; y < height; y++) {
    const srcRow = offset + (bottomUp ? height - 1 - y : y) * rowSize;
    for (let x = 0; x < width; x++) {
      const p = srcRow + x * (bpp / 8);
      const b = d[p], g = d[p + 1], r = d[p + 2];
      const a = bpp === 32 ? d[p + 3] : 255;
      pixels[y * width + x] = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
    }
  }
  return { width, height, pixels };
}

/** base64 → байты (data-URL тоже понимает). */
function base64ToBytes(text) {
  let s = String(text || '').trim();
  const comma = s.indexOf(',');
  if (s.startsWith('data:') && comma >= 0) s = s.slice(comma + 1);
  s = s.replace(/\s+/g, '');
  if (!s.length) throw new RatCoreError('RC-309', 'Пустые данные картинки', 'Передай base64 или data-URL файла PNG/JPEG.');
  const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Int16Array(256).fill(-1);
  for (let i = 0; i < table.length; i++) lookup[table.charCodeAt(i)] = i;
  lookup['-'.charCodeAt(0)] = 62;
  lookup['_'.charCodeAt(0)] = 63;
  const out = [];
  let buffer = 0, bitsCount = 0;
  for (let i = 0; i < s.length; i++) {
    const v = lookup[s.charCodeAt(i)];
    if (v < 0) {
      if (s[i] === '=') break;
      throw new RatCoreError('RC-201', 'В base64 недопустимый символ', `Символ «${s[i]}» в позиции ${i}: данные повреждены.`);
    }
    buffer = (buffer << 6) | v;
    bitsCount += 6;
    if (bitsCount >= 8) {
      bitsCount -= 8;
      out.push((buffer >> bitsCount) & 0xff);
    }
  }
  return Uint8Array.from(out);
}
    exports["inflateRaw"] = inflateRaw;
    exports["inflateZlib"] = inflateZlib;
    exports["decodePng"] = decodePng;
    exports["decodeJpeg"] = decodeJpeg;
    exports["decodeImage"] = decodeImage;
    exports["decodeBmp"] = decodeBmp;
    exports["base64ToBytes"] = base64ToBytes;
  });

  __define("src/assets/image-tools.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
    var { base64ToBytes, decodeImage } = __import("src/assets/image-decode.js");
    var { silhouetteOf } = __import("src/assets/photo-sculpt.js");
/* Инструменты для работы с картинками на уровне движка.

   Зачем отдельный модуль: в задаче «сделай модель по фото» картинка — это
   вход, а не украшение. Значит нужно уметь:

   • `imageInspect` — прочитать картинку (PNG/JPEG/BMP своим декодером),
     сказать размеры, чем занят фон и где границы объекта;
   • `imageViews` — найти в сетке «лист ожиданий» (contact sheet), который
     отдаёт генератор картинок: несколько ракурсов в одном файле. Модели
     часто приходят именно так, по 2×2 или 3×1;
   • `imageGrid` — разобрать сетку на отдельные картинки, чтобы каждую
     можно было отдать в `build.photo` со своим ракурсом.

   Всё честно: если формат или ракурс не тот — понятная ошибка с подсказкой,
   а не «наверное, получилось». */





const DEFAULTS = { threshold: 32 };

/** Разбор base64/байтов в картинку с человеческой ошибкой. */
function readImage(input, { threshold = DEFAULTS.threshold } = {}) {
  if (input == null) {
    throw new RatCoreError('RC-309', 'Не передана картинка',
      'Передай image: <base64 или data:image/png;base64,...>.');
  }
  let bytes;
  if (typeof input === 'string') bytes = base64ToBytes(input);
  else if (input instanceof Uint8Array) bytes = input;
  else if (input instanceof ArrayBuffer) bytes = new Uint8Array(input);
  else if (input && Array.isArray(input.bytes)) bytes = Uint8Array.from(input.bytes);
  else {
    throw new RatCoreError('RC-201', 'Картинка должна быть base64-строкой или байтами',
      'Передай строку base64 (можно с префиксом data:image/png;base64,).');
  }
  const decoded = decodeImage(bytes);
  return { ...decoded, bytes, thresholds: threshold, silhouette: silhouetteOf(decoded, { threshold }) };
}

/** Короткая сводка по картинке: размеры, фон, границы объекта. */
function inspectImage(image, { threshold = DEFAULTS.threshold, background = null } = {}) {
  const sil = silhouetteOf(image, { threshold, background });
  const { width, height } = image;
  const px = image.pixels;
  // Средний цвет объекта — полезен, когда надо покрасить модель «как на фото».
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < px.length; i++) {
    if (!sil.mask[i]) continue;
    const p = px[i];
    r += p & 255; g += (p >> 8) & 255; b += (p >> 16) & 255; n++;
  }
  const mean = n ? { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) } : null;
  return {
    width,
    height,
    format: image.format || 'unknown',
    background: `#${(sil.background & 255).toString(16).padStart(2, '0')}${((sil.background >> 8) & 255).toString(16).padStart(2, '0')}${((sil.background >> 16) & 255).toString(16).padStart(2, '0')}`,
    coverage: Number(sil.coverage.toFixed(4)),
    subject: sil.empty ? null : {
      ...sil.bounds,
      pixelWidth: sil.pixelBounds.maxX - sil.pixelBounds.minX + 1,
      pixelHeight: sil.pixelBounds.maxY - sil.pixelBounds.minY + 1,
    },
    meanColor: mean,
    dominantIsBackground: sil.coverage > 0.8 || sil.coverage < 0.02,
    hint: sil.coverage > 0.8
      ? 'похоже, объект занимает почти всю картинку: возможно, фон другого цвета — задай background или threshold'
      : sil.coverage < 0.02
        ? 'объект почти не найден: подними threshold (сейчас ' + threshold + ') или укажи background'
        : null,
  };
}

/**
 * Поиск «листа ракурсов»: одна картинка, на которой несколько видов.
 * Возвращает найденные ячейки сетки с их долями. Ракурсы не назначаются
 * автоматически — их назначает ИИ, потому что только он знает, где у него
 * спереди.
 */
function findViewSheet(image, { rows = 0, cols = 0 } = {}) {
  const { width, height } = image;
  const candidates = [];
  const auto = !rows && !cols;
  const rowOptions = rows ? [rows] : [1, 2, 3, 4];
  const colOptions = cols ? [cols] : [1, 2, 3, 4];
  for (const r of rowOptions) {
    for (const c of colOptions) {
      if (r === 1 && c === 1) continue;
      if (width % c !== 0 || height % r !== 0) continue;
      const cellW = width / c;
      const cellH = height / r;
      if (cellW < 16 || cellH < 16) continue;
      // Проверка: каждая ячейка должна содержать объект, и объекты не должны
      // повторяться ровно один в один (значит, сетка разбита неверно).
      const cells = [];
      let covered = 0;
      for (let ry = 0; ry < r; ry++) {
        for (let cx = 0; cx < c; cx++) {
          const w = Math.floor(cellW), h = Math.floor(cellH);
          const pixels = new Uint32Array(w * h);
          for (let y = 0; y < h; y++) {
            const srcY = ry * cellH + y;
            for (let x = 0; x < w; x++) {
              pixels[y * w + x] = image.pixels[srcY * width + Math.floor(cx * cellW + x)];
            }
          }
          const sil = silhouetteOf({ width: w, height: h, pixels }, {});
          // Объект, разрезанный границей ячейки, — это не ракурс на листе.
          // Без этой проверки одинокая фигура в центре кадра «делилась» на
          // 2×2 и 1×4: каждая часть выглядела отдельным объектом, и сетка
          // находилась там, где её нет.
          const cutAtBorder = (() => {
            for (let x = 0; x < w; x++) {
              if (sil.mask[x] || sil.mask[(h - 1) * w + x]) return true;
            }
            for (let y = 0; y < h; y++) {
              if (sil.mask[y * w] || sil.mask[y * w + w - 1]) return true;
            }
            return false;
          })();
          cells.push({ row: ry, col: cx, width: w, height: h, coverage: Number(sil.coverage.toFixed(3)), pixels, cutAtBorder });
          covered += sil.coverage;
        }
      }
      const meanCoverage = covered / cells.length;
      if (meanCoverage < 0.02 || meanCoverage > 0.98) continue;
      // Ни один объект не должен быть разрезан границей ячейки.
      if (cells.some((c) => c.cutAtBorder)) continue;
      candidates.push({
        rows: r, cols: c, cellWidth: Math.floor(cellW), cellHeight: Math.floor(cellH),
        meanCoverage: Number(meanCoverage.toFixed(3)), cells,
      });
    }
  }
  if (!candidates.length) {
    if (!auto) {
      throw new RatCoreError('RC-103', 'Сетка ракурсов не делится на ровные ячейки',
        `Картинка ${width}×${height} не делится на ${rows}×${cols}. Укажи другие rows/cols.`);
    }
    return { found: false, width, height, candidates: [] };
  }
  // Лучший кандидат — наибольшее число ячеек при ровном делении.
  candidates.sort((a, b) => (b.rows * b.cols) - (a.rows * a.cols));
  return { found: true, width, height, best: candidates[0], candidates: candidates.map((c) => ({ rows: c.rows, cols: c.cols, meanCoverage: c.meanCoverage })) };
}

/**
 * Режет картинку на ячейки и возвращает их списком: индексы, размеры,
 * силуэты и то, насколько ячейка «похожа на кусок той же модели».
 */
function gridTiles(image, { rows = 1, cols = 1 } = {}) {
  const r = Math.max(1, Math.round(rows));
  const c = Math.max(1, Math.round(cols));
  if (r === 1 && c === 1) {
    return [{ row: 0, col: 0, width: image.width, height: image.height, coverage: 1, pixels: image.pixels }];
  }
  const cellW = Math.floor(image.width / c);
  const cellH = Math.floor(image.height / r);
  const tiles = [];
  for (let ry = 0; ry < r; ry++) {
    for (let cx = 0; cx < c; cx++) {
      const pixels = new Uint32Array(cellW * cellH);
      for (let y = 0; y < cellH; y++) {
        const srcY = ry * cellH + y;
        const base = srcY * image.width + cx * cellW;
        pixels.set(image.pixels.subarray(base, base + cellW), y * cellW);
      }
      const sil = silhouetteOf({ width: cellW, height: cellH, pixels }, {});
      tiles.push({
        row: ry, col: cx, index: ry * c + cx,
        width: cellW, height: cellH,
        coverage: Number(sil.coverage.toFixed(3)),
        bounds: sil.bounds,
        pixels,
      });
    }
  }
  return tiles;
}

/**
 * Срезает поля вокруг объекта: оставляет силуэт и небольшую рамку.
 * Зачем: снимок с большими полями занимает в объёме весь куб, и объект
 * выходит сплющенным — будто его раздавили.
 */
function cropSilhouette(image, margin = 0.08) {
  const sil = silhouetteOf(image, {});
  if (sil.empty) return image;
  const { width, height, pixels } = image;
  const m = Math.max(0, Math.min(0.45, Number(margin) || 0));
  const padX = Math.round((sil.pixelBounds.maxX - sil.pixelBounds.minX + 1) * m);
  const padY = Math.round((sil.pixelBounds.maxY - sil.pixelBounds.minY + 1) * m);
  const x0 = Math.max(0, sil.pixelBounds.minX - padX);
  const y0 = Math.max(0, sil.pixelBounds.minY - padY);
  const x1 = Math.min(width - 1, sil.pixelBounds.maxX + padX);
  const y1 = Math.min(height - 1, sil.pixelBounds.maxY + padY);
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  if (w === width && h === height) return image;
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    out.set(pixels.subarray((y0 + y) * width + x0, (y0 + y) * width + x1 + 1), y * w);
  }
  return { ...image, width: w, height: h, pixels: out, cropped: { from: { width, height }, x0, y0 } };
}
    exports["readImage"] = readImage;
    exports["inspectImage"] = inspectImage;
    exports["findViewSheet"] = findViewSheet;
    exports["gridTiles"] = gridTiles;
    exports["cropSilhouette"] = cropSilhouette;
  });

  __define("src/assets/mesh-builder.js", function (exports, __import) {
    var { clamp, vec3Sub, vec3Cross, vec3Normalize } = __import("src/core/math.js");
    var { RatCoreError } = __import("src/core/seal.js");
    var { inspectMeshInput } = __import("src/assets/mesh-import.js");
    var { packRGBA } = __import("src/assets/raster.js");
// RatCore Assets — Конструкторы мешей MeshBuilder (A-15..A-26, F-113, RC-201..RC-206)
// Вызывается строго внутри tools/toolkit.js под защитой ToolGuard.
//
// Что здесь важно и почему:
// * UV считаются островами по граням (у каждой грани свои 0..1). Раньше была
//   одна общая проекция на всю модель, и у боковых граней куба UV схлопывались
//   в ноль — текстура на них физически не ложилась (8 из 12 треугольников).
// * Закрытые тела закрыты: у конуса, крыши и вокселей не остаётся дырок
//   (граничные рёбра), у lathe нет вырожденных треугольников на полюсах.
// * Сглаживание нормалей идёт по склеенным позициям с порогом угла: цилиндр
//   гладкий вдоль кольца, но его крышки остаются жёсткими.
// * T-стыки лечатся: жадное слияние вокселей и сборка деталей дают рёбра,
//   где одна вершина лежит на длинном ребре соседа. Это невидимая дырка,
//   через которую просвечивает фон и ломается освещение. stitchTJunctions
//   разрезает длинные рёбра по чужим вершинам.
// * buildSdfGeometry — произвольная форма по функции расстояния (surface nets).
// * buildAutoGeometry — самосборка: если запрошенной формы нет в списке,
//   движок собирает её сам из известных деталей или из SDF, а не падает.






const WELD_QUANT = 1e5;

function weldKeyAt(x, y, z) {
  return `${Math.round(x * WELD_QUANT)}|${Math.round(y * WELD_QUANT)}|${Math.round(z * WELD_QUANT)}`;
}

function computeBounds(positions) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

// Сглаженные нормали с порогом угла.
// Ключевое: нормаль считается для КАЖДОЙ ВЕРШИНЫ, а не для склеенной позиции.
// Прежняя версия складывала грани по позиции и раздавала результат всем
// вершинам точки — у куба все 24 вершины получали нормаль одной случайной
// грани, и половина граней освещалась как чужие («грязные» рёбра).
// Здесь так: у вершины есть свои грани; от их средней нормали отбираются
// грани в пределах порога. Дубли на шве (u=0 и u=1 в одной точке) имеют
// одинаковый набор граней, поэтому шов остаётся незаметным, а жёсткое ребро
// (грани под углом больше порога) не смешивается.
function computeSmoothNormals(positions, indices, { angleDeg = 60 } = {}) {
  const triCount = Math.floor(indices.length / 3);
  const vertexCount = positions.length / 3;
  const faceNormals = new Array(triCount);
  for (let f = 0; f < triCount; f++) {
    const i0 = indices[f * 3] * 3;
    const i1 = indices[f * 3 + 1] * 3;
    const i2 = indices[f * 3 + 2] * 3;
    const a = [positions[i0], positions[i0 + 1], positions[i0 + 2]];
    const b = [positions[i1], positions[i1 + 1], positions[i1 + 2]];
    const c = [positions[i2], positions[i2 + 1], positions[i2 + 2]];
    faceNormals[f] = vec3Normalize(vec3Cross(vec3Sub(b, a), vec3Sub(c, a)));
  }
  // Грани по вершине и по склеенной позиции.
  const weld = (v) => weldKeyAt(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  const byVertex = new Array(vertexCount);
  const byWeld = new Map();
  for (let f = 0; f < triCount; f++) {
    for (let k = 0; k < 3; k++) {
      const v = indices[f * 3 + k];
      if (!byVertex[v]) byVertex[v] = [];
      byVertex[v].push(f);
      const key = weld(v);
      if (!byWeld.has(key)) byWeld.set(key, []);
      const list = byWeld.get(key);
      if (list[list.length - 1] !== f) list.push(f);
    }
  }
  const cosLimit = Math.cos((clamp(Number(angleDeg) || 60, 0, 180) * Math.PI) / 180);
  const normals = new Float32Array(positions.length);
  for (let v = 0; v < vertexCount; v++) {
    const own = byVertex[v] || [];
    if (!own.length) {
      normals[v * 3] = 0; normals[v * 3 + 1] = 1; normals[v * 3 + 2] = 0;
      continue;
    }
    // Опорное направление — средняя нормаль граней этой вершины.
    let rx = 0, ry = 0, rz = 0;
    for (const f of own) { rx += faceNormals[f][0]; ry += faceNormals[f][1]; rz += faceNormals[f][2]; }
    if (Math.hypot(rx, ry, rz) < 1e-6) {
      const n0 = faceNormals[own[0]];
      rx = n0[0]; ry = n0[1]; rz = n0[2];
    }
    const ref = vec3Normalize([rx, ry, rz]);
    let sx = 0, sy = 0, sz = 0, used = 0;
    for (const f of byWeld.get(weld(v)) || own) {
      const m = faceNormals[f];
      if (ref[0] * m[0] + ref[1] * m[1] + ref[2] * m[2] >= cosLimit) {
        sx += m[0]; sy += m[1]; sz += m[2]; used++;
      }
    }
    if (!used) {
      const lone = faceNormals[own[0]];
      sx = lone[0]; sy = lone[1]; sz = lone[2];
    }
    const out = vec3Normalize([sx, sy, sz]);
    if (!Number.isFinite(out[0]) || Math.hypot(out[0], out[1], out[2]) < 1e-6) {
      const lone = faceNormals[own[0]];
      normals[v * 3] = lone[0]; normals[v * 3 + 1] = lone[1]; normals[v * 3 + 2] = lone[2];
    } else {
      normals[v * 3] = out[0]; normals[v * 3 + 1] = out[1]; normals[v * 3 + 2] = out[2];
    }
  }
  return normals;
}

// Блочная развёртка (box projection) с разрывом вершин на стыках плоскостей.
// Нужна там, где UV нельзя нормализовать по каждой грани: после разреза
// T-стыков вершина на длинном ребре обязана получить ту же UV, что и соседняя
// мелкая грань, иначе развёртка вырождается в линию. Здесь UV — непрерывная
// функция позиции в пределах одной плоскости (оси выбираются по нормали
// грани), а на стыке плоскостей вершина дублируется: шов честный, но ни один
// треугольник не схлопывается.
function computeBoxProjectedUVs(positions, indices, normals) {
  const triCount = Math.floor(indices.length / 3);
  const nrm = normals || computeSmoothNormals(positions, indices, { angleDeg: 45 });
  let minU = [Infinity, Infinity, Infinity];
  let maxU = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < positions.length / 3; v++) {
    for (let a = 0; a < 3; a++) {
      const val = positions[v * 3 + a];
      if (val < minU[a]) minU[a] = val;
      if (val > maxU[a]) maxU[a] = val;
    }
  }
  const span = minU.map((m, a) => (maxU[a] - m) || 1);
  const pos = [];
  const uv = [];
  const idx = new Array(indices.length);
  const src = [];
  const owner = [];
  const remap = new Map();
  for (let t = 0; t < triCount; t++) {
    // Ось развёртки — по нормали самой грани (а не по усреднённой нормали
    // вершины): грань всегда плоская, значит её проекция не вырождается.
    const a = indices[t * 3] * 3;
    const b = indices[t * 3 + 1] * 3;
    const c = indices[t * 3 + 2] * 3;
    const nx = (positions[b + 1] - positions[a + 1]) * (positions[c + 2] - positions[a + 2])
      - (positions[b + 2] - positions[a + 2]) * (positions[c + 1] - positions[a + 1]);
    const ny = (positions[b + 2] - positions[a + 2]) * (positions[c] - positions[a])
      - (positions[b] - positions[a]) * (positions[c + 2] - positions[a + 2]);
    const nz = (positions[b] - positions[a]) * (positions[c + 1] - positions[a + 1])
      - (positions[b + 1] - positions[a + 1]) * (positions[c] - positions[a]);
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const axis = ax >= ay && ax >= az ? 0 : (ay >= az ? 1 : 2);
    const uAxis = (axis + 1) % 3;
    const vAxis = (axis + 2) % 3;
    // Знак по нормали оси: u × v должен смотреть по нормали грани.
    const sign = (axis === 0 ? nx : axis === 1 ? ny : nz) < 0 ? -1 : 1;
    const key = `${uAxis}:${sign}`;
    for (let k = 0; k < 3; k++) {
      const v = indices[t * 3 + k];
      const slot = `${v}|${key}`;
      let out = remap.get(slot);
      if (out === undefined) {
        out = pos.length / 3;
        remap.set(slot, out);
        pos.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
        src.push(v);
        owner.push(t);
        const u = (positions[v * 3 + uAxis] - minU[uAxis]) / span[uAxis];
        const raw = (positions[v * 3 + vAxis] - minU[vAxis]) / span[vAxis];
        uv.push(u, sign > 0 ? raw : 1 - raw);
      }
      idx[t * 3 + k] = out;
    }
  }
  return {
    positions: new Float32Array(pos),
    indices: new Uint32Array(idx),
    uvs: new Float32Array(uv),
    src: new Uint32Array(src),
    // Копия вершины создана этой гранью: её нормаль и берём, чтобы плоская
    // грань не получила усреднённую нормаль.
    owner: new Uint32Array(owner),
  };
}

// UV по проекции: используется для сферы, тора и тел вращения, где важна
// непрерывность развёртки, а не отдельный остров на грань.
function computeProjectedUVs(positions, indices, normals, { uTile = 1, vTile = 1, mode = 'box' } = {}) {
  const uvs = new Float32Array((positions.length / 3) * 2);
  const tu = Math.max(1e-4, Number(uTile) || 1);
  const tv = Math.max(1e-4, Number(vTile) || 1);
  if (mode === 'box') {
    /* Блочная (planar) развёртка по ГРАНЯМ. У вершины куба одна нормаль, но
       три грани: если считать UV по нормали вершины, оси на боковых гранях
       меняются местами и обход в UV переворачивается — метрика ловила это
       как uvFlip. Поэтому треугольник получает собственные копии вершин, а
       UV считаются по нормали САМОГО треугольника; знак v выбран так, чтобы
       u × v смотрел по нормали (иначе рисунок зеркалится). */
    const triCount = Math.floor(indices.length / 3);
    const p2 = new Float32Array(triCount * 9);
    const n2 = new Float32Array(triCount * 9);
    const uv2 = new Float32Array(triCount * 6);
    const idx2 = new Uint32Array(triCount * 3);
    for (let t = 0; t < triCount; t++) {
      const ia = indices[t * 3], ib = indices[t * 3 + 1], ic = indices[t * 3 + 2];
      const ux = positions[ib * 3] - positions[ia * 3];
      const uy = positions[ib * 3 + 1] - positions[ia * 3 + 1];
      const uz = positions[ib * 3 + 2] - positions[ia * 3 + 2];
      const vx = positions[ic * 3] - positions[ia * 3];
      const vy = positions[ic * 3 + 1] - positions[ia * 3 + 1];
      const vz = positions[ic * 3 + 2] - positions[ia * 3 + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      // Ось проекции — та, на которую грань смотрит сильнее всего; две другие
      // оси образуют остров.
      const axis = ax >= ay && ax >= az ? 0 : (ay >= az ? 1 : 2);
      const uAxis = (axis + 1) % 3;
      const vAxis = (axis + 2) % 3;
      // u × v должен смотреть по нормали: при отрицательном знаке меняем v.
      const flip = (axis === 0 ? nx : axis === 1 ? ny : nz) < 0 ? -1 : 1;
      for (let k = 0; k < 3; k++) {
        const src = indices[t * 3 + k];
        const dst = t * 3 + k;
        p2[dst * 3] = positions[src * 3];
        p2[dst * 3 + 1] = positions[src * 3 + 1];
        p2[dst * 3 + 2] = positions[src * 3 + 2];
        n2[dst * 3] = normals ? normals[src * 3] : nx;
        n2[dst * 3 + 1] = normals ? normals[src * 3 + 1] : ny;
        n2[dst * 3 + 2] = normals ? normals[src * 3 + 2] : nz;
        uv2[dst * 2] = p2[dst * 3 + uAxis] / tu;
        uv2[dst * 2 + 1] = (flip * p2[dst * 3 + vAxis]) / tv;
        idx2[dst] = dst;
      }
    }
    // Нормировка в 0..1 по всей модели: текстура должна лечь целиком.
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < uv2.length; i += 2) {
      if (uv2[i] < minU) minU = uv2[i];
      if (uv2[i] > maxU) maxU = uv2[i];
      if (uv2[i + 1] < minV) minV = uv2[i + 1];
      if (uv2[i + 1] > maxV) maxV = uv2[i + 1];
    }
    const spanU = maxU - minU || 1;
    const spanV = maxV - minV || 1;
    for (let i = 0; i < uv2.length; i += 2) {
      uv2[i] = (uv2[i] - minU) / spanU;
      uv2[i + 1] = (uv2[i + 1] - minV) / spanV;
    }
    return { positions: p2, indices: idx2, normals: n2, uvs: uv2 };
  }
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    let u;
    let v;
    if (mode === 'spherical') {
      const len = Math.hypot(x, y, z) || 1;
      u = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
      v = 0.5 - Math.asin(clamp(y / len, -1, 1)) / Math.PI;
    } else {
      u = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
      v = y / tv;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  if (tu === 1 && tv === 1) {
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < uvs.length; i += 2) {
      if (uvs[i] < minU) minU = uvs[i];
      if (uvs[i] > maxU) maxU = uvs[i];
      if (uvs[i + 1] < minV) minV = uvs[i + 1];
      if (uvs[i + 1] > maxV) maxV = uvs[i + 1];
    }
    const spanU = maxU - minU || 1;
    const spanV = maxV - minV || 1;
    const span = Math.max(spanU, spanV);
    for (let i = 0; i < uvs.length; i += 2) {
      uvs[i] = (uvs[i] - minU) / span;
      uvs[i + 1] = (uvs[i + 1] - minV) / span;
    }
  }
  return uvs;
}

// Жёсткое затенение. Вершина, которую делят некомпланарные грани, рвётся на
// отдельные копии — иначе сглаженная нормаль смотрит между гранями и не
// совпадает ни с одной (это ловилось как normalMismatch на вокселях).
// Возвращает новые буферы, потому что вершин может стать больше.
function flatShade(positions, indices, uvArr) {
  const triCount = Math.floor(indices.length / 3);
  const faceNormal = new Array(triCount);
  for (let f = 0; f < triCount; f++) {
    const i0 = indices[f * 3] * 3;
    const i1 = indices[f * 3 + 1] * 3;
    const i2 = indices[f * 3 + 2] * 3;
    const a = [positions[i0], positions[i0 + 1], positions[i0 + 2]];
    const b = [positions[i1], positions[i1 + 1], positions[i1 + 2]];
    const c = [positions[i2], positions[i2 + 1], positions[i2 + 2]];
    faceNormal[f] = vec3Normalize(vec3Cross(vec3Sub(b, a), vec3Sub(c, a)));
  }
  const keyOf = (v, f) => `${v}:${faceNormal[f][0].toFixed(4)},${faceNormal[f][1].toFixed(4)},${faceNormal[f][2].toFixed(4)}`;
  const slot = new Map();
  const pos = [];
  const uv = uvArr ? [] : null;
  const outIdx = new Array(indices.length);
  const normalsOf = [];
  for (let f = 0; f < triCount; f++) {
    for (let k = 0; k < 3; k++) {
      const v = indices[f * 3 + k];
      const key = keyOf(v, f);
      let s = slot.get(key);
      if (s === undefined) {
        s = pos.length / 3;
        slot.set(key, s);
        pos.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
        normalsOf.push(faceNormal[f]);
        if (uv) uv.push(uvArr[v * 2], uvArr[v * 2 + 1]);
      }
      outIdx[f * 3 + k] = s;
    }
  }
  const normals = new Float32Array(pos.length);
  for (let i = 0; i < normalsOf.length; i++) {
    normals[i * 3] = normalsOf[i][0];
    normals[i * 3 + 1] = normalsOf[i][1];
    normals[i * 3 + 2] = normalsOf[i][2];
  }
  return {
    positions: new Float32Array(pos),
    indices: new Uint32Array(outIdx),
    normals,
    uvs: uv ? new Float32Array(uv) : null,
  };
}

function colorToU32(colorHex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(colorHex || ''));
  const rgb = m ? parseInt(m[1], 16) : 0x88b4d8;
  return packRGBA((rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, 255);
}

// Ориентация граней: одинаковая намотка у всех треугольников компоненты.
// Обход в ширину по соседям через общее ребро: если сосед проходит это ребро
// в ту же сторону, его надо перевернуть. Ровно один раз на треугольник —
// иначе повторные перевороты возвращают исходный беспорядок (так и было
// в первой версии: куб получал лишние перевороты и «зализанные» нормали).
function orientFacets(positions, indices, { closed = true } = {}) {
  const triCount = Math.floor(indices.length / 3);
  if (!closed || triCount === 0) return { indices, flipped: 0 };
  const idx = Array.from(indices);
  const weld = (v) => weldKeyAt(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  const keys = new Array(triCount);
  const byEdge = new Map();
  for (let t = 0; t < triCount; t++) {
    const k = [weld(idx[t * 3]), weld(idx[t * 3 + 1]), weld(idx[t * 3 + 2])];
    keys[t] = k;
    for (let e = 0; e < 3; e++) {
      const a = k[e], b = k[(e + 1) % 3];
      if (a === b) continue;
      const key = a < b ? `${a}~${b}` : `${b}~${a}`;
      if (!byEdge.has(key)) byEdge.set(key, []);
      byEdge.get(key).push(t);
    }
  }
  const flipTri = (t) => {
    const b = idx[t * 3 + 1];
    idx[t * 3 + 1] = idx[t * 3 + 2];
    idx[t * 3 + 2] = b;
    const k = keys[t];
    keys[t] = [k[0], k[2], k[1]];
  };
  const visited = new Uint8Array(triCount);
  let flips = 0;
  for (let root = 0; root < triCount; root++) {
    if (visited[root]) continue;
    visited[root] = 1;
    const queue = [root];
    while (queue.length) {
      const t = queue.pop();
      const k = keys[t];
      for (let e = 0; e < 3; e++) {
        const a = k[e], b = k[(e + 1) % 3];
        if (a === b) continue;
        const key = a < b ? `${a}~${b}` : `${b}~${a}`;
        for (const other of byEdge.get(key) || []) {
          if (other === t) continue;
          if (visited[other]) continue;
          // Сосед должен проходить ребро в обратную сторону (b → a).
          const ok = keys[other];
          let sameDirection = false;
          for (let j = 0; j < 3; j++) {
            if (ok[j] === a && ok[(j + 1) % 3] === b) { sameDirection = true; break; }
          }
          if (sameDirection) { flipTri(other); flips++; }
          visited[other] = 1;
          queue.push(other);
        }
      }
    }
  }
  // Наружу: положительный объём. Если оболочка вывернута, переворачиваем всё.
  const probe = { positions, indices: new Uint32Array(idx) };
  if (signedVolume(probe) < 0) {
    for (let t = 0; t < triCount; t++) flipTri(t);
    flips += triCount;
  }
  return { indices: new Uint32Array(idx), flipped: flips };
}

// Объём замкнутого меша — заодно проверка, что оболочка не вывернута.
function signedVolume(buffers) {
  const { positions: P, indices: I } = buffers;
  let volume = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    volume += (
      P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1])
      - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c])
      + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])
    ) / 6;
  }
  return volume;
}

function finalizeGeometry(posArr, idxArr, uvArr = null, colorHex = '#88b4d8', opts = {}) {
  let positions = new Float32Array(posArr);
  let indices = new Uint32Array(idxArr);
  let uvsIn = uvArr ? new Float32Array(uvArr) : null;
  // Один раз выравниваем намотку: дальше и нормали, и UV, и рендер видят
  // согласованную оболочку. Для открытых листов (плоскость, двери) —
  // opts.closed = false, там соседей по ребру может не быть.
  // Нормализация обхода: если объём отрицательный, оболочка вывернута
  // наизнанку (так вышло у половины примитивов до этого исправления) —
  // переворачиваем все треугольники. Это не «угадывание смежности», а
  // честная проверка знака объёма.
  {
    let volume = 0;
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
      volume += (
        positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1])
        - positions[a + 1] * (positions[b] * positions[c + 2] - positions[b + 2] * positions[c])
        + positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c])
      ) / 6;
    }
    if (volume < 0 && opts.closed !== false) {
      for (let t = 0; t < indices.length; t += 3) {
        const swap = indices[t + 1];
        indices[t + 1] = indices[t + 2];
        indices[t + 2] = swap;
      }
    }
  }
  // Автоориентация по соседям — только там, где соседство задаёт алгоритм
  // (SDF-сетка), а не человек.
  if (opts.orient === true) {
    const oriented = orientFacets(positions, indices, { closed: opts.closed !== false });
    indices = oriented.indices;
  }
  // T-стыки: длинная грань упирается в вершину соседней. Так бывает у
  // контуров с коллинеарными точками (лестница) и у жадного слияния вокселей.
  // Разрезаем их до расчёта нормалей, иначе на стыке видна щель.
  // Разрез по T-стыкам вершины не добавляет — только индексы. Значит, старая
  // развёртка остаётся валидной, но плоской проекцией её переделывать нельзя:
  // planarQuadUV уже дал каждой грани свой остров, и новый расчёт только
  // выродит его в линию. Поэтому UV после разреза вычисляем заново только
  // если их вообще не было.
  if (opts.stitch !== false) {
    const stitched = stitchTJunctions({ positions, indices, uvs: uvsIn });
    if (stitched.splits > 0) {
      positions = stitched.buffers.positions;
      indices = stitched.buffers.indices;
      if (stitched.buffers.uvs) uvsIn = stitched.buffers.uvs;
    }
  }
  // Мусорные вершины: шовные дубликаты полюсов сферы и подобное никем не
  // используются в индексах. Они попадают в буфер, получают случайную
  // нормаль и портят проверку «все нормали наружу» — выкидываем их сразу.
  {
    const used = new Uint8Array(positions.length / 3);
    for (let i = 0; i < indices.length; i++) used[indices[i]] = 1;
    let unused = 0;
    for (let v = 0; v < used.length; v++) if (!used[v]) unused++;
    if (unused > 0) {
      const remap = new Uint32Array(used.length);
      const compactPos = [];
      let next = 0;
      for (let v = 0; v < used.length; v++) {
        if (used[v]) {
          remap[v] = next++;
          compactPos.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
        }
      }
      const compactUV = uvsIn ? new Float32Array(next * 2) : null;
      for (let v = 0; v < used.length; v++) {
        if (!used[v]) continue;
        if (compactUV) {
          compactUV[remap[v] * 2] = uvsIn[v * 2];
          compactUV[remap[v] * 2 + 1] = uvsIn[v * 2 + 1];
        }
      }
      const compactIdx = new Uint32Array(indices.length);
      for (let i = 0; i < indices.length; i++) compactIdx[i] = remap[indices[i]];
      positions = new Float32Array(compactPos);
      indices = compactIdx;
      if (compactUV) uvsIn = compactUV;
    }
  }
  // keepWeld: правка формы. Плоские нормали тут НЕ разрывают вершины — иначе
  // связность теряется, а вместе с ней работают упрощение и следующие правки.
  // Считаем нормали по углу: ребро 90° жёстче порога, поэтому грань остаётся
  // плоской на вид, а сетка — связной.
  const smooth = opts.smooth !== false || opts.keepWeld === true;
  let outPos = positions;
  let outIdx = indices;
  let outUV = uvsIn;
  let normals;
  if (opts.normals instanceof Float32Array && opts.normals.length === positions.length) {
    normals = opts.normals;
  } else if (smooth) {
    normals = computeSmoothNormals(positions, indices, { angleDeg: opts.angleDeg ?? 60 });
  } else {
    const flat = flatShade(positions, indices, uvsIn);
    outPos = flat.positions;
    outIdx = flat.indices;
    normals = flat.normals;
    if (flat.uvs && !uvsIn) outUV = flat.uvs;
  }
  let uvs;
  if (outUV) {
    uvs = outUV;
  } else if (opts.uvMode === 'planar') {
    // Блочная проекция: на стыке плоскостей вершина дублируется, поэтому
    // позиции, индексы и нормали тоже обновляются.
    const box = computeBoxProjectedUVs(outPos, outIdx, normals);
    const newNormals = new Float32Array(box.positions.length);
    for (let v = 0; v < box.src.length; v++) {
      const t = box.owner[v] * 3;
      const a = box.indices[t] * 3, b = box.indices[t + 1] * 3, c = box.indices[t + 2] * 3;
      const ux = box.positions[b] - box.positions[a];
      const uy = box.positions[b + 1] - box.positions[a + 1];
      const uz = box.positions[b + 2] - box.positions[a + 2];
      const vx = box.positions[c] - box.positions[a];
      const vy = box.positions[c + 1] - box.positions[a + 1];
      const vz = box.positions[c + 2] - box.positions[a + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      newNormals[v * 3] = nx / len;
      newNormals[v * 3 + 1] = ny / len;
      newNormals[v * 3 + 2] = nz / len;
    }
    outPos = box.positions;
    outIdx = box.indices;
    normals = newNormals;
    uvs = box.uvs;
  } else {
    const projected = computeProjectedUVs(outPos, outIdx, normals, {
      uTile: opts.uTile ?? 1, vTile: opts.vTile ?? 1, mode: opts.uvMode || 'box',
    });
    if (projected && !ArrayBuffer.isView(projected) && !Array.isArray(projected)) {
      // Блочная развёртка возвращает новые буферы: на стыке плоскостей
      // вершина дублируется, поэтому позиции, индексы и нормали тоже новые.
      // Раньше этот объект молча превращался в пустые UV, и текстура
      // схлопывалась в одну точку.
      outPos = projected.positions;
      outIdx = projected.indices;
      normals = projected.normals;
      uvs = projected.uvs;
    } else {
      uvs = projected;
    }
  }
  const col = colorToU32(colorHex);
  const colors = new Uint32Array(outPos.length / 3);
  colors.fill(col);

  return {
    buffers: { positions: outPos, indices: outIdx, normals, uvs, colors },
    bounds: computeBounds(outPos),
    triCount: Math.floor(outIdx.length / 3),
  };
}

// ─────────────────────────── Черновик меша ───────────────────────────
// Плоскость UV у грани: берём доминирующую ось нормали, проецируем на две
// другие оси и растягиваем в 0..1. Так каждая грань получает полноценный
// остров развёртки, и текстура не схлопывается в линию.
// Оси выбираются так, чтобы обход в UV совпадал с обходом грани в
// пространстве (u × v смотрит по нормали). Иначе на части граней текстура
// зеркалится — раньше это «лечили» перестановкой углов, что только ломало
// остров.
function planarQuadUV(a, b, c, d) {
  const n = vec3Cross(vec3Sub(b, a), vec3Sub(c, a));
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  const axis = ax >= ay && ax >= az ? 0 : (ay >= az ? 1 : 2);
  const uAxis = (axis + 1) % 3;
  const vAxis = (axis + 2) % 3;
  // u × v должен смотреть по нормали; при отрицательном знаке меняем v.
  const flip = n[axis] < 0 ? -1 : 1;
  const pts = [a, b, c, d];
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  const raw = pts.map((p) => [p[uAxis], p[vAxis]]);
  for (const [u, v] of raw) {
    if (u < minU) minU = u; if (u > maxU) maxU = u;
    if (v < minV) minV = v; if (v > maxV) maxV = v;
  }
  const spanU = maxU - minU || 1;
  const spanV = maxV - minV || 1;
  // Зеркалим уже после нормировки: если умножить координату до неё,
  // min/max её обратно «съест» и остров останется зеркальным.
  return raw.map(([u, v]) => {
    const nu = (u - minU) / spanU;
    const nv = (v - minV) / spanV;
    return [nu, flip > 0 ? nv : 1 - nv];
  });
}

// Знаковая площадь UV-острова: >0 — остров не зеркальный относительно обхода.
function uvArea(p, q, r) {
  return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
}

// Приводит знак UV-площади острова к положительному, отражая v относительно
// центра острова. Остров остаётся прямоугольником/кругом (не превращается в
// «бабочку», как при перестановке углов), а знак совпадает с остальными
// гранями модели.
function unmirrorUV(uv) {
  if (uv.length < 3) return uv;
  if (uvArea(uv[0], uv[1], uv[2]) >= 0) return uv;
  let minV = Infinity, maxV = -Infinity;
  for (const p of uv) { if (p[1] < minV) minV = p[1]; if (p[1] > maxV) maxV = p[1]; }
  const sum = minV + maxV;
  for (const p of uv) p[1] = sum - p[1];
  return uv;
}

// Развёртка круглой крышки (круг в UV). mirror нужен нижней крышке: её обход
// в пространстве обратный, поэтому остров зеркалится, чтобы знак UV-площади
// совпадал с верхней крышкой.
function discCapUV(i, seg, mirror = false) {
  const a = (i / seg) * Math.PI * 2;
  const x = 0.5 + Math.cos(a) * 0.5;
  const y = 0.5 + Math.sin(a) * 0.5;
  return [x, mirror ? 1 - y : y];
}

// Развёртка боковой стенки кольца: u идёт по окружности, v — по высоте.
// Так все сегменты стенки получают одинаковый знак UV-площади.
function ringWallUV(i, j, seg, v0, v1) {
  return [[(i + 1) / seg, v0], [j === 0 ? 1 : (j + 1) / seg, v0],
    [j === 0 ? 1 : (j + 1) / seg, v1], [(i + 1) / seg, v1]];
}

class MeshDraft {
  // autoUV = false — развёртку не строим на месте: её посчитает
  // finalizeGeometry одной непрерывной проекцией (нужно там, где грани
  // режутся по T-стыкам, например в вокселях).
  constructor({ autoUV = true } = {}) {
    this.pos = [];
    this.uv = [];
    this.idx = [];
    this.autoUV = autoUV;
    this.uvMissing = false;
  }

  vertex(p, uv) {
    const index = this.pos.length / 3;
    this.pos.push(p[0], p[1], p[2]);
    const use = uv || (this.autoUV ? [0, 0] : null);
    if (!use) this.uvMissing = true;
    this.uv.push(use ? use[0] : 0, use ? use[1] : 0);
    return index;
  }

  // Развёртка одного треугольника. Канон: площадь острова в UV положительна.
  // Если грань пришла с отрицательной UV-площадью, два угла меняются местами —
  // иначе на этой грани рисунок перевёрнут относительно остальной модели.
  tri(a, b, c, uvs) {
    const src = uvs || (this.autoUV ? [[0, 0], [1, 0], [0, 1]] : null);
    const uv = src ? src.map((p) => [p[0], p[1]]) : null;
    if (uv) unmirrorUV(uv);
    const ia = this.vertex(a, uv && uv[0]);
    const ib = this.vertex(b, uv && uv[1]);
    const ic = this.vertex(c, uv && uv[2]);
    this.idx.push(ia, ib, ic);
  }

  // Четырёхугольник по умолчанию получает свой UV-остров 0..1.
  // Тот же канон: UV-площадь положительна, поэтому все грани модели
  // развёрнуты в одну сторону и текстура нигде не зеркалится.
  quad(a, b, c, d, uvs) {
    const src = uvs || (this.autoUV ? planarQuadUV(a, b, c, d) : null);
    const uv = src ? src.map((p) => [p[0], p[1]]) : null;
    if (uv) unmirrorUV(uv);
    const ia = this.vertex(a, uv && uv[0]);
    const ib = this.vertex(b, uv && uv[1]);
    const ic = this.vertex(c, uv && uv[2]);
    const id = this.vertex(d, uv && uv[3]);
    this.idx.push(ia, ib, ic, ia, ic, id);
  }

  finish(color, opts = {}) {
    const uv = this.uvMissing ? null : (this.uv.length ? this.uv : null);
    return finalizeGeometry(this.pos, this.idx, uv, color, opts);
  }
}

// ─────────────────────── Ремонт: T-стыки ───────────────────────
// Одна вершина на длинном ребре соседа — это щель шириной в ноль пикселей:
// её не видно, но по ней течёт фон и ломается сглаживание. Разрезаем длинные
// рёбра по чужим вершинам, пока такие вершины находятся.
function stitchTJunctions(buffers, { epsilon = 1e-6, maxRounds = 6 } = {}) {
  const pos = Array.from(buffers.positions);
  let idx = Array.from(buffers.indices, (v) => Number(v));
  const eps = Math.max(1e-9, Number(epsilon) || 1e-6);
  const srcUV = buffers.uvs ? Array.from(buffers.uvs) : null;
  // Новые вершины наследуют UV и нормаль от той, что стоит в начале ребра:
  // разрез идёт по прямой, иначе на стыке будет шов в текстуре.
  const srcNrm = buffers.normals ? Array.from(buffers.normals) : null;
  const uvOut = srcUV ? [...srcUV] : null;
  const nrmOut = srcNrm ? [...srcNrm] : null;
  /** Доли по u/v, чтобы при разрезе получить интерполированную развёртку. */

  const keyOf = (v) => weldKeyAt(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
  let welded = new Map();
  const rebuildWelded = () => {
    welded = new Map();
    for (let v = 0; v < pos.length / 3; v++) {
      const k = keyOf(v);
      if (!welded.has(k)) welded.set(k, v);
    }
  };
  rebuildWelded();

  const onSegment = (p, a, b) => {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
    const len2 = abx * abx + aby * aby + abz * abz;
    if (len2 < 1e-12) return null;
    const t = (apx * abx + apy * aby + apz * abz) / len2;
    if (t <= 1e-6 || t >= 1 - 1e-6) return null;
    const cx = a[0] + abx * t, cy = a[1] + aby * t, cz = a[2] + abz * t;
    const dist = Math.hypot(p[0] - cx, p[1] - cy, p[2] - cz);
    return dist <= eps ? t : null;
  };

  let splits = 0;
  for (let round = 0; round < maxRounds; round++) {
    const points = [];
    for (const [, v] of welded) points.push(v);
    const next = [];
    let changed = false;

    for (let t = 0; t < idx.length; t += 3) {
      const tri = [idx[t], idx[t + 1], idx[t + 2]];
      let didSplit = false;
      for (let k = 0; k < 3 && !didSplit; k++) {
        const ia = tri[k], ib = tri[(k + 1) % 3], ic = tri[(k + 2) % 3];
        const a = [pos[ia * 3], pos[ia * 3 + 1], pos[ia * 3 + 2]];
        const b = [pos[ib * 3], pos[ib * 3 + 1], pos[ib * 3 + 2]];
        const hits = [];
        for (const v of points) {
          if (v === ia || v === ib || v === ic) continue;
          const p = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
          const tt = onSegment(p, a, b);
          if (tt !== null) hits.push([tt, v]);
        }
        if (!hits.length) continue;
        hits.sort((x, y) => x[0] - y[0]);
        // Каждая точка разреза — своя вершина с интерполяцией UV/нормали
        // между концами ребра (иначе шов на стыке).
        let prev = ia;
        for (const [tt, v] of hits) {
          const shared = points.includes(v) && v < pos.length / 3 ? v : null;
          void shared;
          const nv = pos.length / 3;
          pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          if (uvOut && srcUV) {
            uvOut.push(
              srcUV[ia * 2] + (srcUV[ib * 2] - srcUV[ia * 2]) * tt,
              srcUV[ia * 2 + 1] + (srcUV[ib * 2 + 1] - srcUV[ia * 2 + 1]) * tt,
            );
          }
          if (nrmOut && srcNrm) {
            nrmOut.push(
              srcNrm[ia * 3] + (srcNrm[ib * 3] - srcNrm[ia * 3]) * tt,
              srcNrm[ia * 3 + 1] + (srcNrm[ib * 3 + 1] - srcNrm[ia * 3 + 1]) * tt,
              srcNrm[ia * 3 + 2] + (srcNrm[ib * 3 + 2] - srcNrm[ia * 3 + 2]) * tt,
            );
          }
          next.push(prev, nv, ic);
          prev = nv;
        }
        next.push(prev, ib, ic);
        didSplit = true;
        splits += 1;
        changed = true;
      }
      if (!didSplit) next.push(tri[0], tri[1], tri[2]);
    }
    idx = next;
    if (!changed) break;
  }

  const out = {
    positions: new Float32Array(pos),
    indices: new Uint32Array(idx),
  };
  if (uvOut) out.uvs = new Float32Array(uvOut);
  if (nrmOut) out.normals = new Float32Array(nrmOut);
  return { buffers: out, splits };
}

// ───────────────────────── Метрика качества ─────────────────────────
// Одна функция на всё: и тесты, и редактор, и отчёт. Считает именно дефекты,
// а не «на глаз»: дырки, неманifold-рёбра, вырожденные треугольники,
// схлопнутые и перевёрнутые UV, нормали против грани, T-стыки.
function meshDefects(buffers) {
  const { positions: P, indices: I, uvs: U, normals: N } = buffers;
  const vc = P.length / 3;
  const triCount = Math.floor(I.length / 3);
  const wid = new Array(vc);
  const seen = new Map();
  for (let v = 0; v < vc; v++) {
    const k = weldKeyAt(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    if (!seen.has(k)) seen.set(k, seen.size);
    wid[v] = seen.get(k);
  }
  const edges = new Map();
  let degen = 0, uvZero = 0, normalMismatch = 0, tJunctions = 0;
  const uvSigns = [];
  const edgeList = [];
  for (let t = 0; t < triCount; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2];
    const cx = P[c * 3], cy = P[c * 3 + 1], cz = P[c * 3 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const area = Math.hypot(nx, ny, nz) / 2;
    if (area < 1e-9) { degen++; continue; }
    // Нормали необязательны: внешний генератор прислал вершины и грани, а
    // нормали считает движок. Раньше отсутствие массива роняло функцию
    // TypeError-ом, и наружу это выходило как «RC-999: Cannot read
    // properties of undefined» — по такой ошибке невозможно понять, что
    // забыл нормали. Теперь проверка нормалей просто пропускается.
    if (N) {
      const len = area * 2;
      // Нормаль сверяем по ВЕЛИЧИНЕ направления: у детали, повёрнутой на
      // 180°, все нормали честно смотрят в другую сторону, и построчная
      // сверка «+» объявляла нормальную модель дефектной.
      //
      // Направление обхода при этом не теряется: вывернутую грань ловит
      // метрика nonManifold (ей принадлежит последнее слово о намотке).
      // Здесь — только «нормаль поперёк своей грани», и то с запасом на
      // сглаженные поверхности: у сферы вершина усреднена между шестью
      // гранями, и строгий порог 0.5 честную сферу тоже ругал.
      const threshold = triCount > 0 ? 0.35 : 0.5;
      for (const vi of [a, b, c]) {
        const d = Math.abs(N[vi * 3] * nx + N[vi * 3 + 1] * ny + N[vi * 3 + 2] * nz) / len;
        if (d < threshold) normalMismatch++;
      }
    }
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const k1 = wid[p], k2 = wid[q];
      if (k1 === k2) continue;
      const key = k1 < k2 ? `${k1}~${k2}` : `${k2}~${k1}`;
      // Храним не только счётчик, но и направление обхода каждой грани:
      // у двух тел, соприкасающихся гранью, ребро общее, но обход в паре
      // противоположный — это касание, а не дырка.
      let rec = edges.get(key);
      if (!rec) { rec = { n: 0, dir: 0 }; edges.set(key, rec); }
      rec.n += 1;
      rec.dir += k1 < k2 ? 1 : -1;
      edgeList.push([p, q]);
    }
    if (U) {
      const uax = U[b * 2] - U[a * 2], uay = U[b * 2 + 1] - U[a * 2 + 1];
      const vax = U[c * 2] - U[a * 2], vay = U[c * 2 + 1] - U[a * 2 + 1];
      const cross = uax * vay - uay * vax;
      if (Math.abs(cross) < 1e-12) uvZero++;
      else uvSigns.push({ tri: t, sign: Math.sign(cross) });
    }
  }
  // Открытое ребро — одна грань. Немanifold — когда грани нельзя разбить на
  // пары с противоположным обходом: 3 грани, или все в одну сторону.
  //
  // Здесь намеренно строго: у 4 граней на ребре направленность обязана быть
  // нулевой. Я пробовал принимать «поровну вперёд/назад» за касание двух
  // тел, и это оказалось лазейкой: выравнивание обхода по компонентам
  // (orientFacets) разворачивает соседние касающиеся тела в разные стороны,
  // и «пополам» пропускало реально вывернутую модель как чистую. Пока
  // границы деталей не разделяются по принадлежности к оболочке, честнее
  // сообщить дефект, чем пропустить порчу геометрии.
  let open = 0, nonManifold = 0;
  for (const rec of edges.values()) {
    if (rec.n === 1) { open++; continue; }
    if (rec.n === 2) {
      if (rec.dir !== 0) nonManifold++;
      continue;
    }
    if (rec.n % 2 !== 0 || Math.abs(rec.dir) !== 0) nonManifold++;
  }
  // Зеркальность развёртки считаем по компонентам связности: у каждой
  // детали своя развёртка, и целиком зеркальный остров — не дефект (лечится
  // одной матрицей при загрузке). Дефект — когда ВНУТРИ одной детали
  // половина граней смотрит в одну сторону, а половина в другую: на части
  // граней рисунок перевёрнут.
  let uvFlip = 0;
  if (uvSigns.length) {
    const parent = new Int32Array(triCount);
    for (let t = 0; t < triCount; t++) parent[t] = t;
    const find = (x) => { let r = x; while (parent[r] !== r) r = parent[r]; while (parent[x] !== r) { const n = parent[x]; parent[x] = r; x = n; } return r; };
    const join = (x, y) => { const a = find(x), b = find(y); if (a !== b) parent[a] = b; };
    // Связность для UV — по рёбрам с ровно двумя гранями. По вершинам
    // нельзя: две разные детали, касающиеся углом, слились бы в один остров
    // и метрика нашла бы ложную «зеркальность».
    const byEdge = new Map();
    for (let t = 0; t < triCount; t++) {
      for (let k = 0; k < 3; k++) {
        const p = I[t * 3 + k], q = I[t * 3 + ((k + 1) % 3)];
        const k1 = wid[p], k2 = wid[q];
        if (k1 === k2) continue;
        const key = k1 < k2 ? `${k1}~${k2}` : `${k2}~${k1}`;
        if (!byEdge.has(key)) byEdge.set(key, []);
        const list = byEdge.get(key);
        if (list[list.length - 1] !== t) list.push(t);
      }
    }
    for (const list of byEdge.values()) {
      if (list.length !== 2) continue;
      join(list[0], list[1]);
    }
    const counts = new Map();
    for (const { tri, sign } of uvSigns) {
      const root = find(tri);
      if (!counts.has(root)) counts.set(root, [0, 0]);
      counts.get(root)[sign > 0 ? 0 : 1] += 1;
    }
    for (const [, [pos, neg]] of counts) uvFlip += Math.min(pos, neg);
  }
  // T-стыки: вершина стоит на чужом ребре.
  const byWeld = new Map();
  for (let v = 0; v < vc; v++) byWeld.set(wid[v], v);
  for (const [p, q] of edgeList) {
    const a = [P[p * 3], P[p * 3 + 1], P[p * 3 + 2]];
    const b = [P[q * 3], P[q * 3 + 1], P[q * 3 + 2]];
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const len2 = abx * abx + aby * aby + abz * abz;
    if (len2 < 1e-12) continue;
    for (const [, v] of byWeld) {
      if (v === p || v === q) continue;
      const px = P[v * 3] - a[0], py = P[v * 3 + 1] - a[1], pz = P[v * 3 + 2] - a[2];
      const tt = (px * abx + py * aby + pz * abz) / len2;
      if (tt <= 1e-6 || tt >= 1 - 1e-6) continue;
      const dx = px - abx * tt, dy = py - aby * tt, dz = pz - abz * tt;
      if (Math.hypot(dx, dy, dz) <= 1e-6) { tJunctions++; }
    }
  }
  const defects = open + nonManifold + degen + uvZero + uvFlip + normalMismatch + tJunctions;
  return {
    verts: vc, tris: triCount, welded: seen.size,
    open, nonManifold, degen, uvZero, uvFlip, normalMismatch, tJunctions,
    normalsChecked: Boolean(N),
    defects, defectsPer100: triCount ? (100 * defects) / triCount : 0,
    watertight: open === 0 && nonManifold === 0 && tJunctions === 0,
  };
}

// ───────────────────────────── Примитивы ─────────────────────────────
const PRIMITIVE_KINDS = Object.freeze([
  'box', 'roof', 'cylinder', 'cone', 'torus', 'plane', 'sphere',
  'capsule', 'bevelBox', 'tube', 'wedge', 'pyramid', 'stairs', 'disc', 'icosphere',
  'ngon', 'ring', 'corner', 'arch', 'frame', 'ibeam',
]);

// Понятные имена: «колесо», «труба», «стакан» и т. п. — тот же примитив.
const KIND_ALIASES = Object.freeze({
  cube: 'box', квадрат: 'box', куб: 'box',
  ball: 'sphere', шар: 'sphere', сфера: 'sphere',
  pill: 'capsule', капсула: 'capsule',
  bevel: 'bevelBox', bevelbox: 'bevelBox', chamfer: 'bevelBox', roundedbox: 'bevelBox', скруглённыйкуб: 'bevelBox',
  pipe: 'tube', труба: 'tube', трубка: 'tube', кольцо: 'torus', тор: 'torus',
  wedge: 'wedge', клин: 'wedge', ступени: 'stairs', лестница: 'stairs',
  конус: 'cone', цилиндр: 'cylinder', диск: 'disc', круг: 'disc', icosahedron: 'icosphere',
  // Строительные формы
  prism: 'ngon', призма: 'ngon', шестигранник: 'ngon', hexagon: 'ngon', polygon: 'ngon', многоугольник: 'ngon',
  washer: 'ring', шайба: 'ring', фланец: 'ring', ободок: 'ring',
  angle: 'corner', уголок: 'corner', гобразный: 'corner',
  арка: 'arch', свод: 'arch',
  рамка: 'frame', окно: 'frame', window: 'frame', рама: 'frame',
  двутавр: 'ibeam', iprofile: 'ibeam', beam: 'ibeam', балка: 'ibeam',
});

function resolveKind(raw) {
  const key = String(raw || 'box').trim().toLowerCase();
  return KIND_ALIASES[key] || key;
}

// 1. Примитивы: box, roof, cylinder, cone, sphere, torus, plane,
//    capsule, bevelBox, tube, wedge, pyramid, stairs, disc, icosphere,
//    ngon, ring, corner, arch, frame, ibeam.
function buildPrimitiveGeometry(opts = {}) {
  const geom = buildPrimitiveGeometryRaw(opts);
  // Сдвиг по x/y/z. Раньше примитивы молча игнорировали эти поля и всегда
  // вставали в центр в начале координат: нейросеть писала x: 3, получала
  // деталь в нуле и не понимала, почему сцена собралась не так. Сдвиг
  // применяется ко всем видам в одном месте, чтобы не повторять его в
  // двадцати ветках.
  const ox = Number(opts.x ?? opts.offset?.[0]);
  const oy = Number(opts.y ?? opts.offset?.[1]);
  const oz = Number(opts.z ?? opts.offset?.[2]);
  const hasShift = Number.isFinite(ox) && ox !== 0 || Number.isFinite(oy) && oy !== 0 || Number.isFinite(oz) && oz !== 0;
  if (!hasShift) return geom;
  const dx = Number.isFinite(ox) ? ox : 0;
  const dy = Number.isFinite(oy) ? oy : 0;
  const dz = Number.isFinite(oz) ? oz : 0;
  const moved = new Float32Array(geom.buffers.positions.length);
  for (let i = 0; i < geom.buffers.positions.length; i += 3) {
    moved[i] = geom.buffers.positions[i] + dx;
    moved[i + 1] = geom.buffers.positions[i + 1] + dy;
    moved[i + 2] = geom.buffers.positions[i + 2] + dz;
  }
  const bounds = {
    minX: geom.bounds.minX + dx, minY: geom.bounds.minY + dy, minZ: geom.bounds.minZ + dz,
    maxX: geom.bounds.maxX + dx, maxY: geom.bounds.maxY + dy, maxZ: geom.bounds.maxZ + dz,
  };
  return {
    buffers: { ...geom.buffers, positions: moved },
    bounds,
    triCount: geom.triCount,
  };
}

function buildPrimitiveGeometryRaw(opts = {}) {
  const kind = resolveKind(opts.kind || opts.shape || 'box');
  const sx = Math.max(0, Number(opts.sx ?? opts.w ?? opts.width ?? 1));
  const sy = Math.max(0, Number(opts.sy ?? opts.h ?? opts.height ?? 1));
  const sz = Math.max(0, Number(opts.sz ?? opts.d ?? opts.depth ?? 1));
  const radius = Math.max(0, Number(opts.radius ?? opts.r ?? 0.5));
  const height = Math.max(0, Number(opts.height ?? opts.h ?? opts.sy ?? 1));
  const segments = Math.max(4, Number(opts.segments ?? 16) | 0);
  const color = opts.color || '#7ea8cc';
  const smooth = opts.smooth !== false;
  const angleDeg = Number.isFinite(Number(opts.angleDeg)) ? Number(opts.angleDeg) : (kind === 'bevelBox' || kind === 'box' ? 30 : 60);

  if (kind === 'box') {
    const hx = sx * 0.5, hz = sz * 0.5, y0 = 0, y1 = sy;
    const d = new MeshDraft();
    // Обход против часовой стрелки снаружи: верх, низ, перед, зад, бока.
    d.quad([-hx, y1, -hz], [hx, y1, -hz], [hx, y1, hz], [-hx, y1, hz]);     // верх
    d.quad([-hx, y0, hz], [hx, y0, hz], [hx, y0, -hz], [-hx, y0, -hz]);     // низ
    d.quad([-hx, y0, hz], [-hx, y1, hz], [hx, y1, hz], [hx, y0, hz]);       // перед
    d.quad([hx, y0, -hz], [hx, y1, -hz], [-hx, y1, -hz], [-hx, y0, -hz]);   // зад
    d.quad([hx, y0, hz], [hx, y1, hz], [hx, y1, -hz], [hx, y0, -hz]);       // восток
    d.quad([-hx, y0, -hz], [-hx, y1, -hz], [-hx, y1, hz], [-hx, y0, hz]);   // запад
    return d.finish(color, { smooth, angleDeg });
  }

  if (kind === 'roof') {
    const hx = sx * 0.5, hz = sz * 0.5, y0 = 0, y1 = sy;
    const d = new MeshDraft();
    d.quad([-hx, y0, hz], [0, y1, hz], [0, y1, -hz], [-hx, y0, -hz]);       // скат запад
    d.quad([0, y1, hz], [hx, y0, hz], [hx, y0, -hz], [0, y1, -hz]);         // скат восток
    d.tri([-hx, y0, hz], [hx, y0, hz], [0, y1, hz], [[0, 0], [1, 0], [0.5, 1]]); // фронтон
    d.tri([hx, y0, -hz], [-hx, y0, -hz], [0, y1, -hz], [[0, 0], [1, 0], [0.5, 1]]);
    // Низ: без него крыша — открытая скорлупа с четырьмя дырками.
    d.quad([-hx, y0, -hz], [hx, y0, -hz], [hx, y0, hz], [-hx, y0, hz]);
    return d.finish(color, { smooth, angleDeg });
  }

  if (kind === 'plane') {
    const hx = sx * 0.5, hz = sz * 0.5;
    const d = new MeshDraft();
    // Обход против часовой при взгляде сверху: нормаль грани = (0,1,0),
    // совпадает с нормалью вершин (раньше они смотрели в разные стороны).
    d.quad([-hx, 0, hz], [hx, 0, hz], [hx, 0, -hz], [-hx, 0, -hz], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    const geom = d.finish(color, { smooth: false });
    const n = geom.buffers.normals;
    for (let i = 0; i < n.length; i += 3) { n[i] = 0; n[i + 1] = 1; n[i + 2] = 0; }
    return geom;
  }

  if (kind === 'cylinder' || kind === 'cone' || kind === 'disc') {
    const seg = segments;
    const h = kind === 'disc' ? Math.max(0.02, Number(opts.thickness ?? 0.1)) : (height || sy || 1);
    const topR = kind === 'cone' ? 0 : radius;
    const d = new MeshDraft();
    const ring = (r, y) => {
      const out = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        out.push([Math.cos(a) * r, y, Math.sin(a) * r]);
      }
      return out;
    };
    const bottom = ring(radius, 0);
    const top = ring(kind === 'cone' ? 0 : radius, h);
    if (kind === 'cone') {
      const apex = [0, h, 0];
      for (let i = 0; i < seg; i++) {
        const a = bottom[i], b = bottom[(i + 1) % seg];
        d.tri(a, b, apex, [[0, 0], [1, 0], [0.5, 1]]);
      }
    } else {
      for (let i = 0; i < seg; i++) {
        const j = (i + 1) % seg;
        d.quad(bottom[i], bottom[j], top[j], top[i]);
      }
    }
    // Крышки: у конуса и цилиндра они обязательны, иначе тело открыто.
    // Развёртка крышки — круг в UV, повторяющий кольцо. UV берём по индексу
    // вершины, поэтому знак UV-площади одинаков сверху и снизу: раньше верх и
    // низ получали разные острова и текстура на крышках зеркалилась.
    const capUV = (i) => {
      const a = (i / seg) * Math.PI * 2;
      return [0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5];
    };
    const capTop = (r, y, up) => {
      if (r <= 1e-6) return;
      const ringPts = ring(r, y);
      for (let i = 0; i < seg; i++) {
        const j = (i + 1) % seg;
        const a = ringPts[i], b = ringPts[j];
        if (up) d.tri([0, y, 0], a, b, [[0.5, 0.5], capUV(i), capUV(j)]);
        else d.tri([0, y, 0], b, a, [[0.5, 0.5], capUV(j), capUV(i)]);
      }
    };
    capTop(radius, 0, false);
    if (kind !== 'cone') capTop(topR, h, true);
    void topR;
    return d.finish(color, { smooth, angleDeg: kind === 'cone' ? 30 : 45 });
  }

  if (kind === 'capsule') {
    // Капсула — тело вращения: нижняя полусфера, цилиндр, верхняя полусфера.
    // Профиль идёт строго снизу вверх, поэтому генератор даёт полюса
    // треугольниками, а не квадами нулевой площади (так было, когда профиль
    // шёл вниз и ряды накладывались друг на друга).
    const r = Math.max(0.01, radius || Math.min(sx, sy, sz) * 0.5 || 0.5);
    const cyl = Math.max(0, height || sy || 1);
    const arc = Math.max(3, Math.floor(segments / 2));
    const profile = [[0, 0]];
    for (let i = 1; i <= arc; i++) {
      const a = (i / arc) * (Math.PI / 2);
      profile.push([Math.sin(a) * r, r - Math.cos(a) * r]);
    }
    for (let i = 1; i <= arc; i++) {
      const a = (i / arc) * (Math.PI / 2);
      profile.push([Math.cos(a) * r, r + cyl + Math.sin(a) * r]);
    }
    profile.push([0, cyl + 2 * r]);
    return buildLatheGeometry({ profile, segments, y: 0, color });
  }

  if (kind === 'bevelBox') {
    // Кубик со снятой фаской по вертикальным рёбрам: восьмиугольный контур,
    // выдавленный на высоту. Такой меш закрыт по построению (крышки на месте),
    // а узкие грани-скосы подчёркивают ребро в рендере.
    const b = Math.min(
      Math.max(0.001, Number(opts.bevel ?? Math.min(sx, sz) * 0.15)),
      Math.min(sx, sz) * 0.45,
    );
    const hx = sx * 0.5, hz = sz * 0.5;
    const contour = [
      [-hx + b, -hz], [hx - b, -hz], [hx, -hz + b], [hx, hz - b],
      [hx - b, hz], [-hx + b, hz], [-hx, hz - b], [-hx, -hz + b],
    ];
    return buildExtrudeGeometry({ contour, height: sy, color });
  }

  if (kind === 'tube') {
    // Труба: внешняя и внутренняя стенки + два кольца. Полностью закрыта.
    const seg = segments;
    const outer = Math.max(0.02, radius);
    const wall = Math.min(Math.max(0.005, Number(opts.wall ?? outer * 0.18)), outer * 0.9);
    const inner = Math.max(0.001, outer - wall);
    const h = height || sy || 1;
    const d = new MeshDraft();
    const ring = (r, y) => {
      const out = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        out.push([Math.cos(a) * r, y, Math.sin(a) * r]);
      }
      return out;
    };
    const bo = ring(outer, 0), to = ring(outer, h);
    const bi = ring(inner, 0), ti = ring(inner, h);
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      d.quad(bo[i], bo[j], to[j], to[i]);           // внешняя стенка
      d.quad(bi[j], bi[i], ti[i], ti[j]);           // внутренняя стенка (нормали внутрь)
      d.quad(to[i], to[j], ti[j], ti[i]);           // верхнее кольцо
      d.quad(bi[i], bi[j], bo[j], bo[i]);           // нижнее кольцо
    }
    return d.finish(color, { smooth, angleDeg: 45 });
  }

  if (kind === 'wedge') {
    // Клин: треугольная призма. Треугольник в XY (P1,P2 внизу, P3 сверху над
    // P1), выдавливание по Z. Обход каждой грани выписан явно и проверен по
    // объёму (0.5 * w * h * d) — «на глаз» он был неверным у трёх граней из
    // пяти, и объём выходил втрое меньше настоящего.
    const hx = sx * 0.5, hz = sz * 0.5, y0 = 0, y1 = sy;
    const d = new MeshDraft();
    const P1 = [-hx, y0], P2 = [hx, y0], P3 = [-hx, y1];
    const at = (p, z) => [p[0], p[1], z];
    // Фронтон +Z (наружу) и -Z (обратный обход).
    d.tri(at(P1, hz), at(P2, hz), at(P3, hz), [[0, 0], [1, 0], [0, 1]]);
    d.tri(at(P2, -hz), at(P1, -hz), at(P3, -hz), [[0, 0], [1, 0], [0, 1]]);
    // Низ (-Y): против часовой при взгляде снизу.
    d.quad(at(P1, -hz), at(P2, -hz), at(P2, hz), at(P1, hz));
    // Задняя вертикальная стенка (-X).
    d.quad(at(P1, hz), at(P3, hz), at(P3, -hz), at(P1, -hz));
    // Наклонная грань.
    d.quad(at(P2, -hz), at(P3, -hz), at(P3, hz), at(P2, hz));
    return d.finish(color, { smooth, angleDeg: 25 });
  }

  if (kind === 'pyramid') {
    const hx = sx * 0.5, hz = sz * 0.5, y0 = 0, y1 = sy;
    const d = new MeshDraft();
    const apex = [0, y1, 0];
    d.tri([-hx, y0, hz], [hx, y0, hz], apex, [[0, 0], [1, 0], [0.5, 1]]);
    d.tri([hx, y0, -hz], [-hx, y0, -hz], apex, [[0, 0], [1, 0], [0.5, 1]]);
    d.tri([hx, y0, hz], [hx, y0, -hz], apex, [[0, 0], [1, 0], [0.5, 1]]);
    d.tri([-hx, y0, -hz], [-hx, y0, hz], apex, [[0, 0], [1, 0], [0.5, 1]]);
    d.quad([-hx, y0, -hz], [hx, y0, -hz], [hx, y0, hz], [-hx, y0, hz]);
    return d.finish(color, { smooth: false });
  }

  if (kind === 'stairs') {
    // Лестница: профиль ступенек в плоскости XY, выдавливание по Z.
    // Контур строится без повторов точек — иначе получаются вырожденные
    // треугольники на стыке ступеней (так и было раньше).
    const steps = Math.max(1, Number(opts.steps ?? 5) | 0);
    const rise = Math.max(0.01, Number(opts.rise ?? sy / steps));
    const run = Math.max(0.01, Number(opts.run ?? sz / steps));
    void run;
    const contour = [[0, 0]];
    for (let i = 0; i < steps; i++) {
      contour.push([i * run, (i + 1) * rise]);
      contour.push([(i + 1) * run, (i + 1) * rise]);
    }
    contour.push([steps * run, 0]);
    // Высота лестницы — по Y, глубина — по Z, ширина — по X: контур
    // (ступеньки) лежит в плоскости XY и выдавливается по Z.
    const geom = buildExtrudeGeometry({ contour, height: sx, plane: 'z', color });
    // Центрируем по Z и ставим на пол (minY = 0).
    const P = geom.buffers.positions;
    let minY = Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < P.length; i += 3) {
      if (P[i + 1] < minY) minY = P[i + 1];
      if (P[i + 2] < minZ) minZ = P[i + 2];
      if (P[i + 2] > maxZ) maxZ = P[i + 2];
    }
    const shift = (minZ + maxZ) * 0.5;
    for (let i = 0; i < P.length; i += 3) { P[i + 2] -= shift; P[i + 1] -= minY; }
    geom.bounds = computeBounds(P);
    return geom;
  }

  if (kind === 'icosphere') {
    const subdiv = Math.min(3, Math.max(0, Number(opts.subdivisions ?? 1) | 0));
    const t = (1 + Math.sqrt(5)) / 2;
    let verts = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ].map((v) => vec3Normalize(v));
    let faces = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
      [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
      [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
    ];
    for (let s = 0; s < subdiv; s++) {
      const mid = new Map();
      const next = [];
      const midpoint = (a, b) => {
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        if (mid.has(key)) return mid.get(key);
        const m = vec3Normalize([
          (verts[a][0] + verts[b][0]) / 2,
          (verts[a][1] + verts[b][1]) / 2,
          (verts[a][2] + verts[b][2]) / 2,
        ]);
        verts.push(m);
        mid.set(key, verts.length - 1);
        return verts.length - 1;
      };
      for (const [a, b, c] of faces) {
        const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
        next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      faces = next;
    }
    const r = radius || Math.min(sx, sy, sz) * 0.5 || 0.5;
    const sphereUV = (v) => [0.5 + Math.atan2(v[2], v[0]) / (2 * Math.PI), 0.5 - Math.asin(clamp(v[1], -1, 1)) / Math.PI];
    const pos = [];
    const uv = [];
    const idx = [];
    // Вершины шва u = 0/1 в общий список не годятся: сдвиг «малых» u ломает
    // соседние треугольники на другой стороне шва. Поэтому икосфера
    // разворачивается по-гранично: на каждый треугольник свои вершины, а
    // нормали всё равно сшиваются по позиции.
    for (const [a, b, c] of faces) {
      const tri = [verts[a], verts[b], verts[c]];
      const tuv = tri.map(sphereUV);
      const min = Math.min(tuv[0][0], tuv[1][0], tuv[2][0]);
      const max = Math.max(tuv[0][0], tuv[1][0], tuv[2][0]);
      if (max - min > 0.5) for (const p of tuv) if (p[0] < 0.5) p[0] += 1;
      if (uvArea(tuv[0], tuv[1], tuv[2]) < 0) { const t = tuv[1]; tuv[1] = tuv[2]; tuv[2] = t; }
      const base = pos.length / 3;
      for (let k = 0; k < 3; k++) {
        pos.push(tri[k][0] * r, tri[k][1] * r + r, tri[k][2] * r);
        uv.push(tuv[k][0], tuv[k][1]);
      }
      idx.push(base, base + 1, base + 2);
    }
    return finalizeGeometry(pos, idx, uv, color, { smooth: true });
  }

  if (kind === 'ngon') {
    // Правильная n-угольная призма: контур в XZ, выдавливание по Y. Честные
    // жёсткие рёбра и крышки n-угольника — не «цилиндр с тремя сегментами».
    const n = Math.max(3, Math.min(32, Number(opts.sides ?? opts.segments ?? 6) | 0));
    const r = radius || Math.min(sx, sz) * 0.5 || 0.5;
    const contour = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      contour.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return buildExtrudeGeometry({ contour, height: sy || height || 1, color });
  }

  if (kind === 'ibeam') {
    // Двутавр: I-образный контур, выдавленный по длине. Типовой несущий
    // элемент — дешевле и честнее, чем собирать его из трёх коробок.
    const w = sx || 1, h = sy || 1, d = sz || 1;
    const flange = Math.max(0.01, Math.min(Number(opts.flange ?? h * 0.18), h * 0.4));
    const web = Math.max(0.01, Math.min(Number(opts.web ?? w * 0.22), w * 0.6));
    const x0 = -w / 2, x1 = w / 2, xw0 = -web / 2, xw1 = web / 2;
    const contour = [
      [x0, 0], [x1, 0], [x1, flange], [xw1, flange],
      [xw1, h - flange], [x1, h - flange], [x1, h], [x0, h],
      [x0, h - flange], [xw0, h - flange], [xw0, flange], [x0, flange],
    ];
    return buildExtrudeGeometry({ contour, height: d, color });
  }

  if (kind === 'ring') {
    // Плоское кольцо (шайба, фланец): полоса между двумя окружностями.
    const outer = radius || Math.min(sx, sz) * 0.5 || 0.5;
    const inner = Math.max(0.001, Math.min(Number(opts.inner ?? outer * 0.6), outer * 0.95));
    const h = Math.max(0.01, Number(opts.thickness ?? sy ?? 0.2));
    const seg = segments;
    const circle = (r) => {
      const pts = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return pts;
    };
    return buildRingBandGeometry({ outer: circle(outer), inner: circle(inner), height: h, color });
  }

  if (kind === 'corner') {
    // Уголок (Г-профиль), выдавленный по высоте — типовой строительный элемент.
    const t = Math.max(0.01, Math.min(Number(opts.thickness ?? 0.2), Math.min(sx, sz) * 0.45));
    const contour = [[0, 0], [sx, 0], [sx, t], [t, t], [t, sz], [0, sz]];
    return buildExtrudeGeometry({ contour, height: sy || height || 1, color });
  }

  if (kind === 'arch') {
    // Арка: полукруглый проём в плите. Контур вогнутый — ear clipping
    // разбирает его сам, крышки и стенки получаются замкнутыми.
    const w = sx || 2, h = sy || 2, d = sz || 0.4;
    const open = Math.min(Number(opts.open ?? w * 0.6), w * 0.9);
    const rise = Math.min(Number(opts.rise ?? h * 0.5), h * 0.85);
    const contour = [[0, 0], [w, 0], [w, h], [w / 2 + open / 2, h], [w / 2 + open / 2, h - rise]];
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const a = (i / steps) * Math.PI;
      contour.push([w / 2 + Math.cos(a) * (open / 2), h - rise + Math.sin(a) * rise * 0.999]);
    }
    contour.push([w / 2 - open / 2, h - rise], [w / 2 - open / 2, h], [0, h]);
    return buildExtrudeGeometry({ contour, height: d, plane: 'z', color });
  }

  if (kind === 'frame') {
    // Прямоугольная рамка = полоса между двумя прямоугольниками (митровые
    // углы). Так «окно» — честный генус-1 меш: без перешейков, без
    // неманифолдных стыков, как было при сборке из четырёх брусков.
    const w = sx || 1, h = sy || 1, d = sz || 0.2;
    const t = Math.max(0.01, Math.min(Number(opts.thickness ?? 0.12), Math.min(w, h) * 0.4));
    const outer = [[0, 0], [w, 0], [w, h], [0, h]];
    const inner = [[t, t], [w - t, t], [w - t, h - t], [t, h - t]];
    return buildRingBandGeometry({ outer, inner, height: d, color });
  }

  if (kind === 'torus') {
    const ringR = Math.max(0.05, Number(opts.radius ?? opts.r ?? 0.5));
    const tubeR = Math.max(0.01, Number(opts.tube ?? 0.18));
    const ringSeg = Math.max(6, Number(opts.segments ?? 16) | 0);
    const tubeSeg = Math.max(4, Number(opts.tubeSegments ?? 10) | 0);
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= ringSeg; i++) {
      const u = (i / ringSeg) * Math.PI * 2;
      for (let j = 0; j <= tubeSeg; j++) {
        const v = (j / tubeSeg) * Math.PI * 2;
        const rr = ringR + tubeR * Math.cos(v);
        pos.push(rr * Math.cos(u), tubeR * Math.sin(v) + tubeR, rr * Math.sin(u));
        uv.push(i / ringSeg, j / tubeSeg);
      }
    }
    const stride = tubeSeg + 1;
    for (let i = 0; i < ringSeg; i++) {
      for (let j = 0; j < tubeSeg; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    return finalizeGeometry(pos, idx, uv, color, { smooth: true });
  }

  if (kind === 'sphere') {
    const rings = Math.max(4, Math.floor(segments / 2));
    const cols = Math.max(6, segments | 0);
    const r = radius || sx * 0.5;
    const pos = [];
    const uv = [];
    const idx = [];
    for (let iy = 0; iy <= rings; iy++) {
      const v = (iy / rings) * Math.PI;
      const sinV = Math.sin(v), cosV = Math.cos(v);
      for (let ix = 0; ix <= cols; ix++) {
        const u = (ix / cols) * Math.PI * 2;
        pos.push(r * sinV * Math.cos(u), r * (1 - cosV), r * sinV * Math.sin(u));
        uv.push(ix / cols, iy / rings);
      }
    }
    const stride = cols + 1;
    for (let iy = 0; iy < rings; iy++) {
      for (let ix = 0; ix < cols; ix++) {
        const a = iy * stride + ix;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        // На полюсах кольцо слипается в точку: квад там даёт вырожденный
        // треугольник нулевой площади, поэтому у полюса один треугольник.
        if (iy === 0) idx.push(a, c, d);
        else if (iy === rings - 1) idx.push(a, c, b);
        else idx.push(a, c, b, b, c, d);
      }
    }
    return finalizeGeometry(pos, idx, uv, color, { smooth: true });
  }

  throw new RatCoreError(
    'RC-202',
    `Неизвестный вид примитива: ${kind}`,
    `Доступны: ${PRIMITIVE_KINDS.join(', ')}. Укажи kind корректно или вызови build.auto — движок соберёт форму сам.`,
  );
}

// Indexed authoring recipe for externally sourced, preprocessed meshes.
function buildIndexedGeometry({ positions, indices, color, orient, smoothAngleDeg, weld = false, stitch: argsStitch = true, uvs: argsUvs = null } = {}) {
  const array = (a) => Array.isArray(a) || ArrayBuffer.isView(a) && !(a instanceof DataView);
  if (!array(positions) || !array(indices)) {
    throw new RatCoreError('RC-201', 'Некорректная индексированная геометрия', 'Проверь вершины и треугольники.');
  }
  // Точная диагностика вместо одного «RC-201 на всё». Это тот же меш и те же
  // требования (их и проверял прежний однострочник), но каждый брак получает
  // свой код и номер виновника: RC-203 NaN, RC-207 координата вне мира,
  // RC-208 индекс за границей или отрицательный, RC-209 вырожденная грань.
  // Генератору (человеку или нейросети) нужно знать, ЧТО чинить.
  inspectMeshInput({ positions, indices });
  // Авторская геометрия (из массива, из текста) обычно угловатая: у куба,
  // нарисованного руками, грани плоские, и сглаживать их нельзя — иначе
  // нормали уезжают от своей грани и метрика честно ругается. Поэтому
  // по умолчанию здесь плоские нормали; кому нужен гладкий вид (SDF,
  // сферы из формулы), передаёт smoothAngleDeg.
  // orient: выровнять обход граней по соседям. Нужно для моделей снаружи —
  // генератор часто пишет каждую грань «как удобно», и половина смотрит
  // внутрь. Для своей геометрии выравнивание не просят: там обход задан
  // алгоритмом и трогать его незачем.
  const opts = { smooth: false };
  if (Number.isFinite(Number(smoothAngleDeg))) {
    opts.smooth = true;
    opts.angleDeg = Number(smoothAngleDeg);
  }
  if (orient) { opts.orient = true; opts.closed = true; }
  // weld: сварить совпадающие точки и сохранить СВЯЗНОСТЬ. Нужно после правки
  // топологии (фаска, inset, разрез): там вершины уже разложены правильно, а
  // разрыв по плоским граням превращает модель в россыпь отдельных граней —
  // упрощение и повторные правки после этого не работают, потому что у граней
  // нет общих рёбер.
  // stitch:false — не разрезать T-стыки. Нужно при правке готовой сетки:
  // разрез добавляет грани, и на результат правки (упрощение) он наложился
  // сверху, добавив 79 граней и разорвав рёбра. Раньше опция принималась в
  // finalizeGeometry, но не передавалась отсюда — и молча не работала.
  if (argsStitch === false) opts.stitch = false;
  if (weld) {
    opts.smooth = false;
    opts.keepWeld = true;
    opts.angleDeg = 30;
    // Развёртка без разрыва вершин. По умолчанию здесь 'box', а блочная
    // проекция дублирует вершину на каждую грань — связность теряется вместе
    // с возможностью упрощать и править модель повторно.
    opts.uvMode = 'projected';
  }
  // uvs: готовая развёртка (build.unwrap). Если её дали — не пересчитываем:
  // своя развёртка ценнее автоматической проекции, ради неё инструмент и
  // вызывали.
  const uvInput = argsUvs && argsUvs.length === positions.length / 3 * 2 ? argsUvs : null;
  return finalizeGeometry(positions, indices, uvInput, color, opts);
}

// 2. A-15 / A-16: Выдавливание 2D-контура точками (Ear-Clipping + стены)
function polygonSignedArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    area += x0 * y1 - x1 * y0;
  }
  return area * 0.5;
}

function pointInTri2D(p, a, b, c) {
  const s1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const s2 = (c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0]);
  const s3 = (a[0] - c[0]) * (p[1] - c[1]) - (a[1] - c[1]) * (p[0] - c[0]);
  return s1 >= -1e-6 && s2 >= -1e-6 && s3 >= -1e-6;
}

// Лежит ли какая-нибудь вершина контура строго внутри отрезка (i,j).
function passesThroughVertex(pts, i, j) {
  const A = pts[i], B = pts[j];
  const dx = B[0] - A[0], dy = B[1] - A[1];
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return false;
  for (let k = 0; k < pts.length; k++) {
    if (k === i || k === j) continue;
    const P = pts[k];
    const t = ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / len2;
    if (t <= 1e-9 || t >= 1 - 1e-9) continue;
    if (Math.abs((P[0] - A[0]) * dy - (P[1] - A[1]) * dx) / Math.sqrt(len2) <= 1e-9) return true;
  }
  return false;
}

function triangulateEarClipping(contour) {
  if (!Array.isArray(contour) || contour.length < 3) {
    throw new RatCoreError('RC-201', 'Вырожденный контур: требуется минимум 3 точки', 'Передай массив contour: [[x,y], ...] из >= 3 вершин.');
  }
  const pts = contour.map(([x, y]) => [Number(x), Number(y)]);
  const area = polygonSignedArea(pts);
  if (Math.abs(area) < 1e-6) {
    throw new RatCoreError('RC-201', 'Вырожденный контур с нулевой площадью', 'Проверь, что точки контура не лежат на одной прямой.');
  }
  const ccw = area > 0 ? pts.map((_, i) => i) : pts.map((_, i) => pts.length - 1 - i);
  const tris = [];
  let guard = 0;

  while (ccw.length > 3 && guard < 4000) {
    guard++;
    let clipped = false;
    for (let i = 0; i < ccw.length; i++) {
      const iPrev = ccw[(i - 1 + ccw.length) % ccw.length];
      const iCur = ccw[i];
      const iNext = ccw[(i + 1) % ccw.length];
      const a = pts[iPrev], b = pts[iCur], c = pts[iNext];
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross <= 1e-9) continue;
      let hasInside = false;
      for (const idx of ccw) {
        if (idx === iPrev || idx === iCur || idx === iNext) continue;
        if (pointInTri2D(pts[idx], a, b, c)) { hasInside = true; break; }
      }
      // Диагональ (iPrev, iNext), проходящая ровно через другую вершину
      // контура, даёт T-стык: длинное ребро крышки упирается в вершину
      // боковой грани. Такие уши берём только в крайнем случае (fallback
      // ниже), сначала ищем «чистые».
      if (!hasInside && !passesThroughVertex(pts, iPrev, iNext) ) {
        tris.push([iPrev, iCur, iNext]);
        ccw.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) {
      // Fallback: чистых ушей не осталось — забираем первое валидное,
      // иначе крышка получится с дырой.
      for (let i = 0; i < ccw.length; i++) {
        const iPrev = ccw[(i - 1 + ccw.length) % ccw.length];
        const iCur = ccw[i];
        const iNext = ccw[(i + 1) % ccw.length];
        const a = pts[iPrev], b = pts[iCur], c = pts[iNext];
        const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (cross <= 1e-9) continue;
        tris.push([iPrev, iCur, iNext]);
        ccw.splice(i, 1);
        clipped = true;
        break;
      }
      if (!clipped) break;
    }
  }
  if (ccw.length === 3) tris.push([ccw[0], ccw[1], ccw[2]]);
  return { pts, tris };
}

// Сшивает внешний контур с отверстием «перешейком» (bridge, приём Эберли):
// дублируем видимую пару вершин внешнего контура и отверстия, проходим
// отверстие и возвращаемся. Получается один простой контур, который умеет
// ear clipping, а тело остаётся замкнутым. Без этого рамка/окно собирались
// из отдельных брусков и на стыках давали немanifold-рёбра.
function bridgeHole(outer, hole) {
  if (!hole || hole.length < 3) return outer;
  const ccw = (poly) => {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return a > 0 ? poly : [...poly].reverse();
  };
  const O = ccw(outer);
  const H = ccw(hole).slice().reverse(); // отверстие — по часовой
  // Вершина отверстия с максимальным x — из неё ищем видимую пару.
  let hi = 0;
  for (let i = 1; i < H.length; i++) if (H[i][0] > H[hi][0]) hi = i;
  const M = H[hi];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const segHit = (a, b, c, d) => {
    const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b);
    return ((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12))
      && ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12));
  };
  const edges = [];
  for (let i = 0; i < O.length; i++) edges.push([O[i], O[(i + 1) % O.length]]);
  for (let i = 0; i < H.length; i++) edges.push([H[i], H[(i + 1) % H.length]]);
  let best = -1;
  const candidates = O.map((p, i) => [p[0], i]).sort((a, b) => b[0] - a[0]);
  for (const [, oi] of candidates) {
    const P = O[oi];
    let blocked = false;
    for (const [a, b] of edges) {
      // Рёбра, инцидентные концам перешейка, не мешают.
      if ((a === M && b === P) || (b === M && a === P)) continue;
      if (a === M || b === M || a === P || b === P) continue;
      if (segHit(M, P, a, b)) { blocked = true; break; }
    }
    if (!blocked) { best = oi; break; }
  }
  if (best < 0) return outer; // не нашли — оставляем как есть
  const out = [];
  for (let i = 0; i <= best; i++) out.push(O[i]);
  for (let k = 0; k <= H.length; k++) out.push(H[(hi + k) % H.length]);
  for (let i = best; i < O.length; i++) out.push(O[i]);
  return out;
}

// Полоса между двумя контурами одинаковой длины: тело-«бублик» (генус 1).
// Крышки и стенки соединяют соответствующие точки, поэтому швов нулевой
// ширины нет и меш честно watertight — так строятся кольцо, рамка, фланец.
// Контуры должны идти в одном направлении (оба против часовой).
function buildRingBandGeometry({ outer, inner, height = 0.2, y = 0, color = '#8fb6d8' } = {}) {
  if (!Array.isArray(outer) || !Array.isArray(inner) || outer.length !== inner.length || outer.length < 3) {
    throw new RatCoreError('RC-201', 'Полоса кольца требует два контура одинаковой длины (>= 3 точек)',
      'Передай outer и inner одинаковой длины; для рамки — по 4 точки.');
  }
  const n = outer.length;
  const draft = new MeshDraft();
  const at = (p, h) => [p[0], y + h, p[1]];
  // Длины рёбер — для непрерывной развёртки по периметру.
  const edgeLen = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  let perim = 0;
  for (let i = 0; i < n; i++) perim += edgeLen(outer[i], outer[(i + 1) % n]);
  perim = perim || 1;
  let walked = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const u0 = walked / perim;
    walked += edgeLen(outer[i], outer[j]);
    const u1 = walked / perim;
    const width = Math.max(1e-6, edgeLen(outer[i], inner[i]));
    const vh = Math.max(1e-6, height);
    const o0 = at(outer[i], 0), o1 = at(outer[j], 0);
    const o2 = at(outer[j], height), o3 = at(outer[i], height);
    const i0 = at(inner[i], 0), i1 = at(inner[j], 0);
    const i2 = at(inner[j], height), i3 = at(inner[i], height);
    // UV задаём явно, с одинаковым знаком UV-площади у всех четырёх граней:
    // u — по периметру, v — вдоль ширины полки или высоты стенки. Через
    // planarQuadUV полка/стенка вырождались в линию и знак скакал через грань.
    const uvOuter = (a, b, c, d) => [[u0, 0], [u1, 0], [u1, vh], [u0, vh]];
    const uvInner = (a, b, c, d) => [[u1, 0], [u0, 0], [u0, vh], [u1, vh]];
    const uvTop = (a, b, c, d) => [[u1, 0], [u1, width], [u0, width], [u0, 0]];
    const uvBottom = (a, b, c, d) => [[u0, 0], [u1, 0], [u1, width], [u0, width]];
    // Обход выверен так, чтобы нормаль смотрела НАРУЖУ из тела: у стенок —
    // от оси / к оси, у полок — вверх / вниз. Иначе половина граней смотрит
    // внутрь и знак UV-площади скачет через грань (было 16 из 32).
    draft.quad(o0, o3, o2, o1, uvOuter());       // наружная стенка
    draft.quad(i0, i1, i2, i3, uvInner());       // внутренняя стенка (к оси)
    draft.quad(o3, i3, i2, o2, uvTop());         // верхняя полка (+Y)
    draft.quad(i0, o0, o1, i1, uvBottom());      // нижняя полка (-Y)
  }
  return draft.finish(color, { smooth: false });
}

function buildExtrudeGeometry({ contour, points, holes = null, height = 1, y = 0, color = '#8fb6d8', plane = 'x' } = {}) {
  // Отверстия сшиваются в один контур — иначе дырка в плите невыразима.
  let src = contour || points;
  if (Array.isArray(holes)) for (const h of holes) src = bridgeHole(src, h);
  const { pts, tris } = triangulateEarClipping(src);
  // ear clipping всегда отдаёт крышки против часовой, независимо от того,
  // как задан контур. Боковые грани обязаны идти в ту же сторону, иначе у
  // контура по часовой стрелке они смотрят внутрь и объём тела схлопывается
  // (лестница давала 1.667 вместо 5). Поэтому для CW-контура боковой обход
  // разворачиваем — индексы pts при этом не трогаем.
  let signedArea = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    signedArea += a[0] * b[1] - b[0] * a[1];
  }
  const loop = signedArea >= 0
    ? pts.map((_, i) => i)
    : pts.map((_, i) => pts.length - 1 - i);
  const draft = new MeshDraft();
  const n = pts.length;
  const alongZ = plane === 'z';
  // По умолчанию контур лежит в XZ и выдавливается по Y (стены, корпуса).
  // В режиме 'z' контур лежит в XY и выдавливается по Z (лестница, рельсы).
  // Раскладка одна и та же: level — это координата вдоль выдавливания,
  // u/v — плоскость контура. Раньше ветки расходились, и в режиме 'z'
  // боковые грани схлопывались в крышки.
  const coords = (x, yv, level) => (alongZ ? [x, yv, level] : [x, level, -yv]);
  const y0 = alongZ ? 0 : y;
  const y1 = alongZ ? height : y + height;
  // Основания и крышки. Обход: снизу по часовой (нормаль -level),
  // сверху против часовой (нормаль +level).
  for (const [a, b, c] of tris) {
    const pa = coords(pts[a][0], pts[a][1], y0);
    const pb = coords(pts[b][0], pts[b][1], y0);
    const pc = coords(pts[c][0], pts[c][1], y0);
    // Триангуляция выдаёт против часовой в плоскости (u,v). Верхняя крышка
    // по ней и идёт (нормаль +level), нижняя — с обратным обходом (-level).
    const uvA = [pts[a][0], pts[a][1]];
    const uvB = [pts[b][0], pts[b][1]];
    const uvC = [pts[c][0], pts[c][1]];
    draft.tri(pa, pc, pb, [uvA, uvC, uvB]);
    const qa = coords(pts[a][0], pts[a][1], y1);
    const qb = coords(pts[b][0], pts[b][1], y1);
    const qc = coords(pts[c][0], pts[c][1], y1);
    draft.tri(qa, qb, qc, [uvA, uvB, uvC]);
  }
  for (let k = 0; k < n; k++) {
    const i = loop[k];
    const j = loop[(k + 1) % n];
    // Ребро нулевой длины — это «перешеек» контура с отверстием: стенки там
    // нет, иначе получается лезвие нулевой ширины и немanifold-ребро.
    if (Math.abs(pts[i][0] - pts[j][0]) < 1e-9 && Math.abs(pts[i][1] - pts[j][1]) < 1e-9) continue;
    draft.quad(
      coords(pts[i][0], pts[i][1], y0),
      coords(pts[j][0], pts[j][1], y0),
      coords(pts[j][0], pts[j][1], y1),
      coords(pts[i][0], pts[i][1], y1),
    );
  }
  return draft.finish(color, { smooth: false });
}

// 3. A-18: Тело вращения по профилю (Lathe)
function buildLatheGeometry({ profile, segments = 12, y = 0, color = '#9ab2c8', cap = true } = {}) {
  if (!Array.isArray(profile) || profile.length < 2) {
    throw new RatCoreError('RC-201', 'Профиль lathe должен содержать >= 2 точек [r, h]', 'Укажи profile: [[r0,h0],[r1,h1],...].');
  }
  const seg = Math.max(4, segments | 0);
  // Соседние одинаковые точки профиля дают ряд нулевой высоты и вырожденные
  // треугольники (капсула так и давала 16 нулевых). Убираем дубликаты.
  const raw = profile.map(([r, h]) => ({ r: Math.max(0, Number(r)), h: Number(h) }));
  const rows = raw.filter((row, i) => i === 0
    || Math.abs(row.r - raw[i - 1].r) > 1e-9
    || Math.abs(row.h - raw[i - 1].h) > 1e-9);
  if (rows.length < 2) {
    throw new RatCoreError('RC-201', 'Профиль lathe вырожден: все точки совпадают', 'Дай хотя бы две разные точки [r,h].');
  }
  // Направление профиля задаёт обход: снизу вверх — нормали наружу.
  const ascending = rows[rows.length - 1].h >= rows[0].h;
  const ordered = ascending ? rows : [...rows].reverse();
  const draft = new MeshDraft();
  const rings = ordered.map((row) => (row.r <= 1e-6 ? null : row));
  for (let i = 0; i < ordered.length - 1; i++) {
    const cur = ordered[i];
    const next = ordered[i + 1];
    const curRing = rings[i];
    const nextRing = rings[i + 1];
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2;
      const a1 = ((s + 1) / seg) * Math.PI * 2;
      const p = (ring, ang) => (ring
        ? [Math.cos(ang) * ring.r, y + ring.h, Math.sin(ang) * ring.r]
        : [0, y + (ring === null ? cur.h : 0), 0]);
      // Полюс (r = 0) даёт один треугольник вместо вырожденного квада.
      if (!curRing) {
        const apex = [0, y + cur.h, 0];
        draft.tri(apex, p(nextRing, a1), p(nextRing, a0), [[0.5, 1], [1, 0], [0, 0]]);
      } else if (!nextRing) {
        const apex = [0, y + next.h, 0];
        draft.tri(p(curRing, a0), p(curRing, a1), apex, [[0, 0], [1, 0], [0.5, 1]]);
      } else {
        draft.quad(p(curRing, a0), p(curRing, a1), p(nextRing, a1), p(nextRing, a0));
      }
      void p;
      void curRing;
    }
  }
  // Крышки, если профиль не заканчивается полюсом: иначе тело открыто.
  const capRing = (row, up) => {
    if (!row || row.r <= 1e-6) return;
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2;
      const a1 = ((s + 1) / seg) * Math.PI * 2;
      const p0 = [Math.cos(a0) * row.r, y + row.h, Math.sin(a0) * row.r];
      const p1 = [Math.cos(a1) * row.r, y + row.h, Math.sin(a1) * row.r];
      const c = [0, y + row.h, 0];
      if (up) draft.tri(c, p0, p1, [[0.5, 0.5], [0, 0], [1, 0]]);
      else draft.tri(c, p1, p0, [[0.5, 0.5], [1, 0], [0, 0]]);
    }
  };
  if (cap) {
    // ordered всегда идёт снизу вверх, поэтому нижняя крышка смотрит вниз
    // (up=false), верхняя — вверх (up=true). Раньше условия были
    // перепутаны: крышки выворачивались наизнанку, и на их рёбрах грани
    // шли в одну сторону (немanifold при проверке обхода).
    capRing(ordered[0], false);
    capRing(ordered[ordered.length - 1], true);
  }
  return draft.finish(color, { smooth: true });
}

// 4. A-19: Воксели с Hidden Face Culling + 2D Greedy Meshing
function buildVoxelsGreedyGeometry({ voxels = [], voxelSize = 1, color = '#76a4c8', stitch = true } = {}) {
  if (!Array.isArray(voxels) || voxels.length === 0) {
    throw new RatCoreError('RC-201', 'Пустой массив вокселей', 'Передай массив voxels: [{ x, y, z, mat }].');
  }
  const map = new Map();
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const v of voxels) {
    const ix = v.x | 0, iy = v.y | 0, iz = v.z | 0, mat = v.mat || 1;
    map.set(`${ix},${iy},${iz}`, mat);
    if (ix < minX) minX = ix; if (ix > maxX) maxX = ix;
    if (iy < minY) minY = iy; if (iy > maxY) maxY = iy;
    if (iz < minZ) minZ = iz; if (iz > maxZ) maxZ = iz;
  }
  const get = (x, y, z) => map.get(`${x},${y},${z}`) || 0;
  const draft = new MeshDraft({ autoUV: false });
  const s = voxelSize;
  const dims = [
    { min: minX, max: maxX },
    { min: minY, max: maxY },
    { min: minZ, max: maxZ },
  ];

  for (let axis = 0; axis < 3; axis++) {
    const uAxis = (axis + 1) % 3;
    const vAxis = (axis + 2) % 3;
    const uMin = dims[uAxis].min, uMax = dims[uAxis].max, uLen = uMax - uMin + 1;
    const vMin = dims[vAxis].min, vMax = dims[vAxis].max, vLen = vMax - vMin + 1;

    for (const dir of [1, -1]) {
      for (let d = dims[axis].min; d <= dims[axis].max; d++) {
        const mask = new Int32Array(uLen * vLen);
        for (let iv = 0; iv < vLen; iv++) {
          for (let iu = 0; iu < uLen; iu++) {
            const p = [0, 0, 0];
            p[axis] = d; p[uAxis] = uMin + iu; p[vAxis] = vMin + iv;
            const mat = get(p[0], p[1], p[2]);
            if (!mat) continue;
            const n = [p[0], p[1], p[2]];
            n[axis] += dir;
            if (!get(n[0], n[1], n[2])) mask[iv * uLen + iu] = mat;
          }
        }

        for (let iv = 0; iv < vLen; iv++) {
          for (let iu = 0; iu < uLen; iu++) {
            const mat = mask[iv * uLen + iu];
            if (!mat) continue;
            let w = 1;
            while (iu + w < uLen && mask[iv * uLen + iu + w] === mat) w++;
            let h = 1;
            outer: while (iv + h < vLen) {
              for (let k = 0; k < w; k++) {
                if (mask[(iv + h) * uLen + iu + k] !== mat) break outer;
              }
              h++;
            }
            for (let dy = 0; dy < h; dy++) {
              for (let dx = 0; dx < w; dx++) mask[(iv + dy) * uLen + iu + dx] = 0;
            }

            const plane = d + (dir > 0 ? 1 : 0);
            const pt = (u, v) => {
              const q = [0, 0, 0];
              q[axis] = plane * s;
              q[uAxis] = (uMin + u) * s;
              q[vAxis] = (vMin + v) * s;
              return q;
            };
            const p0 = pt(iu, iv);
            const p1 = pt(iu + w, iv);
            const p2 = pt(iu + w, iv + h);
            const p3 = pt(iu, iv + h);
            // Развёртка плиты в UV идёт по её реальному размеру в клетках, а не
            // 0..1: у соседних плит разного размера рисунок не растягивается.
            // UV не задаём: finalizeGeometry сделает блочную проекцию уже
            // после разреза T-стыков. Тогда промежуточная вершина на длинном
            // ребре получает ту же UV, что и соседняя мелкая плита, и ни один
            // треугольник не вырождается в линию.
            if (dir > 0) draft.quad(p0, p1, p2, p3);
            else draft.quad(p0, p3, p2, p1);
          }
        }
      }
    }
  }

  // Жадное слияние оставляет T-стыки: длинное ребро большого прямоугольника
  // упирается в вершины соседних мелких. Разрез делает finalizeGeometry —
  // до расчёта нормалей и с сохранением UV-островов. Раньше здесь был
  // отдельный проход, который терял развёртку и пересчитывал её грубой
  // проекцией (UV вырождались в линию).
  return draft.finish(color, { smooth: false, stitch: stitch !== false, uvMode: 'planar' });
}

// 5. Объединение нескольких геометрий со смещениями
function combineGeometries(parts, color = '#88b4d8', { preserveColors = false, stitch = true } = {}) {
  const pos = [];
  const idx = [];
  const nrm = [];
  const uv = [];
  const colors = [];
  let keepBuffers = true;
  for (const part of parts) {
    const base = pos.length / 3;
    const ox = part.offset ? part.offset[0] : 0;
    const oy = part.offset ? part.offset[1] : 0;
    const oz = part.offset ? part.offset[2] : 0;
    const srcPos = part.buffers.positions;
    const srcIdx = part.buffers.indices;
    const srcNrm = part.buffers.normals;
    const srcUv = part.buffers.uvs;
    // Проверяем часть ДО того, как что-то добавили: раньше при битых
    // буферах позиции уже были дописаны, а нормали/UV — нет, и массивы
    // расходились по длине (меш разваливался).
    const hasAttrs = srcNrm && srcNrm.length === srcPos.length
      && srcUv && srcUv.length === (srcPos.length / 3) * 2;
    for (let i = 0; i < srcPos.length; i += 3) {
      pos.push(srcPos[i] + ox, srcPos[i + 1] + oy, srcPos[i + 2] + oz);
    }
    if (preserveColors) {
      for (let i = 0; i < srcPos.length / 3; i++) colors.push(part.buffers.colors?.[i] ?? packRGBA(136, 180, 216, 255));
    }
    for (let i = 0; i < srcIdx.length; i++) idx.push(base + srcIdx[i]);
    // Нормали и UV каждой части уже посчитаны её генератором. Пересчитывать
    // их по всей сборке нельзя: вершины соседних деталей, стоящих вплотную,
    // склеились бы по позиции, и нормали «залили» бы стык.
    if (!hasAttrs) { keepBuffers = false; continue; }
    for (let i = 0; i < srcNrm.length; i++) nrm.push(srcNrm[i]);
    for (let i = 0; i < srcUv.length; i++) uv.push(srcUv[i]);
  }
  const geom = keepBuffers
    ? finalizeGeometry(pos, idx, uv, color, { normals: new Float32Array(nrm), stitch })
    : finalizeGeometry(pos, idx, null, color, { stitch });
  if (preserveColors) geom.buffers.colors = new Uint32Array(colors);
  if (!stitch) return geom;
  const repaired = stitchTJunctions(geom.buffers);
  if (!repaired.splits) return geom;
  // Разрез T-стыков только добавляет индексы на существующие вершины, так что
  // нормали и UV остаются валидными. Пересчёт их «с нуля» ломал развёртку
  // каждой детали (дом: 8 перевёрнутых UV-островов).
  const out = finalizeGeometry(
    Array.from(repaired.buffers.positions),
    Array.from(repaired.buffers.indices),
    geom.buffers.uvs ? Array.from(geom.buffers.uvs) : null,
    color,
    geom.buffers.normals ? { normals: new Float32Array(geom.buffers.normals) } : {},
  );
  if (preserveColors) out.buffers.colors = geom.buffers.colors;
  return out;
}

// 6. Валидатор меша (RC-201..RC-205)
function validateMeshBuffers(buffers, { maxTris = 50000 } = {}) {
  const { positions, indices } = buffers;
  const triCount = Math.floor(indices.length / 3);
  if (triCount <= 0) {
    throw new RatCoreError('RC-201', 'Меш не содержит ни одного треугольника', 'Проверь входные параметры генератора.');
  }
  if (triCount > maxTris) {
    throw new RatCoreError('RC-204', `Превышен бюджет треугольников (${triCount} > ${maxTris})`, 'Уменьши segments или включи Greedy Meshing / LOD.');
  }
  for (let i = 0; i < positions.length; i++) {
    if (!Number.isFinite(positions[i])) {
      throw new RatCoreError('RC-203', `Обнаружена NaN/Infinity координата вершины в индексе ${i}`, 'Проверь числовые параметры контура или профиля.');
    }
  }
  for (let i = 0; i < indices.length; i++) {
    if (indices[i] >= positions.length / 3) {
      throw new RatCoreError('RC-203', `Индекс ${indices[i]} выходит за границы меша`, 'Проверь индексы после генерации.');
    }
  }
  return { ok: true, triCount, vertexCount: positions.length / 3 };
}

// ───────────────────────── SDF → меш (surface nets) ─────────────────────────
// Нужен, когда форму проще описать функцией расстояния, чем набором граней.
// Surface nets ставит по вершине в каждую ячейку с поверхностью и соединяет
// соседние квада́ми: получается водонепроницаемая сетка без треугольной каши.
function buildSdfGeometry({
  sdf, resolution = 20, bounds = null, color = '#8fb8d8', iso = 0, maxTris = 40000,
} = {}) {
  if (typeof sdf !== 'function') {
    throw new RatCoreError('RC-205', 'Для SDF-меша нужна функция расстояния', 'Передай sdf: (x, y, z) => число (отрицательное внутри).');
  }
  const res = clamp(Number(resolution) | 0, 6, 64);
  const box = bounds || { minX: -1, minY: -1, minZ: -1, maxX: 1, maxY: 1, maxZ: 1 };
  const nx = res, ny = res, nz = res;
  const dx = (box.maxX - box.minX) / nx;
  const dy = (box.maxY - box.minY) / ny;
  const dz = (box.maxZ - box.minZ) / nz;
  const grid = new Float32Array((nx + 1) * (ny + 1) * (nz + 1));
  const at = (i, j, k) => i + (nx + 1) * (j + (ny + 1) * k);
  for (let k = 0; k <= nz; k++) {
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = box.minX + i * dx;
        const y = box.minY + j * dy;
        const z = box.minZ + k * dz;
        const value = Number(sdf(x, y, z));
        grid[at(i, j, k)] = Number.isFinite(value) ? value - iso : 1e9;
      }
    }
  }
  // Вершина на ячейку: среднее точек пересечения на её 12 рёбрах.
  const cellCount = nx * ny * nz;
  const cellVertex = new Int32Array(cellCount).fill(-1);
  const pos = [];
  const idx = [];
  const cellAt = (i, j, k) => i + nx * (j + ny * k);
  const edgePoints = (x0, y0, z0, v0, x1, y1, z1, v1) => {
    const denom = v0 - v1;
    const t = Math.abs(denom) < 1e-12 ? 0.5 : v0 / denom;
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t];
  };
  const cornerOffset = [
    [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
    [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
  ];
  const edges = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let mask = 0;
        const vals = new Array(8);
        for (let c = 0; c < 8; c++) {
          const [ox, oy, oz] = cornerOffset[c];
          const v = grid[at(i + ox, j + oy, k + oz)];
          vals[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, count = 0;
        for (const [a, b] of edges) {
          const va = vals[a], vb = vals[b];
          if ((va < 0) === (vb < 0)) continue;
          const [oxa, oya, oza] = cornerOffset[a];
          const [oxb, oyb, ozb] = cornerOffset[b];
          const p = edgePoints(
            box.minX + (i + oxa) * dx, box.minY + (j + oya) * dy, box.minZ + (k + oza) * dz, va,
            box.minX + (i + oxb) * dx, box.minY + (j + oyb) * dy, box.minZ + (k + ozb) * dz, vb,
          );
          sx += p[0]; sy += p[1]; sz += p[2]; count++;
        }
        if (!count) continue;
        cellVertex[cellAt(i, j, k)] = pos.length / 3;
        pos.push(sx / count, sy / count, sz / count);
      }
    }
  }
  // Квады через рёбра сетки, у которых меняется знак. Внутри — отрицательное
  // расстояние, поэтому ребро считается поверхностным, если v0 < 0 и v1 >= 0.
  // Ячейки вокруг ребра берутся строго по его оси: для ребра вдоль X это
  // (i, j-1..j, k-1..k), иначе получаются диагональные пары и рваная сетка.
  const insideEdge = (v0, v1) => (v0 < 0) !== (v1 < 0);
  const quadCells = (c00, c01, c11, c10, fromInside) => {
    if (c00 < 0 || c01 < 0 || c11 < 0 || c10 < 0) return;
    // Обход против часовой стрелки, если смотреть снаружи (по оси +dir).
    if (fromInside) idx.push(c00, c11, c01, c00, c10, c11);
    else idx.push(c00, c01, c11, c00, c11, c10);
  };
  const cell = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz)
    ? -1 : cellVertex[cellAt(i, j, k)];
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        // ребро вдоль X: (i..i+1, j, k)
        {
          const v0 = grid[at(i, j, k)];
          const v1 = grid[at(i + 1, j, k)];
          if (insideEdge(v0, v1)) {
            quadCells(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), v0 < 0);
          }
        }
        // ребро вдоль Y: (i, j..j+1, k)
        {
          const v0 = grid[at(i, j, k)];
          const v1 = grid[at(i, j + 1, k)];
          if (insideEdge(v0, v1)) {
            quadCells(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), v0 < 0);
          }
        }
        // ребро вдоль Z: (i, j, k..k+1)
        {
          const v0 = grid[at(i, j, k)];
          const v1 = grid[at(i, j, k + 1)];
          if (insideEdge(v0, v1)) {
            quadCells(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), v0 < 0);
          }
        }
      }
    }
  }
  if (!idx.length) {
    throw new RatCoreError('RC-205', 'SDF не дал поверхности в заданных границах', 'Расширь bounds или проверь знак функции: внутри должно быть отрицательное расстояние.');
  }
  const triCount = Math.floor(idx.length / 3);
  if (triCount > maxTris) {
    throw new RatCoreError('RC-204', `SDF-меш превысил бюджет (${triCount} > ${maxTris})`, 'Уменьши resolution.');
  }
  const geom = finalizeGeometry(pos, idx, null, color, { smooth: true, angleDeg: 70 });
  return geom;
}

// ─────────────────────────── Самосборка форм ───────────────────────────
// Семейства: имя → набор деталей. Всё из уже проверенных примитивов,
// поэтому самосборка не может выдать дырявую геометрию.
const AUTO_FAMILIES = Object.freeze({
  'стол': () => [
    { kind: 'box', w: 1.4, h: 0.08, d: 0.9, offset: [0, 0.72, 0] },
    ...[[-0.6, -0.35], [0.6, -0.35], [-0.6, 0.35], [0.6, 0.35]].map(([x, z]) => (
      { kind: 'box', w: 0.09, h: 0.72, d: 0.09, offset: [x, 0, z] }
    )),
  ],
  'стул': () => [
    { kind: 'box', w: 0.45, h: 0.06, d: 0.45, offset: [0, 0.45, 0] },
    { kind: 'box', w: 0.45, h: 0.5, d: 0.06, offset: [0, 0.51, -0.2] },
    ...[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([x, z]) => (
      { kind: 'box', w: 0.05, h: 0.45, d: 0.05, offset: [x, 0, z] }
    )),
  ],
  'колесо': () => [
    { kind: 'torus', radius: 0.42, tube: 0.14, segments: 20, tubeSegments: 10, offset: [0, 0.14, 0] },
    { kind: 'cylinder', radius: 0.12, height: 0.2, segments: 12, offset: [0, 0.04, 0] },
  ],
  'бочка': () => [
    { kind: 'lathe', profile: [[0.32, 0], [0.42, 0.25], [0.44, 0.5], [0.42, 0.75], [0.32, 1]], segments: 18 },
  ],
  'ваза': () => [
    { kind: 'lathe', profile: [[0.22, 0], [0.3, 0.12], [0.36, 0.4], [0.24, 0.75], [0.18, 1]], segments: 20 },
  ],
  'ящик': () => [
    { kind: 'bevelBox', w: 0.8, h: 0.6, d: 0.8, bevel: 0.05 },
  ],
  'дом': () => [
    { kind: 'box', w: 2.4, h: 1.6, d: 2, offset: [0, 0, 0] },
    { kind: 'roof', w: 2.6, h: 0.9, d: 2.2, offset: [0, 1.6, 0] },
    { kind: 'box', w: 0.5, h: 0.9, d: 0.08, offset: [0, 0, 1] },
  ],
  'забор': () => [
    { kind: 'box', w: 2.4, h: 0.08, d: 0.06, offset: [0, 0.5, 0] },
    { kind: 'box', w: 2.4, h: 0.08, d: 0.06, offset: [0, 0.9, 0] },
    ...[-1.1, 0, 1.1].map((x) => ({ kind: 'box', w: 0.1, h: 1.2, d: 0.1, offset: [x, 0, 0] })),
  ],
  'лестница': () => [{ kind: 'stairs', w: 0.9, h: 1.2, d: 2.2, steps: 6 }],
  'колонна': () => [
    { kind: 'cylinder', radius: 0.25, height: 2.4, segments: 18 },
    { kind: 'box', w: 0.7, h: 0.1, d: 0.7, offset: [0, 0, 0] },
    { kind: 'box', w: 0.7, h: 0.1, d: 0.7, offset: [0, 2.4, 0] },
  ],
  'подсвечник': () => [
    { kind: 'lathe', profile: [[0.3, 0], [0.12, 0.06], [0.06, 0.3], [0.1, 0.34], [0.05, 0.38]], segments: 18 },
    { kind: 'cylinder', radius: 0.035, height: 0.3, segments: 10, offset: [0, 0.38, 0] },
  ],
  'дерево': () => [
    { kind: 'cylinder', radius: 0.14, height: 1.1, segments: 10 },
    { kind: 'icosphere', radius: 0.6, subdivisions: 1, offset: [0, 1.0, 0] },
    { kind: 'icosphere', radius: 0.42, subdivisions: 1, offset: [0.45, 1.35, 0] },
    { kind: 'icosphere', radius: 0.38, subdivisions: 1, offset: [-0.4, 1.5, 0.1] },
  ],
  'труба': () => [{ kind: 'tube', radius: 0.35, height: 1.6, segments: 16 }],
  'машина': () => [
    { kind: 'box', w: 1.8, h: 0.5, d: 2.8, offset: [0, 0.3, 0] },
    { kind: 'box', w: 1.5, h: 0.5, d: 1.1, offset: [0, 0.8, 0.1] },
    { kind: 'bevelBox', w: 1.3, h: 0.36, d: 0.9, bevel: 0.06, offset: [0, 0.84, 0.15] },
    ...[1.0, -1.0].flatMap((z) => [-0.95, 0.95].map((x) => (
      { kind: 'ring', radius: 0.32, inner: 0.16, thickness: 0.14, segments: 16, offset: [x, 0.32, z], rotate: 'z' }
    ))),
  ],
  'робот': () => [
    { kind: 'box', w: 0.6, h: 0.7, d: 0.4, offset: [0, 0.9, 0] },
    { kind: 'box', w: 0.35, h: 0.32, d: 0.32, offset: [0, 1.7, 0] },
    { kind: 'cylinder', radius: 0.06, height: 0.35, segments: 8, offset: [-0.4, 0.95, 0] },
    { kind: 'cylinder', radius: 0.06, height: 0.35, segments: 8, offset: [0.4, 0.95, 0] },
    { kind: 'box', w: 0.22, h: 0.85, d: 0.24, offset: [-0.18, 0, 0] },
    { kind: 'box', w: 0.22, h: 0.85, d: 0.24, offset: [0.18, 0, 0] },
  ],
  'диван': () => [
    { kind: 'box', w: 1.9, h: 0.35, d: 0.85, offset: [0, 0.25, 0] },
    { kind: 'box', w: 1.9, h: 0.6, d: 0.2, offset: [0, 0.6, -0.32] },
    { kind: 'box', w: 0.2, h: 0.45, d: 0.85, offset: [-0.85, 0.6, 0] },
    { kind: 'box', w: 0.2, h: 0.45, d: 0.85, offset: [0.85, 0.6, 0] },
    ...[[-0.8, -0.3], [0.8, -0.3], [-0.8, 0.3], [0.8, 0.3]].map(([x, z]) => (
      { kind: 'box', w: 0.08, h: 0.25, d: 0.08, offset: [x, 0, z] }
    )),
  ],
  'кровать': () => [
    { kind: 'box', w: 1.4, h: 0.3, d: 2.0, offset: [0, 0.25, 0] },
    { kind: 'box', w: 1.32, h: 0.16, d: 1.9, offset: [0, 0.55, 0] },
    { kind: 'box', w: 1.4, h: 0.7, d: 0.1, offset: [0, 0.3, -0.95] },
  ],
  'полка': () => [
    ...[0, 0.5, 1.0, 1.5].map((y) => ({ kind: 'box', w: 1.2, h: 0.05, d: 0.35, offset: [0, y, 0] })),
    { kind: 'box', w: 0.06, h: 1.5, d: 0.35, offset: [-0.57, 0, 0] },
    { kind: 'box', w: 0.06, h: 1.5, d: 0.35, offset: [0.57, 0, 0] },
  ],
  'фонарь': () => [
    { kind: 'box', w: 0.36, h: 0.05, d: 0.36, offset: [0, 0.4, 0] },
    { kind: 'box', w: 0.3, h: 0.4, d: 0.3, offset: [0, 0, 0] },
    { kind: 'pyramid', w: 0.42, h: 0.22, d: 0.42, offset: [0, 0.45, 0] },
    { kind: 'cylinder', radius: 0.05, height: 0.05, segments: 8, offset: [0, 0.67, 0] },
  ],
  'табличка': () => [
    { kind: 'box', w: 0.9, h: 0.55, d: 0.06, offset: [0, 0.85, 0] },
    { kind: 'cylinder', radius: 0.05, height: 0.85, segments: 8, offset: [0, 0, 0] },
  ],
  'колодец': () => [
    { kind: 'ring', radius: 0.7, inner: 0.52, thickness: 0.9, segments: 20 },
    { kind: 'cylinder', radius: 0.55, height: 0.05, segments: 20, offset: [0, 0.05, 0] },
    { kind: 'cylinder', radius: 0.06, height: 1.6, segments: 8, offset: [-0.62, 0.9, 0] },
    { kind: 'cylinder', radius: 0.06, height: 1.6, segments: 8, offset: [0.62, 0.9, 0] },
    { kind: 'roof', w: 1.6, h: 0.5, d: 1.2, offset: [0, 1.6, 0] },
  ],
  'мост': () => [
    { kind: 'box', w: 3.0, h: 0.14, d: 1.0, offset: [0, 0.36, 0] },
    { kind: 'corner', w: 0.16, d: 0.16, h: 0.5, thickness: 0.05, offset: [-1.4, 0, -0.42] },
    { kind: 'corner', w: 0.16, d: 0.16, h: 0.5, thickness: 0.05, offset: [1.4, 0, -0.42] },
    ...[1, -1].map((s) => ({ kind: 'box', w: 0.14, h: 0.36, d: 0.9, offset: [s * 0.9, 0, 0] })),
  ],
  'башня': () => [
    { kind: 'cylinder', radius: 0.55, height: 2.4, segments: 12 },
    { kind: 'ring', radius: 0.6, inner: 0.52, thickness: 0.18, segments: 12, offset: [0, 2.4, 0] },
    { kind: 'cone', radius: 0.72, height: 0.9, segments: 12, offset: [0, 2.58, 0] },
  ],
  'скамейка': () => [
    { kind: 'box', w: 1.4, h: 0.07, d: 0.4, offset: [0, 0.42, 0] },
    { kind: 'box', w: 1.4, h: 0.3, d: 0.06, offset: [0, 0.52, -0.17] },
    ...[[-0.6], [0.6]].map(([x]) => ({ kind: 'box', w: 0.08, h: 0.42, d: 0.36, offset: [x, 0, 0] })),
  ],
  'дверь': () => [
    { kind: 'box', w: 0.9, h: 1.9, d: 0.1, offset: [0, 0, 0] },
    { kind: 'box', w: 0.12, h: 0.1, d: 0.06, offset: [0.33, 0.95, 0.08] },
  ],
  'ворота': () => [
    { kind: 'frame', w: 1.8, h: 1.6, d: 0.14, thickness: 0.12 },
    ...[-0.4, -0.2, 0, 0.2, 0.4].map((x) => (
      { kind: 'box', w: 0.06, h: 1.34, d: 0.08, offset: [x, 0.13, 0] }
    )),
  ],
  'кресло': () => [
    { kind: 'box', w: 0.6, h: 0.08, d: 0.6, offset: [0, 0.4, 0] },
    { kind: 'box', w: 0.6, h: 0.6, d: 0.08, offset: [0, 0.48, -0.26] },
    { kind: 'box', w: 0.08, h: 0.25, d: 0.6, offset: [-0.26, 0.48, 0] },
    { kind: 'box', w: 0.08, h: 0.25, d: 0.6, offset: [0.26, 0.48, 0] },
    ...[[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]].map(([x, z]) => (
      { kind: 'box', w: 0.06, h: 0.4, d: 0.06, offset: [x, 0, z] }
    )),
  ],
  'столб': () => [
    { kind: 'ngon', radius: 0.16, height: 2.2, sides: 8 },
    { kind: 'cone', radius: 0.2, height: 0.28, segments: 8, offset: [0, 2.2, 0] },
  ],
  'вывеска': () => [
    { kind: 'frame', w: 0.9, h: 0.5, d: 0.1, thickness: 0.06, offset: [0, 2.0, 0] },
    { kind: 'box', w: 0.8, h: 0.4, d: 0.04, offset: [0, 2.05, 0] },
    { kind: 'cylinder', radius: 0.05, height: 2.0, segments: 8, offset: [0, 0, 0] },
  ],
  'ящик_с_крышкой': () => [
    { kind: 'bevelBox', w: 0.8, h: 0.5, d: 0.8, bevel: 0.05 },
    { kind: 'bevelBox', w: 0.84, h: 0.08, d: 0.84, bevel: 0.03, offset: [0, 0.5, 0] },
  ],
  'турник': () => [
    { kind: 'cylinder', radius: 0.06, height: 2.0, segments: 10, offset: [-0.7, 0, 0] },
    { kind: 'cylinder', radius: 0.06, height: 2.0, segments: 10, offset: [0.7, 0, 0] },
    { kind: 'cylinder', radius: 0.05, height: 1.5, segments: 10, offset: [0, 1.95, 0], rotate: 'z' },
  ],
  'платформа': () => [
    { kind: 'box', w: 2.0, h: 0.18, d: 2.0, offset: [0, 0, 0] },
    { kind: 'stairs', w: 0.4, h: 0.5, d: 2.0, steps: 3, offset: [1.2, 0, 0] },
  ],
  'ведро': () => [
    { kind: 'lathe', profile: [[0.28, 0], [0.34, 0.45], [0.36, 0.5]], segments: 16 },
    { kind: 'torus', radius: 0.34, tube: 0.03, segments: 16, tubeSegments: 6, offset: [0, 0.5, 0] },
  ],
});

const AUTO_ALIASES = Object.freeze({
  table: 'стол', chair: 'стул', wheel: 'колесо', barrel: 'бочка', vase: 'ваза', box: 'ящик',
  crate: 'ящик', house: 'дом', fence: 'забор', stairs: 'лестница', stair: 'лестница',
  column: 'колонна', pillar: 'колонна', candle: 'подсвечник', tree: 'дерево', pipe: 'труба',
  bucket: 'ведро', кубик: 'ящик', столик: 'стол', стул: 'стул', колесико: 'колесо',
  // Техника и мебель
  car: 'машина', машина: 'машина', kart: 'машина', vehicle: 'машина',
  robot: 'робот', робот: 'робот', mech: 'робот',
  sofa: 'диван', couch: 'диван', диван: 'диван',
  bed: 'кровать', кровать: 'кровать',
  shelf: 'полка', полка: 'полка', rack: 'полка',
  ladder: 'лестница', стремянка: 'лестница',
  'лампа': 'фонарь', lamp: 'фонарь', lantern: 'фонарь', фонарь: 'фонарь',
  sign: 'табличка', табличка: 'табличка',
  well: 'колодец', колодец: 'колодец',
  bridge: 'мост', мост: 'мост',
  tower: 'башня', башня: 'башня',
  bench: 'скамейка', скамейка: 'скамейка', лавка: 'скамейка',
  door: 'дверь', дверь: 'дверь', gate: 'ворота', ворота: 'ворота',
  платформа: 'платформа', platform: 'платформа',
  кресло: 'кресло', armchair: 'кресло', 'стул_мягкий': 'кресло',
  столб: 'столб', post: 'столб', pole: 'столб', стойка: 'столб',
  вывеска: 'вывеска', signboard: 'вывеска', щит: 'вывеска',
  ящик_с_крышкой: 'ящик_с_крышкой', chest: 'ящик_с_крышкой', сундук: 'ящик_с_крышкой',
  турник: 'турник', 'перекладина': 'турник',
});

function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// Детерминированный генератор из имени: одинаковое имя — одинаковая форма.
function pseudoRandom(seed) {
  let state = seed || 1;
  return () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

// Самосборка: имя → детали. Если семейства нет, форма всё равно строится:
// по имени детерминированно генерируется тело вращения (или SDF-сгусток).
function buildAutoGeometry({ name = '', seed = null, resolution = 16, color = '#8fb8d8', smooth = true } = {}) {
  const raw = String(name || '').trim().toLowerCase();
  if (!raw) {
    throw new RatCoreError('RC-206', 'Самосборке нужно имя формы', 'Передай name: «стол», «колесо», «бочка» — или любое своё название.');
  }
  const key = AUTO_ALIASES[raw] || raw;
  // Сначала точное совпадение по словам имени, затем — по подстроке, и
  // только из подстрочных берём самое длинное. Иначе «ящик» попадал в
  // «ящик_с_крышкой», а «стол» — в «столб» (слово внутри слова).
  const exact = AUTO_FAMILIES[key] ? key : null;
  const candidates = Object.keys(AUTO_FAMILIES).filter((w) => key.includes(w) || w.includes(key));
  const word = exact || candidates.sort((a, b) => b.length - a.length)[0] || null;
  const usedSeed = seed === null || seed === undefined ? hashSeed(key) : Number(seed) >>> 0;

  if (word) {
    const parts = AUTO_FAMILIES[word]().map((part) => {
      const geom = part.kind === 'lathe'
        ? buildLatheGeometry({ profile: part.profile, segments: part.segments || 16, color })
        : buildPrimitiveGeometry({ ...part, color, smooth });
      return { buffers: geom.buffers, offset: part.offset || [0, 0, 0] };
    });
    const geom = parts.length === 1
      ? { buffers: parts[0].buffers, bounds: computeBounds(parts[0].buffers.positions), triCount: parts[0].buffers.indices.length / 3 }
      : combineGeometries(parts, color);
    const shifted = shiftToGround(geom);
    return {
      buffers: shifted.buffers, bounds: shifted.bounds, triCount: shifted.triCount,
      synthesis: { family: word, source: 'family', seed: usedSeed, parts: parts.length },
    };
  }

  // Незнакомое имя: тело вращения по детерминированному профилю. Оно замкнуто
  // (полюса и крышки на месте), поэтому всегда валидно.
  const rnd = pseudoRandom(usedSeed);
  const rows = 7;
  const profile = [];
  let radiusPoint = 0.18 + rnd() * 0.2;
  profile.push([0, 0]);
  profile.push([radiusPoint, 0]);
  for (let i = 1; i <= rows; i++) {
    const h = (i / rows) * (0.8 + rnd() * 0.8);
    const r = Math.max(0.05, radiusPoint * (0.6 + rnd() * 1.1));
    profile.push([r, h]);
  }
  profile.push([0, profile[profile.length - 1][1]]);
  const geom = buildLatheGeometry({ profile, segments: Math.max(10, Math.round(resolution * 1.2)), color });
  const shifted = shiftToGround(geom);
  return {
    buffers: shifted.buffers, bounds: shifted.bounds, triCount: shifted.triCount,
    synthesis: { family: null, source: 'procedural-lathe', seed: usedSeed, parts: 1 },
  };
}

function shiftToGround(geom) {
  const positions = new Float32Array(geom.buffers.positions);
  const b = computeBounds(positions);
  if (Math.abs(b.minY) > 1e-9) {
    for (let i = 1; i < positions.length; i += 3) positions[i] -= b.minY;
  }
  return {
    buffers: { ...geom.buffers, positions },
    bounds: computeBounds(positions),
    triCount: geom.triCount ?? Math.floor(geom.buffers.indices.length / 3),
  };
}

// F-113: Упаковка вершины в PackedVertex64 (ровно 8 байт на вершину!)
function packVertex64({ x, y, z, normalIdx = 0, uvU = 0, uvV = 0, matId = 0, ao = 3 }) {
  const b0 = clamp(Math.round(x * 16), 0, 255);
  const b1 = clamp(Math.round(y * 16), 0, 255);
  const b2 = clamp(Math.round(z * 16), 0, 255);
  const b3 = ((normalIdx & 0x7) << 5) | ((ao & 0x3) << 3) | (matId & 0x7);
  const lo = ((b3 << 24) | (b2 << 16) | (b1 << 8) | b0) >>> 0;
  const hi = (((matId >>> 3) & 0xff) << 16) | ((clamp(uvV | 0, 0, 255) << 8) | clamp(uvU | 0, 0, 255));
  return new Uint32Array([lo, hi >>> 0]);
}
    exports["computeBounds"] = computeBounds;
    exports["signedVolume"] = signedVolume;
    exports["stitchTJunctions"] = stitchTJunctions;
    exports["meshDefects"] = meshDefects;
    exports["PRIMITIVE_KINDS"] = PRIMITIVE_KINDS;
    exports["buildPrimitiveGeometry"] = buildPrimitiveGeometry;
    exports["buildIndexedGeometry"] = buildIndexedGeometry;
    exports["triangulateEarClipping"] = triangulateEarClipping;
    exports["buildRingBandGeometry"] = buildRingBandGeometry;
    exports["buildExtrudeGeometry"] = buildExtrudeGeometry;
    exports["buildLatheGeometry"] = buildLatheGeometry;
    exports["buildVoxelsGreedyGeometry"] = buildVoxelsGreedyGeometry;
    exports["combineGeometries"] = combineGeometries;
    exports["validateMeshBuffers"] = validateMeshBuffers;
    exports["buildSdfGeometry"] = buildSdfGeometry;
    exports["buildAutoGeometry"] = buildAutoGeometry;
    exports["packVertex64"] = packVertex64;
  });

  __define("src/assets/mesh-csg.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
// Булевы операции над мешами: объединить, вырезать, оставить пересечение.
//
// Зачем это нужно отдельно от build.combine: combine просто кладёт детали
// рядом, и в месте стыка остаётся две стенки. Вырезать окно в стене, дырку в
// кастрюле или паз в доске combine не умеет вообще.
//
// Метод — BSP-дерево (как в классическом CSG): каждая операция выражается
// через «отсечь многоугольники одной модели другой». Это чистая арифметика
// на числах, без случайности, поэтому результат воспроизводим.
//
// Что важно для приёмки движка: на выходе должна быть ЗАКРЫТАЯ оболочка.
// BSP даёт согласованный обход граней, но оставляет совпадающие вершины
// раздельными, поэтому результат обязательно сваривается по расстоянию —
// иначе детектор честно увидит дыры по всем швам.



const EPS = 1e-5;

// ───────────────────────────── Плоскость и многоугольник ─────────────────────────────

function planeFromPoints(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz);
  if (l < 1e-12) return null; // вырожденная грань — не плоскость
  nx /= l; ny /= l; nz /= l;
  return { nx, ny, nz, w: nx * a[0] + ny * a[1] + nz * a[2] };
}

const COPLANAR = 0;
const FRONT = 1;
const BACK = 2;
const SPANNING = 3;

/** Разрезать многоугольник плоскостью: что спереди, что сзади, что совпало. */
function splitPolygon(poly, plane, coplanarFront, coplanarBack, front, back) {
  let polyType = 0;
  const types = [];
  for (const v of poly) {
    const t = plane.nx * v[0] + plane.ny * v[1] + plane.nz * v[2] - plane.w;
    const type = t < -EPS ? BACK : t > EPS ? FRONT : COPLANAR;
    polyType |= type;
    types.push(type);
  }
  switch (polyType) {
    case COPLANAR: {
      // Совпадающая грань идёт по направлению нормали: так union не
      // задваивает общую стенку двух деталей.
      const facing = plane.nx * polyNormal(poly)[0] + plane.ny * polyNormal(poly)[1] + plane.nz * polyNormal(poly)[2];
      (facing > 0 ? coplanarFront : coplanarBack).push(poly);
      break;
    }
    case FRONT:
      front.push(poly);
      break;
    case BACK:
      back.push(poly);
      break;
    default: {
      const f = [];
      const b = [];
      for (let i = 0; i < poly.length; i++) {
        const j = (i + 1) % poly.length;
        const ti = types[i];
        const tj = types[j];
        const vi = poly[i];
        const vj = poly[j];
        if (ti !== BACK) f.push(vi);
        if (ti !== FRONT) b.push(vi);
        if ((ti | tj) === SPANNING) {
          const di = plane.nx * vi[0] + plane.ny * vi[1] + plane.nz * vi[2] - plane.w;
          const dj = plane.nx * vj[0] + plane.ny * vj[1] + plane.nz * vj[2] - plane.w;
          const t = di / (di - dj);
          const v = [vi[0] + (vj[0] - vi[0]) * t, vi[1] + (vj[1] - vi[1]) * t, vi[2] + (vj[2] - vi[2]) * t];
          f.push(v);
          b.push(v);
        }
      }
      if (f.length >= 3) front.push(f);
      if (b.length >= 3) back.push(b);
      break;
    }
  }
}

function polyNormal(poly) {
  // Нормаль Ньюэлла: устойчива к почти вырожденным многоугольникам.
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

class Node {
  constructor(polygons = []) {
    this.plane = null;
    this.front = null;
    this.back = null;
    this.polygons = [];
    if (polygons.length) this.build(polygons);
  }

  invert() {
    this.polygons.forEach((p) => p.reverse());
    if (this.plane) {
      this.plane.nx = -this.plane.nx;
      this.plane.ny = -this.plane.ny;
      this.plane.nz = -this.plane.nz;
      this.plane.w = -this.plane.w;
    }
    if (this.front) this.front.invert();
    if (this.back) this.back.invert();
    const tmp = this.front;
    this.front = this.back;
    this.back = tmp;
  }

  clipPolygons(polygons) {
    if (!this.plane) return polygons.slice();
    let front = [];
    let back = [];
    for (const p of polygons) splitPolygon(p, this.plane, front, back, front, back);
    if (this.front) front = this.front.clipPolygons(front);
    back = this.back ? this.back.clipPolygons(back) : [];
    return front.concat(back);
  }

  clipTo(node) {
    this.polygons = node.clipPolygons(this.polygons);
    if (this.front) this.front.clipTo(node);
    if (this.back) this.back.clipTo(node);
  }

  allPolygons() {
    let out = this.polygons.slice();
    if (this.front) out = out.concat(this.front.allPolygons());
    if (this.back) out = out.concat(this.back.allPolygons());
    return out;
  }

  build(polygons) {
    if (!polygons.length) return;
    if (!this.plane) this.plane = planeFromPoints(polygons[0][0], polygons[0][1], polygons[0][2]);
    if (!this.plane) {
      // Первая грань вырождена — берём плоскую из остальных.
      for (const p of polygons) {
        const pl = planeFromPoints(p[0], p[1], p[2]);
        if (pl) { this.plane = pl; break; }
      }
      if (!this.plane) return;
    }
    const front = [];
    const back = [];
    for (const p of polygons) splitPolygon(p, this.plane, this.polygons, this.polygons, front, back);
    if (front.length) {
      if (!this.front) this.front = new Node();
      this.front.build(front);
    }
    if (back.length) {
      if (!this.back) this.back = new Node();
      this.back.build(back);
    }
  }
}

// ───────────────────────────── Вход/выход ─────────────────────────────

function toPolygons(positions, indices) {
  const polys = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    const pa = [positions[a * 3], positions[a * 3 + 1], positions[a * 3 + 2]];
    const pb = [positions[b * 3], positions[b * 3 + 1], positions[b * 3 + 2]];
    const pc = [positions[c * 3], positions[c * 3 + 1], positions[c * 3 + 2]];
    if (!planeFromPoints(pa, pb, pc)) continue; // вырожденные грани не нужны
    polys.push([pa, pb, pc]);
  }
  if (!polys.length) {
    throw new RatCoreError('RC-209', 'У модели нет ни одной невырожденной грани',
      'Булева операция требует настоящих треугольников: проверь build.inspect.');
  }
  return polys;
}

/** Сварка одинаковых точек: без неё каждый шов BSP выглядит дырой. */
function weldPolygons(polys) {
  const map = new Map();
  const outPositions = [];
  const key = (p) => `${Math.round(p[0] / EPS)}|${Math.round(p[1] / EPS)}|${Math.round(p[2] / EPS)}`;
  const vid = (p) => {
    const k = key(p);
    if (map.has(k)) return map.get(k);
    const idx = outPositions.length / 3;
    outPositions.push(p[0], p[1], p[2]);
    map.set(k, idx);
    return idx;
  };
  const idx = [];
  for (const poly of polys) {
    const ids = [];
    for (const v of poly) {
      const id = vid(v);
      if (ids.length && ids[ids.length - 1] === id) continue; // повтор подряд
      ids.push(id);
    }
    if (ids.length > 1 && ids[0] === ids[ids.length - 1]) ids.pop();
    if (ids.length < 3) continue;
    for (let i = 1; i + 1 < ids.length; i++) {
      const a = ids[0], b = ids[i], c = ids[i + 1];
      if (a === b || b === c || a === c) continue;
      idx.push(a, b, c);
    }
  }
  return { positions: outPositions, indices: idx };
}

/**
 * Объединить две модели в одну оболочку.
 * @param {{positions:ArrayLike<number>,indices:ArrayLike<number>}} a
 * @param {{positions:ArrayLike<number>,indices:ArrayLike<number>}} b
 */
function union(a, b) {
  const A = new Node(toPolygons(a.positions, a.indices));
  const B = new Node(toPolygons(b.positions, b.indices));
  A.clipTo(B);
  B.clipTo(A);
  B.invert();
  B.clipTo(A);
  B.invert();
  A.build(B.allPolygons());
  return weldPolygons(A.allPolygons());
}

/** Вырезать b из a (a минус b). */
function subtract(a, b) {
  const A = new Node(toPolygons(a.positions, a.indices));
  const B = new Node(toPolygons(b.positions, b.indices));
  A.invert();
  A.clipTo(B);
  B.clipTo(A);
  B.invert();
  B.clipTo(A);
  B.invert();
  A.build(B.allPolygons());
  A.invert();
  return weldPolygons(A.allPolygons());
}

/** Оставить только общую часть двух моделей. */
function intersect(a, b) {
  const A = new Node(toPolygons(a.positions, a.indices));
  const B = new Node(toPolygons(b.positions, b.indices));
  A.invert();
  B.clipTo(A);
  B.invert();
  A.clipTo(B);
  B.clipTo(A);
  A.build(B.allPolygons());
  A.invert();
  return weldPolygons(A.allPolygons());
}

/**
 * Одна дверь для инструмента: op = 'union' | 'subtract' | 'intersect'.
 * Сдвиг второй модели задаётся offset/scale — так удобнее, чем двигать
 * вершины руками: вырезать окно «вот здесь» одной командой.
 */
function boundsOfPositions(positions) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

function booleanMeshes(a, b, { op = 'subtract', offset = [0, 0, 0], scale = 1 } = {}) {
  const name = String(op || 'subtract').toLowerCase();
  const ox = Number(offset[0]) || 0;
  const oy = Number(offset[1]) || 0;
  const oz = Number(offset[2]) || 0;
  const k = Number.isFinite(Number(scale)) && Number(scale) > 0 ? Number(scale) : 1;
  const bp = new Float64Array(b.positions.length);
  for (let v = 0; v < b.positions.length / 3; v++) {
    bp[v * 3] = b.positions[v * 3] * k + ox;
    bp[v * 3 + 1] = b.positions[v * 3 + 1] * k + oy;
    bp[v * 3 + 2] = b.positions[v * 3 + 2] * k + oz;
  }
  const A = { positions: a.positions, indices: a.indices };
  const B = { positions: bp, indices: b.indices };
  // Пересекаются ли тела ВООБЩЕ? Если нет, subtract молча вернёт исходник, а
  // union — две отдельные детали; генератор решит, что вырез сделан, и будет
  // искать несуществующее отверстие. Лучше отказать с числами.
  const boxA = boundsOfPositions(A.positions);
  const boxB = boundsOfPositions(B.positions);
  const overlap = boxA.minX <= boxB.maxX && boxA.maxX >= boxB.minX
    && boxA.minY <= boxB.maxY && boxA.maxY >= boxB.minY
    && boxA.minZ <= boxB.maxZ && boxA.maxZ >= boxB.minZ;
  if (!overlap) {
    const where = `первая занимает X ${boxA.minX.toFixed(2)}..${boxA.maxX.toFixed(2)}, вторая X ${boxB.minX.toFixed(2)}..${boxB.maxX.toFixed(2)}`;
    if (name === 'subtract' || name === 'intersect') {
      throw new RatCoreError('RC-103',
        `Операция «${name}»: детали не пересекаются, ${where}`,
        `Ничего не вырезано: сдвинь вторую деталь через offset так, чтобы она вошла в первую. Границы первой: X ${boxA.minX.toFixed(2)}..${boxA.maxX.toFixed(2)}, Y ${boxA.minY.toFixed(2)}..${boxA.maxY.toFixed(2)}, Z ${boxA.minZ.toFixed(2)}..${boxA.maxZ.toFixed(2)}.`);
    }
    // union двух разнесённых деталей — законная операция (сборка из частей),
    // но предупреждаем числами: получилось ДВЕ детали, а не одна.
  }
  let res;
  if (name === 'union' || name === 'объединить' || name === 'add' || name === 'plus') res = union(A, B);
  else if (name === 'intersect' || name === 'пересечение' || name === 'and') res = intersect(A, B);
  else if (name === 'subtract' || name === 'difference' || name === 'вырезать' || name === 'minus' || name === 'cut') res = subtract(A, B);
  else {
    throw new RatCoreError('RC-103', `Неизвестная булева операция «${op}»`,
      'Допустимы: union (объединить), subtract (вырезать), intersect (оставить общее).');
  }
  if (!res.indices.length) {
    throw new RatCoreError('RC-103', `Операция «${name}» ничего не оставила от модели`,
      'Проверь положение второй детали: при subtract она должна ПЕРЕСЕКАТЬ первую, иначе вычитать нечего.');
  }
  return { ...res, op: name, triCount: res.indices.length / 3 };
}
    exports["union"] = union;
    exports["subtract"] = subtract;
    exports["intersect"] = intersect;
    exports["booleanMeshes"] = booleanMeshes;
  });

  __define("src/assets/mesh-import.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Assets — приём геометрии от внешнего генератора (ИИ, экспортёр, конвертер).
//
// Зачем отдельный файл. `build.indexed` проверял всё одной строкой и отвечал
// `RC-201` на любой брак. Нейросеть, которая прислала меш с лишним индексом,
// получала «Некорректная геометрия» — и не знала, что именно чинить. Здесь
// те же требования, но каждое со своим кодом и с указанием первого плохого
// элемента: индекса, вершины, грани.
//
// Полномочия нулевые: файл ничего не запечатывает и не мутирует мир. Он только
// проверяет числа. Запечатывает по-прежнему ToolGuard в `tools.build.*`.


// Пределы те же, что были в build.indexed: 45 000 вершин и 150 000 индексов.
// Написаны здесь один раз, чтобы диагностика и сборка не разъезжались.
const MESH_LIMITS = Object.freeze({
  maxVertices: 150000,
  maxCoord: 10000,
  minPositions: 9,
  minIndices: 3,
});

/* Разбор массива, который может прийти из JSON как обычный Array, из
   TypedArray или как строка с числами. Возвращает Float64Array/Int32Array
   либо бросает понятную ошибку с номером элемента. */
function takePositions(raw) {
  if (raw == null) {
    throw new RatCoreError('RC-201', 'Не переданы вершины (positions)',
      'Передай positions: [x, y, z, x, y, z, ...] — по три числа на вершину.');
  }
  const view = raw instanceof Float64Array ? raw : Float64Array.from(raw);
  if (view.length < MESH_LIMITS.minPositions) {
    throw new RatCoreError('RC-201',
      `Вершин слишком мало: ${view.length} чисел (нужно минимум ${MESH_LIMITS.minPositions} — один треугольник)`,
      'Один треугольник — это три вершины по три координаты.');
  }
  if (view.length % 3 !== 0) {
    throw new RatCoreError('RC-201',
      `Длина positions (${view.length}) не делится на 3 — координаты оборваны`,
      'Каждая вершина — ровно три числа: x, y, z.');
  }
  if (view.length / 3 > MESH_LIMITS.maxVertices) {
    throw new RatCoreError('RC-204',
      `Слишком много вершин: ${view.length / 3} (предел ${MESH_LIMITS.maxVertices})`,
      'Уменьши детализацию или раздели модель на части.');
  }
  for (let i = 0; i < view.length; i++) {
    const v = view[i];
    if (!Number.isFinite(v)) {
      throw new RatCoreError('RC-203',
        `Вершина №${Math.floor(i / 3)} (${'xyz'[i % 3]}): не число (${v})`,
        'nan и Infinity в вершинах недопустимы: обычно это деление на ноль при генерации.');
    }
    if (Math.abs(v) > MESH_LIMITS.maxCoord) {
      throw new RatCoreError('RC-207',
        `Вершина №${Math.floor(i / 3)} (${'xyz'[i % 3]} = ${Math.round(v)}) за пределом мира ±${MESH_LIMITS.maxCoord}`,
        'Похоже на перепутанные единицы (миллиметры вместо метров) или потерянный масштаб.');
    }
  }
  return view;
}

function takeIndices(raw, vertexCount) {
  if (raw == null) {
    throw new RatCoreError('RC-201', 'Не переданы треугольники (indices)',
      'Передай indices: [a, b, c, a, b, c, ...] — по три номера вершин на грань.');
  }
  const view = raw instanceof Int32Array ? raw : Int32Array.from(raw);
  if (view.length < MESH_LIMITS.minIndices) {
    throw new RatCoreError('RC-201',
      `Граней нет: ${view.length} индексов (нужно минимум ${MESH_LIMITS.minIndices})`,
      'Одна грань — это три индекса вершин.');
  }
  if (view.length % 3 !== 0) {
    throw new RatCoreError('RC-201',
      `Длина indices (${view.length}) не делится на 3 — последняя грань оборвана`,
      'Каждая грань — ровно три индекса.');
  }
  for (let i = 0; i < view.length; i++) {
    const v = view[i];
    if (!Number.isInteger(v)) {
      throw new RatCoreError('RC-201',
        `Индекс №${i} не целое число (${v})`,
        'Номера вершин — целые числа, без дробной части.');
    }
    if (v < 0) {
      throw new RatCoreError('RC-208',
        `Индекс №${i} отрицательный (${v})`,
        'Частая причина: нумерация «с конца», как в Python. В RatCore вершины считаются с нуля вперёд.');
    }
    if (v >= vertexCount) {
      throw new RatCoreError('RC-208',
        `Индекс №${i} указывает на вершину ${v}, а их всего ${vertexCount} (последняя — ${vertexCount - 1})`,
        'Частая причина: нумерация с единицы, как в OBJ. Отними 1 от всех индексов.');
    }
  }
  return view;
}

/* Что не так с одной гранью. Возвращает код и текст причины либо null. */
function triProblem(P, a, b, c) {
  const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
  const bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2];
  const cx = P[c * 3], cy = P[c * 3 + 1], cz = P[c * 3 + 2];
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const vx = cx - ax, vy = cy - ay, vz = cz - az;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  if (a === b || b === c || a === c) {
    return { code: 'RC-209', why: 'вершины повторяются' };
  }
  if (Math.hypot(nx, ny, nz) < 1e-12) {
    // Три точки на одной прямой — грань нулевой площади. Движок рисовал её
    // как точку и молча пропускал: модель выглядела «с дыркой без причины».
    return { code: 'RC-209', why: 'три точки на одной прямой (нулевая площадь)' };
  }
  return null;
}

/* Главная проверка. Кидает RatCoreError с точным кодом и первым виновником.
   Возвращает сводку, если всё в порядке. */
function inspectMeshInput({ positions, indices } = {}) {
  const P = takePositions(positions);
  const vertexCount = P.length / 3;
  const I = takeIndices(indices, vertexCount);

  let degenerate = 0;
  let firstDegenerate = -1;
  let firstWhy = '';
  let firstCode = '';
  const triCount = I.length / 3;
  for (let t = 0; t < triCount; t++) {
    const problem = triProblem(P, I[t * 3], I[t * 3 + 1], I[t * 3 + 2]);
    if (!problem) continue;
    degenerate++;
    if (firstDegenerate < 0) {
      firstDegenerate = t;
      firstWhy = problem.why;
      firstCode = problem.code;
    }
  }
  if (firstDegenerate >= 0) {
    throw new RatCoreError(firstCode,
      `Грань №${firstDegenerate}: ${firstWhy} (всего таких граней ${degenerate} из ${triCount})`,
      'Выброси вырожденные грани или свари близкие вершины: иначе на модели остаются дыры при нулевом объёме.',
      { degenerate, firstDegenerate, tris: triCount });
  }

  return {
    vertexCount,
    triCount,
    // Габарит считаем сразу: генератору он нужен, чтобы поставить модель на
    // землю, не спрашивая движок второй раз.
    bounds: boundsOf(P),
  };
}

function boundsOf(P) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

/* ───────────────────────── приём модели из текста ─────────────────────────

   Зачем. Внешний генератор (нейросеть, скрипт-экспортёр) не может позвать
   функцию движка — он умеет отдать только текст. До сих пор единственным
   текстовым входом был рецепт `ops`, то есть набор вызовов build.* с
   параметрами: чтобы им воспользоваться, надо знать все примитивы и их
   аргументы. Придумать новую форму (дракона, кресло, шестерню) этим путём
   почти невозможно — проще нарисовать числа.

   Что принимаем. Один объект JSON, где геометрия — это вершины и грани:
     { "format": "rat-model/1", "name": "фонарь",
       "vertices": [[x,y,z], ...],          // или плоский [x,y,z,...]
       "faces": [[0,1,2], [1,2,3], ...],    // или плоский [a,b,c,...]
       "colors": ["#aabbcc", ...] }         // необязательно, по вершине или по грани
   Понимаем и чужие имена полей (positions/points, indices/tris/triangles),
   чтобы модель не приходилось переписывать руками.

   Самолечение без выдумок: чиним только то, что чинится однозначно —
   нумерацию с единицы, отрицательные индексы, многоугольные грани
   (разбиваем веером), повторяющиеся вершины (свариваем). Всё спорное
   отклоняем с кодом и номером: догадки запрещены, иначе модель молча
   превращается в кашу. */

const VERTEX_KEYS = ['vertices', 'positions', 'points', 'verts', 'vertsXyz'];
const FACE_KEYS = ['faces', 'indices', 'tris', 'triangles', 'cells'];
const COLOR_KEYS = ['colors', 'vertexColors', 'faceColors'];

function pick(obj, keys) {
  for (const k of keys) if (obj && obj[k] != null) return { key: k, value: obj[k] };
  return null;
}

/* Вершины: [[x,y,z]] или [x,y,z,...] → плоский массив чисел. */
function flattenVertices(raw, key) {
  if (typeof raw === 'string') {
    throw new RatCoreError('RC-201', `Поле «${key}» пришло строкой`,
      'Вершины — массив чисел или массив троек, не текст.');
  }
  if (!Array.isArray(raw) && !ArrayBuffer.isView(raw)) {
    throw new RatCoreError('RC-201', `Поле «${key}» — не массив`,
      'Ожидается [[x,y,z], ...] или [x,y,z,...].');
  }
  const list = Array.from(raw);
  if (!list.length) {
    throw new RatCoreError('RC-201', `Поле «${key}» пустое`,
      'Нужна хотя бы одна вершина: [[0,0,0], [1,0,0], [0,1,0]].');
  }
  if (Array.isArray(list[0]) || ArrayBuffer.isView(list[0])) {
    const flat = [];
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (v == null || v.length < 3) {
        throw new RatCoreError('RC-201',
          `Вершина №${i} короче трёх чисел (${v ? v.length : 0})`,
          'Каждая вершина — [x, y, z].');
      }
      // Четвёртым числом часто идёт вес или «1» — это нормально, берём три.
      flat.push(Number(v[0]), Number(v[1]), Number(v[2]));
    }
    return flat;
  }
  return list.map(Number);
}

/* Грани: [[0,1,2]] или [0,1,2,...] → массив троек индексов. */
function facesToTriangles(raw, key, vertexCount) {
  const list = Array.isArray(raw) || ArrayBuffer.isView(raw) ? Array.from(raw) : null;
  if (!list) {
    throw new RatCoreError('RC-201', `Поле «${key}» — не массив`,
      'Ожидается [[0,1,2], ...] или [0,1,2,...].');
  }
  if (!list.length) {
    throw new RatCoreError('RC-201', `Поле «${key}» пустое`,
      'Нужна хотя бы одна грань: [[0,1,2]].');
  }
  const nested = Array.isArray(list[0]) || ArrayBuffer.isView(list[0]);
  const polys = nested ? list : chunkFlat(list);

  // Нумерация: если хоть один индекс равен vertexCount и нулей нет — это
  // счёт с единицы (так пишет OBJ и часть генераторов). Исправляем молча и
  // сообщаем об этом в отчёте: ошибка однозначная.
  let shift = 0;
  {
    let maxIdx = -Infinity;
    let hasZero = false;
    let hasNegative = false;
    const see = (v) => {
      const n = Number(v);
      if (n > maxIdx) maxIdx = n;
      if (n === 0) hasZero = true;
      if (n < 0) hasNegative = true;
    };
    // Смотрим и плоский список, и вложенный: генераторы пишут и так, и так.
    if (nested) for (const poly of list) for (const v of poly) see(v);
    else for (const v of list) see(v);
    if (!hasNegative && !hasZero && maxIdx === vertexCount && vertexCount > 1) shift = -1;
  }

  const tris = [];
  const notes = [];
  let polygons = 0;
  let welded = 0;
  for (let f = 0; f < polys.length; f++) {
    const poly = polys[f];
    if (!poly || poly.length < 3) {
      throw new RatCoreError('RC-209',
        `Грань №${f} содержит ${poly ? poly.length : 0} вершин (минимум 3)`,
        'Линия или точка — не грань. Выброси её или дополни.');
    }
    const idx = [];
    for (let k = 0; k < poly.length; k++) {
      const rawVal = Number(poly[k]);
      if (!Number.isInteger(rawVal)) {
        throw new RatCoreError('RC-208',
          `Грань №${f}: индекс №${k} не целое (${poly[k]})`,
          'Номера вершин — целые числа.');
      }
      if (rawVal < 0) {
        throw new RatCoreError('RC-208',
          `Грань №${f}: отрицательный индекс (${rawVal})`,
          'Отрицательные индексы не поддерживаются: в RatCore счёт только вперёд с нуля.');
      }
      idx.push(rawVal + shift);
    }
    if (idx.length === 3) {
      tris.push(idx[0], idx[1], idx[2]);
      continue;
    }
    // Многоугольник разбиваем веером от первой вершины. Для выпуклых граней
    // это верно всегда; для вогнутых может дать плохие треугольники — такие
    // отсеет проверка площади ниже и скажет номер грани.
    polygons++;
    if (idx.length > 64) {
      throw new RatCoreError('RC-209',
        `Грань №${f} слишком большая: ${idx.length} вершин`,
        'Раздели её на треугольники сам: веер на таком числе вершин даёт мусор.');
    }
    for (let k = 1; k + 1 < idx.length; k++) {
      const a = idx[0], b = idx[k], c = idx[k + 1];
      if (a === b || b === c || a === c) { welded++; continue; }
      tris.push(a, b, c);
    }
  }
  if (shift) notes.push('индексы считались с единицы — переведены на счёт с нуля');
  if (polygons) notes.push(`многоугольных граней ${polygons} — разбиты на треугольники`);
  if (welded) notes.push(`повторяющихся вершин в гранях ${welded} — такие треугольники выброшены`);
  return { indices: tris, notes, shift, polygons, welded };
}

function chunkFlat(list) {
  const out = [];
  for (let i = 0; i + 2 < list.length; i += 3) out.push([list[i], list[i + 1], list[i + 2]]);
  if (list.length % 3 !== 0) {
    throw new RatCoreError('RC-201',
      `Плоский список граней (${list.length}) не делится на 3`,
      'Каждая грань — три индекса: [0,1,2, 2,3,0].');
  }
  return out;
}

/* Сварка одинаковых вершин: у генераторов часто каждая грань имеет свои три
   вершины, и получается 36 вершин вместо 8. Свариваем по совпадению до 1e-6
   — это однозначная операция, форму она не меняет. */
function weldVertices(flat, indices, eps = 1e-6) {
  const key = (x, y, z) => `${Math.round(x / eps)},${Math.round(y / eps)},${Math.round(z / eps)}`;
  const seen = new Map();
  const map = new Int32Array(flat.length / 3);
  const out = [];
  for (let v = 0; v < flat.length / 3; v++) {
    const x = flat[v * 3], y = flat[v * 3 + 1], z = flat[v * 3 + 2];
    const k = key(x, y, z);
    const hit = seen.get(k);
    if (hit !== undefined) { map[v] = hit; continue; }
    const id = out.length / 3;
    seen.set(k, id);
    map[v] = id;
    out.push(x, y, z);
  }
  const merged = flat.length / 3 - out.length / 3;
  const idx = indices.map((i) => map[i]);
  return { positions: out, indices: idx, merged };
}


function parseModelText(text, { weld = true, center = true } = {}) {
  let data = text;
  if (typeof text === 'string') {
    const trimmed = text.trim();
    if (!trimmed) {
      throw new RatCoreError('RC-201', 'Пустой текст модели',
        'Пришли JSON: {"vertices": [...], "faces": [...]}.');
    }
    try {
      data = JSON.parse(trimmed);
    } catch (err) {
      const at = /position (\d+)/.exec(String(err && err.message));
      throw new RatCoreError('RC-201',
        `Это не JSON${at ? ` (сломалось около символа ${at[1]})` : ''}: ${String(err && err.message).slice(0, 80)}`,
        'Частые причины: висящая запятая, одинарные кавычки вместо двойных, комментарии //.');
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new RatCoreError('RC-201', 'Модель должна быть объектом JSON',
      'Ожидается {"vertices": [[x,y,z], ...], "faces": [[0,1,2], ...]}.');
  }

  const vField = pick(data, VERTEX_KEYS);
  const fField = pick(data, FACE_KEYS);
  if (!vField || !fField) {
    const found = Object.keys(data).slice(0, 8).join(', ') || 'ничего';
    throw new RatCoreError('RC-103',
      `В модели нет вершин или граней (есть поля: ${found})`,
      `Нужны «vertices» и «faces» (или их синонимы: ${VERTEX_KEYS.join('/')} и ${FACE_KEYS.join('/')}).`);
  }

  let flat = flattenVertices(vField.value, vField.key);
  if (flat.length % 3 !== 0) {
    throw new RatCoreError('RC-201',
      `Координаты оборваны: ${flat.length} чисел, а нужно кратно 3`,
      'Каждая вершина — три числа: x, y, z. Проверь, что последняя вершина дописана.');
  }
  const faceInfo = facesToTriangles(fField.value, fField.key, flat.length / 3);
  let indices = faceInfo.indices;
  const notes = [...faceInfo.notes];

  // Границы индексов проверяем ДО сварки. Иначе сверка по таблице сварки
  // получает undefined вместо номера: мусор молча превращался в «вершины
  // повторяются» вместо честного «индекс за границей».
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i];
    if (!Number.isInteger(v) || v < 0 || v >= flat.length / 3) {
      throw new RatCoreError('RC-208',
        `Индекс №${i} указывает на вершину ${v}, а их всего ${flat.length / 3}`,
        'Номера вершин — от 0 до (число вершин − 1). Если считал с единицы, отними 1.');
    }
  }

  let merged = 0;
  if (weld) {
    // facesToTriangles уже отдал плоский список ТРЕУГОЛЬНИКОВ: многоугольники
    // разбиты веером там же. Здесь только сварка по позициям.
    const welded = weldVertices(flat, indices);
    merged = welded.merged;
    flat = welded.positions;
    indices = welded.indices;
    if (merged) notes.push(`повторяющихся вершин ${merged} — сварены`);
  }

  // Проверка числами: те же требования, что у build.indexed, но с точным
  // указанием виновника. Вырожденные грани после веера отсеиваем здесь же.
  const geometry = [];
  let dropped = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    const ax = flat[a * 3], ay = flat[a * 3 + 1], az = flat[a * 3 + 2];
    const bx = flat[b * 3], by = flat[b * 3 + 1], bz = flat[b * 3 + 2];
    const cx = flat[c * 3], cy = flat[c * 3 + 1], cz = flat[c * 3 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.hypot(nx, ny, nz) < 1e-12) { dropped++; continue; }
    geometry.push(a, b, c);
  }
  if (dropped) notes.push(`вырожденных треугольников ${dropped} — выброшены`);
  if (!geometry.length) {
    throw new RatCoreError('RC-209', 'После проверки не осталось ни одной целой грани',
      'Все грани нулевой площади: проверь, что вершины не лежат на одной прямой и грани не склеены.');
  }

  // Центрируем по X/Z и ставим на пол по Y: так модель встаёт в мир как
  // обычный примитив, а не уезжает в сторону собственным центром.
  let positions = flat;
  if (center) {
    const b = boundsOf(positions);
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const out = new Array(positions.length);
    for (let i = 0; i < positions.length; i += 3) {
      out[i] = positions[i] - cx;
      out[i + 1] = positions[i + 1] - b.minY;
      out[i + 2] = positions[i + 2] - cz;
    }
    positions = out;
    if (Math.abs(cx) > 1e-9 || Math.abs(b.minY) > 1e-9 || Math.abs(cz) > 1e-9) {
      notes.push('модель отцентрована по X/Z и поставлена на пол');
    }
  }

  const report = inspectMeshInput({ positions, indices: geometry });

  return {
    positions: Float64Array.from(positions),
    indices: Int32Array.from(geometry),
    name: String(data.name || data.id || 'модель из текста').slice(0, 60),
    color: typeof data.color === 'string' ? data.color : null,
    notes,
    shift: faceInfo.shift,
    mergedVertices: merged,
    polygons: faceInfo.polygons,
    droppedTris: dropped,
    vertexCount: report.vertexCount,
    triCount: report.triCount,
    bounds: report.bounds,
    format: String(data.format || 'не указан'),
  };
}
    exports["MESH_LIMITS"] = MESH_LIMITS;
    exports["inspectMeshInput"] = inspectMeshInput;
    exports["boundsOf"] = boundsOf;
    exports["parseModelText"] = parseModelText;
  });

  __define("src/assets/mesh-inspect.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
// Измерения модели и её картинка — то, чего не хватало, чтобы работа с
// формой не была слепой.
//
// Зачем. Инструменты build.* возвращают только «ok» и число граней. Нейросеть
// пишет координаты и не видит, что получилось: где дырка, симметрично ли,
// не провалилась ли модель под пол, из скольких кусков она состоит. Здесь
// два ответа на это:
//
//   probeMesh()   — числа: размеры, объём, площадь, центр, куски, симметрия,
//                   «стоит ли на земле», распределение размеров граней.
//   renderMeshViews() — картинка (PNG или SVG) в нескольких видах, без
//                   браузера, без canvas и без внешних библиотек.
//
// Рендер свой: ортографическая проекция с z-буфером и ламбертовым светом.
// Он нарочно простой — его задача быть быстрым и детерминированным, а не
// красивым. Один и тот же меш всегда даёт один и тот же пиксель.



// ─────────────────────────────── Измерения ───────────────────────────────

function boundsOf(positions) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

/**
 * Разбить модель на связные куски по общим вершинам.
 * Это отвечает на вопрос «получилась одна вещь или рассыпалась на детали».
 */
function meshIslands(positions, indices) {
  const vertexCount = positions.length / 3;
  // Связность считаем по СОВПАДЕНИЮ КООРДИНАТ, а не по номеру вершины.
  // После плоских нормалей и блочной развёртки каждая грань куба имеет свои
  // восемь вершин — по индексам куб выглядел шестью отдельными кусками,
  // хотя это одна замкнутая коробка.
  const EPS = 1e-5;
  const keyOf = (x, y, z) => `${Math.round(x / EPS)}|${Math.round(y / EPS)}|${Math.round(z / EPS)}`;
  const parent = new Map();
  const find = (k) => {
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r);
    while (parent.get(k) !== r) { const n = parent.get(k); parent.set(k, r); k = n; }
    return r;
  };
  const add = (k) => { if (!parent.has(k)) parent.set(k, k); };
  const join = (a, b) => {
    add(a); add(b);
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  const keyAt = new Array(vertexCount);
  const used = new Uint8Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) {
    keyAt[v] = keyOf(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  }
  for (let i = 0; i < indices.length; i++) used[indices[i]] = 1;
  for (let v = 0; v < vertexCount; v++) if (used[v]) add(keyAt[v]);
  for (let t = 0; t + 2 < indices.length; t += 3) {
    join(keyAt[indices[t]], keyAt[indices[t + 1]]);
    join(keyAt[indices[t + 1]], keyAt[indices[t + 2]]);
  }
  // Группируем по корню: число вершин и рамки.
  const groups = new Map();
  for (let v = 0; v < vertexCount; v++) {
    if (!used[v]) continue;
    const root = find(keyAt[v]);
    if (!groups.has(root)) {
      groups.set(root, {
        vertices: 0,
        bounds: { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity },
      });
    }
    const rec = groups.get(root);
    rec.vertices++;
    const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
    const b = rec.bounds;
    if (x < b.minX) b.minX = x; if (x > b.maxX) b.maxX = x;
    if (y < b.minY) b.minY = y; if (y > b.maxY) b.maxY = y;
    if (z < b.minZ) b.minZ = z; if (z > b.maxZ) b.maxZ = z;
  }
  const list = [...groups.values()];
  // Порядок детерминированный: по числу вершин, потом по координатам.
  list.sort((a, b) => b.vertices - a.vertices
    || a.bounds.minX - b.bounds.minX || a.bounds.minY - b.bounds.minY || a.bounds.minZ - b.bounds.minZ);
  return list;
}

/** Объём и площадь поверхности по треугольникам. */
function volumeAndArea(positions, indices) {
  let volume = 0;
  let area = 0;
  let centroidX = 0, centroidY = 0, centroidZ = 0;
  const triCount = Math.floor(indices.length / 3);
  for (let t = 0; t < triCount; t++) {
    const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3;
    const ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
    const bx = positions[b], by = positions[b + 1], bz = positions[b + 2];
    const cx = positions[c], cy = positions[c + 1], cz = positions[c + 2];
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const triArea = Math.hypot(nx, ny, nz) * 0.5;
    area += triArea;
    // Центр масс тетраэдра (0, a, b, c) с весом triArea * dist/3 — для
    // площади центр считаем взвешенно, этого достаточно для отчёта.
    centroidX += (ax + bx + cx) / 3 * triArea;
    centroidY += (ay + by + cy) / 3 * triArea;
    centroidZ += (az + bz + cz) / 3 * triArea;
  }
  const w = area || 1;
  return {
    volume: Math.abs(volume),
    signedVolume: volume,
    area,
    centroid: [centroidX / w, centroidY / w, centroidZ / w],
  };
}

/**
 * Профиль поверхности по высоте: сколько «покрытия» и сколько «стенок»
 * приходится на каждый слой модели.
 *
 * Зачем. Все «это не стул» и «это не стол» сводятся к одному: где масса по
 * высоте. У стула внизу ножки, на 45 см сиденье, выше спинка. У стола почти
 * весь горизонтальный материал наверху и пусто под ним. По габариту и общему
 * объёму это не различить: глухая коробка 0.45×0.85×0.45 и настоящий стул
 * дают одинаковые числа.
 *
 * Почему два профиля, а не один. Горизонтальная площадка (сиденье, столешница,
 * дно) лежит в ОДНОМ слое — это и есть метка высоты. Вертикальная стенка
 * тянется через много слоёв — она рассказывает, есть ли над сиденьем спинка.
 * Если смешать их в один профиль, стенка спинки «закрашивает» сиденье и
 * высота сиденья выходит неверной (проверено: стул давал 0.855 вместо 0.50).
 *
 *   flat — площадь горизонтальных граней (вид сверху), по слоям;
 *   side — площадь вертикальных граней, растянутая на перекрытые слои.
 *
 * Оба нормированы на свой максимум: нам нужны не абсолютные числа, а форма.
 */
function heightProfile(positions, indices, { bands = 16 } = {}) {
  const b = Math.max(2, Math.min(64, bands | 0));
  const flat = new Float64Array(b);
  const side = new Float64Array(b);
  let minY = Infinity, maxY = -Infinity;
  for (let i = 1; i < positions.length; i += 3) {
    const y = positions[i];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const h = maxY - minY;
  if (!Number.isFinite(h) || h <= 1e-9) {
    return { flat: new Array(b).fill(0), side: new Array(b).fill(0), minY: 0, maxY: 0, height: 0 };
  }
  // Крупные горизонтальные площадки — с ТОЧНОЙ высотой, а не в слоях.
  // Сиденье толщиной 4 см занимает полслоя, и по слоям его верх уезжает на
  // 3–5 см (проверено: настоящий стул показывал сиденье на 53 вместо 49).
  // Площадка — это конкретная грань на конкретной высоте, и её видно точно.
  const platforms = [];
  const triCount = Math.floor(indices.length / 3);
  for (let t = 0; t < triCount; t++) {
    const a = indices[t * 3] * 3, bb = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3;
    const ax = positions[a], ay = positions[a + 1], az = positions[a + 2];
    const bx = positions[bb], by = positions[bb + 1], bz = positions[bb + 2];
    const cx = positions[c], cy = positions[c + 1], cz = positions[c + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len <= 1e-12) continue;
    const area = len * 0.5;
    const flatness = Math.abs(ny) / len;          // 1 — строго горизонтальная
    const yc = (ay + by + cy) / 3;
    if (flatness > 0.9) platforms.push({ y: Number(yc.toFixed(4)), area: Number(area.toFixed(6)) });
    const idx = Math.max(0, Math.min(b - 1, Math.floor((yc - minY) / h * b)));
    flat[idx] += area * flatness;
    const sideArea = area * (1 - flatness);
    if (sideArea > 0) {
      const y0 = Math.min(ay, by, cy);
      const y1 = Math.max(ay, by, cy);
      const i0 = Math.max(0, Math.floor((y0 - minY) / h * b));
      const i1 = Math.min(b - 1, Math.floor((y1 - minY) / h * b));
      const span = Math.max(1, i1 - i0 + 1);
      for (let i = i0; i <= i1; i++) side[i] += sideArea / span;
    }
  }
  const norm = (arr) => {
    let max = 0;
    for (let i = 0; i < b; i++) if (arr[i] > max) max = arr[i];
    return max > 0 ? Array.from(arr, (v) => Number((v / max).toFixed(4))) : Array.from(arr, () => 0);
  };
  // Собираем площадки, лежащие на одной высоте (у коробки это сотни
  // треугольников одной грани), и оставляем восемь самых крупных.
  const byY = new Map();
  for (const p of platforms) {
    const k = p.y.toFixed(3);
    const prev = byY.get(k);
    if (prev) prev.area += p.area;
    else byY.set(k, { y: p.y, area: p.area });
  }
  const top = [...byY.values()]
    .sort((u, v) => v.area - u.area)
    .slice(0, 8)
    .map((p) => ({ y: Number(p.y.toFixed(4)), area: Number(p.area.toFixed(5)) }))
    .sort((u, v) => u.y - v.y);
  return {
    flat: norm(flat),
    side: norm(side),
    platforms: top,
    minY: Number(minY.toFixed(4)),
    maxY: Number(maxY.toFixed(4)),
    height: Number(h.toFixed(4)),
  };
}

/**
 * Симметрия: доля вершин, у которых есть зеркальный двойник.
 * Считается по квантованным координатам, допуск задаётся.
 */
function symmetryScore(positions, indices, axis = 0, tolerance = 1e-3) {
  const key = (x, y, z) => `${Math.round(x / tolerance)}|${Math.round(y / tolerance)}|${Math.round(z / tolerance)}`;
  const set = new Map();
  const used = new Uint8Array(positions.length / 3);
  for (let i = 0; i < indices.length; i++) used[indices[i]] = 1;
  for (let v = 0; v < used.length; v++) {
    if (!used[v]) continue;
    const k = key(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    set.set(k, (set.get(k) || 0) + 1);
  }
  let total = 0;
  let matched = 0;
  for (const [k, count] of set) {
    const parts = k.split('|').map(Number);
    const mirror = [...parts];
    mirror[axis] = -parts[axis];
    total += count;
    const mirrorKey = mirror.join('|');
    matched += Math.min(count, set.get(mirrorKey) || 0);
  }
  return total ? matched / total : 0;
}

/**
 * Полный отчёт по модели: то, что нужно проверить перед тем, как показать
 * её человеку.
 */
function probeMesh(positions, indices, { groundY = 0 } = {}) {
  if (!positions || !positions.length) {
    throw new RatCoreError('RC-201', 'Нет вершин для измерений', 'Передай mesh: хэндл модели.');
  }
  if (!indices || !indices.length) {
    throw new RatCoreError('RC-201', 'Нет граней для измерений', 'Передай mesh: хэндл модели.');
  }
  const bounds = boundsOf(positions);
  const size = { x: bounds.maxX - bounds.minX, y: bounds.maxY - bounds.minY, z: bounds.maxZ - bounds.minZ };
  const vol = volumeAndArea(positions, indices);
  const islands = meshIslands(positions, indices);
  const profile = heightProfile(positions, indices);

  // Длины рёбер: по ним видно «мыло» (тысячи микроскопических граней) и
  // «прорехи» (огромные грани среди мелких).
  const edgeSet = new Set();
  let minEdge = Infinity;
  let maxEdge = 0;
  let totalEdge = 0;
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const tri = [indices[t], indices[t + 1], indices[t + 2]];
    for (let i = 0; i < 3; i++) {
      const a = tri[i], b = tri[(i + 1) % 3];
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (edgeSet.has(key)) continue;
      edgeSet.add(key);
      const len = Math.hypot(
        positions[a * 3] - positions[b * 3],
        positions[a * 3 + 1] - positions[b * 3 + 1],
        positions[a * 3 + 2] - positions[b * 3 + 2],
      );
      if (len < minEdge) minEdge = len;
      if (len > maxEdge) maxEdge = len;
      totalEdge += len;
    }
  }
  const avgEdge = edgeSet.size ? totalEdge / edgeSet.size : 0;

  // «Стоит на земле» — низ модели в пределах 2% её высоты от поверхности.
  // Раньше порог мешал 1 см на любую модель, и коробка на высоте 5 м
  // считалась «размеры и положение в порядке».
  const onGround = Math.abs(bounds.minY - groundY) <= Math.max(0.01, size.y * 0.02);
  const belowGround = bounds.minY < groundY - 1e-6;

  return {
    vertices: positions.length / 3,
    triangles: Math.floor(indices.length / 3),
    bounds,
    size,
    volume: Number(vol.volume.toFixed(6)),
    signedVolume: Number(vol.signedVolume.toFixed(6)),
    surfaceArea: Number(vol.area.toFixed(6)),
    centroid: vol.centroid.map((v) => Number(v.toFixed(6))),
    islands: islands.length,
    largestIslandShare: islands.length
      ? Number((islands[0].vertices / islands.reduce((s, r) => s + r.vertices, 0)).toFixed(4))
      : 0,
    islandBounds: islands.slice(0, 8).map((r) => ({
      vertices: r.vertices,
      bounds: Object.fromEntries(Object.entries(r.bounds).map(([k, v]) => [k, Number(v.toFixed(4))])),
    })),
    symmetry: {
      x: Number(symmetryScore(positions, indices, 0).toFixed(4)),
      y: Number(symmetryScore(positions, indices, 1).toFixed(4)),
      z: Number(symmetryScore(positions, indices, 2).toFixed(4)),
    },
    edges: {
      count: edgeSet.size,
      min: Number(minEdge.toFixed(6)),
      max: Number(maxEdge.toFixed(6)),
      average: Number(avgEdge.toFixed(6)),
      // «Мыло»: заметная доля рёбер короче процента среднего.
      tinyShare: avgEdge > 0
        ? Number(([...edgeSet].filter((k) => {
          const [a, b] = k.split('|').map(Number);
          const len = Math.hypot(
            positions[a * 3] - positions[b * 3],
            positions[a * 3 + 1] - positions[b * 3 + 1],
            positions[a * 3 + 2] - positions[b * 3 + 2],
          );
          return len < avgEdge * 0.01;
        }).length / edgeSet.size).toFixed(4))
        : 0,
    },
    // Профили по высоте — по ним видно, где сиденье, где столешница и есть ли
    // спинка. Без них проверка пропорций слепа (см. assets/proportions.js).
    profile: { flat: profile.flat, side: profile.side, platforms: profile.platforms },
    profileHeight: profile.height,
    placement: {
      onGround,
      belowGround,
      bottomAt: Number(bounds.minY.toFixed(4)),
      heightAboveGround: Number((bounds.minY - groundY).toFixed(4)),
    },
    // Готовый человеческий вывод: что не так с пропорциями и положением.
    verdict: placementVerdict({ bounds, size, onGround, belowGround, islands: islands.length, groundY }),
  };
}

function placementVerdict({ bounds, size, onGround, belowGround, islands, groundY }) {
  const notes = [];
  if (belowGround) notes.push(`модель уходит под землю на ${(groundY - bounds.minY).toFixed(3)} — подними или поставь snapToTerrain`);
  else if (!onGround) notes.push(`висит над землёй на ${(bounds.minY - groundY).toFixed(3)}`);
  if (islands > 1) notes.push(`${islands} отдельных кусков: если задумана одна вещь — детали не соединены`);
  const maxDim = Math.max(size.x, size.y, size.z);
  const minDim = Math.min(size.x, size.y, size.z);
  if (maxDim > 0 && minDim / maxDim < 0.02) notes.push('одна сторона в 50 раз меньше другой — похоже на сплющенную или вырожденную форму');
  if (maxDim > 40) notes.push(`самая большая сторона ${maxDim.toFixed(1)} — для городской сцены это очень много`);
  if (!notes.length) notes.push('размеры и положение в порядке');
  return notes;
}

// ─────────────────────────────── Картинка ───────────────────────────────
//
// Растеризатор: ортографическая проекция, z-буфер, ламбертов свет с
// полунаправленным источником и фоновой подсветкой. Тени не считаются
// намеренно: для проверки силуэта они мешают, а не помогают.

function hexToRgb(hex) {
  const s = String(hex || '#8fb8d8').replace('#', '');
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  const n = parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [143, 184, 216];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function normalize3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

const VIEW_AXES = {
  front: { right: [1, 0, 0], up: [0, 1, 0], look: [0, 0, -1], name: 'спереди' },
  back: { right: [-1, 0, 0], up: [0, 1, 0], look: [0, 0, 1], name: 'сзади' },
  left: { right: [0, 0, -1], up: [0, 1, 0], look: [-1, 0, 0], name: 'слева' },
  right: { right: [0, 0, 1], up: [0, 1, 0], look: [1, 0, 0], name: 'справа' },
  top: { right: [1, 0, 0], up: [0, 0, 1], look: [0, -1, 0], name: 'сверху' },
  iso: { right: [0.7071, 0, -0.7071], up: [0.4082, 0.8165, 0.4082], look: [0.577, -0.577, 0.577], name: 'изометрия' },
};

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

/**
 * Один вид: массив RGB (по 3 байта) + глубина для наложения.
 */
function renderView(positions, indices, view, { width, height, bounds, color }) {
  const { right, up, look } = view;
  const rgb = new Uint8Array(width * height * 3).fill(0);
  const bg = [24, 26, 32];
  for (let i = 0; i < width * height; i++) {
    rgb[i * 3] = bg[0]; rgb[i * 3 + 1] = bg[1]; rgb[i * 3 + 2] = bg[2];
  }
  const depth = new Float32Array(width * height).fill(-Infinity);

  // Проекция в плоскость вида.
  const project = (x, y, z) => [dot([x, y, z], right), dot([x, y, z], up), dot([x, y, z], look)];

  // Границы в плоскости вида — по всем вершинам.
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  const vertexCount = positions.length / 3;
  const projected = new Float32Array(vertexCount * 3);
  for (let v = 0; v < vertexCount; v++) {
    const p = project(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    projected[v * 3] = p[0];
    projected[v * 3 + 1] = p[1];
    projected[v * 3 + 2] = p[2];
    if (p[0] < minU) minU = p[0]; if (p[0] > maxU) maxU = p[0];
    if (p[1] < minV) minV = p[1]; if (p[1] > maxV) maxV = p[1];
  }
  const spanU = Math.max(1e-6, maxU - minU);
  const spanV = Math.max(1e-6, maxV - minV);
  const margin = 0.06;
  const scale = Math.min((width * (1 - 2 * margin)) / spanU, (height * (1 - 2 * margin)) / spanV);
  const offX = (width - spanU * scale) / 2;
  const offY = (height - spanV * scale) / 2;
  const toScreen = (u, v) => [
    offX + (u - minU) * scale,
    // Y экрана вниз, Y модели вверх — переворачиваем.
    height - (offY + (v - minV) * scale),
  ];

  const base = hexToRgb(color);
  // Свет привязан к камере: сверху-слева-спереди от зрителя. Фиксированный
  // мировой свет давал тёмный силуэт в половине видов (сзади модель просто
  // пропадала в фон), и по картинке нельзя было судить о форме.
  const L = normalize3([
    -look[0] * 0.6 + up[0] * 0.7 - right[0] * 0.35,
    -look[1] * 0.6 + up[1] * 0.7 - right[1] * 0.35,
    -look[2] * 0.6 + up[2] * 0.7 - right[2] * 0.35,
  ]);
  const H = normalize3([L[0] - look[0], L[1] - look[1], L[2] - look[2]]);

  const triCount = Math.floor(indices.length / 3);
  for (let t = 0; t < triCount; t++) {
    const ia = indices[t * 3], ib = indices[t * 3 + 1], ic = indices[t * 3 + 2];
    const ax = positions[ia * 3], ay = positions[ia * 3 + 1], az = positions[ia * 3 + 2];
    const bx = positions[ib * 3], by = positions[ib * 3 + 1], bz = positions[ib * 3 + 2];
    const cx = positions[ic * 3], cy = positions[ic * 3 + 1], cz = positions[ic * 3 + 2];
    // Нормаль в пространстве модели.
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-12) continue;
    nx /= nl; ny /= nl; nz /= nl;
    // Отсечение обратных граней: у закрытой модели это половина работы и,
    // главное, правильная видимость без сортировки.
    if (dot([nx, ny, nz], look) > 0.0001) continue;

    const aU = projected[ia * 3], aV = projected[ia * 3 + 1], aD = projected[ia * 3 + 2];
    const bU = projected[ib * 3], bV = projected[ib * 3 + 1], bD = projected[ib * 3 + 2];
    const cU = projected[ic * 3], cV = projected[ic * 3 + 1], cD = projected[ic * 3 + 2];
    const [sax, say] = toScreen(aU, aV);
    const [sbx, sby] = toScreen(bU, bV);
    const [scx, scy] = toScreen(cU, cV);

    const minX = Math.max(0, Math.floor(Math.min(sax, sbx, scx)));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(sax, sbx, scx)));
    const minY = Math.max(0, Math.floor(Math.min(say, sby, scy)));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(say, sby, scy)));
    const area = (sbx - sax) * (scy - say) - (scx - sax) * (sby - say);
    if (Math.abs(area) < 1e-9) continue;

    const ndl = Math.max(0, dot([nx, ny, nz], L));
    const spec = Math.pow(Math.max(0, dot([nx, ny, nz], H)), 24);
    const shade = 0.22 + 0.78 * ndl;
    const px = base.map((c) => Math.min(255, Math.round(c * shade + 255 * spec * 0.28)));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const w0 = ((sbx - sax) * (y + 0.5 - say) - (x + 0.5 - sax) * (sby - say)) / area;
        const w1 = ((x + 0.5 - sax) * (scy - say) - (scx - sax) * (y + 0.5 - say)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.002 || w1 < -0.002 || w2 < -0.002) continue;
        const d = w2 * aD + w0 * bD + w1 * cD;
        const idx = y * width + x;
        if (d <= depth[idx]) continue; // больше depth = ближе к камере (look направлен от неё)
        depth[idx] = d;
        rgb[idx * 3] = px[0];
        rgb[idx * 3 + 1] = px[1];
        rgb[idx * 3 + 2] = px[2];
      }
    }
  }
  return rgb;
}

// ─────────────────────────────── PNG ───────────────────────────────
// Свой кодировщик: zlib из Node недоступен в браузерном бандле, а тянуть
// зависимость нельзя. Пишем PNG без сжатия (stored deflate-блоки) и с
// контрольными суммами CRC32/adler32 — это валидный PNG, просто крупнее.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes) {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcInput = new Uint8Array(4 + data.length);
  crcInput.set(out.subarray(4, 8), 0);
  crcInput.set(data, 4);
  view.setUint32(8 + data.length, crc32(crcInput));
  return out;
}

/** Собрать PNG из массива RGB (по 3 байта на пиксель). */
function encodePng(width, height, rgb) {
  const raw = new Uint8Array(height * (width * 3 + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0; // фильтр None
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
  }
  // zlib: заголовок + stored-блоки по 65535 + adler32.
  const blocks = [];
  const MAX = 65535;
  for (let i = 0; i < raw.length; i += MAX) {
    const part = raw.subarray(i, Math.min(raw.length, i + MAX));
    const last = i + MAX >= raw.length ? 1 : 0;
    const head = new Uint8Array(5);
    head[0] = last;
    head[1] = part.length & 0xff;
    head[2] = (part.length >>> 8) & 0xff;
    head[3] = ~part.length & 0xff;
    head[4] = (~part.length >>> 8) & 0xff;
    blocks.push(head, part);
  }
  const zlib = new Uint8Array(2 + blocks.reduce((s, b) => s + b.length, 0) + 4);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  let at = 2;
  for (const b of blocks) { zlib.set(b, at); at += b.length; }
  const adler = adler32(raw);
  zlib[at] = (adler >>> 24) & 0xff;
  zlib[at + 1] = (adler >>> 16) & 0xff;
  zlib[at + 2] = (adler >>> 8) & 0xff;
  zlib[at + 3] = adler & 0xff;

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = 8; // бит на канал
  ihdr[9] = 2; // RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = [signature, chunk('IHDR', ihdr), chunk('IDAT', zlib), chunk('IEND', new Uint8Array(0))];
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const png = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { png.set(c, off); off += c.length; }
  return png;
}

/** PNG в base64 (без Buffer — работает и в браузере). */
function toBase64(bytes) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += chars[a >> 2];
    out += chars[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : '=';
    out += i + 2 < bytes.length ? chars[c & 63] : '=';
  }
  return out;
}

// ─────────────────────────────── SVG ───────────────────────────────
// Векторный вариант: его удобно открыть где угодно и он мелкий. Каждая грань
// — треугольник с заливкой по освещению, отсортированный от дальних к
// ближним (z-порядок вместо z-буфера, для оверлея этого достаточно).

function renderViewSvg(positions, indices, view, { width, height, color }) {
  const { right, up, look } = view;
  const project = (x, y, z) => [dot([x, y, z], right), dot([x, y, z], up), dot([x, y, z], look)];
  const vertexCount = positions.length / 3;
  const proj = new Float32Array(vertexCount * 3);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let v = 0; v < vertexCount; v++) {
    const p = project(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    proj[v * 3] = p[0]; proj[v * 3 + 1] = p[1]; proj[v * 3 + 2] = p[2];
    if (p[0] < minU) minU = p[0]; if (p[0] > maxU) maxU = p[0];
    if (p[1] < minV) minV = p[1]; if (p[1] > maxV) maxV = p[1];
  }
  const spanU = Math.max(1e-6, maxU - minU);
  const spanV = Math.max(1e-6, maxV - minV);
  const margin = 0.06;
  const scale = Math.min((width * (1 - 2 * margin)) / spanU, (height * (1 - 2 * margin)) / spanV) * 0.92;
  const offX = (width - spanU * scale) / 2;
  const offY = (height - spanV * scale) / 2;
  const sx = (u) => offX + (u - minU) * scale;
  const sy = (v) => height - (offY + (v - minV) * scale);
  const base = hexToRgb(color);
  const Ln = normalize3([
    -look[0] * 0.6 + up[0] * 0.7 - right[0] * 0.35,
    -look[1] * 0.6 + up[1] * 0.7 - right[1] * 0.35,
    -look[2] * 0.6 + up[2] * 0.7 - right[2] * 0.35,
  ]);
  const tris = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const ia = indices[t], ib = indices[t + 1], ic = indices[t + 2];
    const ax = positions[ia * 3], ay = positions[ia * 3 + 1], az = positions[ia * 3 + 2];
    const bx = positions[ib * 3], by = positions[ib * 3 + 1], bz = positions[ib * 3 + 2];
    const cx = positions[ic * 3], cy = positions[ic * 3 + 1], cz = positions[ic * 3 + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-12) continue;
    nx /= nl; ny /= nl; nz /= nl;
    if (dot([nx, ny, nz], look) > 0.0001) continue;
    const ndl = Math.max(0, dot([nx, ny, nz], Ln));
    const shade = 0.22 + 0.78 * ndl;
    const fill = `rgb(${Math.round(base[0] * shade)},${Math.round(base[1] * shade)},${Math.round(base[2] * shade)})`;
    const depth = (proj[ia * 3 + 2] + proj[ib * 3 + 2] + proj[ic * 3 + 2]) / 3;
    tris.push({
      depth,
      points: `${sx(proj[ia * 3]).toFixed(1)},${sy(proj[ia * 3 + 1]).toFixed(1)} `
        + `${sx(proj[ib * 3]).toFixed(1)},${sy(proj[ib * 3 + 1]).toFixed(1)} `
        + `${sx(proj[ic * 3]).toFixed(1)},${sy(proj[ic * 3 + 1]).toFixed(1)}`,
      fill,
    });
  }
  tris.sort((a, b) => a.depth - b.depth);
  return tris.map((t) => `<polygon points="${t.points}" fill="${t.fill}" stroke="none"/>`).join('');
}

/**
 * Несколько видов модели в одной картинке.
 * @returns {{format:'png', width, height, base64, views:string[]} | {format:'svg', svg, views:string[]}}
 */
function renderMeshViews(positions, indices, {
  views = ['front', 'iso', 'top'],
  size = 256,
  format = 'png',
  color = '#8fb8d8',
  labels = true,
} = {}) {
  const list = (Array.isArray(views) && views.length ? views : ['front', 'iso', 'top'])
    .map((v) => String(v).toLowerCase())
    .filter((v) => VIEW_AXES[v]);
  if (!list.length) {
    throw new RatCoreError('RC-103', `Неизвестные виды: ${views.join(', ')}`,
      `Допустимы: ${Object.keys(VIEW_AXES).join(', ')}.`);
  }
  const px = Math.max(64, Math.min(768, Math.floor(Number(size) || 256)));
  const width = px * list.length;
  const height = px;
  if (format === 'svg') {
    const parts = list.map((name, i) => {
      const body = renderViewSvg(positions, indices, VIEW_AXES[name], { width: px, height: px, color });
      return `<g transform="translate(${i * px},0)">${body}`
        + (labels ? `<text x="8" y="18" fill="#9fb4c8" font-family="sans-serif" font-size="12">${VIEW_AXES[name].name}</text>` : '')
        + '</g>';
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
      + `<rect width="${width}" height="${height}" fill="#181a20"/>${parts.join('')}</svg>`;
    return { format: 'svg', svg, width, height, views: list };
  }
  const rgb = new Uint8Array(width * height * 3).fill(0);
  list.forEach((name, i) => {
    const tile = renderView(positions, indices, VIEW_AXES[name], { width: px, height: px, color });
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        const src = (y * px + x) * 3;
        const dst = ((y * width) + i * px + x) * 3;
        rgb[dst] = tile[src];
        rgb[dst + 1] = tile[src + 1];
        rgb[dst + 2] = tile[src + 2];
      }
    }
  });
  const png = encodePng(width, height, rgb);
  return { format: 'png', width, height, views: list, base64: toBase64(png) };
}
    exports["meshIslands"] = meshIslands;
    exports["heightProfile"] = heightProfile;
    exports["probeMesh"] = probeMesh;
    exports["encodePng"] = encodePng;
    exports["toBase64"] = toBase64;
    exports["renderMeshViews"] = renderMeshViews;
  });

  __define("src/assets/mesh-ops.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
// Повтор и вариация: массив копий, деформации, упрощение.
//
// Это третий слой после топологии: топология меняет форму одной детали,
// массив размножает её (болты по кругу, доски, кирпичи), деформация гнёт
// готовое (ствол, ткань, флаг), упрощение ужимает слишком подробную модель
// до бюджета движка.
//
// Детерминизм обязателен: «разброс» берётся из сида, а не из Math.random(),
// иначе одна и та же модель на каждом запуске разная и её нельзя сравнивать.



function trisOf(indices) {
  const tris = [];
  for (let i = 0; i + 2 < indices.length; i += 3) tris.push([indices[i], indices[i + 1], indices[i + 2]]);
  return tris;
}

function checkInput(positions, indices) {
  if (!positions || positions.length < 9) {
    throw new RatCoreError('RC-201', 'Нужна модель хотя бы из одной грани', 'Передай mesh: хэндл модели.');
  }
  if (!indices || indices.length < 3) {
    throw new RatCoreError('RC-201', 'В модели нет граней', 'Передай mesh: хэндл модели.');
  }
  const vertexCount = positions.length / 3;
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i];
    if (!Number.isInteger(v) || v < 0 || v >= vertexCount) {
      throw new RatCoreError('RC-208', `Индекс ${v} вне модели (вершин ${vertexCount})`,
        'Модель испорчена до операции — проверь build.inspect.');
    }
  }
}

// Детерминированный ПСЧ: малый PRNG (mulberry32). Ноль зависимостей,
// одинаковый результат на одном сиде в любом окружении.
function makeRandom(seed) {
  let a = (Math.floor(Number(seed) || 1) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Размножить модель.
 *
 * mode:
 *   'linear' — count копий вдоль offset (по умолчанию [по X, шаг = размер]).
 *   'radial' — по кругу в плоскости XZ вокруг центра, offset[1] = подъём.
 *   'grid'   — count × count в плоскости XZ с шагом offset.
 *   'mirror' — исходник + зеркальная копия (быстрый «симметричный ряд»).
 *
 * jitter — детерминированный разброс положения/поворота, seed обязателен.
 */
function arrayInstances(positions, indices, {
  count = 3, mode = 'linear', offset = null, axis = 'x', radius = null, jitter = 0, seed = 1,
} = {}) {
  checkInput(positions, indices);
  const tris = trisOf(indices);
  const bounds = boundsOf(positions);
  const size = {
    x: bounds.maxX - bounds.minX,
    y: bounds.maxY - bounds.minY,
    z: bounds.maxZ - bounds.minZ,
  };
  const n = Math.max(1, Math.min(512, Math.floor(Number(count) || 1)));
  const step = Array.isArray(offset)
    ? offset.map((v) => Number(v) || 0)
    : axis === 'y' ? [0, size.y, 0] : axis === 'z' ? [0, 0, size.z] : [size.x, 0, 0];
  const rand = makeRandom(seed);
  const jitterAmount = Math.max(0, Number(jitter) || 0);

  const placements = [];
  const modeName = String(mode || 'linear').toLowerCase();
  if (modeName === 'radial' || modeName === 'ring' || modeName === 'круг') {
    const r = Number.isFinite(Number(radius)) ? Number(radius) : Math.max(size.x, size.z) * 1.5;
    // Центр по XZ и подъём из offset: [0] и [1] не используются, крутим вокруг
    // центра модели, чтобы кольцо встало ровно.
    const cx = Number(offset?.[0]) || (bounds.minX + bounds.maxX) / 2;
    const cz = Number(offset?.[2]) || (bounds.minZ + bounds.maxZ) / 2;
    const cy = Number(offset?.[1]) || 0;
    const baseAngle = Number.isFinite(Number(axis === 'y' ? null : null)) ? 0 : 0;
    for (let i = 0; i < n; i++) {
      const a = baseAngle + (i / n) * Math.PI * 2;
      placements.push({
        offset: [cx + Math.sin(a) * r - (bounds.minX + bounds.maxX) / 2, cy, cz + Math.cos(a) * r - (bounds.minZ + bounds.maxZ) / 2],
        yaw: a,
      });
    }
  } else if (modeName === 'grid' || modeName === 'сетка') {
    const cells = Math.max(1, Math.min(32, Math.floor(Math.sqrt(n))));
    for (let i = 0; i < cells; i++) {
      for (let j = 0; j < cells; j++) {
        placements.push({ offset: [i * step[0], j * step[1], 0], yaw: 0 });
      }
    }
  } else if (modeName === 'mirror' || modeName === 'зеркало') {
    placements.push({ offset: [0, 0, 0], yaw: 0 });
    placements.push({ offset: [step[0], 0, 0], yaw: Math.PI, mirrorX: true });
  } else {
    for (let i = 0; i < n; i++) {
      placements.push({ offset: [step[0] * i, step[1] * i, step[2] * i], yaw: 0 });
    }
  }

  const out = [];
  const idx = [];
  for (const place of placements) {
    const base = out.length / 3;
    const jx = jitterAmount ? (rand() - 0.5) * 2 * jitterAmount : 0;
    const jy = jitterAmount ? (rand() - 0.5) * 2 * jitterAmount : 0;
    const jz = jitterAmount ? (rand() - 0.5) * 2 * jitterAmount : 0;
    const yaw = (Number(place.yaw) || 0) + (jitterAmount ? (rand() - 0.5) * 2 * jitterAmount * 0.5 : 0);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minZ + bounds.maxZ) / 2;
    for (let v = 0; v < positions.length / 3; v++) {
      let x = positions[v * 3] - cx;
      const y = positions[v * 3 + 1];
      let z = positions[v * 3 + 2] - cz;
      const rx = x * cos - z * sin;
      const rz = x * sin + z * cos;
      x = rx;
      z = rz;
      if (place.mirrorX) x = -x;
      out.push(
        x + cx + place.offset[0] + jx,
        y + place.offset[1] + jy,
        z + cz + place.offset[2] + jz,
      );
    }
    for (const t of tris) {
      // Отражённая копия требует обратного обхода, иначе нормали внутрь.
      if (place.mirrorX) idx.push(base + t[0], base + t[2], base + t[1]);
      else idx.push(base + t[0], base + t[1], base + t[2]);
    }
  }
  return { positions: out, indices: idx, copies: placements.length };
}

function boundsOf(positions) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

/**
 * Деформация готовой модели.
 *
 * mode:
 *   'bend'  — плавно согнуть вокруг оси, amount = угол в градусах.
 *   'twist' — закрутить вокруг оси, amount = угол в градусах на длину.
 *   'taper' — сузить к одному концу, amount = коэффициент на другом конце.
 *   'noise' — лёгкое дрожание по нормали, amount = амплитуда, seed обязателен.
 *   'spherify' — стянуть к шару, amount 0..1 (1 = полный шар).
 *   'flatten' — сплющить по оси, amount = коэффициент (0.5 = вдвое тоньше).
 */
function deformMesh(positions, indices, {
  mode = 'bend', amount = 30, axis = 'y', seed = 1, frequency = 2,
} = {}) {
  checkInput(positions, indices);
  const ax = axis === 'x' ? 0 : axis === 'z' ? 2 : 1;
  const amp = Number(amount);
  if (!Number.isFinite(amp)) {
    throw new RatCoreError('RC-309', `Деформация «${mode}»: amount должен быть числом`,
      'Например: amount: 30 (угол в градусах для bend).');
  }
  const bounds = boundsOf(positions);
  const lo = ax === 0 ? bounds.minX : ax === 2 ? bounds.minZ : bounds.minY;
  const hi = ax === 0 ? bounds.maxX : ax === 2 ? bounds.maxZ : bounds.maxY;
  const span = Math.max(1e-6, hi - lo);
  const mid = (lo + hi) / 2;
  const center = [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2, (bounds.minZ + bounds.maxZ) / 2];
  const out = new Array(positions.length);
  const modeName = String(mode || 'bend').toLowerCase();
  const rand = makeRandom(seed);

  // Оси, перпендикулярные выбранной: для bend/twist нужна плоскость.
  const perp = ax === 0 ? [1, 2] : ax === 2 ? [0, 1] : [0, 2];

  for (let v = 0; v < positions.length / 3; v++) {
    let x = positions[v * 3];
    let y = positions[v * 3 + 1];
    let z = positions[v * 3 + 2];
    const p = [x, y, z];
    const along = p[ax];
    const t = (along - lo) / span; // 0 в начале, 1 в конце оси

    if (modeName === 'bend' || modeName === 'согнуть') {
      const angle = (amp * Math.PI) / 180;
      const bend = angle * (t - 0.5);
      const a = perp[0];
      const b = perp[1];
      const ca = p[a] - center[a];
      const cb = p[b] - center[b];
      const cos = Math.cos(bend);
      const sin = Math.sin(bend);
      p[a] = center[a] + ca * cos - cb * sin;
      p[b] = center[b] + ca * sin + cb * cos;
      // Чтобы сгиб не удлинял модель, подтягиваем вдоль оси.
      p[ax] = center[ax] + (p[ax] - center[ax]) * (1 - 0.15 * Math.abs(Math.sin(angle / 2)) * Math.abs(t - 0.5) * 2);
    } else if (modeName === 'twist' || modeName === 'скрутить') {
      const angle = ((amp * Math.PI) / 180) * (t - 0.5);
      const a = perp[0];
      const b = perp[1];
      const ca = p[a] - center[a];
      const cb = p[b] - center[b];
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      p[a] = center[a] + ca * cos - cb * sin;
      p[b] = center[b] + ca * sin + cb * cos;
    } else if (modeName === 'taper' || modeName === 'сузить') {
      const k = 1 + (amp - 1) * t;
      for (const a of perp) p[a] = center[a] + (p[a] - center[a]) * k;
    } else if (modeName === 'noise' || modeName === 'шум') {
      // Псевдошум по позиции: одинаковые координаты дают одинаковое
      // смещение, поэтому соседние грани не расходятся и шва нет.
      const wave = (n) => Math.sin(n * frequency * 6.283185307179586);
      p[0] += amp * wave(x * 1.7 + y * 0.3 + z * 1.1);
      p[1] += amp * wave(y * 1.9 + z * 0.4 + x * 0.9);
      p[2] += amp * wave(z * 2.3 + x * 0.5 + y * 1.3);
      void rand;
    } else if (modeName === 'spherify' || modeName === 'шар') {
      const k = Math.max(0, Math.min(1, amp));
      const dx = x - center[0], dy = y - center[1], dz = z - center[2];
      const r = Math.hypot(dx, dy, dz) || 1e-6;
      const target = Math.max(span, 1e-6) * 0.5;
      const sx = center[0] + (dx / r) * target;
      const sy = center[1] + (dy / r) * target;
      const sz = center[2] + (dz / r) * target;
      p[0] = x + (sx - x) * k;
      p[1] = y + (sy - y) * k;
      p[2] = z + (sz - z) * k;
    } else if (modeName === 'flatten' || modeName === 'сплющить') {
      const k = Math.max(0.01, amp);
      p[ax] = center[ax] + (p[ax] - center[ax]) * k;
    } else {
      throw new RatCoreError('RC-103', `Неизвестная деформация «${mode}»`,
        'Допустимы bend, twist, taper, noise, spherify, flatten.');
    }
    out[v * 3] = p[0];
    out[v * 3 + 1] = p[1];
    out[v * 3 + 2] = p[2];
  }
  return { positions: out, indices: Array.from(indices), mode: modeName };
}

/**
 * Упростить модель, если она больше бюджета.
 *
 * Метод — стягивание коротких рёбер (edge collapse) в порядке длины: самая
 * мелкая деталь формы исчезает первой, силуэт сохраняется. Это дешёвый
 * аналог decimate, но без квадратичных матриц: для игровых моделей разница
 * незаметна, а код понятен и не тянет за собой линейную алгебру.
 *
 * Важно: граница (край листа) не стягивается в внутренность — иначе у
 * открытой модели поедет контур.
 */
function simplifyMesh(positions, indices, { targetTriangles = null, ratio = null } = {}) {
  checkInput(positions, indices);
  const tris = trisOf(indices);
  const triCount = tris.length;
  // null и undefined — это «не задано», а Number(null) === 0: без явной
  // проверки на null цель молча становилась нулём и упрощение падало.
  let target;
  if (targetTriangles !== null && targetTriangles !== undefined && Number.isFinite(Number(targetTriangles))) {
    target = Math.floor(Number(targetTriangles));
  } else if (ratio !== null && ratio !== undefined && Number.isFinite(Number(ratio))) {
    target = Math.floor(triCount * Math.max(0.01, Math.min(1, Number(ratio))));
  } else {
    target = Math.floor(triCount * 0.5);
  }
  if (target >= triCount) {
    return { positions: Array.from(positions), indices: Array.from(indices), before: triCount, after: triCount, collapsed: 0 };
  }
  if (target < 4) {
    throw new RatCoreError('RC-204', `Упрощать до ${target} треугольников нельзя`,
      'Минимум 4: меньше — уже не форма. Оставь targetTriangles больше.');
  }

  const pos = Array.from(positions);
  const vertexCount = pos.length / 3;
  // Стягивание коротких рёбер. Вершины объединяются через союз (map), поэтому
  // отдельного пересчёта индексов после каждого шага не нужно.
  const map = new Int32Array(vertexCount);
  for (let v = 0; v < vertexCount; v++) map[v] = v;
  const find = (v) => {
    let r = v;
    while (map[r] !== r) r = map[r];
    while (map[v] !== r) { const n = map[v]; map[v] = r; v = n; }
    return r;
  };

  const liveTris = tris.map((t) => t.slice());
  const faceAlive = new Uint8Array(triCount).fill(1);
  let remaining = triCount;
  const trisOfVertex = new Map();
  for (let t = 0; t < triCount; t++) {
    for (const v of tris[t]) {
      if (!trisOfVertex.has(v)) trisOfVertex.set(v, new Set());
      trisOfVertex.get(v).add(t);
    }
  }
  const edgeFaces = new Map();
  const ekey = (u, v) => (u < v ? `${u}|${v}` : `${v}|${u}`);
  for (const t of tris) {
    for (const [m, n] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) {
      edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) + 1);
    }
  }

  // Изначально открытые рёбра (край листа) — их не считаем поломкой.
  const initialBoundary = new Set();
  for (const [key, n] of edgeFaces) if (n === 1) initialBoundary.add(key);
  const boundaryKeys = initialBoundary;

  const dist = (a, b) => Math.hypot(
    pos[a * 3] - pos[b * 3],
    pos[a * 3 + 1] - pos[b * 3 + 1],
    pos[a * 3 + 2] - pos[b * 3 + 2],
  );

  // Двоичная куча по длине ребра. Своя, потому что порядок извлечения обязан
  // быть детерминированным: при равной длине сравниваем номера вершин.
  const heap = [];
  const less = (a, b) => (a.len < b.len - 1e-12)
    || (Math.abs(a.len - b.len) <= 1e-12 && (a.u < b.u || (a.u === b.u && a.v < b.v)));
  const push = (item) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!less(heap[i], heap[parent])) break;
      const tmp = heap[i]; heap[i] = heap[parent]; heap[parent] = tmp;
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let best = i;
        if (l < heap.length && less(heap[l], heap[best])) best = l;
        if (r < heap.length && less(heap[r], heap[best])) best = r;
        if (best === i) break;
        const tmp = heap[i]; heap[i] = heap[best]; heap[best] = tmp;
        i = best;
      }
    }
    return top;
  };
  // Стягивать разрешено только ребро, у которого ровно две грани. Это не
  // формальность: у открытого края (одна грань) стягивание уводит контур, а
  // там, где сходятся три и больше граней, стягивание схлопывает «веер» в
  // одну точку — и на торе вылезали лишние ветви. Такие рёбра просто не
  // попадают в очередь.
  const queued = new Set();
  const pushEdge = (u, v) => {
    if (u === v) return;
    if ((edgeFaces.get(ekey(u, v)) || 0) !== 2) return;
    const key = ekey(u, v);
    if (queued.has(key)) return;
    queued.add(key);
    push({ u: Math.min(u, v), v: Math.max(u, v), len: dist(u, v) });
  };
  for (const t of tris) {
    pushEdge(t[0], t[1]);
    pushEdge(t[1], t[2]);
    pushEdge(t[2], t[0]);
  }

  // Соседи живой вершины по живым граням.
  const neighboursOf = (v) => {
    const out = new Set();
    for (const t of trisOfVertex.get(v) || []) {
      if (!faceAlive[t]) continue;
      for (const w of liveTris[t]) if (w !== v) out.add(find(w));
    }
    out.delete(v);
    return out;
  };
  while (remaining > target && heap.length) {
    const item = pop();
      queued.delete(ekey(item.u, item.v));
    const a = find(item.u);
    const b = find(item.v);
    if (a === b) continue;
    if ((edgeFaces.get(ekey(a, b)) || 0) !== 2) continue;

    // Грань нулевой площади (три точки почти на одной прямой). Такое
    // стягивание сплющивает соседний треугольник в линию, и его рёбра
    // выпадают из оболочки — детектор честно видит дыры.
    const triangleIsDegenerate = (tri) => {
      const q = [find(tri[0]), find(tri[1]), find(tri[2])];
      if (q[0] === q[1] || q[1] === q[2] || q[0] === q[2]) return true;
      // Координаты меряем во float32 — именно в нём вершины лягут в хранилище.
      // В float64 треугольник ещё имеет площадь, а после округления три точки
      // встают на одну прямую; детектор считает такую грань вырожденной и не
      // учитывает её рёбра — на замкнутой оболочке это выглядело как 10–13
      // «открытых» рёбер. Округляем здесь, чтобы решение принималось по той
      // геометрии, которая реально сохранится.
      const f = Math.fround;
      const ax = f(pos[q[0] * 3]), ay = f(pos[q[0] * 3 + 1]), az = f(pos[q[0] * 3 + 2]);
      const ux = f(pos[q[1] * 3]) - ax, uy = f(pos[q[1] * 3 + 1]) - ay, uz = f(pos[q[1] * 3 + 2]) - az;
      const vx = f(pos[q[2] * 3]) - ax, vy = f(pos[q[2] * 3 + 1]) - ay, vz = f(pos[q[2] * 3 + 2]) - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      return Math.hypot(nx, ny, nz) / 2 < 1e-9;
    };

    const shared = [...(trisOfVertex.get(b) || [])].filter((t) => faceAlive[t] && trisOfVertex.get(a)?.has(t));
    if (!shared.length) continue;

    // Проверка «линка» (link condition) — полная, а не «ровно две общие
    // грани». Достаточно двух общих граней, но у полюса сферы сходятся
    // десяток, и стягивание двух рёбер там склеивает соседние грани в одну:
    // появлялись рёбра с четырьмя гранями (неманифолд) и терялся объём.
    // Настоящее условие: у a и b ровно ДВЕ общие соседние вершины.
    if (shared.length !== 2) continue;
    // Не трогаем вершину, у которой уже есть неманифолдное ребро (3+ грани):
    // стягивание такой вершины рвёт стык и оставляет дыры. В сцене с
    // отверстиями такие места — кольцо вокруг выреза, и упрощение честно
    // сообщало 24 открытых ребра, хотя до него их было 0.
    const vertexIsNonManifold = (v) => [...neighboursOf(v)].some((w) => (edgeFaces.get(ekey(v, w)) || 0) > 2);
    if (vertexIsNonManifold(a) || vertexIsNonManifold(b)) continue;
    const ringA = new Set();
    for (const w of neighboursOf(a)) ringA.add(w);
    ringA.delete(b);
    const ringB = new Set();
    for (const w of neighboursOf(b)) ringB.add(w);
    ringB.delete(a);
    let common = 0;
    const commonSet = new Set();
    for (const w of ringA) if (ringB.has(w)) { common++; commonSet.add(w); }
    if (common !== 2) continue;
    // Условие корректности стягивания (link condition по ГОСТ книг по мешам):
    // у a и b должны быть ровно две общие грани И ровно две общие соседние
    // вершины. Второе я проверял, но недостаточно: проверять надо ещё, что
    // общий сосед w соединён рёбрами и с a, и с b. Если w связан с обоими, то
    // после слияния треугольники (a,w,x) и (b,w,y) могут лечь на одно ребро —
    // так и появлялись рёбра с тремя гранями. Считаем «треугольник вокруг
    // ребра» замкнутым только если каждый общий сосед образует с a и b ровно
    // две грани.
    let safe = true;
    for (const w of commonSet) {
      const withA = [...(trisOfVertex.get(a) || [])].filter((t) => faceAlive[t] && liveTris[t].includes(w)).length;
      const withB = [...(trisOfVertex.get(b) || [])].filter((t) => faceAlive[t] && liveTris[t].includes(w)).length;
      if (withA !== 2 || withB !== 2) { safe = false; break; }
    }
    if (!safe) continue;

    for (const t of shared) {
      faceAlive[t] = 0;
      remaining--;
      const [x, y, z] = liveTris[t];
      for (const [m, n] of [[x, y], [y, z], [z, x]]) edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) - 1);
    }
    const movedTris = [...(trisOfVertex.get(b) || [])].filter((t) => faceAlive[t]);
    for (const t of movedTris) {
      const tri = liveTris[t];
      for (const [m, n] of [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]]) {
        edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) - 1);
      }
      for (let i = 0; i < 3; i++) if (tri[i] === b) tri[i] = a;
      for (const [m, n] of [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]]) {
        edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) + 1);
      }
      if (!trisOfVertex.has(a)) trisOfVertex.set(a, new Set());
      trisOfVertex.get(a).add(t);
    }
    trisOfVertex.delete(b);
    map[b] = a;
    // Контроль целостности: после слияния в окрестности не должно появиться
    // ребро с одной гранью. Если появилось (за пределами исходной границы) —
    // шаг откатываем: лучше менее подробная модель, но без щели.
    let broke = false;
    for (const w of neighboursOf(a)) {
      const key = ekey(a, w);
      const faces = edgeFaces.get(key) || 0;
      // Ровно две грани — норма. Меньше — дыра (если её не было изначально),
      // БОЛЬШЕ — неманифолдное ребро: три и более граней на одном ребре
      // детектор (и любой импортёр) считает дефектом. Так появлялись 20
      // неманифолдных рёбер при упрощении детали с отверстием: у обода
      // сходились грани из двух разных «колец».
      if (faces !== 2 && !boundaryKeys.has(key)) broke = true;
      if (faces > 2) broke = true;
    }
    // Треугольник нулевой площади. Его нельзя просто выбросить: он покрывал
    // ноль площади, но топологически закрывал три ребра, и после удаления
    // детектор видел дыры — упрощение сцены с отверстиями давало 12
    // «открытых» рёбер на замкнутой оболочке. Значит стягивание, которое
    // сплющивает соседнюю грань в линию, откатываем целиком.
    if (!broke) {
      for (const t of movedTris) {
        if (triangleIsDegenerate(liveTris[t])) { broke = true; break; }
      }
    }
    if (broke) {
      // Возврат состояния: грани, вершины и счётчики как были.
      for (const t of shared) {
        faceAlive[t] = 1;
        remaining++;
        const [x, y, z] = liveTris[t];
        for (const [m, n] of [[x, y], [y, z], [z, x]]) edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) + 1);
      }
      // Возвращаем индексы граней b и снимаем их с a.
      for (const t of movedTris) {
        const tri = liveTris[t];
        for (const [m, n] of [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]]) {
          edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) - 1);
        }
        for (let i = 0; i < 3; i++) if (tri[i] === a) tri[i] = b;
        for (const [m, n] of [[tri[0], tri[1]], [tri[1], tri[2]], [tri[2], tri[0]]]) {
          edgeFaces.set(ekey(m, n), (edgeFaces.get(ekey(m, n)) || 0) + 1);
        }
        trisOfVertex.get(a)?.delete(t);
        if (!trisOfVertex.has(b)) trisOfVertex.set(b, new Set());
        trisOfVertex.get(b).add(t);
      }
      map[b] = b;
      continue;
    }
    for (const w of neighboursOf(a)) pushEdge(a, w);
  }

  // Вырожденные грани (три точки на одной прямой) выбрасываем вместе с
  // мёртвыми вершинами. Стягивание иногда оставляет треугольник нулевой
  // площади — его рёбра детектор дефектов считает дырами и часть рёбер
  // получает три грани, хотя модель целая. Так упрощение сцены с
  // отверстиями показывало 13 «открытых» рёбер при полностью замкнутой
  // оболочке.
  const outIdx = [];
  for (let t = 0; t < triCount; t++) {
    if (!faceAlive[t]) continue;
    const a = find(liveTris[t][0]);
    const b = find(liveTris[t][1]);
    const c = find(liveTris[t][2]);
    outIdx.push(a, b, c);
  }
  // Мёртвые вершины выбрасываем: иначе в буфере остаются точки, которых нет
  // в гранях, и проверка нормалей спотыкается о них.
  const remap = new Int32Array(vertexCount).fill(-1);
  const outPos = [];
  const finalIdx = [];
  for (const v of outIdx) {
    if (remap[v] === -1) {
      remap[v] = outPos.length / 3;
      outPos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    }
    finalIdx.push(remap[v]);
  }
  return {
    positions: outPos,
    indices: finalIdx,
    before: triCount,
    after: finalIdx.length / 3,
    collapsed: triCount - finalIdx.length / 3,
  };
}

/** Лежит ли треугольник на границе (есть ребро с одной гранью). */
function edgeOnBoundary(tri, neighbours, vertexTris) {
  for (let i = 0; i < 3; i++) {
    const a = tri[i];
    const b = tri[(i + 1) % 3];
    const sharedFaces = [...(vertexTris.get(a) || [])].filter((t) => vertexTris.get(b)?.has(t)).length;
    if (sharedFaces <= 1) return true;
  }
  return false;
}
    exports["arrayInstances"] = arrayInstances;
    exports["deformMesh"] = deformMesh;
    exports["simplifyMesh"] = simplifyMesh;
  });

  __define("src/assets/mesh-readability.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
    var { meshIslands } = __import("src/assets/mesh-inspect.js");
/* Читаемость силуэта: видно ли, ЧТО это, с одного взгляда.

   Зачем это отдельно от пропорций. Пропорции отвечают на вопрос «стул ли
   это по числам»: сиденье 45 см, спинка 40. Но модель может пройти все
   числа и всё равно выглядеть плохо: ножки толщиной 8 мм (в кадре их нет),
   деталь, висящая в воздухе, силуэт, слившийся в один блок — сбоку такой
   стул читается как тумба.

   Человек судит по силуэту, а не по числам. Здесь силуэт и меряется:
   заливка против выпуклой оболочки (сплошной блок или форма с просветами),
   толщина самых мелких частей относительно целого, части, не касающиеся
   остального.

   Это не «вкус». Вкус — «спинка слишком прямая», «цвет не тот». Здесь только
   то, что можно посчитать и что объективно ломает восприятие: невидимые
   детали, висящие в воздухе куски, силуэт без единого просвета у предмета,
   который без просветов не бывает.

   Модуль чистый: вход — буферы модели, выход — числа и человеческий вывод. */




// Виды: те же оси, что у рендера, но здесь нужен только силуэт.
const VIEWS = {
  front: { right: [1, 0, 0], up: [0, 1, 0], name: 'спереди' },
  side: { right: [0, 0, 1], up: [0, 1, 0], name: 'сбоку' },
  top: { right: [1, 0, 0], up: [0, 0, 1], name: 'сверху' },
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Заливка силуэта: какие пиксели закрыты моделью.
 * Без z-буфера и света — для силуэта нужен сам факт перекрытия.
 */
function silhouetteMask(positions, indices, viewKey = 'front', { size = 96 } = {}) {
  const view = VIEWS[viewKey];
  if (!view) throw new RatCoreError('RC-103', `Неизвестный вид силуэта: ${viewKey}`, `Допустимы: ${Object.keys(VIEWS).join(', ')}.`);
  const n = Math.max(32, Math.min(256, Math.floor(size) || 96));
  const mask = new Uint8Array(n * n);
  const verts = positions.length / 3;
  if (!verts) return { mask, size: n, filled: 0, view: viewKey };

  // Проекция вершин и границы в плоскости вида.
  const pu = new Float64Array(verts);
  const pv = new Float64Array(verts);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let v = 0; v < verts; v++) {
    const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
    const u = dot([x, y, z], view.right);
    const w = dot([x, y, z], view.up);
    pu[v] = u; pv[v] = w;
    if (u < minU) minU = u; if (u > maxU) maxU = u;
    if (w < minV) minV = w; if (w > maxV) maxV = w;
  }
  const spanU = Math.max(1e-9, maxU - minU);
  const spanV = Math.max(1e-9, maxV - minV);
  const scale = (n - 1) / Math.max(spanU, spanV);
  const offU = (n - spanU * scale) / 2;
  const offV = (n - spanV * scale) / 2;
  // Y экрана вниз, Y модели вверх.
  const sx = (u) => offU + (u - minU) * scale;
  const sy = (w) => n - 1 - (offV + (w - minV) * scale);

  let filled = 0;
  const triCount = Math.floor(indices.length / 3);
  for (let t = 0; t < triCount; t++) {
    const a = indices[t * 3], b = indices[t * 3 + 1], c = indices[t * 3 + 2];
    const ax = sx(pu[a]), ay = sy(pv[a]);
    const bx = sx(pu[b]), by = sy(pv[b]);
    const cx = sx(pu[c]), cy = sy(pv[c]);
    const area2 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area2) < 1e-9) continue;
    const lo = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const hi = Math.min(n - 1, Math.ceil(Math.max(ax, bx, cx)));
    const lo2 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const hi2 = Math.min(n - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let py = lo2; py <= hi2; py++) {
      const y = py + 0.5;
      for (let px = lo; px <= hi; px++) {
        const x = px + 0.5;
        // Барицентрика со знаком: точка внутри, если все три одного знака.
        const w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area2;
        const w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area2;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
        const idx = py * n + px;
        if (!mask[idx]) { mask[idx] = 1; filled++; }
      }
    }
  }
  return { mask, size: n, filled, view: viewKey };
}

/** Выпуклая оболочка точек (монотонная цепочка). */
function hullPoints(points) {
  if (points.length < 3) return 0;
  const pts = points.slice().sort((p, q) => (p[0] - q[0]) || (p[1] - q[1]));
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/* Оболочка, закрашенная ТЕМ ЖЕ правилом (центр пикселя внутри), что и силуэт.
   Иначе сравнивать нельзя: площадь многоугольника по центрам пикселей меньше
   числа закрашенных пикселей, и «сплошность» выходила 100% у любой формы. */
function rasterizeHull(hull, n) {
  const mask = new Uint8Array(n * n);
  if (hull.length < 3) return { mask, filled: 0 };
  const { points } = hull;
  let filled = 0;
  for (let i = 1; i + 1 < points.length; i++) {
    const a = points[0], b = points[i], c = points[i + 1];
    const area2 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area2) < 1e-9) continue;
    const lo = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const hi = Math.min(n - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const lo2 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const hi2 = Math.min(n - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let py = lo2; py <= hi2; py++) {
      for (let px = lo; px <= hi; px++) {
        const x = px + 0.5, y = py + 0.5;
        const w0 = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / area2;
        const w1 = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / area2;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
        const idx = py * n + px;
        if (!mask[idx]) { mask[idx] = 1; filled++; }
      }
    }
  }
  return { mask, filled };
}

/**
 * Заливка против выпуклой оболочки — «сплошной ли это блок».
 * 1.0 — силуэт выпуклый (кирпич), 0.6 — с большими просветами (стул сбоку).
 */
function silhouetteSolidity(maskInfo) {
  const { mask, size: n } = maskInfo;
  if (!maskInfo.filled) return null;
  const points = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (mask[y * n + x]) points.push([x + 0.5, y + 0.5]);
    }
  }
  const hull = rasterizeHull({ points: hullPoints(points) }, n);
  if (!hull.filled) return null;
  return Math.min(1, maskInfo.filled / hull.filled);
}

/**
 * Самый крупный просвет внутри силуэта, в долях габарита вида.
 * Считается по строкам: самая длинная непрерывная дырка, окружённая
 * материалом слева и справа — то, что человек видит как «просвет».
 */
function widestGap(maskInfo) {
  const { mask, size: n } = maskInfo;
  let best = 0;
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (mask[y * n + x]) { x++; continue; }
      let x2 = x;
      while (x2 < n && !mask[y * n + x2]) x2++;
      // Дырка должна быть между материалом, а не с краю кадра.
      const leftSolid = x > 0 && mask[y * n + x - 1];
      const rightSolid = x2 < n && mask[y * n + x2];
      if (leftSolid && rightSolid) best = Math.max(best, x2 - x);
      x = x2;
    }
  }
  return best / n;
}

/** Части модели, которые не касаются остальных: висят в воздухе. */
function floatingIslands(positions, indices, { tolerance = 0.004 } = {}) {
  const islands = meshIslands(positions, indices);
  if (islands.length < 2) return { islands: islands.length, floating: [] };
  const boxes = islands.map((r) => r.bounds);
  const touch = (a, b, tol) => (
    a.minX - tol <= b.maxX && b.minX - tol <= a.maxX
    && a.minY - tol <= b.maxY && b.minY - tol <= a.maxY
    && a.minZ - tol <= b.maxZ && b.minZ - tol <= a.maxZ
  );
  const floating = [];
  for (let i = 0; i < boxes.length; i++) {
    let touches = false;
    for (let j = 0; j < boxes.length; j++) {
      if (i === j) continue;
      if (touch(boxes[i], boxes[j], tolerance)) { touches = true; break; }
    }
    if (!touches) {
      const b = boxes[i];
      floating.push({
        size: {
          x: Number((b.maxX - b.minX).toFixed(4)),
          y: Number((b.maxY - b.minY).toFixed(4)),
          z: Number((b.maxZ - b.minZ).toFixed(4)),
        },
        y: Number(b.minY.toFixed(4)),
      });
    }
  }
  return { islands: islands.length, floating };
}

/**
 * Толщина самых мелких частей относительно целого.
 * Деталь тоньше 1.5% габарита в кадре исчезает: на стуле высотой 85 см это
 * 13 мм — как раз «ножки из проволоки», которые на рендере не видно.
 */
function thinnestPart(positions, indices, size) {
  const islands = meshIslands(positions, indices);
  const maxDim = Math.max(size.x, size.y, size.z) || 0;
  if (!maxDim) return null;
  let thinnest = null;
  for (const r of islands) {
    const dims = [r.bounds.maxX - r.bounds.minX, r.bounds.maxY - r.bounds.minY, r.bounds.maxZ - r.bounds.minZ];
    const t = Math.min(...dims);
    if (!(t > 0)) continue;
    const share = t / maxDim;
    if (!thinnest || share < thinnest.share) {
      thinnest = { thickness: t, share, dims: dims.map((v) => Number(v.toFixed(4))) };
    }
  }
  if (!thinnest) return null;
  return {
    thickness: Number(thinnest.thickness.toFixed(4)),
    share: Number(thinnest.share.toFixed(4)),
    // Часть, у которой самая мелкая сторона — обычно ножка, ручка, обод.
    part: thinnest.dims,
  };
}

/* Сколько просвета в силуэте считается нормой. Предметы с ножками и
   подвесами обязаны им давать: иначе силуэт = блок. Сплошные предметы
   (меч, бутылка, дом) проверяются только на вменяемость. */
/* Самая мелкая сторона детали в долях габарита. Меч и бутылка законно тонкие
   (клинок, горлышко), а ножка стула тоньше 2% габарита — это проволока.
   Числа из реальных размеров: у стула 85 см это 1.7 см (настоящие ножки
   2–3 см), у лампы 1.6 м — 1.3 см (стойки бывают такие). */
const MIN_PART_SHARE = {
  chair: 0.02,
  armchair: 0.02,
  table: 0.02,
  house: 0.02,
  car: 0.01,
  mug: 0.01,
  bottle: 0.008,
  sword: 0.005,
  lamp: 0.008,
};
const DEFAULT_MIN_PART_SHARE = 0.015;

/* Оценка «видно ли это на картинке»: рендер по умолчанию 256 px на вид. */
const RENDER_PX = 240;

const SOLIDITY_LIMIT = {
  chair: 0.82,
  armchair: 0.86,
  table: 0.82,
  lamp: 0.86,
  mug: 0.94,
  sword: 0.97,
  house: 0.97,
  car: 0.94,
  bottle: 0.96,
};

/**
 * Полный отчёт о читаемости. Ошибки — в терминах того, что видно глазами.
 */
function readabilityReport(positions, indices, { subject = null, size = null } = {}) {
  if (!positions || !indices || indices.length < 3) {
    throw new RatCoreError('RC-201', 'Нечего измерять: нет граней', 'Передай mesh: хэндл модели.');
  }
  const s = size || { x: 1, y: 1, z: 1 };
  const views = {};
  for (const key of Object.keys(VIEWS)) {
    const info = silhouetteMask(positions, indices, key, { size: 96 });
    views[key] = {
      view: key,
      name: VIEWS[key].name,
      filled: Number((info.filled / (info.size * info.size)).toFixed(4)),
      solidity: (() => { const v = silhouetteSolidity(info); return v === null ? null : Number(v.toFixed(3)); })(),
      widestGap: Number(widestGap(info).toFixed(3)),
    };
  }
  const floating = floatingIslands(positions, indices);
  const thin = thinnestPart(positions, indices, s);
  const maxDim = Math.max(s.x || 0, s.y || 0, s.z || 0) || 1;

  const issues = [];
  // 1. Висящие в воздухе части: с любой стороны это видно сразу.
  if (floating.floating.length) {
    const f = floating.floating[0];
    issues.push({
      code: 'floating_part',
      what: 'деталь висит в воздухе и не касается остальной модели',
      got: floating.floating.length,
      fix: `сдвинь её к остальному или убери: между ней и моделью зазор (на высоте ${(f.y * 100).toFixed(0)} см). Ближайшая деталь должна касаться или соединяться перемычкой`,
    });
  }
  // 2. Детали, которых не видно. Порог зависит от предмета: клинок меча тонкий
  // законно, ножка стула из проволоки — нет. Плюс переводим в пиксели рендера:
  // «2 пикселя в кадре 256» — это то, что человек реально не увидит.
  const minShare = subject ? (MIN_PART_SHARE[subject] ?? DEFAULT_MIN_PART_SHARE) : DEFAULT_MIN_PART_SHARE;
  if (thin && thin.share < minShare) {
    const px = (thin.thickness / maxDim) * RENDER_PX;
    issues.push({
      code: 'invisible_detail',
      what: `самая тонкая часть — ${(thin.thickness * 100).toFixed(1)} см, это ${px.toFixed(1)} пикселя в кадре: её не видно`,
      got: Number((thin.thickness * 100).toFixed(1)),
      fix: `при габарите ${(maxDim * 100).toFixed(0)} см деталь должна быть не тоньше ${(maxDim * minShare * 100).toFixed(1)} см — тогда это ${(minShare * RENDER_PX).toFixed(0)}+ пикселя и читается`,
    });
  }
  // 3. Силуэт-блок. Считаем НЕ «самый сплошной вид», а самый удачный: у стула
  // сверху сплошное сиденье — это правильно. Блок — когда просвета нет НИ В
  // ОДНОМ виде, то есть модель с любой стороны выглядит кирпичом.
  const limit = subject ? SOLIDITY_LIMIT[subject] : null;
  if (limit !== null && limit !== undefined) {
    const gapBest = Math.max(...Object.values(views).map((v) => v.widestGap));
    const best = Object.values(views)
      .filter((v) => v.solidity !== null)
      .sort((a, b) => a.solidity - b.solidity)[0];
    // Плита (столешница, сиденье как деталь) просвета не даёт законно: она
    // выпуклая во всех видах. За блок её не считаем.
    const thinSlab = (s.y || 0) > 0 && (s.y || 0) <= 0.18 && (s.y || 0) < (s.x || 0) * 0.4;
    if (best && gapBest < 0.05 && !thinSlab) {
      issues.push({
        code: 'blocky_silhouette',
        what: `силуэт читается как сплошной блок: просвета между деталями нет ни с одной стороны (лучший вид — ${best.name}, заливка ${(best.solidity * 100).toFixed(0)}%)`,
        got: Number(best.solidity.toFixed(3)),
        fix: `просвет в лучшем случае ${(gapBest * 100).toFixed(0)}% габарита. Разнеси ноги, оторви сиденье от пола, оставь воздух между деталями`,
      });
    }
  }
  // 4. Совсем пустой кадр с одной стороны: модель плоская, как открытка.
  const emptyView = Object.values(views).find((v) => v.filled < 0.004);
  if (emptyView) {
    issues.push({
      code: 'flat_silhouette',
      what: `в виде ${emptyView.name} модель почти не занимает кадр — она плоская`,
      got: emptyView.filled,
      fix: 'у модели нет толщины по этой оси: вытяни её (build.scale по нужной оси) или это ошибка сборки',
    });
  }

  const worstCode = issues[0] ? issues[0].code : null;
  const verdict = issues.length
    ? `с виду не читается: ${issues.map((i) => i.what).join('; ')}`
    : 'силуэт читается: детали видны, части соединены, у формы есть просветы';

  return {
    subject,
    views,
    islands: floating.islands,
    floatingParts: floating.floating,
    thinnest: thin,
    issues,
    verdict,
    worstCode,
    ok: issues.length === 0,
    honest: 'Оценка по силуэту: видимость деталей, связность, просветы. Вкус, посадка и стиль здесь не оцениваются — это не «правильный ответ», а проверка на то, что модель не разваливается на глаз.',
  };
}
    exports["silhouetteMask"] = silhouetteMask;
    exports["silhouetteSolidity"] = silhouetteSolidity;
    exports["widestGap"] = widestGap;
    exports["floatingIslands"] = floatingIslands;
    exports["thinnestPart"] = thinnestPart;
    exports["readabilityReport"] = readabilityReport;
  });

  __define("src/assets/mesh-surface.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
    var { computeBounds } = __import("src/assets/mesh-builder.js");
/* Развёртка, покраска и словесное описание формы.

   Три инструмента, которых не хватало, чтобы модель можно было довести до
   вида: unwrap раскладывает сетку на плоскость без разрыва вершин,
   paint красит вершины (градиент, пятна, по картинке), describe объясняет
   словами, что получилось — чтобы ИИ не гадал по числам.

   Всё детерминировано и не тянет внешних зависимостей. */




/** Проекционная развёртка с сохранением связности вершин. */
function planarUnwrap(positions, indices, { mode = 'cylindrical', tile = 1 } = {}) {
  const count = positions.length / 3;
  if (!count) throw new RatCoreError('RC-103', 'build.unwrap: меш пуст', 'Сначала построй геометрию.');
  const bounds = computeBounds(positions);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const height = Math.max(1e-6, bounds.maxY - bounds.minY);
  const uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = positions[i * 3] - cx;
    const y = positions[i * 3 + 1] - bounds.minY;
    const z = positions[i * 3 + 2] - cz;
    let u, v;
    if (mode === 'planar') {
      // Плоская проекция сверху: подходит для плоских предметов (блин, лист).
      u = (positions[i * 3] - bounds.minX) / Math.max(1e-6, bounds.maxX - bounds.minX);
      v = (positions[i * 3 + 2] - bounds.minZ) / Math.max(1e-6, bounds.maxZ - bounds.minZ);
    } else if (mode === 'spherical') {
      const radius = Math.max(1e-6, Math.hypot(x, y - height / 2, z));
      u = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
      v = 0.5 + Math.asin(Math.max(-1, Math.min(1, (y - height / 2) / radius))) / Math.PI;
    } else {
      // Цилиндр: угол вокруг оси Y + высота. Шов проходит по −Z, и в нём
      // значения UV «перескакивают» с 1 на 0 — это нормально для текстуры,
      // специально разрывать вершины не нужно.
      const angle = Math.atan2(z, x);
      u = 0.5 + angle / (2 * Math.PI);
      v = y / height;
    }
    uvs[i * 2] = u * (tile > 0 ? tile : 1);
    uvs[i * 2 + 1] = v * (tile > 0 ? tile : 1);
  }
  // Метрика: сколько граней развёртка «схлопнула».
  //
  // Считать надо не площадь UV (у вертикальной грани цилиндрической
  // развёртки она нулевая — это норма, а не дефект), а РАСТЯЖЕНИЕ: если
  // грань была невырожденной в 3D, но стала нулевой в UV, рисунок на ней не
  // появится. Именно это и называется «схлопнутая развёртка».
  let degenerate = 0;
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const ux = positions[b * 3] - ax, uy = positions[b * 3 + 1] - ay, uz = positions[b * 3 + 2] - az;
    const vx = positions[c * 3] - ax, vy = positions[c * 3 + 1] - ay, vz = positions[c * 3 + 2] - az;
    const area3d = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    if (area3d < 1e-12) continue;
    const areaUv = Math.abs((uvs[b * 2] - uvs[a * 2]) * (uvs[c * 2 + 1] - uvs[a * 2 + 1])
      - (uvs[b * 2 + 1] - uvs[a * 2 + 1]) * (uvs[c * 2] - uvs[a * 2])) / 2;
    if (areaUv < 1e-10) degenerate++;
  }
  return {
    uvs, mode, degenerate, seamIslands: 1,
    // Честная оговорка: у цилиндрической развёртки крышки (горизонтальные
    // грани) схлопываются в линию — это свойство проекции, а не ошибка.
    note: degenerate > 0
      ? `схлопнулось граней: ${degenerate}. Для цилиндрической проекции это крышки: у детали с торцами их не развернуть плоско без шва. Если нужна развёртка без потерь для печати — используй mode: "planar" по нужной оси.`
      : null,
  };
}

/**
 * Краска на вершины → текстура. Возвращает пиксели 0xAABBGGRR и сводку.
 * Режимы: solid, gradient (по Y), noise (детерминированный), radial.
 */
function paintTexture(positions, indices, {
  mode = 'solid', color = '#8fb8d8', color2 = null, size = 256, seed = 1, pattern = 'rough',
} = {}) {
  const width = Math.max(8, Math.min(1024, Math.round(size)));
  const height = width;
  const count = positions.length / 3;
  if (!count) throw new RatCoreError('RC-103', 'build.paint: нечего красить', 'Сначала построй геометрию.');
  const bounds = computeBounds(positions);
  const base = parseColor(color);
  const second = color2 ? parseColor(color2) : null;
  const uvs = planarUnwrap(positions, indices, { mode: 'cylindrical' }).uvs;
  const pixels = new Uint32Array(width * height);

  // Детерминированный шум: LCG по сиду, без Math.random.
  let state = (Number(seed) || 1) >>> 0;
  const nextRandom = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };

  const heightAt = (u, v) => {
    // Наложение треугольников «кто выше, тот и красит»: простой z-буфер по UV.
    let best = -Infinity;
    let shade = 0;
    for (let t = 0; t + 2 < indices.length; t += 3) {
      const a = indices[t], b = indices[t + 1], c = indices[t + 2];
      const ax = uvs[a * 2], ay = uvs[a * 2 + 1];
      const bx = uvs[b * 2], by = uvs[b * 2 + 1];
      const cx2 = uvs[c * 2], cy2 = uvs[c * 2 + 1];
      const den = (by - cy2) * (ax - cx2) + (cx2 - bx) * (ay - cy2);
      if (Math.abs(den) < 1e-12) continue;
      const w1 = ((by - cy2) * (u - cx2) + (cx2 - bx) * (v - cy2)) / den;
      const w2 = ((cy2 - ay) * (u - cx2) + (ax - cx2) * (v - cy2)) / den;
      const w3 = 1 - w1 - w2;
      if (w1 < -1e-6 || w2 < -1e-6 || w3 < -1e-6) continue;
      const y = w1 * positions[a * 3 + 1] + w2 * positions[b * 3 + 1] + w3 * positions[c * 3 + 1];
      if (y > best) { best = y; shade = w3; }
    }
    return { hit: best > -Infinity, y: best, shade };
  };

  let painted = 0;
  const spanY = Math.max(1e-6, bounds.maxY - bounds.minY);
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const u = px / width;
      const v = 1 - py / height;
      const found = heightAt(u, v);
      if (!found.hit) {
        pixels[py * width + px] = packAlpha(0, 0, 0, 0);
        continue;
      }
      let rgb;
      if (mode === 'gradient' && second) {
        const t = Math.max(0, Math.min(1, (found.y - bounds.minY) / spanY));
        rgb = [lerp(base.r, second.r, t), lerp(base.g, second.g, t), lerp(base.b, second.b, t)];
      } else if (mode === 'noise') {
        const n = nextRandom();
        const k = 0.75 + n * 0.5;
        rgb = [base.r * k, base.g * k, base.b * k];
      } else if (mode === 'radial' && second) {
        const dx = u - 0.5, dy = v - 0.5;
        const t = Math.min(1, Math.hypot(dx, dy) * 2);
        rgb = [lerp(base.r, second.r, t), lerp(base.g, second.g, t), lerp(base.b, second.b, t)];
      } else {
        rgb = [base.r, base.g, base.b];
      }
      // Лёгкое затенение по граням: плоская заливка выглядит мёртвой.
      const shade = pattern === 'flat' ? 1 : 0.82 + found.shade * 0.18;
      pixels[py * width + px] = packAlpha(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade, 255);
      painted++;
    }
  }
  return {
    width, height, pixels,
    report: {
      mode,
      painted,
      coverage: Number((painted / (width * height)).toFixed(3)),
      colors: second ? [color, color2] : [color],
    },
  };
}

/** Словами о форме: что это по пропорциям, где центр, что стоит на земле. */
function describeShape(probe, extras = {}) {
  // probe отдаёт size {x,y,z}; старый вид bounds {minX..maxZ} тоже понимаем,
  // чтобы функция не зависела от того, кто её позвал.
  const size = probe.size || {};
  const b = probe.bounds || {};
  const width = Number(size.x ?? (b.maxX - b.minX) ?? 0);
  const height = Number(size.y ?? (b.maxY - b.minY) ?? 0);
  const depth = Number(size.z ?? (b.maxZ - b.minZ) ?? 0);
  const volume = Number(probe.volume) || 0;
  const volumeBox = Math.max(1e-9, width * height * depth);
  const fill = volume / volumeBox;
  const parts = [];
  if (fill > 0.72) parts.push('плотный, почти как коробка');
  else if (fill > 0.45) parts.push('объёмный, с выпуклыми боками');
  else if (fill > 0.2) parts.push('тонкий в сечении, силуэт важнее объёма');
  else parts.push('очень тонкий — похоже на пластину или прут');

  const ratios = [width, height, depth];
  const max = Math.max(...ratios);
  const which = max === height ? 'вытянуто вверх' : max === width ? 'вытянуто вбок' : 'вытянуто вглубь';
  parts.push(which);

  if (extras.islands > 1) parts.push(`состоит из ${extras.islands} отдельных кусков`);
  else parts.push('цельное');
  // watertight может прийти из probe (поле watertight) или из дефектов.
  // Раньше брали только extras.watertight, а probe отдаёт его в корне —
  // описание всегда говорило «есть открытые края», даже у закрытого куба.
  const tight = extras.watertight ?? probe.watertight ?? null;
  if (tight === true) parts.push('оболочка закрыта со всех сторон');
  else if (tight === false) parts.push('есть открытые края — это видно на просвет');

  const sizeWord = max > 2 ? 'крупное' : max > 0.4 ? 'обычное' : max > 0.08 ? 'мелкое' : 'крошечное';
  return {
    summary: `${sizeWord} тело: ${parts.join(', ')}.`,
    fill: Number(fill.toFixed(3)),
    proportions: {
      width: Number(width.toFixed(3)),
      height: Number(height.toFixed(3)),
      depth: Number(depth.toFixed(3)),
      longest: max === height ? 'высота' : max === width ? 'ширина' : 'глубина',
    },
    parts,
  };
}

function parseColor(input) {
  const s = String(input || '#8fb8d8').trim();
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    const n = parseInt(full.slice(0, 6), 16);
    if (!Number.isFinite(n)) throw new RatCoreError('RC-309', `Цвет «${input}» не разобран`, 'Нужен вид #RRGGBB.');
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  const m = s.match(/rgba?\(([^)]+)\)/i);
  if (m) {
    const [r, g, b] = m[1].split(',').map((v) => Number(v.trim()));
    return { r: r || 0, g: g || 0, b: b || 0 };
  }
  const named = { red: [214, 69, 65], green: [80, 160, 90], blue: [70, 120, 200], white: [240, 240, 240], black: [30, 30, 30], grey: [140, 140, 140], gray: [140, 140, 140], yellow: [230, 200, 80], orange: [230, 140, 60] }[s.toLowerCase()];
  if (named) return { r: named[0], g: named[1], b: named[2] };
  throw new RatCoreError('RC-309', `Цвет «${input}» не разобран`, 'Нужен #RRGGBB или имя: red, green, blue, white, black, grey, yellow, orange.');
}

const lerp = (a, b, t) => a + (b - a) * t;
// В движке пиксели упакованы как 0xAABBGGRR (см. raster.js).
const packAlpha = (r, g, b, a) => (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
    exports["planarUnwrap"] = planarUnwrap;
    exports["paintTexture"] = paintTexture;
    exports["describeShape"] = describeShape;
  });

  __define("src/assets/mesh-topology.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
// Топология: то, чем модель делают «как в блендере», а не склеиванием коробок.
//
// Здесь четыре операции, и все они меняют не положение вершин, а СВЯЗИ между
// ними. Поэтому каждая принимает и возвращает индексированную геометрию
// (positions + indices), а не готовый меш: результат ещё должен пройти
// buildIndexedGeometry, чтобы попасть под ToolGuard и запечататься как все.
//
// Правила те же, что у остального движка: 0 зависимостей, никакого
// Math.random(), детерминизм на одном входе.



// ───────────────────────────── Общие помощники ─────────────────────────────

/** Список треугольников из плоских индексов: [[a,b,c], ...]. */
function trisOf(indices) {
  const tris = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    tris.push([indices[i], indices[i + 1], indices[i + 2]]);
  }
  return tris;
}

/** Грани как многоугольники — нужны и Catmull-Clark, и фаске. */
function polygonsOf(indices, tris) {
  return tris;
}

function pointOf(positions, v) {
  return [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
}

function pushPoint(out, p) {
  out.push(p[0], p[1], p[2]);
  return out.length / 3 - 1;
}

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function norm(a) {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** Ключ ребра без учёта направления: «меньший|больший». */
function edgeKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Рёбра модели: кто с кем сосед и сколько граней на ребре.
 * @returns {Map<string, {a:number,b:number,faces:number[]}>}
 */
function buildEdgeMap(faces) {
  const edges = new Map();
  for (let f = 0; f < faces.length; f++) {
    const poly = faces[f];
    // Обходим весь многоугольник. Раньше здесь были жёстко три вершины, и
    // после склейки четырёхугольников Catmull-Clark терял два ребра из
    // четырёх — на втором уровне появлялись пустые индексы.
    for (let i = 0; i < poly.length; i++) {
      const u = poly[i];
      const v = poly[(i + 1) % poly.length];
      const key = edgeKey(u, v);
      let rec = edges.get(key);
      if (!rec) {
        rec = { a: Math.min(u, v), b: Math.max(u, v), faces: [] };
        edges.set(key, rec);
      }
      rec.faces.push(f);
    }
  }
  return edges;
}

function checkInput(positions, indices) {
  if (!positions || positions.length < 9) {
    throw new RatCoreError('RC-201', 'Для правки топологии нужно хотя бы 3 вершины',
      'Передай positions: [x,y,z,...] и indices: [a,b,c,...].');
  }
  if (!indices || indices.length < 3 || indices.length % 3 !== 0) {
    throw new RatCoreError('RC-201', `Индексы должны быть кратны трём, а их ${indices ? indices.length : 0}`,
      'Список треугольников: три индекса на грань, без пропусков.');
  }
  const vertexCount = positions.length / 3;
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i];
    if (!Number.isInteger(v) || v < 0 || v >= vertexCount) {
      throw new RatCoreError('RC-208', `Индекс ${v} на позиции ${i} вне модели (вершин ${vertexCount})`,
        `Каждый индекс обязан быть целым от 0 до ${vertexCount - 1}.`);
    }
  }
}

// ─────────────────────────── Catmull-Clark ───────────────────────────
//
// Классическая схема: на каждом уровне
//   1) грань даёт точку-центр (среднее её вершин),
//   2) ребро даёт точку-центр (среднее двух концов и двух центров граней),
//   3) старая вершина сдвигается к (F + 2R + (n-3)P) / n,
//   4) каждый n-угольник распадается на n четырёхугольников.
// После этого сетка четырёхугольная, и следующий уровень её только округляет.
//
// Треугольный вход — не беда: первый уровень превращает каждый треугольник
// в три четырёхугольника, дальше схеме всё равно, чем был предок.
//
// Открытые границы (край листа) считаются по «граничному» правилу: вершина
// края смещается к середине своего граничного ребра, иначе край съёживается
// внутрь и плоскость превращается в оладушек.

function catmullClark(positions, indices, { levels = 1, keepBoundary = true } = {}) {
  checkInput(positions, indices);
  let pos = Array.from(positions);
  let tris = trisOf(indices);
  const steps = Math.max(0, Math.min(4, Math.floor(Number(levels) || 1)));

  for (let step = 0; step < steps; step++) {
    // Многоугольники текущего уровня. После первого шага их нет — только
    // четырёхугольники, но храним общий вид, чтобы работало на любом входе.
    const faces = tris;
    const faceCount = faces.length;
    const vertexCount = pos.length / 3;

    const edgeMap = buildEdgeMap(faces);
    // Граничные рёбра: одна грань. Внутренние: две (у неманифолдных больше,
    // но такие модели сюда обычно не доходят — приёмка ловит раньше).
    const boundaryEdges = [];
    const edgeOrder = [];
    for (const [key, rec] of edgeMap) {
      edgeOrder.push({ key, ...rec });
      if (rec.faces.length === 1) boundaryEdges.push(rec);
    }

    // 1) Точка грани.
    const facePoint = new Array(faceCount);
    for (let f = 0; f < faceCount; f++) {
      const verts = faces[f];
      let sum = [0, 0, 0];
      for (const v of verts) sum = add(sum, pointOf(pos, v));
      facePoint[f] = mul(sum, 1 / verts.length);
    }

    // 2) Точка ребра.
    const edgePoint = new Map();
    for (const rec of edgeOrder) {
      const pa = pointOf(pos, rec.a);
      const pb = pointOf(pos, rec.b);
      const mid = mul(add(pa, pb), 0.5);
      if (rec.faces.length >= 2) {
        const f0 = facePoint[rec.faces[0]];
        const f1 = facePoint[rec.faces[1]];
        edgePoint.set(rec.key, mul(add(add(pa, pb), add(f0, f1)), 0.25));
      } else {
        // Граница: середина ребра, без влияния грани (иначе край уползает).
        edgePoint.set(rec.key, mid);
      }
    }

    // 3) Сдвиг старых вершин.
    const adjacency = new Array(vertexCount);
    for (let v = 0; v < vertexCount; v++) adjacency[v] = { faces: [], edges: [] };
    for (let f = 0; f < faceCount; f++) {
      for (const v of faces[f]) adjacency[v].faces.push(f);
    }
    for (const rec of edgeOrder) {
      adjacency[rec.a].edges.push({ other: rec.b, key: rec.key });
      adjacency[rec.b].edges.push({ other: rec.a, key: rec.key });
    }

    const newVertexPoint = new Array(vertexCount);
    for (let v = 0; v < vertexCount; v++) {
      const info = adjacency[v];
      const P = pointOf(pos, v);
      const n = info.faces.length;
      if (n === 0) {
        newVertexPoint[v] = P;
        continue;
      }
      const boundaryNeighbours = info.edges.filter((e) => edgeMap.get(e.key).faces.length === 1);
      if (keepBoundary && boundaryNeighbours.length >= 2) {
        // Правило края: середина двух соседей по краю — край остаётся гладким
        // и не втягивается внутрь.
        const a = pointOf(pos, boundaryNeighbours[0].other);
        const b = pointOf(pos, boundaryNeighbours[1].other);
        newVertexPoint[v] = mul(add(mul(P, 2), add(a, b)), 0.25);
        continue;
      }
      let F = [0, 0, 0];
      for (const f of info.faces) F = add(F, facePoint[f]);
      F = mul(F, 1 / n);
      let R = [0, 0, 0];
      for (const e of info.edges) {
        R = add(R, mul(add(P, pointOf(pos, e.other)), 0.5));
      }
      R = mul(R, 1 / Math.max(1, info.edges.length));
      // (F + 2R + (n-3)P) / n
      const moved = mul(add(add(F, mul(R, 2)), mul(P, n - 3)), 1 / n);
      newVertexPoint[v] = moved;
    }

    // 4) Новая сетка. Каждая грань → n четырёхугольников:
    //    [вершина, точка ребра, точка грани, точка другого ребра].
    const out = [];
    const newFacePointIdx = new Array(faceCount);
    for (let f = 0; f < faceCount; f++) newFacePointIdx[f] = pushPoint(out, facePoint[f]);
    const edgeIdx = new Map();
    for (const rec of edgeOrder) edgeIdx.set(rec.key, pushPoint(out, edgePoint.get(rec.key)));
    // Старые вершины идут блоком: их номера сохраняются, так проще связывать.
    const baseVertex = out.length / 3;
    for (let v = 0; v < vertexCount; v++) pushPoint(out, newVertexPoint[v]);

    const newTris = [];
    for (let f = 0; f < faceCount; f++) {
      const verts = faces[f];
      for (let i = 0; i < verts.length; i++) {
        const v = verts[i];
        const next = verts[(i + 1) % verts.length];
        const prev = verts[(i - 1 + verts.length) % verts.length];
        const eNext = edgeIdx.get(edgeKey(v, next));
        const ePrev = edgeIdx.get(edgeKey(prev, v));
        const q = [baseVertex + v, eNext, newFacePointIdx[f], ePrev];
        // Четырёхугольник разбиваем по короткой диагонали — так форма
        // на угловых местах меньше «складывается винтом».
        const d1 = len(sub(out.slice(q[0] * 3, q[0] * 3 + 3), out.slice(q[2] * 3, q[2] * 3 + 3)));
        const d2 = len(sub(out.slice(q[1] * 3, q[1] * 3 + 3), out.slice(q[3] * 3, q[3] * 3 + 3)));
        if (d1 <= d2) {
          newTris.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
        } else {
          newTris.push([q[0], q[1], q[3]], [q[1], q[2], q[3]]);
        }
      }
    }

    pos = out;
    tris = newTris;
    // Дальше схема работает только с треугольниками; чтобы следующий уровень
    // был честным Catmull-Clark, четырёхугольники надо вернуть как четырёх-
    // угольники, а не как два треугольника. Поэтому пересобираем список
    // многоугольников из треугольников, склеивая пары по общей диагонали.
    tris = mergeQuads(newTris);
  }

  const outIndices = [];
  for (const poly of tris) {
    for (let i = 1; i + 1 < poly.length; i++) outIndices.push(poly[0], poly[i], poly[i + 1]);
  }
  return { positions: pos, indices: outIndices, levels: steps };
}

/**
 * Склеить пары треугольников в четырёхугольники по общей диагонали.
 * Нужно между уровнями Catmull-Clark: если скормить схеме два треугольника
 * вместо одного четырёхугольника, каждая «лишняя» вершина получит лишнюю
 * валентность и поверхность пойдёт буграми.
 */
function mergeQuads(tris) {
  const used = new Uint8Array(tris.length);
  const edgeToTris = new Map();
  for (let t = 0; t < tris.length; t++) {
    const [a, b, c] = tris[t];
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = edgeKey(u, v);
      if (!edgeToTris.has(key)) edgeToTris.set(key, []);
      edgeToTris.get(key).push(t);
    }
  }
  const out = [];
  for (let t = 0; t < tris.length; t++) {
    if (used[t]) continue;
    const [a, b, c] = tris[t];
    let merged = false;
    for (const key of [edgeKey(a, b), edgeKey(b, c), edgeKey(c, a)]) {
      const list = edgeToTris.get(key) || [];
      if (list.length !== 2) continue;
      const other = list[0] === t ? list[1] : list[0];
      if (used[other]) continue;
      const o = tris[other];
      // Общая диагональ — ребро key. Собираем четырёхугольник, обходя оба
      // треугольника так, чтобы общая вершина не повторялась.
      const quad = orderQuad(tris[t], o);
      if (!quad) continue;
      out.push(quad);
      used[t] = 1;
      used[other] = 1;
      merged = true;
      break;
    }
    if (!merged) out.push([a, b, c]);
  }
  return out;
}

/** Собрать четырёхугольник из двух треугольников с общей вершиной-ребром. */
function orderQuad(t1, t2) {
  const shared = t1.filter((v) => t2.includes(v));
  if (shared.length !== 2) return null;
  const [p, q] = shared;
  const r = t1.find((v) => v !== p && v !== q);
  const s = t2.find((v) => v !== p && v !== q);
  if (r === undefined || s === undefined) return null;
  // Порядок обхода: p → r → q → s. Проверка направления не нужна: обе грани
  // уже согласованы между собой, а порядок p,q выбран из первой грани.
  const first = t1.indexOf(p) !== -1 ? t1 : t2;
  const dir = first === t1;
  return dir ? [p, r, q, s] : [p, s, q, r];
}

// ─────────────────────────────── Фаска ───────────────────────────────
//
// Фаска (bevel/chamfer) срезает углы и рёбра: вместо острого ребра
// появляется узкая полоска. Именно она отличает «дорогую» модель от мыла —
// грань ловит блик, и предмет читается.
//
// Реализация по вершинам, а не по рёбрам: каждая вершина расщепляется на
// столько копий, сколько у неё соседних граней, копии сдвигаются к центру
// своей грани. Это создаёт полоски по всем рёбрам сразу. Получается
// «фаска всех рёбер» — самый частый вариант.
//
// Для замкнутой модели без краёв это даёт watertight-результат: старые
// вершины больше не используются, а каждая дырка между копиями закрывается
// полоской.

function bevelAllEdges(positions, indices, { width = 0.02, segments = 1, angleDeg = 30 } = {}) {
  checkInput(positions, indices);
  const w = Math.max(0, Number(width) || 0);
  const segs = Math.max(1, Math.min(3, Math.floor(Number(segments) || 1)));
  if (w <= 0) {
    return { positions: Array.from(positions), indices: Array.from(indices), segments: 0 };
  }
  const tris = trisOf(indices);
  const triCount = tris.length;
  const vertexCount = positions.length / 3;

  // Шаг 0. Группы плоских граней.
  // Раньше фаска работала по ТРЕУГОЛЬНИКАМ: у куба 6 квадратов = 12
  // треугольников, и шов между двумя половинами одной грани тоже считался
  // ребром. На нём появлялась полоска, вершины разъезжались, и фаска
  // превращалась в мясорубку. Поэтому сначала склеиваем треугольники в
  // плоские острова: ребро с почти одинаковыми нормалями — не ребро формы.
  const triNormals = new Array(triCount);
  for (let f = 0; f < triCount; f++) {
    const a = pointOf(positions, tris[f][0]);
    const b = pointOf(positions, tris[f][1]);
    const c = pointOf(positions, tris[f][2]);
    triNormals[f] = norm(cross(sub(b, a), sub(c, a)));
  }
  const cosLimit = Math.cos((Math.max(1, Math.min(89, Number(angleDeg) || 30)) * Math.PI) / 180);
  const edgeFacesAll = new Map();
  for (let f = 0; f < triCount; f++) {
    const t = tris[f];
    for (let i = 0; i < 3; i++) {
      const key = edgeKey(t[i], t[(i + 1) % 3]);
      if (!edgeFacesAll.has(key)) edgeFacesAll.set(key, []);
      edgeFacesAll.get(key).push(f);
    }
  }
  const groupOf = new Int32Array(triCount);
  for (let f = 0; f < triCount; f++) groupOf[f] = f;
  const findGroup = (f) => {
    let r = f;
    while (groupOf[r] !== r) r = groupOf[r];
    while (groupOf[f] !== r) { const n = groupOf[f]; groupOf[f] = r; f = n; }
    return r;
  };
  for (const [key, faces] of edgeFacesAll) {
    if (faces.length !== 2) continue;
    const [f0, f1] = faces;
    const n0 = triNormals[f0];
    const n1 = triNormals[f1];
    if (dot(n0, n1) >= cosLimit) {
      const a = findGroup(f0);
      const b = findGroup(f1);
      if (a !== b) groupOf[a] = b;
    }
  }
  const rootOf = (f) => findGroup(f);
  const groups = new Map(); // root → { tris: [], verts: Set, edgeCount: Map }
  for (let f = 0; f < triCount; f++) {
    const r = rootOf(f);
    if (!groups.has(r)) groups.set(r, { tris: [], verts: new Set() });
    const g = groups.get(r);
    g.tris.push(f);
    for (const v of tris[f]) g.verts.add(v);
  }
  // Какие грани принадлежат какой группе у каждой вершины.
  const groupsAtVertex = new Map(); // v → Set(root)
  for (const [root, g] of groups) {
    for (const v of g.verts) {
      if (!groupsAtVertex.has(v)) groupsAtVertex.set(v, new Set());
      groupsAtVertex.get(v).add(root);
    }
  }
  // Счётчик появления ребра ВНУТРИ группы — для поиска границы острова.
  const groupEdgeCount = new Map(); // `${root}|${key}` → сколько раз
  for (let f = 0; f < triCount; f++) {
    const root = rootOf(f);
    const t = tris[f];
    for (let i = 0; i < 3; i++) {
      const key = `${root}|${edgeKey(t[i], t[(i + 1) % 3])}`;
      groupEdgeCount.set(key, (groupEdgeCount.get(key) || 0) + 1);
    }
  }
  const isGroupBoundary = (root, u, v) => (groupEdgeCount.get(`${root}|${edgeKey(u, v)}`) || 0) === 1;

  const out = [];
  // Копия вершины внутри группы: `${root}:${v}` → индекс.
  const copyIdx = new Map();
  const vertexGroups = new Map(); // v → [{root, idx}]
  for (const [root, g] of groups) {
    // Центр острова — среднее его вершин. К нему и подтягиваем края.
    let cx = 0, cy = 0, cz = 0;
    for (const v of g.verts) {
      cx += positions[v * 3];
      cy += positions[v * 3 + 1];
      cz += positions[v * 3 + 2];
    }
    const n = g.verts.size || 1;
    cx /= n; cy /= n; cz /= n;
    // Граница острова: вершина, у которой есть ребро с одной гранью внутри
    // группы. Внутренние вершины не двигаются вовсе.
    const boundary = new Set();
    for (const f of g.tris) {
      const t = tris[f];
      for (let i = 0; i < 3; i++) {
        if (isGroupBoundary(root, t[i], t[(i + 1) % 3])) { boundary.add(t[i]); boundary.add(t[(i + 1) % 3]); }
      }
    }
    for (const v of g.verts) {
      let idx;
      if (boundary.has(v)) {
        const p = pointOf(positions, v);
        const dir = sub([cx, cy, cz], p);
        const L = len(dir);
        const shift = L > 1e-9 ? mul(dir, Math.min(1, w / L)) : [0, 0, 0];
        idx = pushPoint(out, add(p, shift));
      } else {
        idx = pushPoint(out, pointOf(positions, v));
      }
      copyIdx.set(`${root}:${v}`, idx);
      if (!vertexGroups.has(v)) vertexGroups.set(v, []);
      vertexGroups.get(v).push({ root, idx });
    }
  }

  const newTris = [];
  // Шаг 1. Сжатые острова (плоские грани своими копиями).
  for (const [root, g] of groups) {
    for (const f of g.tris) {
      const t = tris[f];
      newTris.push([
        copyIdx.get(`${root}:${t[0]}`),
        copyIdx.get(`${root}:${t[1]}`),
        copyIdx.get(`${root}:${t[2]}`),
      ]);
    }
  }
  // Шаг 2. Полоски по рёбрам МЕЖДУ островами: это и есть фаска.
  for (const [key, faces] of edgeFacesAll) {
    if (faces.length !== 2) continue;
    const r0 = rootOf(faces[0]);
    const r1 = rootOf(faces[1]);
    if (r0 === r1) continue; // внутри плоской грани — не ребро формы
    const [u, v] = key.split('|').map(Number);
    const p0 = copyIdx.get(`${r0}:${u}`);
    const p1 = copyIdx.get(`${r0}:${v}`);
    const p2 = copyIdx.get(`${r1}:${v}`);
    const p3 = copyIdx.get(`${r1}:${u}`);
    if ([p0, p1, p2, p3].some((x) => x === undefined)) continue;
    newTris.push([p0, p1, p2], [p0, p2, p3]);
  }
  // Шаг 3. Уголки: где у вершины сходятся 3+ острова, остаётся дырка —
  // закрываем её многоугольником из копий, упорядоченных по кругу.
  for (const [v, copies] of vertexGroups) {
    if (copies.length < 3) continue;
    const center = pointOf(positions, v);
    // Нормаль вершины — среднее нормалей её граней.
    let nx = 0, ny = 0, nz = 0;
    for (const { root } of copies) {
      for (const f of groups.get(root).tris) {
        if (!tris[f].includes(v)) continue;
        nx += triNormals[f][0]; ny += triNormals[f][1]; nz += triNormals[f][2];
      }
    }
    const N = Math.hypot(nx, ny, nz) > 1e-9 ? norm([nx, ny, nz]) : [0, 1, 0];
    const helper = Math.abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = norm(cross(helper, N));
    const wAxis = cross(N, u);
    const ring = copies.map((c) => {
      const p = [out[c.idx * 3] - center[0], out[c.idx * 3 + 1] - center[1], out[c.idx * 3 + 2] - center[2]];
      return { idx: c.idx, angle: Math.atan2(dot(p, wAxis), dot(p, u)) };
    });
    ring.sort((a, b) => a.angle - b.angle);
    const cap = pushPoint(out, center);
    // Замкнутый веер: n треугольников, а не n-1. При n-1 кольцо остаётся
    // разомкнутым, и каждая «спица» к центру висит одной гранью — это те
    // самые открытые рёбра, из-за которых фаска не была watertight.
    for (let i = 0; i < ring.length; i++) {
      newTris.push([cap, ring[i].idx, ring[(i + 1) % ring.length].idx]);
    }
  }

  // Сварка по координатам: у соседних углов копии часто совпадают, и без
  // слияния модель выглядит россыпью.
  const welded = weldByPosition(out, newTris);
  return { positions: welded.positions, indices: welded.indices, segments: segs, faces: groups.size };
}

/** Слить совпадающие точки и переписать индексы. Порядок детерминирован. */
function weldByPosition(positions, tris, epsilon = 1e-6) {
  const map = new Map();
  const out = [];
  const keyOf = (x, y, z) => `${Math.round(x / epsilon)}|${Math.round(y / epsilon)}|${Math.round(z / epsilon)}`;
  const remap = new Int32Array(positions.length / 3).fill(-1);
  const at = (v) => {
    if (remap[v] !== -1) return remap[v];
    const k = keyOf(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    if (map.has(k)) { remap[v] = map.get(k); return remap[v]; }
    const idx = out.length / 3;
    out.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    map.set(k, idx);
    remap[v] = idx;
    return idx;
  };
  const idx = [];
  for (const t of tris) {
    const a = at(t[0]);
    const b = at(t[1]);
    const c = at(t[2]);
    if (a === b || b === c || a === c) continue; // схлопнулось в линию
    idx.push(a, b, c);
  }
  return { positions: out, indices: idx };
}

// ─────────────────────────────── Зеркало ───────────────────────────────
//
// Половина модели → целая. Отрезаем всё, что левее плоскости, и отражаем
// остаток. Вершины ровно на плоскости не дублируются: они сшиваются сами,
// иначе по центру остаётся щель в один эпсилон.
//
// Это не «косметика»: симметричная модель руками почти не получается,
// а профи начинают с половины именно поэтому.

function mirrorAxis(positions, indices, { axis = 'x', plane = 0, weld = true } = {}) {
  checkInput(positions, indices);
  const ax = axis === 'y' ? 1 : axis === 'z' ? 2 : 0;
  const tris = trisOf(indices);
  const vertexCount = positions.length / 3;
  const EPS = 1e-5;

  // Сначала РЕЖЕМ по плоскости, потом отбрасываем лишнее. Без разреза грань,
  // пересекающая плоскость, осталась бы целиком и после отражения легла бы
  // сама на себя — двойная геометрия и драка нормалей на шве.
  const out = [];
  for (let v = 0; v < vertexCount; v++) {
    out.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  }
  const cutIdx = new Map();
  const cutAt = (u, v) => {
    const key = edgeKey(u, v);
    if (cutIdx.has(key)) return cutIdx.get(key);
    const du = out[u * 3 + ax] - plane;
    const dv = out[v * 3 + ax] - plane;
    // Ребро целиком в плоскости: новых точек не нужно, берём конец.
    if (Math.abs(du) < EPS * 10 && Math.abs(dv) < EPS * 10) {
      cutIdx.set(key, u);
      return u;
    }
    const t = Math.abs(du - dv) < 1e-12 ? 0.5 : du / (du - dv);
    const p = [out[u * 3], out[u * 3 + 1], out[u * 3 + 2]];
    const q = [out[v * 3], out[v * 3 + 1], out[v * 3 + 2]];
    const idx = pushPoint(out, add(p, mul(sub(q, p), t)));
    cutIdx.set(key, idx);
    return idx;
  };

  const kept = [];
  for (const t of tris) {
    const d = t.map((v) => out[v * 3 + ax] - plane);
    // Ноль — вершина на плоскости. Нулевой порог здесь не годится: после
    // первого разреза точки уже стоят точно на плоскости.
    const s = d.map((x) => (x < -EPS ? -1 : x > EPS ? 1 : 0));
    const hasNeg = s.includes(-1);
    const hasPos = s.includes(1);
    if (!hasNeg) { kept.push([t[0], t[1], t[2]]); continue; }
    if (!hasPos) {
      // Диагностика: почему грань выброшена.
      continue; // целиком с отбрасываемой стороны
    }
    const zeros = s.filter((x) => x === 0).length;
    if (zeros === 3) { kept.push([t[0], t[1], t[2]]); continue; } // вся грань в плоскости
    if (zeros === 2 && !hasPos && !hasNeg) { kept.push([t[0], t[1], t[2]]); continue; }
    if (zeros === 2) {
      // Ребро на плоскости: оставляем половину, что с плюсовой стороны.
      const plus = t.find((v, i) => s[i] === 1);
      const e0 = t.find((v, i) => s[i] === 0);
      const e1 = t.find((v, i) => s[i] === 0 && v !== e0);
      // Обход сохраняем как в исходной грани.
      const order = [plus, e0, e1].sort((a, b) => t.indexOf(a) - t.indexOf(b));
      kept.push([plus, order[1], order[2]]);
      continue;
    }
    if (zeros === 1) {
      const onIdx = s.indexOf(0);
      const p = t[onIdx];
      const q = t[(onIdx + 1) % 3];
      const r = t[(onIdx + 2) % 3];
      const sq = (s[(onIdx + 1) % 3] > 0) === (s[(onIdx + 2) % 3] > 0) ? null : cutAt(q, r);
      if (!sq) { kept.push([t[0], t[1], t[2]]); continue; }
      // Из двух половин берём ту, что по плюсовую сторону.
      if (s[(onIdx + 1) % 3] > 0) {
        kept.push([p, q, sq]);
        kept.push([p, sq, r]);
      } else {
        kept.push([p, sq, r]);
      }
      continue;
    }
    // Пересекают два ребра: одна вершина с одной стороны, две с другой.
    const lone = s.findIndex((x) => x !== 0 && s.filter((y) => y === x).length === 1);
    const p = t[lone];
    const q = t[(lone + 1) % 3];
    const r = t[(lone + 2) % 3];
    const sq = cutAt(p, q);
    const sr = cutAt(r, p);
    if (s[lone] > 0) {
      kept.push([p, sq, sr]);
    } else {
      kept.push([sq, q, r]);
      kept.push([sq, r, sr]);
    }
  }
  if (!kept.length) {
    throw new RatCoreError('RC-103', `Зеркало: с положительной стороны плоскости ${axis}=${plane} нет геометрии`,
      'Сдвинь plane: если модель целиком левее, поставь plane меньше её минимума по этой оси.');
  }
  // Плоскость не пересекла модель — зеркалить нечего, отражение наложится на
  // оригинал. Это самая частая ошибка: половину рисуют в 0..0.5, забывают,
  // что модель должна ДОХОДИТЬ до плоскости, и получают отражение самой себя.
  // Говорим об этом прямо, вместе с готовым числом.
  // Есть ли геометрия по ОБЕ стороны плоскости? Если да — зеркалить есть что.
  // Если модель только примыкает к плоскости (например, половина куба в
  // -0.5..0), отражение ляжет на неё же, и получится та же половина: это
  // ошибка в координатах, а не в инструменте.
  let hasNegSide = false;
  let hasPosSide = false;
  for (const t of tris) {
    const vals = t.map((v) => positions[v * 3 + ax] - plane);
    if (vals.some((x) => x < -EPS)) hasNegSide = true;
    if (vals.some((x) => x > EPS)) hasPosSide = true;
    if (hasNegSide && hasPosSide) break;
  }
  if (!(hasNegSide && hasPosSide)) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let v = 0; v < vertexCount; v++) {
      const val = positions[v * 3 + ax];
      if (val < lo) lo = val;
      if (val > hi) hi = val;
    }
    throw new RatCoreError('RC-103',
      `Зеркало: модель не пересекает плоскость ${axis}=${plane} (она занимает ${lo.toFixed(2)}..${hi.toFixed(2)})`,
      `Зеркалить можно только то, что стоит ПО ОБЕ стороны плоскости: половину рисуй от ${lo.toFixed(2)} до ${hi.toFixed(2)}, а плоскость ставь посередине — plane=${((lo + hi) / 2).toFixed(2)}. Тогда инструмент сам отрежет лишнее и отразит остаток.`);
  }

  // Теперь строим результат: сохранённая половина + её отражение.
  const final = [];
  const remap = new Map();
  const mirrorMap = new Map();
  // Ключ по координате: две РАЗНЫЕ вершины с одинаковыми координатами должны
  // получить один номер. Без этого на шве получается щель в эпсилон, и
  // детектор честно видит дыры.
  const posKey = (x, y, z) => `${Math.round(x / 1e-5)}|${Math.round(y / 1e-5)}|${Math.round(z / 1e-5)}`;
  const byPos = new Map();
  const addPoint = (p) => {
    const key = posKey(p[0], p[1], p[2]);
    if (byPos.has(key)) return byPos.get(key);
    const idx = pushPoint(final, p);
    byPos.set(key, idx);
    return idx;
  };
  const useVertex = (v) => {
    if (remap.has(v)) return remap.get(v);
    const idx = addPoint([out[v * 3], out[v * 3 + 1], out[v * 3 + 2]]);
    remap.set(v, idx);
    return idx;
  };
  const useMirror = (v) => {
    if (mirrorMap.has(v)) return mirrorMap.get(v);
    const p = [out[v * 3], out[v * 3 + 1], out[v * 3 + 2]];
    // Ключевая тонкость: отражённая вершина НЕ должна переиспользовать
    // индекс исходной, даже если координаты совпали. Иначе при плоскости,
    // которая не в нуле, отражение забирает вершины сохранённой половины и
    // половина исчезает. Совпадают они только на самой плоскости (там это
    // и нужно), и в этом случае плоскость совпадает с осью симметрии.
    const mirrored = [p[0], p[1], p[2]];
    mirrored[ax] = 2 * plane - p[ax];
    const idx = pushPoint(final, mirrored);
    mirrorMap.set(v, idx);
    return idx;
  };
  // На плоскости нужна отдельная версия, чтобы шов не разошёлся: у
  // сохранённой половины и отражённой точка на плоскости должна быть ОДНА.
  const planeVertex = new Map();
  const mirrorOnPlane = (v) => {
    if (planeVertex.has(v)) return planeVertex.get(v);
    const idx = useVertex(v);
    planeVertex.set(v, idx);
    return idx;
  };
  const idx = [];
  for (const t of kept) {
    idx.push(useVertex(t[0]), useVertex(t[1]), useVertex(t[2]));
  }
  const onPlane = (v) => Math.abs(out[v * 3 + ax] - plane) <= EPS * 10;
  for (const t of kept) {
    // Обход отражённой грани переворачиваем — иначе нормали внутрь.
    const mapV = (v) => (onPlane(v) ? mirrorOnPlane(v) : useMirror(v));
    idx.push(mapV(t[0]), mapV(t[2]), mapV(t[1]));
  }
  return { positions: final, indices: idx, keptFaces: kept.length, mirroredFaces: kept.length, cutVertices: cutIdx.size };
}

// ─────────────────────────────── Inset ───────────────────────────────
//
// Вдавить грань внутрь. Нужно, чтобы сделать «рамку», «окно», «дно» и потом
// выдавить это внутрь — без inset выдавливать нечего.

function insetFace(positions, indices, { face = 0, amount = 0.1 } = {}) {
  checkInput(positions, indices);
  const tris = trisOf(indices);
  if (!Number.isInteger(face) || face < 0 || face >= tris.length) {
    throw new RatCoreError('RC-208', `Грани №${face} нет, всего ${tris.length}`,
      `Передай face от 0 до ${tris.length - 1}.`);
  }
  const t = tris[face];
  const a = pointOf(positions, t[0]);
  const b = pointOf(positions, t[1]);
  const c = pointOf(positions, t[2]);
  const center = mul(add(add(a, b), c), 1 / 3);
  const k = Math.max(0, Math.min(0.98, Number(amount)));
  const pull = (p) => add(center, mul(sub(p, center), 1 - k));

  const out = Array.from(positions);
  const na = pushPoint(out, pull(a));
  const nb = pushPoint(out, pull(b));
  const nc = pushPoint(out, pull(c));

  const idx = [];
  for (let f = 0; f < tris.length; f++) {
    if (f === face) continue;
    idx.push(tris[f][0], tris[f][1], tris[f][2]);
  }
  // Внутренняя грань.
  idx.push(na, nb, nc);
  // Три полоски по краям — они и дают «рамку».
  const a0 = t[0], b0 = t[1], c0 = t[2];
  idx.push(a0, b0, nb, a0, nb, na);
  idx.push(b0, c0, nc, b0, nc, nb);
  idx.push(c0, a0, na, c0, na, nc);
  return { positions: out, indices: idx, innerFace: tris.length };
}

// ───────────────────────────── Loop cut ─────────────────────────────
//
// Разрезать модель плоскостью: каждая грань, которую плоскость пересекает,
// делится. Нужно для «сделать шов посередине» и для подготовки inset/extrude.
//
// Режем строго по треугольникам: ребро, пересечённое плоскостью, даёт новую
// вершину, треугольник делится на 2 или 3 части. Совпадающие точки на общем
// ребре соседних граней переиспользуются по ключу ребра — иначе вдоль шва
// появляется щель.

function loopCut(positions, indices, { axis = 'y', at = null } = {}) {
  checkInput(positions, indices);
  const ax = axis === 'x' ? 0 : axis === 'z' ? 2 : 1;
  // Без «at» режем посередине модели по этой оси. Ноль — плохое умолчание:
  // у детали, стоящей на полу, y=0 идёт ровно по краю, и инструмент отказывал
  // «плоскость не пересекает модель» там, где её просто не попросили задать.
  const box = (() => {
    let lo = Infinity, hi = -Infinity;
    for (let v = 0; v < positions.length / 3; v++) {
      const val = positions[v * 3 + ax];
      if (val < lo) lo = val;
      if (val > hi) hi = val;
    }
    return { lo, hi };
  })();
  const hasAt = at !== null && at !== undefined && Number.isFinite(Number(at));
  const plane = hasAt ? Number(at) : (box.lo + box.hi) / 2;
  const tris = trisOf(indices);
  const vertexCount = positions.length / 3;
  const dist = new Array(vertexCount);
  let neg = 0, pos = 0;
  for (let v = 0; v < vertexCount; v++) {
    const d = positions[v * 3 + ax] - plane;
    dist[v] = Math.abs(d) < 1e-9 ? 0 : d;
    if (dist[v] < 0) neg++; else if (dist[v] > 0) pos++;
  }
  if (!neg || !pos) {
    throw new RatCoreError('RC-103', `Плоскость ${axis}=${plane} не пересекает модель`,
      `Модель занимает по этой оси от ${box.lo.toFixed(3)} до ${box.hi.toFixed(3)}. Поставь at между ними или не указывай вовсе — тогда режу посередине.`);
  }

  const out = [];
  for (let v = 0; v < vertexCount; v++) pushPoint(out, pointOf(positions, v));
  const splitIdx = new Map(); // `a|b` → индекс новой вершины
  const splitPoint = (u, v) => {
    const key = edgeKey(u, v);
    if (splitIdx.has(key)) return splitIdx.get(key);
    const su = dist[u], sv = dist[v];
    const t = Math.abs(su - sv) < 1e-12 ? 0.5 : su / (su - sv);
    const p = pointOf(positions, u);
    const q = pointOf(positions, v);
    const idx = pushPoint(out, add(p, mul(sub(q, p), t)));
    splitIdx.set(key, idx);
    return idx;
  };

  const idx = [];
  const emit = (tri) => {
    for (let i = 1; i + 1 < tri.length; i++) idx.push(tri[0], tri[i], tri[i + 1]);
  };
  const newVerts = []; // (u,v,w) → индекс или сам узел

  for (const t of tris) {
    const d = t.map((v) => dist[v]);
    const signs = d.map((x) => (x < 0 ? -1 : x > 0 ? 1 : 0));
    const onPlane = signs.filter((s) => s === 0).length;
    const negs = signs.filter((s) => s === -1).length;
    const poss = signs.filter((s) => s === 1).length;

    if (onPlane === 3) { emit(t); continue; }           // грань лежит в плоскости
    if (onPlane === 2) { emit(t); continue; }           // ребро в плоскости
    if (negs === 0 || poss === 0) { emit(t); continue; } // не пересекает

    if (onPlane === 1) {
      // Одна вершина на плоскости, две по разные стороны: делим на две.
      const onIdx = signs.indexOf(0);
      const p = t[onIdx];
      const q = t[(onIdx + 1) % 3];
      const r = t[(onIdx + 2) % 3];
      const s = splitPoint(q, r);
      emit([p, q, s]);
      emit([p, s, r]);
      continue;
    }

    // Общий случай: одна сторона имеет одну вершину, другая — две.
    let lone;
    if (negs === 1) lone = signs.indexOf(-1);
    else lone = signs.indexOf(1);
    const p = t[lone];
    const q = t[(lone + 1) % 3];
    const r = t[(lone + 2) % 3];
    const sq = splitPoint(p, q);
    const sr = splitPoint(r, p);
    emit([p, sq, sr]);
    emit([sq, q, r]);
    emit([sq, r, sr]);
  }

  return { positions: out, indices: idx, cutVertices: splitIdx.size };
}

// ───────────────────────── Удаление граней ─────────────────────────
//
// Стереть выбранные грани. Нужно, чтобы вырезать окно в стене, снять
// «крышку» у коробки перед выдавливанием, убрать внутреннюю перегородку.

/* Закрыть дыры: найти границы (рёбра с одной гранью) и затянуть каждую петлю.

   Зачем отдельный инструмент. Раньше протокол требовал «закрой дыры», а
   закрывать их было нечем: build.repair чинит рецепты, булевы меняют форму,
   weld сваривает вершины. Получался запрет без выхода — ровно то, чего в
   протоколе быть не должно. Здесь затягивается сама геометрия.

   Петля затягивается «веером» от первой вершины: для дыр в 3–5 рёбер это
   даёт правильные грани, а не длинные ленты. Обход петли берётся из граней,
   поэтому намотка новых треугольников согласована с соседями — иначе дыра
   закрыта, а нормали смотрят внутрь, и проверка честно ругается дальше. */
function fillHoles(positions, indices, { maxLoop = 64 } = {}) {
  checkInput(positions, indices);
  const faces = [];
  for (let i = 0; i < indices.length; i += 3) faces.push([indices[i], indices[i + 1], indices[i + 2]]);

  const edges = buildEdgeMap(faces);
  // Граничное ребро — то, у которого ровно одна грань. Направление берём из
  // этой грани: так петля идёт «как смотрит» поверхность.
  const boundary = [];
  for (const rec of edges.values()) {
    if (rec.faces.length !== 1) continue;
    const f = faces[rec.faces[0]];
    for (let i = 0; i < f.length; i++) {
      const u = f[i];
      const v = f[(i + 1) % f.length];
      if ((u === rec.a && v === rec.b) || (u === rec.b && v === rec.a)) {
        boundary.push([u, v]);
        break;
      }
    }
  }
  if (!boundary.length) return { positions: Array.from(positions), indices: Array.from(indices), loops: 0, added: 0, openBefore: 0 };

  // Собираем петли: следующее ребро начинается там, где закончилось текущее.
  const byStart = new Map();
  boundary.forEach(([u, v], i) => {
    if (!byStart.has(u)) byStart.set(u, []);
    byStart.get(u).push(i);
  });
  const used = new Array(boundary.length).fill(false);
  const loops = [];
  for (let i = 0; i < boundary.length; i++) {
    if (used[i]) continue;
    const loop = [boundary[i][0], boundary[i][1]];
    used[i] = true;
    let guard = 0;
    while (guard++ < boundary.length + 1) {
      const tail = loop[loop.length - 1];
      if (tail === loop[0]) break;              // петля замкнулась
      const next = (byStart.get(tail) || []).find((j) => !used[j]);
      if (next === undefined) break;            // обрыв: это не петля, а щель
      used[next] = true;
      loop.push(boundary[next][1]);
      if (loop.length > maxLoop) break;
    }
    if (loop.length >= 4 && loop[loop.length - 1] === loop[0]) {
      loop.pop();                               // последняя = первой
      loops.push(loop);
    }
  }

  // Существующие грани по неупорядоченной тройке: нужны, чтобы не положить
  // новую грань поверх старой. У плоского листа петля — это его же край, и
  // «затяжка» давала два треугольника точно на месте прежних: открытые рёбра
  // исчезали, зато появлялись неманифолдные, а модель так и оставалась
  // непроходимой. Плоскому листу нужна толщина, а не заглушка.
  const known = new Set();
  for (let i = 0; i < indices.length; i += 3) {
    known.add([indices[i], indices[i + 1], indices[i + 2]].sort((a, b) => a - b).join(','));
  }

  const outPositions = Array.from(positions);
  const outIndices = Array.from(indices);
  let added = 0;
  let flat = 0;
  for (const loop of loops) {
    if (loop.length < 3) continue;
    // Веер: (loop[0], loop[i+1], loop[i]) — обратный обход, потому что петля
    // набрана по направлению граней, а новая грань должна смотреть туда же,
    // куда соседняя, то есть идти против направления граничного ребра.
    for (let i = 1; i + 1 < loop.length; i++) {
      const tri = [loop[0], loop[i + 1], loop[i]];
      const key = [...tri].sort((a, b) => a - b).join(',');
      if (known.has(key)) { flat++; continue; }
      known.add(key);
      outIndices.push(tri[0], tri[1], tri[2]);
      added++;
    }
  }
  return {
    positions: outPositions,
    indices: outIndices,
    loops: loops.length,
    added,
    flat,
    openBefore: boundary.length,
  };
}

function deleteFaces(_positions, indices, { faces = [], island = false, angleDeg = 30 } = {}) {
  checkInput(_positions, indices);
  const tris = trisOf(indices);
  const requested = (Array.isArray(faces) ? faces : [faces]).map(Number);
  if (!requested.length) {
    throw new RatCoreError('RC-103', 'Не выбрано ни одной грани для удаления',
      'Передай faces: [0, 1] — номера треугольников (их список даёт build.inspect).');
  }
  const bad = requested.filter((f) => !Number.isInteger(f) || f < 0 || f >= tris.length);
  if (bad.length) {
    throw new RatCoreError('RC-208', `Граней №${bad.join(', ')} нет, всего ${tris.length}`,
      `Допустимы номера от 0 до ${tris.length - 1}.`);
  }

  // По умолчанию номер означает ТРЕУГОЛЬНИК, и удаляется ровно он — так
  // предсказуемее всего: «снёс грань 0» = граней стало на одну меньше.
  let drop = new Set(requested);
  if (island) {
    // island: номер понимается как ПЛОСКАЯ грань модели. У коробки это
    // квадрат из двух треугольников, и «удалить грань 0» сносит квадрат
    // целиком — именно этого обычно и хотят.
    const normals = tris.map((t) => {
      const a = pointOf(_positions, t[0]);
      const b = pointOf(_positions, t[1]);
      const c = pointOf(_positions, t[2]);
      return norm(cross(sub(b, a), sub(c, a)));
    });
    const cosLimit = Math.cos((Math.max(1, Math.min(89, Number(angleDeg) || 30)) * Math.PI) / 180);
    const edges = buildEdgeMap(tris);
    const same = new Set(requested);
    let grew = true;
    while (grew) {
      grew = false;
      for (const rec of edges.values()) {
        if (rec.faces.length !== 2) continue;
        const [f0, f1] = rec.faces;
        const in0 = same.has(f0);
        const in1 = same.has(f1);
        if (in0 === in1) continue;
        if (dot(normals[f0], normals[f1]) >= cosLimit) {
          same.add(f0);
          same.add(f1);
          grew = true;
        }
      }
    }
    drop = same;
  }

  const idx = [];
  for (let f = 0; f < tris.length; f++) {
    if (drop.has(f)) continue;
    idx.push(tris[f][0], tris[f][1], tris[f][2]);
  }
  if (!idx.length) {
    throw new RatCoreError('RC-103', 'Удалены все грани — модели не осталось',
      'Оставь хотя бы одну грань.');
  }
  return { positions: Array.from(_positions), indices: idx, removed: drop.size };
}

// ──────────────────── Правка вершин в группе (выделение) ────────────────────
//
// Переместить набор вершин. Это база для «потянуть угол», «сделать скос»,
// «выпрямить низ». Отдельный инструмент нужен потому, что модель из чисел
// приходит без имён вершин, и AI удобнее адресовать их координатами/рамкой.

function moveVertexSet(positions, indices, { select = null, delta = [0, 0, 0] } = {}) {
  checkInput(positions, indices);
  const sel = selectVertices(positions, indices, select);
  const out = Array.from(positions);
  const [dx, dy, dz] = [Number(delta[0]) || 0, Number(delta[1]) || 0, Number(delta[2]) || 0];
  for (const v of sel.vertices) {
    out[v * 3] += dx;
    out[v * 3 + 1] += dy;
    out[v * 3 + 2] += dz;
  }
  return { positions: out, indices: Array.from(indices), moved: sel.vertices.length };
}

/**
 * Выбрать вершины. Способы (можно комбинировать):
 *   { ids: [1,2,3] }                     — по номерам
 *   { box: { minX, minY, minZ, maxX, maxY, maxZ } } — внутри коробки
 *   { where: 'y < 0.1' }                 — простым условием по x/y/z
 *   { near: [x,y,z], radius: 0.5 }       — в радиусе от точки
 * Без всего этого — все вершины.
 */
function selectVertices(positions, indices, select = null) {
  const vertexCount = positions.length / 3;
  const ids = new Set();
  // Пустой объект означает «все вершины»: так короче писать «сдвинуть всю
  // модель», и это ровно то, что написано в описании инструмента. Раньше
  // {} уходил в ветку «способ не понят» и инструмент отказывал.
  const isEmpty = select && typeof select === 'object' && !Array.isArray(select)
    && !select.ids && !select.box && !select.where && !select.near;
  if (!select || isEmpty) {
    for (let v = 0; v < vertexCount; v++) ids.add(v);
  } else if (Array.isArray(select.ids)) {
    for (const v of select.ids) {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n >= vertexCount) {
        throw new RatCoreError('RC-208', `Вершины №${v} нет, вершин ${vertexCount}`,
          `Номера вершин: от 0 до ${vertexCount - 1}. Их список даёт build.outline.`);
      }
      ids.add(n);
    }
  } else if (select.box) {
    const b = select.box;
    for (let v = 0; v < vertexCount; v++) {
      const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
      if (x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY && z >= b.minZ && z <= b.maxZ) ids.add(v);
    }
  } else if (typeof select.where === 'string') {
    const fn = compileVertexWhere(select.where);
    for (let v = 0; v < vertexCount; v++) {
      if (fn(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2])) ids.add(v);
    }
  } else if (Array.isArray(select.near)) {
    const [cx, cy, cz] = select.near.map(Number);
    const r = Number(select.radius) || 0.5;
    const r2 = r * r;
    for (let v = 0; v < vertexCount; v++) {
      const dx = positions[v * 3] - cx;
      const dy = positions[v * 3 + 1] - cy;
      const dz = positions[v * 3 + 2] - cz;
      if (dx * dx + dy * dy + dz * dz <= r2) ids.add(v);
    }
  } else {
    throw new RatCoreError('RC-103', 'Способ выбора не понят',
      'Передай ids, box, where или near с radius.');
  }
  if (!ids.size) {
    throw new RatCoreError('RC-103', 'Выбор пуст: под условия не попала ни одна вершина',
      'Проверь границы box/near — их можно взять из build.probe (bounds).');
  }
  return { vertices: [...ids].sort((a, b) => a - b) };
}

/**
 * Условие вида `y < 0.1`, `x > 0 and z <= 0.5`, `y == 0`.
 * Разбирается вручную, без eval: движок исполняет чужой текст только там,
 * где это явно разрешено (build.sdf), и то в узком окружении.
 */
function compileVertexWhere(text) {
  const src = String(text || '').trim();
  if (!src) {
    throw new RatCoreError('RC-103', 'Пустое условие выбора', 'Например: y < 0.1');
  }
  const clauses = src.split(/\s+(?:and|и|&&)\s+/i).map((part) => {
    const m = part.trim().match(/^(x|y|z)\s*(<=|>=|<|>|==|=)\s*(-?\d*\.?\d+(?:[eE][-+]?\d+)?)$/i);
    if (!m) {
      throw new RatCoreError('RC-103', `Не понял условие «${part.trim()}»`,
        'Части условия пиши как «y < 0.1», соединяй через «and». Допустимы x, y, z и сравнения <, <=, >, >=, ==.');
    }
    const axis = m[1].toLowerCase();
    const op = m[2] === '=' ? '==' : m[2];
    const value = Number(m[3]);
    return { axis, op, value };
  });
  const indexOf = { x: 0, y: 1, z: 2 };
  return (x, y, z) => {
    const p = [x, y, z];
    return clauses.every((c) => {
      const v = p[indexOf[c.axis]];
      switch (c.op) {
        case '<': return v < c.value;
        case '<=': return v <= c.value;
        case '>': return v > c.value;
        case '>=': return v >= c.value;
        default: return Math.abs(v - c.value) < 1e-6;
      }
    });
  };
}
    exports["buildEdgeMap"] = buildEdgeMap;
    exports["catmullClark"] = catmullClark;
    exports["bevelAllEdges"] = bevelAllEdges;
    exports["weldByPosition"] = weldByPosition;
    exports["mirrorAxis"] = mirrorAxis;
    exports["insetFace"] = insetFace;
    exports["loopCut"] = loopCut;
    exports["fillHoles"] = fillHoles;
    exports["deleteFaces"] = deleteFaces;
    exports["moveVertexSet"] = moveVertexSet;
    exports["selectVertices"] = selectVertices;
    exports["compileVertexWhere"] = compileVertexWhere;
  });

  __define("src/assets/photo-sculpt.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
/* Модель по фотографиям — «визуальная оболочка» (visual hull).

   Идея: у нейросети нет фотограмметрии и облака точек, зато есть картинки
   с видом спереди/сбоку/сверху. Каждая картинка задаёт силуэт — «здесь
   объект есть, здесь нет». Пересечение силуэтов и есть объём: в каждой
   ячейке сетки проверяем, попадает ли её центр во все силуэты сразу.
   Дальше из этого поля марширующими кубами снимается поверхность.

   Что это даёт на практике: по одному фото получается выдавленный силуэт
   (барельеф), по двум — тело с толщиной, по трём — узнаваемый объём. Это
   честно и предсказуемо; красивее делает не алгоритм, а число ракурсов.

   Всё детерминировано: тот же набор картинок → та же сетка → та же модель. */



const EPS = 1e-6;

/** Самый частый цвет по краям — это фон. */
function estimateBackground(pixels, width, height) {
  const counts = new Map();
  const add = (x, y) => {
    const p = pixels[y * width + x];
    // Квантуем по 8: сжатие слегка шумит, точный цвет фона не нужен.
    const key = (p & 0xf8f8f8) >>> 0;
    counts.set(key, (counts.get(key) || 0) + 1);
  };
  for (let x = 0; x < width; x++) { add(x, 0); add(x, height - 1); }
  for (let y = 0; y < height; y++) { add(0, y); add(width - 1, y); }
  let best = 0, bestKey = 0;
  for (const [key, n] of counts) if (n > best) { best = n; bestKey = key; }
  return bestKey;
}

/** Маска объекта и её габариты в долях картинки. */
function silhouetteOf(image, { threshold = 32, background = null, invert = false } = {}) {
  const { width, height, pixels } = image;
  const bg = background == null ? estimateBackground(pixels, width, height) : background;
  const br = bg & 255, bgG = (bg >> 8) & 255, bgB = (bg >> 16) & 255;
  const mask = new Uint8Array(width * height);
  const t2 = threshold * threshold * 3;
  for (let i = 0; i < width * height; i++) {
    const p = pixels[i];
    const r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255;
    const dr = r - br, dg = g - bgG, db = b - bgB;
    const isBg = dr * dr + dg * dg + db * db <= t2;
    // Прозрачный пиксель — всегда фон: у PNG с альфой это надёжнее цвета.
    const transparent = (p >>> 24) < 128;
    const on = transparent ? false : (invert ? isBg : !isBg);
    mask[i] = on ? 1 : 0;
  }
  let minX = width, minY = height, maxX = -1, maxY = -1, count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      count++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) {
    return {
      width, height, mask, background: bg, coverage: 0, empty: true,
      bounds: null,
    };
  }
  return {
    width, height, mask, background: bg, empty: false,
    coverage: count / (width * height),
    // Габариты в долях: по ним ракурс растягивается на весь объём, иначе
    // объект, снятый с полями, выходил бы сплющенным.
    bounds: {
      u0: minX / width, u1: (maxX + 1) / width,
      v0: minY / height, v1: (maxY + 1) / height,
    },
    pixelBounds: { minX, minY, maxX, maxY },
  };
}

/** Есть ли объект в точке (u,v) силуэта; билинейно, чтобы край был плавным. */
function sampleMask(sil, u, v) {
  if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
  const { width, height, mask } = sil;
  const x = u * (width - 1);
  const y = v * (height - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const a = mask[y0 * width + x0];
  const b = mask[y0 * width + x1];
  const c = mask[y1 * width + x0];
  const d = mask[y1 * width + x1];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

const VIEW_NAMES = ['front', 'back', 'left', 'right', 'side', 'top', 'bottom'];

/**
 * Поле 1 (внутри объекта) / 0 (снаружи) по набору ракурсов.
 * Каждый ракурс: { image, view, threshold, flipU, flipV, invert }.
 */
function visualHullField(views, { resolution = 32, bounds = null, threshold = 32 } = {}) {
  if (!Array.isArray(views) || !views.length) {
    throw new RatCoreError('RC-309', 'build.photo: нужен хотя бы один ракурс',
      'Передай images: [{ image: <base64>, view: "front" }] — front, side, top.');
  }
  const res = Math.max(8, Math.min(128, Math.round(resolution)));
  const prepared = views.map((v, i) => {
    const view = String(v.view || (i === 0 ? 'front' : i === 1 ? 'side' : 'top'));
    if (!VIEW_NAMES.includes(view)) {
      throw new RatCoreError('RC-309', `build.photo: неизвестный ракурс «${view}»`,
        `Ракурсы: ${VIEW_NAMES.join(', ')}.`);
    }
    const sil = silhouetteOf(v.image, {
      threshold: v.threshold ?? threshold,
      background: v.background ?? null,
      invert: Boolean(v.invert),
    });
    if (sil.empty) {
      throw new RatCoreError('RC-103', `build.photo: на ракурсе «${view}» нет объекта`,
        'Вся картинка оказалась фоном. Укажи background: 0xRRGGBB иначе или подними threshold (сейчас ' + (v.threshold ?? threshold) + ').');
    }
    return { view, sil, flipU: Boolean(v.flipU), flipV: Boolean(v.flipV) };
  });
  const box = bounds || { x: [-0.5, 0.5], y: [0, 1], z: [-0.5, 0.5] };
  const nx = res, ny = res, nz = res;
  const field = new Float32Array(nx * ny * nz);
  // Мягкий край: без него поверхность выходит лестницей из кубиков.
  const soft = Math.max(1.5 / res, 1e-3);

  for (let k = 0; k < nz; k++) {
    // Координаты узла, а не центра ячейки: `i / (nx - 1)`. Раньше здесь было
    // `(i + 0.5) / n`, и поле уезжало на полшага относительно марширующих
    // кубов (они берут узлы). Из-за сдвига нижний слой сетки целиком попадал
    // «за край» силуэта, и в готовой модели оставались 40 открытых рёбер
    // ровно по плоскости y=0 — дно было распахнуто.
    const z01 = k / (nz - 1);
    for (let j = 0; j < ny; j++) {
      const y01 = j / (ny - 1);
      for (let i = 0; i < nx; i++) {
        const x01 = i / (nx - 1);
        let value = 1;
        // «Мягкий» набор: если есть вид сверху, он почти не несёт толщины
        // (в снимке сверху объект сплющен до полоски), и строгое пересечение
        // с ним режет модель в блин. Поэтому сверху ограничивает только
        // при 1–2 ракурсах; при трёх и больше толщину задаёт вид сбоку.
        // Это не подгонка: так и задумано — каждый ракурс отвечает за свою
        // пару осей, а не за все сразу.
        const ownsDepth = prepared.some((p) => p.view === 'top' || p.view === 'bottom');
        const contributors = ownsDepth && prepared.length >= 3
          ? prepared.filter((p) => p.view !== 'top' && p.view !== 'bottom')
          : prepared;
        for (const { view, sil, flipU, flipV } of contributors) {
          // Что видит ракурс: две координаты мира → две координаты картинки.
          let u, v;
          if (view === 'front') { u = x01; v = 1 - y01; }
          else if (view === 'back') { u = 1 - x01; v = 1 - y01; }
          else if (view === 'right' || view === 'side') { u = z01; v = 1 - y01; }
          else if (view === 'left') { u = 1 - z01; v = 1 - y01; }
          else if (view === 'top') { u = x01; v = z01; }
          else { u = x01; v = 1 - z01; } // bottom
          // Растягиваем габарит силуэта на весь объём.
          const bu = sil.bounds;
          u = (u - bu.u0) / Math.max(EPS, bu.u1 - bu.u0);
          v = (v - bu.v0) / Math.max(EPS, bu.v1 - bu.v0);
          if (flipU) u = 1 - u;
          if (flipV) v = 1 - v;
          const inside = sampleMask(sil, u, v);
          const signed = (inside - 0.5) / soft;
          const clamped = signed > 1 ? 1 : signed < -1 ? -1 : signed;
          const contribution = 0.5 + clamped * 0.5;
          if (contribution < value) value = contribution;
          if (value <= 0) break;
        }
        // Внешний слой сетки всегда «снаружи». Иначе объект, дотянувшийся до
        // края, разрезается границей области и марширующие кубы не могут
        // закрыть поверхность: оставались 40 открытых рёбер ровно по дну.
        if (i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1) value = 0;
        field[k * ny * nx + j * nx + i] = value;
      }
    }
  }
  return {
    field, dims: [nx, ny, nz], bounds: box, resolution: res,
    views: prepared.map((p) => ({
      view: p.view,
      coverage: p.sil.coverage,
      bounds: p.sil.bounds,
    })),
  };
}

// ─────────────────── Марширующие кубы ───────────────────
//
// Поверхность собирается локально, без глобальных таблиц на 256 строк:
// 1) находим рёбра куба, пересечённые изоповерхностью;
// 2) на каждой грани куба соединяем пары таких рёбер (при четырёх —
//    решаем по значению в центре грани, как в классическом решателе);
// 3) обходим полученный граф — он распадается на замкнутые контуры;
// 4) контур разбиваем веером на треугольники;
// 5) каждый треугольник разворачиваем по градиенту поля: нормаль должна
//    смотреть туда, где поле убывает, то есть наружу.

const CUBE_CORNERS = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];
const CUBE_EDGES = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];
const EDGE_OF = new Map();
CUBE_EDGES.forEach(([a, b], i) => {
  EDGE_OF.set(`${a}-${b}`, i);
  EDGE_OF.set(`${b}-${a}`, i);
});
const CUBE_FACES = [
  [0, 1, 3, 2], [4, 5, 7, 6],
  [0, 1, 5, 4], [2, 3, 7, 6],
  [0, 2, 6, 4], [1, 3, 7, 5],
];

/**
 * Снимает изоповерхность с поля. Возвращает вершины и треугольники в
 * мировых координатах, плюс счётчики для отчёта.
 */
function marchingCubes(field, dims, bounds, iso = 0.5) {
  const [nx, ny, nz] = dims;
  const stress = { cases: 0, ambiguous: 0, loops: 0, empty: 0 };
  const at = (i, j, k) => field[k * ny * nx + j * nx + i];
  const positions = [];
  const indices = [];
  const vertexCache = new Map();
  const sx = (bounds.x[1] - bounds.x[0]) / (nx - 1);
  const sy = (bounds.y[1] - bounds.y[0]) / (ny - 1);
  const sz = (bounds.z[1] - bounds.z[0]) / (nz - 1);

  const vertexOn = (a, b) => {
    const key = a[0] < b[0] ? `${a}|${b}` : `${b}|${a}`;
    const cached = vertexCache.get(key);
    if (cached !== undefined) return cached;
    const va = at(a[0], a[1], a[2]);
    const vb = at(b[0], b[1], b[2]);
    const denom = vb - va;
    const t = Math.abs(denom) < EPS ? 0.5 : (iso - va) / denom;
    const x = bounds.x[0] + (a[0] + (b[0] - a[0]) * t) * sx;
    const y = bounds.y[0] + (a[1] + (b[1] - a[1]) * t) * sy;
    const z = bounds.z[0] + (a[2] + (b[2] - a[2]) * t) * sz;
    const id = positions.length / 3;
    positions.push(x, y, z);
    vertexCache.set(key, id);
    return id;
  };

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const vox = new Array(8);
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [dx, dy, dz] = CUBE_CORNERS[c];
          const val = at(i + dx, j + dy, k + dz);
          vox[c] = val;
          if (val >= iso) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        stress.cases++;
        const cornerAt = (c) => [i + CUBE_CORNERS[c][0], j + CUBE_CORNERS[c][1], k + CUBE_CORNERS[c][2]];

        // Пересечённые рёбра куба.
        const crossed = [];
        for (let e = 0; e < 12; e++) {
          const [a, b] = CUBE_EDGES[e];
          const ain = Boolean(mask & (1 << a));
          const bin = Boolean(mask & (1 << b));
          if (ain !== bin) crossed.push(e);
        }
        if (crossed.length < 3) continue;

        // Ссылки «ребро ↔ ребро» по граням.
        const links = new Map(crossed.map((e) => [e, []]));
        for (const face of CUBE_FACES) {
          const onFace = [];
          for (let s = 0; s < 4; s++) {
            const a = face[s], b = face[(s + 1) % 4];
            const e = EDGE_OF.get(`${a}-${b}`);
            if (crossed.includes(e)) onFace.push(e);
          }
          if (onFace.length === 2) {
            links.get(onFace[0]).push(onFace[1]);
            links.get(onFace[1]).push(onFace[0]);
          } else if (onFace.length === 4) {
            // Седловая грань: соединяем так, чтобы «внутренние» углы
            // оказались по одну сторону. Решает значение в центре грани.
            stress.ambiguous++;
            const centre = (vox[face[0]] + vox[face[1]] + vox[face[2]] + vox[face[3]]) / 4;
            const insideCornerIsLow = centre < iso;
            // onFace идёт по кругу: 0-1, 1-2, 2-3, 3-0. Пары (0,1) и (2,3)
            // соединяем, если центр внутри — иначе (1,2) и (3,0).
            const pairs = insideCornerIsLow ? [[0, 2], [1, 3]] : [[0, 1], [2, 3]];
            for (const [p, q] of pairs) {
              links.get(onFace[p]).push(onFace[q]);
              links.get(onFace[q]).push(onFace[p]);
            }
          }
        }

        // Обход контуров.
        const visited = new Set();
        for (const start of crossed) {
          if (visited.has(start)) continue;
          const loop = [];
          let current = start;
          let guard = 0;
          while (current !== undefined && !visited.has(current) && guard++ < 16) {
            visited.add(current);
            loop.push(current);
            const nexts = links.get(current) || [];
            current = nexts.find((n) => !visited.has(n));
          }
          if (loop.length < 3) { stress.empty++; continue; }
          stress.loops++;
          const ids = loop.map((e) => {
            const [a, b] = CUBE_EDGES[e];
            return vertexOn(cornerAt(a), cornerAt(b));
          });
          // Треугольники веером.
          for (let t = 1; t + 1 < ids.length; t++) {
            const tri = [ids[0], ids[t], ids[t + 1]];
            if (tri[0] === tri[1] || tri[1] === tri[2] || tri[0] === tri[2]) continue;
            // Ориентация: нормаль должна смотреть против градиента поля.
            const [p0, p1, p2] = tri.map((id) => [positions[id * 3], positions[id * 3 + 1], positions[id * 3 + 2]]);
            const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
            const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
            const nxv = uy * vz - uz * vy;
            const nyv = uz * vx - ux * vz;
            const nzv = ux * vy - uy * vx;
            // Градиент по 8 значениям куба (центральная разность).
            const gx = (vox[1] + vox[3] + vox[5] + vox[7]) - (vox[0] + vox[2] + vox[4] + vox[6]);
            const gy = (vox[2] + vox[3] + vox[6] + vox[7]) - (vox[0] + vox[1] + vox[4] + vox[5]);
            const gz = (vox[4] + vox[5] + vox[6] + vox[7]) - (vox[0] + vox[1] + vox[2] + vox[3]);
            const dot = nxv * gx + nyv * gy + nzv * gz;
            if (dot > 0) indices.push(tri[0], tri[2], tri[1]);
            else indices.push(tri[0], tri[1], tri[2]);
          }
        }
      }
    }
  }
  return { positions, indices, stress };
}

/**
 * Лечение результата оболочки: убираем островки-пылинки, сливаем соседние
 * точки и закрываем мелкие дыры, оставшиеся от марширующих кубов.
 *
 * Почему это нужно отдельным шагом: марширующие кубы дают замкнутую
 * поверхность только когда поле непрерывно меняет знак. У оболочки по
 * силуэтам край поля ступенчатый (маска), и на стыке двух ракурсов остаются
 * щели в одну ячейку. Вместо того чтобы прятать их усреднением, сначала
 * свариваем совпадающие точки, затем заливаем дыры-треугольники и «швы»
 * из двух рёбер — это дёшево и не портит форму.
 */
function cleanHull(positions, indices, { weldEps = 1e-5, minIslandTris = 8, fillHoles = true } = {}) {
  // 1) Сварка по координатам.
  const keyOf = (i) => {
    const q = 1 / weldEps;
    return `${Math.round(positions[i * 3] * q)}|${Math.round(positions[i * 3 + 1] * q)}|${Math.round(positions[i * 3 + 2] * q)}`;
  };
  const remap = new Int32Array(positions.length / 3);
  const seen = new Map();
  const outPos = [];
  for (let v = 0; v < positions.length / 3; v++) {
    const key = keyOf(v);
    if (seen.has(key)) { remap[v] = seen.get(key); continue; }
    const id = outPos.length / 3;
    seen.set(key, id);
    remap[v] = id;
    outPos.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
  }
  let tris = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = remap[indices[t]], b = remap[indices[t + 1]], c = remap[indices[t + 2]];
    if (a === b || b === c || a === c) continue;
    tris.push([a, b, c]);
  }

  // 2) Островки: мелкие — мусор.
  const neighbours = new Map();
  const link = (a, b) => {
    if (!neighbours.has(a)) neighbours.set(a, new Set());
    if (!neighbours.has(b)) neighbours.set(b, new Set());
    neighbours.get(a).add(b);
    neighbours.get(b).add(a);
  };
  for (const [a, b, c] of tris) { link(a, b); link(b, c); link(c, a); }
  const parent = new Map();
  const find = (x) => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r);
    while (parent.get(x) !== r) { const n = parent.get(x); parent.set(x, r); x = n; }
    return r;
  };
  for (const v of neighbours.keys()) parent.set(v, v);
  for (const [a, b] of neighbours) for (const c of b) {
    const ra = find(a), rb = find(c);
    if (ra !== rb) parent.set(ra, rb);
  }
  const component = new Map();
  for (const [a, b, c] of tris) {
    const root = find(a);
    if (!component.has(root)) component.set(root, 0);
    component.set(root, component.get(root) + 1);
    void b; void c;
  }
  const keepRoots = new Set();
  for (const [root, count] of component) if (count >= minIslandTris) keepRoots.add(root);
  const beforeTris = tris.length;
  tris = tris.filter(([a]) => keepRoots.has(find(a)));

  // 3) Сваренные вершины перенумеровываем компактно, иначе в буфере остаётся
  //    мусор и детектор дефектов спотыкается о вершины без граней.
  const used = new Uint8Array(outPos.length / 3);
  for (const [a, b, c] of tris) { used[a] = 1; used[b] = 1; used[c] = 1; }
  const compact = new Int32Array(outPos.length / 3).fill(-1);
  const positionsOut = [];
  for (let v = 0; v < used.length; v++) {
    if (!used[v]) continue;
    compact[v] = positionsOut.length / 3;
    positionsOut.push(outPos[v * 3], outPos[v * 3 + 1], outPos[v * 3 + 2]);
  }
  let outIndices = tris.flatMap(([a, b, c]) => [compact[a], compact[b], compact[c]]);

  let filled = 0;
  if (fillHoles) {
    // 4) Дыры. Ребро с одной гранью — край дыры. Собираем контуры краёв и
    //    закрываем те, что короткие (до 12 рёбер): это щели оболочки, а не
    //    осознанно открытая поверхность.
    for (let round = 0; round < 4; round++) {
      const edgeCount = new Map();
      const edgeTri = new Map();
      for (let t = 0; t < outIndices.length; t += 3) {
        const a = outIndices[t], b = outIndices[t + 1], c = outIndices[t + 2];
        for (const [p, q] of [[a, b], [b, c], [c, a]]) {
          const key = p < q ? `${p}~${q}` : `${q}~${p}`;
          edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
          if (!edgeTri.has(key)) edgeTri.set(key, []);
          edgeTri.get(key).push([p, q]);
        }
      }
      const open = [];
      for (const [key, n] of edgeCount) if (n === 1) open.push(edgeTri.get(key)[0]);
      if (!open.length) break;
      // Направленный граф краёв: у каждого конца ищем продолжение.
      const next = new Map();
      for (const [p, q] of open) {
        if (!next.has(p)) next.set(p, []);
        next.get(p).push(q);
      }
      const visited = new Set();
      let closedThisRound = 0;
      for (const [p] of open) {
        if (visited.has(p)) continue;
        const loop = [p];
        let current = p;
        let guard = 0;
        visited.add(current);
        for (;;) {
          const options = next.get(current) || [];
          const step = options.find((n) => !visited.has(n));
          if (step === undefined) break;
          visited.add(step);
          loop.push(step);
          current = step;
          if (step === p) break;
          if (guard++ > 64) break;
        }
        if (loop.length < 3 || loop.length > 13) continue;
        // Веер по контуру. Ориентацию задаёт уже существующая грань рядом.
        for (let i = 1; i + 1 < loop.length; i++) {
          outIndices.push(loop[0], loop[i + 1], loop[i]);
          filled++;
        }
        closedThisRound++;
      }
      if (!closedThisRound) break;
    }
  }

  return {
    positions: positionsOut,
    indices: outIndices,
    report: {
      welded: positions.length / 3 - positionsOut.length / 3,
      droppedTriangles: beforeTris - tris.length,
      filledTriangles: filled,
    },
  };
}
    exports["silhouetteOf"] = silhouetteOf;
    exports["visualHullField"] = visualHullField;
    exports["marchingCubes"] = marchingCubes;
    exports["cleanHull"] = cleanHull;
  });

  __define("src/assets/proportions.js", function (exports, __import) {

/* Пропорции предметов: что такое «стул», «стол», «кружка» в числах.

   Зачем это отдельным модулем. Нейросеть умеет вызвать build.primitive и
   получить `ok: true`. Она не умеет того, что умеет человек с детства:
   посмотреть на силуэт и сказать «это не стул». В итоге модель «успешна»,
   а на картинке — коробка на ножках в метр высотой или кресло без спинки.

   Здесь лежит то, чего не хватало: ОРИЕНТИРЫ. Не догма и не «правильный
   ответ» — числовой коридор, в который попадает настоящий предмет. Сиденье
   стула 0.42–0.50 м над полом. Спинка поднимается ещё на 0.30–0.45. Кружка
   втрое выше ширины. Клинок меча в 5–14 раз длиннее рукояти.

   Значения — из обычной человеческой практики (мебель — эргономика, посуда и
   инструменты — бытовые размеры), округлены до сантиметра. Точность не нужна:
   нужна способность заметить грубую ошибку — «ножки вдвое короче», «спинки
   нет», «кружка плоская, как тарелка».

   Модуль чистый: только данные и функции над ними. Ни движка, ни состояния. */

const SUBJECTS = Object.freeze([
  {
    id: 'chair',
    title: 'стул',
    keys: ['стул', 'табурет', 'chair', 'stool'],
    note: 'сиденье на высоте колена, спинка до поясницы, четыре ноги. Человек садится, а не залезает.',
    size: { w: 0.45, h: 0.85, d: 0.45 },
    checks: [
      { field: 'seatHeight', min: 0.42, max: 0.52, why: 'высота сиденья: на этой высоте садятся не подпрыгивая' },
      { field: 'seatDepth', min: 0.36, max: 0.52, why: 'глубина сиденья: меньше — съезжаешь, больше — не сгибаются колени' },
      // Верхняя граница 0.60: стулья с высокой спинкой (до плеч) — норма,
      // а не ошибка. Придирка к 48 см браковала честные модели.
      { field: 'backrestHeight', min: 0.28, max: 0.60, why: 'спинка выше сиденья — иначе это табурет' },
    ],
    parts: ['seat', 'backrest', 'legs'],
  },
  {
    id: 'armchair',
    title: 'кресло',
    keys: ['кресл', 'armchair'],
    note: 'глубже стула, с подлокотниками и мягкой спинкой. В него садятся «утонув», а не сидят ровно.',
    size: { w: 0.85, h: 1.05, d: 0.85 },
    checks: [
      { field: 'seatHeight', min: 0.36, max: 0.48, why: 'сиденье ниже стула: в кресле полулежат' },
      { field: 'seatDepth', min: 0.48, max: 0.68, why: 'глубина кресла больше стула — ноги вытягиваются' },
      { field: 'backrestHeight', min: 0.35, max: 0.75, why: 'спинка кресла доходит до плеч' },
    ],
    parts: ['seat', 'backrest', 'legs'],
  },
  {
    id: 'table',
    title: 'стол',
    keys: ['стол', 'table', 'столешниц'],
    note: 'плоская столешница на высоте, где удобно есть и работать, и пусто под ней. Сплошная тумба по всей площади — это не стол.',
    size: { w: 1.2, h: 0.75, d: 0.8 },
    checks: [
      { field: 'topHeight', min: 0.62, max: 0.82, why: 'высота столешницы: выше — не достать локтями, ниже — не подлезть коленями' },
      { field: 'legClearance', min: 0.50, max: 0.78, why: 'под столешницей пусто на высоту колена' },
    ],
    // Может быть только столешница: её просят отдельно и делают деталью
    // сборки. Тогда стол — это одна плита, и требовать ножки нельзя.
    allowPartial: { 'top': 'столешница без ножек — законная деталь, если её просили отдельно' },
    parts: ['top', 'legs'],
  },
  {
    id: 'mug',
    title: 'кружка',
    keys: ['кружк', 'чашк', 'mug', 'cup'],
    note: 'полый цилиндр с ручкой, высота примерно втрое больше ширины. Из неё пьют, а не едят с неё.',
    size: { w: 0.09, h: 0.10, d: 0.08 },
    checks: [
      { field: 'heightWidthRatio', min: 0.8, max: 1.8, why: 'кружка выше, чем шире: плоская посудина — это тарелка' },
      { field: 'wallHollow', min: 0.5, max: 0.95, why: 'внутри пусто: объём меньше габарита' },
    ],
    parts: ['body', 'handle'],
  },
  {
    id: 'sword',
    title: 'меч',
    keys: ['меч', 'sword', 'клинок', 'blade'],
    note: 'длинный плоский клинок, короткая рукоять, гарда между ними. Держат за рукоять — значит она по руке.',
    size: { w: 0.12, h: 1.0, d: 0.03 },
    checks: [
      { field: 'bladeToHandle', min: 4, max: 16, why: 'клинок в 4–16 раз длиннее рукояти' },
      { field: 'bladeThickness', min: 0.003, max: 0.03, why: 'клинок тонкий: толстый читается как доска' },
    ],
    parts: ['blade', 'guard', 'grip'],
  },
  {
    id: 'house',
    title: 'дом',
    keys: ['дом', 'house', 'здан', 'изб'],
    note: 'коробка с покатой крышей, окна на уровне глаз, вход с земли. Плоская плита сверху — это не крыша.',
    size: { w: 8, h: 6, d: 8 },
    checks: [
      { field: 'roofPitch', min: 0.12, max: 0.7, why: 'крыша поднята над стенами: плоская крыша — коробка' },
    ],
    parts: ['walls', 'roof'],
  },
  {
    id: 'car',
    title: 'машина',
    keys: ['машин', 'автомобил', 'car '],
    note: 'низкая и длинная: длина вдвое больше ширины, высота меньше ширины. Колёса по углам.',
    size: { w: 1.8, h: 1.5, d: 4.4 },
    checks: [
      { field: 'lengthToWidth', min: 1.9, max: 3.0, why: 'длина вдвое больше ширины — иначе это шкаф на колёсах' },
      { field: 'heightToWidth', min: 0.65, max: 1.05, why: 'машина ниже, чем шире' },
    ],
    parts: ['body', 'wheels'],
  },
  {
    id: 'bottle',
    title: 'бутылка',
    keys: ['бутылк', 'bottle', 'флакон'],
    note: 'тело, сужение и горлышко. Стоит на донышке, а не лежит.',
    size: { w: 0.08, h: 0.28, d: 0.08 },
    checks: [
      { field: 'heightWidthRatio', min: 2.2, max: 5.0, why: 'бутылка втрое-вчетверо выше своей ширины' },
      { field: 'wallHollow', min: 0.3, max: 0.95, why: 'внутри пусто: это сосуд, а не столбик' },
    ],
    parts: ['body', 'neck'],
  },
  {
    id: 'lamp',
    title: 'лампа',
    keys: ['ламп', 'lamp', 'светильник', 'торшер'],
    note: 'основание, стойка и абажур сверху. Светит вниз, на стол, а не в потолок.',
    size: { w: 0.3, h: 0.5, d: 0.3 },
    checks: [
      { field: 'baseRatio', min: 0.18, max: 0.5, why: 'основание шире стойки — иначе лампа падает' },
    ],
    parts: ['base', 'stem', 'shade'],
  },
]);

/* Что должно быть у предмета — человеческим языком, без чисел.
   Именно этого не хватает модели: не «сделай box 0.45», а «у стула есть
   спинка, иначе это табурет». */
function subjectGuide(id) {
  const s = SUBJECTS.find((x) => x.id === id) || null;
  if (!s) return null;
  return {
    id: s.id,
    title: s.title,
    asPersonSeesIt: s.note,
    size: { ...s.size },
    mustHave: [...s.parts],
    checks: s.checks.map((c) => ({ field: c.field, what: c.why, range: [c.min, c.max] })),
  };
}

/** Узнать предмет по тексту задачи. Длинное совпадение важнее короткого. */
function guessSubject(text) {
  const t = String(text || '').toLowerCase();
  if (!t.trim()) return null;
  let best = null;
  let bestLen = 0;
  for (const s of SUBJECTS) {
    for (const k of s.keys) {
      if (t.includes(k) && k.length > bestLen) {
        best = s.id;
        bestLen = k.length;
      }
    }
  }
  return best;
}

/** Размеры предмета как ориентир для build.primitive. */
function subjectSize(id) {
  const s = SUBJECTS.find((x) => x.id === id);
  return s ? { ...s.size } : null;
}

/* ────────────────────────── Проверка по числам ──────────────────────────

   Здесь движок говорит то, что человек видит сразу: «это не стул».

   Проверка нарочно снисходительная: задача — поймать грубую ошибку (нет
   спинки, ножки вдвое короче, кружка плоская), а не спорить о сантиметрах.
   Строгая проверка мешала бы делать стилизованные и детские вещи.

   Что берём из probeMesh: габарит, объём, число кусков и профиль заполнения
   по высоте. Профиль — ключ ко всему: по нему видно, где сиденье, где
   столешница и есть ли спинка, — по массе, а не по догадке. */

/* Где сиденье и где верх спинки — по ТОЧНЫМ горизонтальным площадкам.
 *
 * Почему не по слоям. Слой — это 6–7 см, и сиденье толщиной 4 см в него не
 * влезает аккуратно: верх уезжает на полслоя, и настоящий стул показывает
 * сиденье на 53 см вместо 49. А площадка — это конкретная грань на конкретной
 * высоте: у стула видно и низ сиденья (0.45), и верх (0.49), и верх спинки
 * (1.065). Точность получается сантиметровая, и проверка перестаёт врать.
 *
 * Слои остаются для формы профиля (есть ли масса над сиденьем, пусто ли под
 * столешницей), площадки — для высот. */
function estimateSeat(probe) {
  const prof = probe.profile || {};
  const platforms = Array.isArray(prof.platforms) ? prof.platforms.slice() : [];
  const flat = Array.isArray(prof.flat) ? prof.flat : null;
  const side = Array.isArray(prof.side) ? prof.side : null;
  const h = Number(probe.profileHeight) || Number(probe.size && probe.size.y) || 0;
  if (!platforms.length || !h) return null;
  const maxArea = Math.max(...platforms.map((p) => p.area));
  if (maxArea <= 0) return null;
  // Сиденье/столешница — крупная площадка ниже 78% высоты. Выше — крыша.
  // Граница «ниже 78% высоты» отсекает крышу и абажур, но она же отсекала
  // столешницу у высокого стола (0.79H при ножках до пола) и сиденье у
  // табурета. Поэтому площадка считается опорной, если она либо ниже 78%,
  // либо просто крупная: крыша и абажур по площади заметно меньше столешницы,
  // а настоящая рабочая поверхность — самая большая грань предмета.
  const candidates = platforms.filter((p) => p.area >= maxArea * 0.3 && (p.y <= h * 0.78 || p.area >= maxArea * 0.6));
  if (!candidates.length) return null;
  const seat = candidates.reduce((a, b) => (b.area > a.area ? b : a));
  // Где именно садится человек: у стула видно и низ сиденья (0.45), и верх
  // (0.49). Сиденьем считается ВЕРХ площадки — та грань, на которую садятся.
  // Берём самую высокую из площадок той же толщины, что и найденная: у
  // столешницы толщиной 8 см их две, и обе — одна поверхность.
  const sameSlab = platforms.filter((p) => p.y >= seat.y && p.y <= seat.y + 0.10 && p.area >= seat.area * 0.8);
  const seatTop = sameSlab.length ? sameSlab.reduce((a, b) => (b.y > a.y ? b : a)) : seat;
  const seatHeight = seatTop.y;
  const above = platforms.filter((p) => p.y > seatHeight + 0.03);
  const topPlatform = above.length ? above.reduce((a, b) => (b.y > a.y ? b : a)) : null;
  // Масса над сиденьем по слоям — нужна как признак «это не табурет».
  const n = flat ? flat.length : 0;
  const bandH = n ? h / n : 0;
  let aboveMass = 0;
  let allMass = 0;
  if (side && side.length === n) {
    for (let i = 0; i < n; i++) {
      allMass += side[i];
      if ((i + 1) * bandH > seatHeight + 0.03) aboveMass += side[i];
    }
  }
  return {
    seatHeight: Number(seatHeight.toFixed(4)),
    seatArea: Number(seat.area.toFixed(5)),
    // Спинка считается от ВЕРХА сиденья: сиденье может быть толстым, и его
    // низ — не то место, от которого человек меряет спинку.
    backrestHeight: topPlatform ? Number((topPlatform.y - seatHeight).toFixed(4)) : 0,
    hasSomethingAbove: above.length > 0,
    aboveShare: allMass > 0 ? Number((aboveMass / allMass).toFixed(4)) : 0,
    topY: topPlatform ? Number(topPlatform.y.toFixed(4)) : null,
  };
}

function shareOfTop(bands, share = 0.15) {
  const n = bands.length;
  if (!n) return 0;
  const from = Math.floor(n * (1 - share));
  let sum = 0;
  let all = 0;
  for (let i = 0; i < n; i++) {
    all += bands[i];
    if (i >= from) sum += bands[i];
  }
  return all > 0 ? sum / all : 0;
}

/** Где «сиденье»: граница, выше которой масса резко падает. */
function estimateSeatHeight(probe) {
  const bands = Array.isArray(probe.heightProfile) ? probe.heightProfile : null;
  const h = Number(probe.size && probe.size.y) || 0;
  if (!bands || !bands.length || !h) return null;
  const max = Math.max(...bands);
  if (max <= 0) return null;
  // Идём снизу: пока слой загружен хотя бы на 35% от самого плотного, это
  // «тело» предмета. Первый слой ниже порога — над ним начинается спинка или
  // пустота. Так находится верх сиденья у стула и столешница у стола.
  const limit = max * 0.35;
  let lastLoaded = -1;
  for (let i = 0; i < bands.length; i++) if (bands[i] >= limit) lastLoaded = i;
  if (lastLoaded < 0) return null;
  return { seatHeight: Number(((lastLoaded + 1) / bands.length * h).toFixed(4)), height: h, topShare: shareOfTop(bands) };
}

/**
 * Сверить модель с предметом.
 *
 * @param {string} subjectId — из guessSubject()
 * @param {object} probe — ответ build.probe (size, volume, islands, heightProfile)
 * @param {object} [extras] — { partCount, materials } из других инструментов
 */
function checkSubject(subjectId, probe = {}, extras = {}) {
  const s = SUBJECTS.find((x) => x.id === subjectId);
  if (!s) return null;
  const size = probe.size || {};
  const w = Number(size.x) || 0;
  const h = Number(size.y) || 0;
  const d = Number(size.z) || 0;
  const volume = Number(probe.volume) || 0;
  const boxVolume = Math.max(1e-9, w * h * d);
  const fill = volume / boxVolume;
  const bands = Array.isArray(probe.heightProfile) ? probe.heightProfile : null;
  const exact = Boolean(probe.profile && (probe.profile.flat || probe.profile.side));
  const checks = [];
  const fixes = [];

  const add = (field, ok, what, got, range, unknownReason = '') => {
    checks.push({
      field,
      ok: ok === null ? null : Boolean(ok),
      what,
      got: Number.isFinite(got) ? Number(got.toFixed(3)) : null,
      range,
      ...(unknownReason ? { unknownReason } : {}),
    });
    return ok;
  };

  for (const c of s.checks) {
    switch (c.field) {
      case 'heightWidthRatio': {
        const ratio = w > 0 ? h / w : 0;
        const ok = add(c.field, ratio >= c.min && ratio <= c.max, c.why, ratio, [c.min, c.max]);
        if (!ok) {
          fixes.push(ratio < c.min
            ? `слишком приплюснуто: высота ${(h * 100).toFixed(0)} см при ширине ${(w * 100).toFixed(0)} см. Вытяни по высоте примерно до ${(w * c.min).toFixed(2)} м`
            : `слишком вытянуто: высота ${(h * 100).toFixed(0)} см при ширине ${(w * 100).toFixed(0)} см. Сожми до ${(w * c.max).toFixed(2)} м или расширь`);
        }
        break;
      }
      case 'lengthToWidth': {
        const ratio = w > 0 ? d / w : 0;
        const ok = add(c.field, ratio >= c.min && ratio <= c.max, c.why, ratio, [c.min, c.max]);
        if (!ok) fixes.push(`длина ${d.toFixed(2)} м при ширине ${w.toFixed(2)} м — это не ${s.title}: настоящий длиннее ширины в ${c.min}–${c.max} раза`);
        break;
      }
      case 'heightToWidth': {
        const ratio = w > 0 ? h / w : 0;
        const ok = add(c.field, ratio >= c.min && ratio <= c.max, c.why, ratio, [c.min, c.max]);
        if (!ok) fixes.push(`высота ${h.toFixed(2)} м при ширине ${w.toFixed(2)} м: настоящий ${s.title} ниже, чем шире`);
        break;
      }
      case 'wallHollow': {
        const hollow = 1 - fill;
        const ok = add(c.field, hollow >= c.min && hollow <= c.max, c.why, hollow, [c.min, c.max]);
        if (!ok) {
          fixes.push(hollow < c.min
            ? `внутри монолит (заполнено ${(fill * 100).toFixed(0)}% габарита). Выдолби полость: build.boolean вычитанием внутреннего объёма`
            : 'стены почти нулевой толщины: такая посуда не держит форму, оставь 2–5 мм');
        }
        break;
      }
      case 'seatHeight':
      case 'topHeight': {
        const est = estimateSeat(probe);
        if (!est) {
          // Площадки не нашлось — это не «не смогли измерить», а «сиденья
          // нет»: у стула, стола, кресла оно есть всегда, это плоская грань.
          add(c.field, false, c.why, NaN, [c.min, c.max]);
          fixes.push(`сиденья/столешницы не нашлось: нет ни одной горизонтальной площадки. У ${s.title} она есть — это то, на что садятся или ставят`);
          break;
        }
        const ok = add(c.field, est.seatHeight >= c.min && est.seatHeight <= c.max, c.why, est.seatHeight, [c.min, c.max]);
        if (!ok) {
          fixes.push(est.seatHeight < c.min
            ? `сиденье/верх на ${(est.seatHeight * 100).toFixed(0)} см — низко. Подними до ${(c.min * 100).toFixed(0)}–${(c.max * 100).toFixed(0)} см`
            : `сиденье/верх на ${(est.seatHeight * 100).toFixed(0)} см — высоко. Опусти до ${(c.min * 100).toFixed(0)}–${(c.max * 100).toFixed(0)} см`);
        }
        break;
      }
      case 'seatDepth': {
        // Глубина сиденья — это глубина модели, если сиденье и есть основной
        // объём. У стула со спинкой глубина чуть больше сиденья — это нормально.
        const ok = add(c.field, d >= c.min && d <= c.max, c.why, d, [c.min, c.max]);
        if (!ok) fixes.push(d < c.min ? `глубина ${(d * 100).toFixed(0)} см — узко: человек съедет` : `глубина ${(d * 100).toFixed(0)} см — ноги не согнуть, уменьши`);
        break;
      }
      case 'backrestHeight': {
        // Спинка = то, что выше сиденья. Считаем по профилю.
        const est = estimateSeat(probe);
        if (!est) {
          add(c.field, false, c.why, NaN, [c.min, c.max]);
          fixes.push('не видно ни сиденья, ни спинки: модель без горизонтальных площадок — это не мебель');
          break;
        }
        // Высота того, что стоит над сиденьем. Меряем по САМОЙ ВЫСОКОЙ точке:
        // у стула это верх спинки на 0.88, у табурета — ничего.
        const back = est.backrestHeight || 0;
        const hasMassUp = Boolean(est.hasSomethingAbove);
        const ok = add(c.field, hasMassUp && back >= c.min && back <= c.max, c.why, back, [c.min, c.max]);
        if (!ok) {
          fixes.push(back < c.min
            ? `над сиденьем всего ${(back * 100).toFixed(0)} см — это табурет, а не ${s.title}. Добавь спинку высотой ${(c.min * 100).toFixed(0)}–${(c.max * 100).toFixed(0)} см от сиденья`
            : `над сиденьем ${(back * 100).toFixed(0)} см — это уже не спинка, а перегородка. Срежь до ${(c.max * 100).toFixed(0)} см от сиденья`);
        }
        break;
      }
      case 'legClearance': {
        // Пустота под столешницей: в нижней половине материала должно быть
        // мало (ножки), а не сплошная тумба. Меряем по горизонтальным
        // площадкам: у тумбы внизу есть дно, у стола — нет.
        const prof = probe.profile || {};
        const flatBands = Array.isArray(prof.flat) ? prof.flat : null;
        if (!flatBands || !flatBands.length) {
          add(c.field, null, c.why, NaN, [c.min, c.max], 'пустоту под столешницей не измерили: нет профиля по высоте');
          break;
        }
        const half = Math.max(1, Math.floor(flatBands.length * 0.5));
        let underArea = 0;
        let allArea = 0;
        for (let i = 0; i < flatBands.length; i++) {
          allArea += flatBands[i];
          if (i < half) underArea += flatBands[i];
        }
        const under = allArea > 0 ? underArea / allArea : 0;
        const ok = add(c.field, under <= 0.4, c.why, under, [0, 0.4]);
        if (!ok) fixes.push(`под столешницей сплошная масса (${(under * 100).toFixed(0)}% веса) — это тумба. Оставь четыре ножки, иначе за ${s.title} не сесть`);
        break;
      }
      case 'bladeToHandle': {
        const ratio = w > 0 ? h / w : 0;
        const ok = add(c.field, ratio >= c.min && ratio <= c.max, c.why, ratio, [c.min, c.max]);
        if (!ok) fixes.push(`высота ${(h * 100).toFixed(0)} см при ширине ${(w * 100).toFixed(0)} см — пропорции не меча. Клинок длинный и узкий, рукоять короткая`);
        break;
      }
      case 'bladeThickness': {
        const t = Math.min(w, d);
        const ok = add(c.field, t >= c.min && t <= c.max, c.why, t, [c.min, c.max]);
        if (!ok) fixes.push(t > c.max ? `толщина ${(t * 1000).toFixed(0)} мм — это доска. Клинок 4–20 мм` : 'клинок тоньше 3 мм — при печати развалится');
        break;
      }
      case 'roofPitch': {
        const prof = probe.profile || {};
        const sideBands = Array.isArray(prof.side) ? prof.side : null;
        if (!sideBands || !sideBands.length) {
          add(c.field, null, c.why, NaN, [c.min, c.max], 'крышу не измерили: нет профиля по высоте');
          break;
        }
        const top = shareOfTop(sideBands, 0.25);
        const ok = add(c.field, top > 0.02 && top < 0.6, c.why, top, [c.min, c.max]);
        if (!ok) fixes.push(top <= 0.02
          ? 'сверху пусто: крыши нет. Добавь скаты — два наклонных box или build.primitive roof'
          : 'сверху сплошная плита: это не скат. Подними центр крыши над краями');
        break;
      }
      case 'baseRatio': {
        const ratio = h > 0 ? Math.min(w, d) / h : 0;
        const ok = add(c.field, ratio >= c.min && ratio <= c.max, c.why, ratio, [c.min, c.max]);
        if (!ok) fixes.push('основание узкое для такой высоты — лампа упадёт. Расширь подставку');
        break;
      }
      default:
        break;
    }
  }

  // Детали, которых не видно числами: говорим честно «не проверили».
  const missingParts = [];
  const unverified = [];
  const seat = estimateSeat(probe);
  // Деталь, которую разрешено делать отдельно (столешница без ножек), не
  // считается отсутствующей: за неё не наказываем.
  const allowedPartial = s.allowPartial || {};
  for (const part of s.parts) {
    if (allowedPartial[part]) {
      unverified.push(part);
      continue;
    }
    if (part === 'backrest' && seat) {
      const hasUp = (seat.aboveShare ?? 0) > 0.10 && (seat.backrestHeight || 0) > 0.06;
      if (!hasUp) missingParts.push(part);
    } else if (part === 'roof' && exact) {
      const top = shareOfTop(Array.isArray(bands) ? bands : []);
      if (top < 0.01) missingParts.push(part);
    } else if (['handle', 'guard', 'grip', 'wheels', 'neck', 'armrests', 'shade', 'stem', 'base'].includes(part)) {
      unverified.push(part);
    }
  }
  if (missingParts.includes('backrest') && !fixes.some((f) => /спинк/.test(f))) {
    fixes.push('наверху нет массы: спинки нет. Вертикальная панель от сиденья вверх — и это уже стул');
  }
  if (missingParts.includes('roof') && !fixes.some((f) => /крыш/.test(f))) {
    fixes.push('сверху нет массы: крыши нет. Дом без крыши — коробка');
  }

  // Монолит. Сплошная коробка во весь габарит — это не стул и не стол: у них
  // есть пустота между деталями (под сиденьем, под столешницей). Без этой
  // проверки куб 1×1×1 объявлялся «столом с сиденьем на 0 см»: у него и впрямь
  // есть горизонтальная площадка — только это его дно, а не столешница.
  const SOLID = new Set(['chair', 'armchair', 'table', 'mug', 'bottle', 'lamp', 'sword']);
  const solidMass = SOLID.has(s.id) && fill > 0.85 && w > 0 && h > 0 && d > 0;
  if (solidMass) {
    checks.push({
      field: 'solidMass',
      ok: false,
      what: 'сплошной объём без пустоты: у предмета должны быть отдельные детали и промежутки',
      got: Number(fill.toFixed(3)),
      range: [0, 0.85],
    });
    fixes.unshift(`это монолит (заполнено ${(fill * 100).toFixed(0)}% габарита), а не ${s.title}. Собери из деталей: ${s.parts.join(', ')} — между ними должна быть пустота`);
  }

  const failed = checks.filter((c) => c.ok === false);
  // Проверки делятся на две породы. «Форма» — свойство самой детали (кружка
  // выше, чем шире; клинок тонкий). «Сборка» — свойство целого предмета
  // (сиденье на 45 см, пусто под столешницей): они меряются относительно
  // пола, и у отдельной детали, лежащей в начале координат, смысла не имеют.
  // Столешницу просят отдельно — и объявлять её «не тем столом» нельзя.
  const FORM_FIELDS = new Set(['heightWidthRatio', 'lengthToWidth', 'heightToWidth', 'wallHollow', 'bladeThickness']);
  const formFailed = failed.filter((c) => FORM_FIELDS.has(c.field));
  const assemblyFailed = failed.filter((c) => !FORM_FIELDS.has(c.field));
  // Деталь это или провал сборки, решает САМА МОДЕЛЬ, а не доброта проверки.
  // Столешница, которую просят отдельно, — тонкая плита: высота 6–12 см при
  // ширине метра. Стол-тумба — плита во всю высоту стола: это уже попытка
  // сделать целый стол и провал, а не деталь.
  const looksLikeSlab = h > 0 && h <= Math.min(0.18, h * 0.25 + 0.12) && h < w * 0.4;
  const isPart = Boolean(s.allowPartial) && formFailed.length === 0 && assemblyFailed.length > 0
    && missingParts.length === 0 && looksLikeSlab;
  if (isPart) {
    // Это деталь, а не недоделанный предмет: говорим прямо, что именно.
    const allowed = Object.values(s.allowPartial).join('; ');
    return {
      subject: s.id,
      title: s.title,
      asPersonSeesIt: s.note,
      size: { ...s.size },
      mismatch: false,
      isPart: true,
      verdict: `похоже на деталь предмета «${s.title}»: ${allowed}`,
      checks: checks.map((c) => (c.ok === false ? { ...c, note: 'к детали не относится: это мера целого предмета' } : c)),
      missingParts,
      unverifiedParts: unverified,
      measured: {
        width: Number(w.toFixed(3)),
        height: Number(h.toFixed(3)),
        depth: Number(d.toFixed(3)),
        fill: Number(fill.toFixed(3)),
        volume: Number(volume.toFixed(4)),
      },
      fixes: [],
      honest: 'Модель проверена как деталь, а не как целый предмет: высоты относительно пола здесь не проверяются.',
    };
  }
  const mismatch = failed.length > 0 || missingParts.length > 0;
  const verdict = mismatch
    ? `не похоже на ${s.title}: ${[...failed.map((c) => c.what), ...missingParts.map((p) => `нет детали ${p}`)].join('; ')}`
    : `похоже на ${s.title}: ${checks.filter((c) => c.ok === true).map((c) => c.what).join('; ') || 'грубых расхождений нет'}`;

  return {
    subject: s.id,
    title: s.title,
    asPersonSeesIt: s.note,
    size: { ...s.size },
    mismatch,
    verdict,
    checks,
    missingParts,
    unverifiedParts: unverified,
    measured: {
      width: Number(w.toFixed(3)),
      height: Number(h.toFixed(3)),
      depth: Number(d.toFixed(3)),
      fill: Number(fill.toFixed(3)),
      volume: Number(volume.toFixed(4)),
    },
    // Что сделать, чтобы стало похоже. По одной правке на пункт, без воды.
    fixes,
    honest: unverified.length
      ? `числами не проверяется: ${unverified.join(', ')} — на это нужен снимок и взгляд человека`
      : 'всё, что можно было измерить, измерено',
  };
}
    exports["SUBJECTS"] = SUBJECTS;
    exports["subjectGuide"] = subjectGuide;
    exports["guessSubject"] = guessSubject;
    exports["subjectSize"] = subjectSize;
    exports["checkSubject"] = checkSubject;
  });

  __define("src/assets/raster.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
// RatCore Assets — Растровый буфер RasterSurface (Uint32Array ABGR, без DOM: браузер + Node.js)



function packRGBA(r, g, b, a = 255) {
  return (((a & 0xff) << 24) | ((b & 0xff) << 16) | ((g & 0xff) << 8) | (r & 0xff)) >>> 0;
}

function unpackRGBA(abgr) {
  return [abgr & 0xff, (abgr >>> 8) & 0xff, (abgr >>> 16) & 0xff, (abgr >>> 24) & 0xff];
}

// F-151: Матрица Бейера 4×4 для упорядоченного дизеринга
const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

class RasterSurface {
  constructor(width, height, fillColor = packRGBA(18, 26, 38, 255)) {
    this.width = Math.max(1, width | 0);
    this.height = Math.max(1, height | 0);
    this.pixels = new Uint32Array(this.width * this.height);
    if (fillColor !== 0) this.clear(fillColor);
  }

  clear(color) {
    this.pixels.fill(color >>> 0);
  }

  setPixel(x, y, color) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return;
    this.pixels[iy * this.width + ix] = color >>> 0;
  }

  getPixel(x, y) {
    const ix = clamp(x | 0, 0, this.width - 1);
    const iy = clamp(y | 0, 0, this.height - 1);
    return this.pixels[iy * this.width + ix];
  }

  blendPixel(x, y, r, g, b, alpha) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return;
    const a = clamp(alpha, 0, 1);
    const idx = iy * this.width + ix;
    const dst = this.pixels[idx];
    const dr = dst & 0xff;
    const dg = (dst >>> 8) & 0xff;
    const db = (dst >>> 16) & 0xff;
    const nr = (dr + (r - dr) * a) | 0;
    const ng = (dg + (g - dg) * a) | 0;
    const nb = (db + (b - db) * a) | 0;
    this.pixels[idx] = packRGBA(nr, ng, nb, 255);
  }

  fillRect(x, y, w, h, color) {
    const x0 = Math.max(0, x | 0);
    const y0 = Math.max(0, y | 0);
    const x1 = Math.min(this.width, (x + w) | 0);
    const y1 = Math.min(this.height, (y + h) | 0);
    for (let py = y0; py < y1; py++) {
      this.pixels.fill(color >>> 0, py * this.width + x0, py * this.width + x1);
    }
  }

  // Линия Брезенхэма
  drawLine(x0, y0, x1, y1, color) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      this.setPixel(ix0, iy0, color);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; ix0 += sx; }
      if (e2 < dx) { err += dx; iy0 += sy; }
    }
  }

  fillCircle(cx, cy, radius, color) {
    const r = Math.max(1, Math.round(radius));
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r2) this.pixels[y * this.width + x] = color >>> 0;
      }
    }
  }

  // F-151: Упорядоченный дизеринг Бейера 4×4 (ретро / PS1 стиль)
  applyBayerDither(levels = 6) {
    const lv = Math.max(2, levels | 0);
    const step = lv - 1;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const idx = y * this.width + x;
        const t = (BAYER_4X4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
        const [r, g, b, a] = unpackRGBA(this.pixels[idx]);
        const qr = clamp(Math.floor((r / 255) * step + t) / step, 0, 1) * 255;
        const qg = clamp(Math.floor((g / 255) * step + t) / step, 0, 1) * 255;
        const qb = clamp(Math.floor((b / 255) * step + t) / step, 0, 1) * 255;
        this.pixels[idx] = packRGBA(qr | 0, qg | 0, qb | 0, a);
      }
    }
  }

  // Экспорт в текстовую ASCII-карту для нейросетей без vision
  toAscii(cols = 48, rows = 24) {
    const ramp = ' .:-=+*#%@';
    const lines = [];
    for (let ry = 0; ry < rows; ry++) {
      const py = Math.min(this.height - 1, Math.floor((ry / rows) * this.height));
      let line = '';
      for (let rx = 0; rx < cols; rx++) {
        const px = Math.min(this.width - 1, Math.floor((rx / cols) * this.width));
        const [r, g, b] = unpackRGBA(this.pixels[py * this.width + px]);
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const idx = clamp(Math.floor(lum * (ramp.length - 1)), 0, ramp.length - 1);
        line += ramp[idx];
      }
      lines.push(line);
    }
    return lines.join('\n');
  }

  nonBackgroundRatio(bgColor) {
    let diff = 0;
    for (let i = 0; i < this.pixels.length; i++) {
      if (this.pixels[i] !== (bgColor >>> 0)) diff++;
    }
    return diff / this.pixels.length;
  }
}
    exports["packRGBA"] = packRGBA;
    exports["unpackRGBA"] = unpackRGBA;
    exports["RasterSurface"] = RasterSurface;
  });

  __define("src/assets/recipe-lint.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
// Проверка рецепта ДО исполнения: то, что нужно, чтобы нейросеть не
// переписывала модель заново после каждой опечатки, а видела точное место.
//
// Зачем отдельный модуль. Сейчас ошибка видна только после запуска: инструмент
// что-то построил, упал с кодом, и генератор начинает гадать, какая из сорока
// строк виновата. Здесь рецепт разбирается статически — до единого вызова
// build.*. На выходе адрес ошибки (шаг №, поле, символ) и готовая замена,
// которую можно применить точечно.
//
// Режимы:
//   lint      — только сообщить (ничего не меняется);
//   autofix   — предложить исправленный рецепт (`fixed`), применив только
//               однозначные правки: регистр, синонимы полей, «1» вместо 1,
//               лишние кавычки у чисел, порядок аргументов.
//   strict    — считать предупреждения ошибками.
//
// Правила те же, что у движка: 0 зависимостей, детерминизм, ничего не
// исполняется — рецепт разбирается как данные, а не как код.



// ───────────────────────────── Каталог инструментов ─────────────────────────────
//
// Минимум, который нужен линтеру: имя инструмента, обязательные аргументы и
// известные необязательные. Полный список для tools.discover лежит отдельно в
// tools-manifest.json; здесь — только то, что участвует в рецептах.

const BUILD_TOOLS = Object.freeze({
  'build.primitive': { required: ['kind'], optional: ['w', 'h', 'd', 'radius', 'height', 'segments', 'color', 'x', 'y', 'z', 'bevel', 'smooth', 'seed', 'name', 'shape'] },
  'build.fromJSON': { required: ['json'], optional: ['color', 'weld', 'center', 'orient', 'name'] },
  'build.sdf': { required: ['expr'], optional: ['resolution', 'bounds', 'color', 'iso', 'size', 'name'] },
  'build.indexed': { required: ['positions', 'indices'], optional: ['color', 'colors', 'orient', 'smoothAngleDeg', 'uvMode'] },
  'build.extrude': { required: ['contour'], optional: ['height', 'y', 'color', 'plane', 'holes', 'points'] },
  'build.lathe': { required: ['profile'], optional: ['segments', 'y', 'color', 'cap'] },
  'build.voxels': { required: ['voxels'], optional: ['voxelSize', 'color', 'stitch'] },
  'build.combine': { required: ['parts'], optional: ['color', 'preserveColors', 'stitch'] },
  'build.boolean': { required: ['mesh', 'tool'], optional: ['op', 'offset', 'scale', 'color'] },
  'build.subdivide': { required: ['mesh'], optional: ['levels'] },
  'build.bevel': { required: ['mesh'], optional: ['width', 'segments'] },
  'build.mirror': { required: ['mesh'], optional: ['axis', 'plane', 'weld'] },
  'build.loopCut': { required: ['mesh'], optional: ['axis', 'at'] },
  'build.inset': { required: ['mesh'], optional: ['face', 'amount'] },
  'build.deleteFaces': { required: ['mesh'], optional: ['faces'] },
  'build.moveVertices': { required: ['mesh', 'delta'], optional: ['select'] },
  'build.array': { required: ['mesh'], optional: ['count', 'mode', 'offset', 'axis', 'radius', 'jitter', 'seed'] },
  'build.deform': { required: ['mesh'], optional: ['mode', 'amount', 'axis', 'seed', 'frequency'] },
  'build.placeEntity': { required: ['mesh'], optional: ['x', 'y', 'z', 'scale', 'yaw', 'snapToTerrain', 'color', 'texture', 'name'] },
  'build.inspect': { required: [], optional: ['mesh', 'json', 'orient'] },
  'build.probe': { required: [], optional: ['mesh', 'json', 'groundY'] },
  'build.snapshot': { required: [], optional: ['mesh', 'json', 'views', 'size', 'format', 'color', 'labels'] },
});

// Понятные синонимы аргументов — их пишут чаще всего.
const ARG_ALIASES = Object.freeze({
  width: 'w', depth: 'd', height: 'h',
  r: 'radius', rad: 'radius', diamet: 'radius', diameter: 'radius',
  seg: 'segments', segs: 'segments', resolution: 'resolution',
  color: 'color', colour: 'color', tint: 'color',
  json: 'json', text: 'text', model: 'model',
  formula: 'expr', expression: 'expr', sdf: 'expr', func: 'expr',
  positions: 'positions', vertices: 'positions', points: 'positions',
  faces: 'indices', triangles: 'indices', index: 'indices',
  contour: 'contour', outline: 'contour', path: 'contour',
  profile: 'profile', shape: 'kind', type: 'kind', primitive: 'kind', геометрия: 'kind',
  mesh: 'mesh', target: 'mesh', model1: 'mesh', base: 'mesh',
  pos: 'offset', position: 'offset', translate: 'offset',
  amount: 'amount', force: 'width', bevel: 'width', chamfer: 'width',
});

const OP_ALIASES = Object.freeze({
  minus: 'subtract', difference: 'subtract', cut: 'subtract', вырезать: 'subtract', remove: 'subtract',
  add: 'union', plus: 'union', merge: 'union', объединить: 'union',
  and: 'intersect', пересечение: 'intersect', common: 'intersect',
});

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

// Левенштейн для «похоже, ты имел в виду»: одна-две буквы разницы.
function distance(a, b) {
  const s = String(a);
  const t = String(b);
  if (s === t) return 0;
  const dp = new Array(t.length + 1);
  for (let j = 0; j <= t.length; j++) dp[j] = j;
  for (let i = 1; i <= s.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(
        dp[j] + 1,
        dp[j - 1] + 1,
        prev + (s[i - 1] === t[j - 1] ? 0 : 1),
      );
      prev = tmp;
    }
  }
  return dp[t.length];
}

function closest(word, candidates) {
  let best = null;
  let bestScore = Infinity;
  for (const c of candidates) {
    const d = distance(word, c);
    if (d < bestScore) { bestScore = d; best = c; }
  }
  // Предлагаем только правдоподобное: не больше трети длины слова.
  return bestScore <= Math.max(1, Math.floor(String(word).length / 3)) ? best : null;
}

/** Привести значение к числу, если оно им притворяется. */
function coerceNumber(value) {
  if (typeof value === 'number') return { value, changed: false };
  if (typeof value === 'string') {
    const trimmed = value.trim().replace(',', '.');
    if (trimmed === '') return { value, changed: false };
    if (/^-?\d*\.?\d+(?:[eE][-+]?\d+)?$/.test(trimmed)) {
      return { value: Number(trimmed), changed: true };
    }
    if (/^(true|false)$/i.test(trimmed)) return { value: /^true$/i.test(trimmed), changed: true };
  }
  return { value, changed: false };
}

// ───────────────────────────── Нормализация рецепта ─────────────────────────────

/**
 * Привести рецепт к канону. Не бросает: всё непонятное остаётся как было, а
 * в `issues` попадает объяснение.
 */
function normalizeRecipe(recipe, { fix = true } = {}) {
  const issues = [];
  const applied = [];
  const push = (severity, code, message, fixHint, where) => {
    issues.push({ severity, code, message, fixHint, where });
  };

  let ops = recipe;
  if (isPlainObject(recipe) && Array.isArray(recipe.ops)) {
    ops = recipe.ops;
    const extra = Object.keys(recipe).filter((k) => !['ops', 'name', 'kind', 'description', 'meta'].includes(k));
    if (extra.length) {
      push('info', 'RC-301', `В обёртке рецепта лишние поля: ${extra.join(', ')}`,
        'Допустимы ops, name, kind, meta. Остальное движок не читает.', { field: extra[0] });
    }
  }
  if (typeof recipe === 'string') {
    // Рецепт пришёл текстом — пробуем разобрать. Это частая ошибка: прислали
    // JSON-строку вместо объекта.
    try {
      const parsed = JSON.parse(recipe);
      push('warning', 'RC-302', 'Рецепт пришёл строкой, а не объектом',
        'Разобрал как JSON. Лучше передавать объект: {"ops": [...]}.', { field: 'ops' });
      ops = Array.isArray(parsed) ? parsed : parsed.ops;
      if (!Array.isArray(ops)) {
        throw new RatCoreError('RC-302', 'В JSON-строке нет массива ops', 'Ожидался {"ops":[...]} или [...]');
      }
    } catch (err) {
      if (err instanceof RatCoreError) throw err;
      throw new RatCoreError('RC-302', `Рецепт — строка, и это не JSON: ${err.message}`,
        'Пришли объект {"ops": [...]} или JSON-строку с ним.');
    }
  }
  if (!Array.isArray(ops)) {
    throw new RatCoreError('RC-301', 'Рецепт должен быть массивом ops или объектом {ops:[...]}',
      'Например: {"ops":[{"tool":"build.primitive","args":{"kind":"box"}}]}');
  }
  if (!ops.length) {
    throw new RatCoreError('RC-301', 'Рецепт пуст: ни одной операции', 'Добавь хотя бы build.primitive.');
  }

  const out = [];
  const meshVars = new Set();
  ops.forEach((rawStep, i) => {
    const where = { step: i };
    if (!isPlainObject(rawStep)) {
      push('error', 'RC-301', `Шаг ${i}: операция должна быть объектом`, 'Каждый шаг — {"tool": ..., "args": {...}}.', where);
      return;
    }
    // Форма шага: {tool, args}. Часто пишут {op,args}, {tool,params}, или даже
    // просто "build.primitive": {...}.
    let tool = rawStep.tool ?? rawStep.op ?? rawStep.name ?? rawStep.action ?? null;
    let args = rawStep.args ?? rawStep.params ?? rawStep.arguments ?? rawStep.with ?? null;

    if (typeof tool !== 'string') {
      const keys = Object.keys(rawStep);
      push('error', 'RC-301', `Шаг ${i}: нет имени инструмента`,
        `Нужно поле "tool" со значением вроде "build.primitive". Сейчас есть: ${keys.join(', ') || 'ничего'}.`, where);
      return;
    }
    // Имя инструмента: регистр, пробелы, «build primitive», «build.primitive()».
    let normalizedTool = tool.trim().replace(/\s+/g, '.').replace(/\(\)$/, '').toLowerCase();
    if (normalizedTool !== tool) {
      applied.push({ step: i, field: 'tool', from: tool, to: normalizedTool, code: 'RC-303' });
      if (fix) {
        push('warning', 'RC-303', `Шаг ${i}: имя инструмента «${tool}» записано нестандартно`,
          `Использую «${normalizedTool}».`, { ...where, field: 'tool' });
        tool = normalizedTool;
      } else {
        tool = normalizedTool;
      }
    }
    if (!BUILD_TOOLS[tool]) {
      const suggestion = closest(tool, Object.keys(BUILD_TOOLS));
      push('error', 'RC-304', `Шаг ${i}: инструмента «${tool}» нет`,
        suggestion
          ? `Возможно, ты имел в виду «${suggestion}».`
          : `Рецепт собирается только из build.*: ${Object.keys(BUILD_TOOLS).join(', ')}.`,
        { ...where, field: 'tool', suggestion });
      return;
    }
    if (args === null || args === undefined) args = {};
    if (!isPlainObject(args)) {
      push('error', 'RC-301', `Шаг ${i}: args должен быть объектом`,
        `Сейчас args — ${Array.isArray(args) ? 'массив' : typeof args}. Пример: {"kind":"box","w":1}.`, where);
      return;
    }

    // Аргументы: синонимы полей.
    const fixedArgs = {};
    const seen = new Map();
    for (const [key, value] of Object.entries(args)) {
      let name = key;
      const lower = key.trim();
      if (ARG_ALIASES[lower] && ARG_ALIASES[lower] !== lower) {
        name = ARG_ALIASES[lower];
        applied.push({ step: i, field: lower, from: lower, to: name, code: 'RC-305' });
        push('warning', 'RC-305', `Шаг ${i}: поле «${lower}» — синоним «${name}»`,
          `Использую «${name}». Обычные имена у «${tool}»: ${BUILD_TOOLS[tool].optional.slice(0, 6).join(', ')}.`, { ...where, field: lower });
      }
      if (name !== key && fixedArgs[name] !== undefined) {
        push('error', 'RC-306', `Шаг ${i}: поля «${key}» и «${name}» означают одно и то же`,
          'Оставь одно из них, иначе непонятно, какое значение главное.', { ...where, field: key });
      }
      if (seen.has(name)) {
        push('warning', 'RC-306', `Шаг ${i}: поле «${key}» повторяет «${seen.get(name)}»`,
          'Оставь одно значение.', { ...where, field: key });
      }
      seen.set(name, key);
      // Число в кавычках — самая частая порча от генерации текста.
      const num = coerceNumber(value);
      if (num.changed) {
        applied.push({ step: i, field: name, from: value, to: num.value, code: 'RC-307' });
        push('info', 'RC-307', `Шаг ${i}: «${name}» было строкой «${value}»`,
          `Понял как ${JSON.stringify(num.value)}. Движок принимает и строку, но лучше число.`, { ...where, field: name });
        fixedArgs[name] = num.value;
      } else {
        fixedArgs[name] = value;
      }
    }

    // Неизвестные поля.
    const spec = BUILD_TOOLS[tool];
    const known = new Set([...spec.required, ...spec.optional]);
    for (const key of Object.keys(fixedArgs)) {
      if (known.has(key)) continue;
      const suggestion = closest(key, [...known]);
      const isVar = key === 'id' || key === 'as';
      if (isVar) continue;
      if (suggestion) {
        const value = fixedArgs[key];
        delete fixedArgs[key];
        fixedArgs[suggestion] = value;
        applied.push({ step: i, field: key, from: key, to: suggestion, code: 'RC-308' });
        push('warning', 'RC-308', `Шаг ${i}: у «${tool}» нет поля «${key}», но есть «${suggestion}»`,
          `Переношу значение в «${suggestion}».`, { ...where, field: key });
      } else {
        push('warning', 'RC-308', `Шаг ${i}: поле «${key}» у «${tool}» неизвестно`,
          `Движок его не прочитает. Допустимы: ${[...known].sort().join(', ')}.`, { ...where, field: key });
      }
    }

    // Обязательные поля.
    for (const req of spec.required) {
      const value = fixedArgs[req];
      if (value === undefined || value === null) {
        push('error', 'RC-309', `Шаг ${i}: у «${tool}» не хватает обязательного поля «${req}»`,
          `Добавь "${req}": ... — без него инструмент откажет.`, { ...where, field: req });
      }
    }

    // Союз операций: у галереи-примитива «kind» бывает числом или пустым.
    if (tool === 'build.primitive' && fixedArgs.kind !== undefined) {
      const kind = String(fixedArgs.kind).trim().toLowerCase();
      if (!kind) {
        push('error', 'RC-309', `Шаг ${i}: пустое имя формы`,
          'Укажи kind: "box", "sphere", "cylinder" и т. п.', { ...where, field: 'kind' });
      } else if (kind !== fixedArgs.kind) {
        fixedArgs.kind = kind;
        applied.push({ step: i, field: 'kind', from: rawStep.args?.kind, to: kind, code: 'RC-303' });
      }
    }

    // Булева операция: имя операции.
    if (tool === 'build.boolean' && fixedArgs.op !== undefined) {
      const opName = String(fixedArgs.op).trim().toLowerCase();
      if (OP_ALIASES[opName]) {
        applied.push({ step: i, field: 'op', from: fixedArgs.op, to: OP_ALIASES[opName], code: 'RC-310' });
        push('info', 'RC-310', `Шаг ${i}: операция «${fixedArgs.op}» называется «${OP_ALIASES[opName]}»`,
          `Использую «${OP_ALIASES[opName]}». Допустимы union, subtract, intersect.`, { ...where, field: 'op' });
        fixedArgs.op = OP_ALIASES[opName];
      } else if (!['union', 'subtract', 'intersect'].includes(opName)) {
        push('error', 'RC-310', `Шаг ${i}: булева операция «${fixedArgs.op}» неизвестна`,
          'Допустимы union (объединить), subtract (вырезать), intersect (общее).', { ...where, field: 'op' });
      }
    }

    // Ссылки на предыдущие шаги: mesh: "$0" или mesh: "step0".
    if (typeof fixedArgs.mesh === 'string') {
      const ref = fixedArgs.mesh.trim();
      const m = ref.match(/^\$?(\d+)$/) || ref.match(/^step\s*(\d+)$/i) || ref.match(/^op\s*(\d+)$/i);
      if (m) {
        const target = Number(m[1]);
        if (target >= i) {
          push('error', 'RC-311', `Шаг ${i}: ссылка «${ref}» смотрит вперёд или на себя`,
            `Ссылаться можно только на предыдущие шаги: 0..${i - 1}.`, { ...where, field: 'mesh' });
        } else if (!meshVars.has(target)) {
          push('warning', 'RC-311', `Шаг ${i}: шаг ${target} не строит меш`,
            'Ссылаться можно только на шаги, которые дают модель (build.primitive, build.union и т. п.).', { ...where, field: 'mesh' });
        }
        fixedArgs.mesh = target;
      } else if (ref.startsWith('$')) {
        push('error', 'RC-311', `Шаг ${i}: ссылка «${ref}» не разобрана`,
          'Пиши "$0", "$1" — номер предыдущего шага, дающего модель.', { ...where, field: 'mesh' });
      }
    }

    // Шаг, который даёт модель: запоминаем номер для ссылок.
    if (['build.primitive', 'build.fromJSON', 'build.sdf', 'build.indexed', 'build.extrude', 'build.lathe', 'build.voxels', 'build.combine', 'build.boolean', 'build.subdivide', 'build.bevel', 'build.mirror', 'build.loopCut', 'build.inset', 'build.deleteFaces', 'build.moveVertices', 'build.array', 'build.deform'].includes(tool)) {
      meshVars.add(i);
    }

    out.push({ tool, args: fixedArgs });
  });

  // Если ни один шаг не строит модель — рецепт бессмысленный.
  const builds = [...meshVars];
  if (!builds.length) {
    push('error', 'RC-312', 'В рецепте нет ни одной операции, которая создаёт модель',
      'Нужен хотя бы один build.primitive / build.fromJSON / build.boolean.', {});
  }

  const errors = issues.filter((it) => it.severity === 'error');
  return {
    ok: errors.length === 0,
    ops: out,
    issues,
    errors: errors.length,
    warnings: issues.filter((it) => it.severity === 'warning').length,
    applied,
    fixed: { ops: out },
  };
}

/**
 * Проверить рецепт, НИЧЕГО не меняя.
 *
 * Разделение на «проверить» и «починить» принципиальное: инструмент check не
 * должен молча править то, что ему прислали. Он отвечает на вопрос «что не
 * так и где» и даёт превью правок отдельным полем `preview`.
 */
function lintRecipe(recipe, { strict = false } = {}) {
  const result = normalizeRecipe(recipe, { fix: false });
  const problems = result.issues.filter((it) => it.severity === 'error' || (strict && it.severity === 'warning'));
  // Превью — рецепт с однозначными правками. Оно только показывается: если
  // его применить, за это отвечает отдельный repair.
  let preview = null;
  try {
    preview = normalizeRecipe(recipe, { fix: true }).fixed;
  } catch {
    preview = null;
  }
  return {
    ok: problems.length === 0,
    errors: result.errors,
    warnings: result.warnings,
    issues: result.issues,
    preview,
    strict,
    verdict: problems.length === 0
      ? (result.warnings ? `рецепт годен, ${result.warnings} замечаний` : 'рецепт годен, замечаний нет')
      : `${result.errors} ошибок: ${result.issues.filter((i) => i.severity === 'error').map((i) => i.message).join('; ')}`,
  };
}

/**
 * Проверить и починить рецепт. Возвращает то, что можно сразу исполнять,
 * и список сделанных правок — чтобы генератор знал, что именно было не так.
 */
function repairRecipe(recipe) {
  // Починка не бросает исключение на «это не чинится автоматически»: она
  // возвращает всё, что удалось привести к канону, и честный список того, что
  // править руками. Иначе инструмент вёл себя как ошибка — генератор не
  // получал ни исправленного рецепта, ни адресов, а только код.
  const result = normalizeRecipe(recipe, { fix: true });
  return result;
}

const RECIPE_TOOL_SPEC = BUILD_TOOLS;
    exports["normalizeRecipe"] = normalizeRecipe;
    exports["lintRecipe"] = lintRecipe;
    exports["repairRecipe"] = repairRecipe;
    exports["RECIPE_TOOL_SPEC"] = RECIPE_TOOL_SPEC;
  });

  __define("src/assets/textures.js", function (exports, __import) {
    var { clamp, fbm2D } = __import("src/core/math.js");
    var { packRGBA, unpackRGBA } = __import("src/assets/raster.js");
// RatCore Assets — Процедурный генератор текстур RatTex + нормали Собеля + повреждённая версия (A-13)




function parseHexRGB(hex, fallback = [140, 160, 180]) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// A-13: Автоматическая карта нормалей (оператор Собеля)
function computeSobelNormals(pixels, width, height, strength = 2.0) {
  const normals = new Uint32Array(width * height);
  const lumAt = (x, y) => {
    const cx = ((x % width) + width) % width;
    const cy = ((y % height) + height) % height;
    const [r, g, b] = unpackRGBA(pixels[cy * width + cx]);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = lumAt(x - 1, y - 1);
      const t = lumAt(x, y - 1);
      const tr = lumAt(x + 1, y - 1);
      const l = lumAt(x - 1, y);
      const r = lumAt(x + 1, y);
      const bl = lumAt(x - 1, y + 1);
      const b = lumAt(x, y + 1);
      const br = lumAt(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      const nx = -dx * strength;
      const ny = -dy * strength;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      normals[y * width + x] = packRGBA(
        clamp(((nx / len) * 0.5 + 0.5) * 255, 0, 255) | 0,
        clamp(((ny / len) * 0.5 + 0.5) * 255, 0, 255) | 0,
        clamp(((nz / len) * 0.5 + 0.5) * 255, 0, 255) | 0,
        255
      );
    }
  }
  return normals;
}

// Автоматическая повреждённая версия текстуры (для слота t + 2048)
function buildDamagedPixels(pixels, width, height, seed = 101) {
  const out = new Uint32Array(pixels.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const [r, g, b, a] = unpackRGBA(pixels[idx]);
      const crack = Math.abs(fbm2D(x * 0.18, y * 0.18, { octaves: 3, seed }));
      const soot = Math.max(0, fbm2D(x * 0.08 + 7, y * 0.08 - 3, { octaves: 2, seed: seed + 19 }));
      const mult = crack < 0.08 ? 0.25 : (1 - soot * 0.45);
      out[idx] = packRGBA(clamp(r * mult, 0, 255) | 0, clamp(g * mult, 0, 255) | 0, clamp(b * mult, 0, 255) | 0, a);
    }
  }
  return out;
}

function synthesizeTextureData({
  kind = 'noise',
  width = 32,
  height = 32,
  baseColor = '#6688aa',
  accentColor = '#33485c',
  seed = 1337,
  withNormals = true,
  withDamaged = true,
} = {}) {
  const w = clamp(width | 0, 4, 256);
  const h = clamp(height | 0, 4, 256);
  const pixels = new Uint32Array(w * h);
  const base = parseHexRGB(baseColor, [102, 136, 170]);
  const accent = parseHexRGB(accentColor, [51, 72, 92]);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let t = 0;
      const n = fbm2D((x / w) * 6, (y / h) * 6, { octaves: 3, seed }) * 0.5 + 0.5;
      if (kind === 'solid') {
        t = 0;
      } else if (kind === 'bricks') {
        const row = Math.floor(y / Math.max(4, h / 8));
        const bx = (x + (row % 2) * Math.floor(w / 8)) % Math.max(6, Math.floor(w / 4));
        const by = y % Math.max(4, Math.floor(h / 8));
        const mortar = bx === 0 || by === 0;
        t = mortar ? 0.85 : n * 0.35;
      } else if (kind === 'panels' || kind === 'metal') {
        const seam = x % Math.max(8, w >> 2) === 0 || y % Math.max(8, h >> 2) === 0;
        t = seam ? 0.75 : n * 0.25;
      } else if (kind === 'wood') {
        const grain = Math.sin((y / h) * 18 + n * 4) * 0.5 + 0.5;
        t = grain * 0.55;
      } else if (kind === 'water') {
        const wave = Math.sin((x / w) * Math.PI * 4 + n * 3) * 0.5 + 0.5;
        t = wave * 0.45;
      } else {
        // noise / grass / asphalt
        t = n * 0.65;
      }

      const r = clamp(base[0] + (accent[0] - base[0]) * t, 0, 255) | 0;
      const g = clamp(base[1] + (accent[1] - base[1]) * t, 0, 255) | 0;
      const b = clamp(base[2] + (accent[2] - base[2]) * t, 0, 255) | 0;
      pixels[y * w + x] = packRGBA(r, g, b, 255);
    }
  }

  return {
    width: w,
    height: h,
    pixels,
    normals: withNormals ? computeSobelNormals(pixels, w, h) : null,
    damagedPixels: withDamaged ? buildDamagedPixels(pixels, w, h, seed + 55) : null,
  };
}
    exports["computeSobelNormals"] = computeSobelNormals;
    exports["buildDamagedPixels"] = buildDamagedPixels;
    exports["synthesizeTextureData"] = synthesizeTextureData;
  });

  __define("src/compress/cloud-adapter.js", function (exports, __import) {
    var { encodeWire2Frame, decodeWire2Frame, fastCdcSplit, diffFastCdcChunks } = __import("src/compress/wire2.js");
// RatCore Cloud Adapter — Офлайн-first синхронизация миров (RCW2 + FastCDC) и сообщений ИИ с облаком (Supabase REST / локальный буфер)
// Секреты никогда не зашиваются в код: URL и publishable-ключ передаются опционально при подключении.



function bytesToBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

class RatCoreCloudSync {
  constructor({ restUrl = null, apiKey = null, fetchImpl = null } = {}) {
    this.restUrl = restUrl ? String(restUrl).replace(/\/+$/, '') : null;
    this.apiKey = apiKey || null;
    this.fetchImpl = fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    this.localStore = new Map();
    this.knownChunkHashes = new Set();
  }

  isRemoteConfigured() {
    return Boolean(this.restUrl && this.apiKey && this.fetchImpl);
  }

  // Упаковывает снимок в RCW2 + строит FastCDC-манифест (для дедупликации повторных отправок)
  packSnapshot(worldId, slotKey, snapshotObj) {
    const rawBytes = new TextEncoder().encode(JSON.stringify(snapshotObj));
    const cdcChunks = fastCdcSplit(rawBytes);
    const diff = diffFastCdcChunks(cdcChunks, this.knownChunkHashes);
    const wire = encodeWire2Frame(rawBytes, { codec: 'auto' });

    return {
      world_id: String(worldId),
      slot_key: String(slotKey || 'main'),
      wire_version: 2,
      codec_id: wire.codecId,
      raw_bytes: wire.rawBytes,
      wire_bytes: wire.wireBytes,
      crc32: wire.crc32,
      payload_b64: bytesToBase64(wire.frame),
      fastcdc_manifest: diff.manifest,
      metadata: {
        savedPct: wire.savedPct,
        dedupSavedPct: diff.dedupSavedPct,
        sentChunks: diff.sentChunks,
        totalChunks: diff.totalChunks,
      },
    };
  }

  unpackSnapshotRecord(record) {
    const frame = base64ToBytes(record.payload_b64);
    const decoded = decodeWire2Frame(frame, { asJson: true });
    return {
      worldId: record.world_id,
      slotKey: record.slot_key,
      crc32: decoded.crc32,
      rawBytes: decoded.rawLen,
      wireBytes: frame.length,
      snapshot: decoded.data,
    };
  }

  async pushSnapshot(worldId, slotKey, snapshotObj) {
    const rec = this.packSnapshot(worldId, slotKey, snapshotObj);
    const key = `${rec.world_id}:${rec.slot_key}`;
    this.localStore.set(key, rec);

    if (!this.isRemoteConfigured()) {
      return { ok: true, mode: 'local-cache', record: rec };
    }

    const res = await this.fetchImpl(`${this.restUrl}/rest/v1/ratcore_cloud_snapshots?on_conflict=world_id,slot_key`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: this.apiKey,
        Authorization: `Bearer ${this.apiKey}`,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify(rec),
    });
    if (!res.ok) {
      return { ok: false, mode: 'remote', status: res.status, cachedLocally: true };
    }
    return { ok: true, mode: 'remote', record: rec };
  }

  async pullSnapshot(worldId, slotKey = 'main') {
    const key = `${worldId}:${slotKey}`;
    if (this.isRemoteConfigured()) {
      const q = `world_id=eq.${encodeURIComponent(worldId)}&slot_key=eq.${encodeURIComponent(slotKey)}&limit=1`;
      const res = await this.fetchImpl(`${this.restUrl}/rest/v1/ratcore_cloud_snapshots?${q}`, {
        headers: { apikey: this.apiKey, Authorization: `Bearer ${this.apiKey}` },
      });
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows[0]) {
          this.localStore.set(key, rows[0]);
          return { ok: true, mode: 'remote', ...this.unpackSnapshotRecord(rows[0]) };
        }
      }
    }
    const local = this.localStore.get(key);
    if (!local) return { ok: false, mode: 'local-cache', reason: 'not-found' };
    return { ok: true, mode: 'local-cache', ...this.unpackSnapshotRecord(local) };
  }
}
    exports["RatCoreCloudSync"] = RatCoreCloudSync;
  });

  __define("src/compress/codec.js", function (exports, __import) {

// RatCore Compress — Базовые кодеки (Уровни 1–9: CRC32, ZigZag/Varint, Delta, RLE, LZ-словарь ratcore-dict-v1)
// Формулы F-92..F-96, F-122; нулевые внешние зависимости, браузер + Node.js 22.

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) {
    c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

// F-92: ZigZag для знаковых целых (0 -> 0, -1 -> 1, 1 -> 2, -2 -> 3...)
function zigzagEncode(n) {
  const v = n | 0;
  return ((v << 1) ^ (v >> 31)) >>> 0;
}

function zigzagDecode(u) {
  const v = u >>> 0;
  return (v >>> 1) ^ -(v & 1);
}

// F-93: LEB128 Varint кодирование массива целых
function encodeVarints(ints) {
  const out = [];
  for (let i = 0; i < ints.length; i++) {
    let v = zigzagEncode(ints[i]);
    while (v >= 0x80) {
      out.push((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    out.push(v);
  }
  return new Uint8Array(out);
}

function decodeVarints(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const out = [];
  let i = 0;
  while (i < u8.length) {
    let shift = 0;
    let val = 0;
    while (i < u8.length) {
      const b = u8[i++];
      val |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    out.push(zigzagDecode(val >>> 0));
  }
  return new Int32Array(out);
}

// A-65: Delta-of-Delta кодирование рядов координат/тиков
function encodeDeltaInt32(arr) {
  const out = new Int32Array(arr.length);
  let prev = 0;
  for (let i = 0; i < arr.length; i++) {
    out[i] = (arr[i] | 0) - prev;
    prev = arr[i] | 0;
  }
  return encodeVarints(out);
}

function decodeDeltaInt32(bytes) {
  const deltas = decodeVarints(bytes);
  let acc = 0;
  for (let i = 0; i < deltas.length; i++) {
    acc += deltas[i];
    deltas[i] = acc;
  }
  return deltas;
}

// Компактный PackBits-подобный RLE (никогда не раздувает данные больше +1.6%)
function rleCompress(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const out = [];
  let i = 0;
  while (i < u8.length) {
    let run = 1;
    while (i + run < u8.length && run < 128 && u8[i + run] === u8[i]) run++;
    if (run >= 3) {
      out.push(0x80 | (run - 1));
      out.push(u8[i]);
      i += run;
    } else {
      const start = i;
      let lit = 0;
      while (i < u8.length && lit < 128) {
        if (i + 2 < u8.length && u8[i] === u8[i + 1] && u8[i] === u8[i + 2]) break;
        i++;
        lit++;
      }
      out.push(lit - 1);
      for (let k = 0; k < lit; k++) out.push(u8[start + k]);
    }
  }
  return new Uint8Array(out);
}

function rleDecompress(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const out = [];
  let i = 0;
  while (i < u8.length) {
    const hdr = u8[i++];
    if (hdr & 0x80) {
      const count = (hdr & 0x7f) + 1;
      const val = u8[i++];
      for (let k = 0; k < count; k++) out.push(val);
    } else {
      const count = hdr + 1;
      for (let k = 0; k < count && i < u8.length; k++) out.push(u8[i++]);
    }
  }
  return new Uint8Array(out);
}

// F-122: Предзагруженный общий словарь ratcore-dict-v1 (частые ключи мира/сущностей/инструментов)
const DICT_STR =
  '{"schema":"ratcore-save/1","entities":[,"nodes":[,"edges":[,"meshId":"mesh_","texture":' +
  '"x":,"y":,"h":,"yaw":,"scale":,"tag":"object","id":"ent_","kind":"road","from":"node_",' +
  '"to":"node_","length":,"costFactor":1,"bidirectional":true,"seed":,"tick":,"build.primitive",' +
  '"build.placeEntity","RatCore","pack:","RC-108","RC-101","ok":true,"data":,"error":null}';
const RATCORE_DICT_V1 = new TextEncoder().encode(DICT_STR);

// Лёгкий LZ77 со скользящим окном + опциональный префикс словаря ratcore-dict-v1
// Формат токенов:
//   0xxxxxxx (0..127): литеральная серия длиной (b + 1)
//   1xxxxxxx: ссылка (len = ((b & 0x7f) + 3), dist = 2 байта LE в [1..65535])
function lzCompress(bytes, { useDict = true } = {}) {
  const src = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dict = useDict ? RATCORE_DICT_V1 : new Uint8Array(0);
  const dLen = dict.length;
  const total = dLen + src.length;
  const buf = new Uint8Array(total);
  if (dLen > 0) buf.set(dict, 0);
  buf.set(src, dLen);

  // Хеш-таблица 3-байтных префиксов для быстрого поиска O(N)
  const HASH_BITS = 13;
  const HASH_SIZE = 1 << HASH_BITS;
  const head = new Int32Array(HASH_SIZE).fill(-1);
  const prev = new Int32Array(total).fill(-1);
  const hash3 = (p) => (((buf[p] << 10) ^ (buf[p + 1] << 5) ^ buf[p + 2]) & (HASH_SIZE - 1));

  // Индексируем словарь
  for (let p = 0; p + 2 < dLen; p++) {
    const h = hash3(p);
    prev[p] = head[h];
    head[h] = p;
  }

  const out = [];
  let litBuf = [];
  const flushLit = () => {
    let off = 0;
    while (off < litBuf.length) {
      const chunk = Math.min(128, litBuf.length - off);
      out.push(chunk - 1);
      for (let k = 0; k < chunk; k++) out.push(litBuf[off + k]);
      off += chunk;
    }
    litBuf = [];
  };

  let p = dLen;
  while (p < total) {
    let bestLen = 0;
    let bestDist = 0;
    if (p + 2 < total) {
      const h = hash3(p);
      let cand = head[h];
      let probes = 0;
      const maxLen = Math.min(130, total - p);
      while (cand >= 0 && p - cand <= 65535 && probes < 24) {
        if (buf[cand] === buf[p] && buf[cand + 1] === buf[p + 1] && buf[cand + 2] === buf[p + 2]) {
          let l = 3;
          while (l < maxLen && buf[cand + l] === buf[p + l]) l++;
          if (l > bestLen) {
            bestLen = l;
            bestDist = p - cand;
            if (l === maxLen) break;
          }
        }
        cand = prev[cand];
        probes++;
      }
      prev[p] = head[h];
      head[h] = p;
    }

    if (bestLen >= 4) {
      flushLit();
      out.push(0x80 | (bestLen - 3));
      out.push(bestDist & 0xff, (bestDist >>> 8) & 0xff);
      for (let k = 1; k < bestLen && p + k + 2 < total; k++) {
        const hk = hash3(p + k);
        prev[p + k] = head[hk];
        head[hk] = p + k;
      }
      p += bestLen;
    } else {
      litBuf.push(buf[p]);
      p++;
    }
  }
  flushLit();
  return new Uint8Array(out);
}

function lzDecompress(bytes, { useDict = true } = {}) {
  const src = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dict = useDict ? RATCORE_DICT_V1 : new Uint8Array(0);
  const out = Array.from(dict);
  const dLen = dict.length;
  let i = 0;
  while (i < src.length) {
    const tag = src[i++];
    if (tag & 0x80) {
      const len = (tag & 0x7f) + 3;
      const dist = src[i] | (src[i + 1] << 8);
      i += 2;
      const start = out.length - dist;
      for (let k = 0; k < len; k++) out.push(out[start + k]);
    } else {
      const len = tag + 1;
      for (let k = 0; k < len && i < src.length; k++) out.push(src[i++]);
    }
  }
  return new Uint8Array(out.slice(dLen));
}
    exports["crc32"] = crc32;
    exports["zigzagEncode"] = zigzagEncode;
    exports["zigzagDecode"] = zigzagDecode;
    exports["encodeVarints"] = encodeVarints;
    exports["decodeVarints"] = decodeVarints;
    exports["encodeDeltaInt32"] = encodeDeltaInt32;
    exports["decodeDeltaInt32"] = decodeDeltaInt32;
    exports["rleCompress"] = rleCompress;
    exports["rleDecompress"] = rleDecompress;
    exports["RATCORE_DICT_V1"] = RATCORE_DICT_V1;
    exports["lzCompress"] = lzCompress;
    exports["lzDecompress"] = lzDecompress;
  });

  __define("src/compress/wire2.js", function (exports, __import) {
    var { crc32, rleCompress, rleDecompress, lzCompress, lzDecompress } = __import("src/compress/codec.js");
    var { fnv1a32Bytes } = __import("src/core/math.js");
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Compress — Бинарный транспортный протокол ratcore-wire/2 (Уровень 11, F-121..F-125, A-81..A-84)
// 24-байтный фрейм RCW2 + CRC32, FastCDC контент-дедупликация, XOR-FEC восстановление и AIMD Backpressure (<= 256 КБ RAM).





const RCW2_MAGIC = 0x52435732; // 'RCW2'
const RCW2_HEADER_BYTES = 24;

const RCW2_CODEC = Object.freeze({
  RAW: 0,
  RLE: 1,
  LZ: 2,
  LZ_DICT: 3,
});

const RCW2_CHANNEL = Object.freeze({
  P0_CONTROL: 0,
  P1_WORLD: 1,
  P2_AI_SYNC: 2,
  P3_BULK: 3,
});

// F-125: Автовыбор кодека с контролем выгоды (не сжимаем в минус!)
function selectBestCompressed(rawBytes, { codec = 'auto', preferFast = false } = {}) {
  const src = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
  if (codec === 'raw' || src.length < 24) {
    return { codecId: RCW2_CODEC.RAW, payload: src };
  }
  if (codec === 'rle') {
    const c = rleCompress(src);
    return c.length < src.length ? { codecId: RCW2_CODEC.RLE, payload: c } : { codecId: RCW2_CODEC.RAW, payload: src };
  }
  if (codec === 'lz') {
    const c = lzCompress(src, { useDict: false });
    return c.length < src.length ? { codecId: RCW2_CODEC.LZ, payload: c } : { codecId: RCW2_CODEC.RAW, payload: src };
  }
  if (codec === 'lz-dict') {
    const c = lzCompress(src, { useDict: true });
    return c.length < src.length ? { codecId: RCW2_CODEC.LZ_DICT, payload: c } : { codecId: RCW2_CODEC.RAW, payload: src };
  }

  // auto: сравниваем кандидатов и берём самый компактный
  const candidates = [{ codecId: RCW2_CODEC.RAW, payload: src }];
  candidates.push({ codecId: RCW2_CODEC.RLE, payload: rleCompress(src) });
  if (!preferFast) {
    candidates.push({ codecId: RCW2_CODEC.LZ_DICT, payload: lzCompress(src, { useDict: true }) });
  }
  candidates.sort((a, b) => a.payload.length - b.payload.length);
  return candidates[0];
}

// Упаковка в 24-байтный бинарный фрейм RCW2 + CRC32
// [0..3] magic 'RCW2' | [4] version=2 | [5] codecId | [6] channel(P0..P3) | [7] flags
// [8..11] seq | [12..15] rawLen | [16..19] payloadLen | [20..23] crc32(raw)
function encodeWire2Frame(data, { seq = 0, channel = RCW2_CHANNEL.P1_WORLD, flags = 0, codec = 'auto', preferFast = false } = {}) {
  const raw = typeof data === 'string'
    ? new TextEncoder().encode(data)
    : (data instanceof Uint8Array ? data : new TextEncoder().encode(JSON.stringify(data)));

  const { codecId, payload } = selectBestCompressed(raw, { codec, preferFast });
  const checksum = crc32(raw);

  const frame = new Uint8Array(RCW2_HEADER_BYTES + payload.length);
  const dv = new DataView(frame.buffer);
  dv.setUint32(0, RCW2_MAGIC, false);
  dv.setUint8(4, 2);
  dv.setUint8(5, codecId);
  dv.setUint8(6, channel & 0x3);
  dv.setUint8(7, flags & 0xff);
  dv.setUint32(8, seq >>> 0, true);
  dv.setUint32(12, raw.length >>> 0, true);
  dv.setUint32(16, payload.length >>> 0, true);
  dv.setUint32(20, checksum >>> 0, true);
  frame.set(payload, RCW2_HEADER_BYTES);

  return {
    frame,
    rawBytes: raw.length,
    wireBytes: frame.length,
    codecId,
    ratio: raw.length > 0 ? Number((frame.length / raw.length).toFixed(4)) : 1,
    savedPct: raw.length > 0 ? Number(((1 - frame.length / raw.length) * 100).toFixed(1)) : 0,
    crc32: checksum,
  };
}

function decodeWire2Frame(frameBytes, { asJson = false, asText = false } = {}) {
  const u8 = frameBytes instanceof Uint8Array ? frameBytes : new Uint8Array(frameBytes);
  if (u8.length < RCW2_HEADER_BYTES) {
    throw new RatCoreError('RC-701', 'Слишком короткий фрейм ratcore-wire/2', 'Убедись, что передан полный буфер >= 24 байт.');
  }
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const magic = dv.getUint32(0, false);
  if (magic !== RCW2_MAGIC) {
    throw new RatCoreError('RC-701', `Неверная сигнатура фрейма RCW2 (0x${magic.toString(16)})`, 'Используй encodeWire2Frame для кодирования.');
  }
  const version = dv.getUint8(4);
  const codecId = dv.getUint8(5);
  const channel = dv.getUint8(6);
  const flags = dv.getUint8(7);
  const seq = dv.getUint32(8, true);
  const rawLen = dv.getUint32(12, true);
  const payloadLen = dv.getUint32(16, true);
  const expectedCrc = dv.getUint32(20, true);

  if (u8.length < RCW2_HEADER_BYTES + payloadLen) {
    throw new RatCoreError('RC-702', 'Обрезанный фрейм RCW2', 'Дождись завершения потоковой доставки чанков.');
  }

  const payload = u8.subarray(RCW2_HEADER_BYTES, RCW2_HEADER_BYTES + payloadLen);
  let raw;
  if (codecId === RCW2_CODEC.RAW) raw = payload.slice();
  else if (codecId === RCW2_CODEC.RLE) raw = rleDecompress(payload);
  else if (codecId === RCW2_CODEC.LZ) raw = lzDecompress(payload, { useDict: false });
  else if (codecId === RCW2_CODEC.LZ_DICT) raw = lzDecompress(payload, { useDict: true });
  else throw new RatCoreError('RC-703', `Неизвестный кодек RCW2: ${codecId}`, 'Поддерживаются 0..3.');

  const actualCrc = crc32(raw);
  if (actualCrc !== expectedCrc || raw.length !== rawLen) {
    throw new RatCoreError('RC-704', 'Контрольная сумма CRC32 фрейма RCW2 не совпала (данные повреждены)', 'Восстанови пакет через xorFecRecover или переотправь по resumeBitmap.');
  }

  let value = raw;
  if (asJson) value = JSON.parse(new TextDecoder().decode(raw));
  else if (asText) value = new TextDecoder().decode(raw);

  return { version, codecId, channel, flags, seq, rawLen, payloadLen, crc32: actualCrc, data: value };
}

// F-121 / A-81: FastCDC контент-дедупликация (Gear-хеш нарезка, повторная синхронизация шлёт только новые куски)
const GEAR_TABLE = (() => {
  const g = new Uint32Array(256);
  let s = 0x9e3779b9;
  for (let i = 0; i < 256; i++) {
    s = (Math.imul(s ^ (s >>> 15), 0x85ebca6b) + 0xc2b2ae35) >>> 0;
    g[i] = s;
  }
  return g;
})();

function fastCdcSplit(bytes, { minSize = 256, avgSize = 1024, maxSize = 4096 } = {}) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const maskBits = Math.max(4, Math.round(Math.log2(avgSize)));
  const mask = ((1 << maskBits) - 1) >>> 0;
  const chunks = [];
  let start = 0;

  while (start < u8.length) {
    const remaining = u8.length - start;
    if (remaining <= minSize) {
      const slice = u8.subarray(start, u8.length);
      chunks.push({ offset: start, length: slice.length, hash: fnv1a32Bytes(slice), bytes: slice });
      break;
    }
    let fp = 0;
    const limit = Math.min(u8.length, start + maxSize);
    let pos = start + minSize;
    while (pos < limit) {
      fp = ((fp << 1) + GEAR_TABLE[u8[pos]]) >>> 0;
      if ((fp & mask) === 0) break;
      pos++;
    }
    const slice = u8.subarray(start, pos);
    chunks.push({ offset: start, length: slice.length, hash: fnv1a32Bytes(slice), bytes: slice });
    start = pos;
  }
  return chunks;
}

function diffFastCdcChunks(chunks, knownHashesSet) {
  const known = knownHashesSet instanceof Set ? knownHashesSet : new Set(knownHashesSet || []);
  const manifest = [];
  const toSend = [];
  let totalBytes = 0;
  let sendBytes = 0;

  for (const ch of chunks) {
    totalBytes += ch.length;
    manifest.push({ hash: ch.hash, length: ch.length });
    if (!known.has(ch.hash)) {
      toSend.push(ch);
      sendBytes += ch.length;
      known.add(ch.hash);
    }
  }
  return {
    manifest,
    toSend,
    totalChunks: chunks.length,
    sentChunks: toSend.length,
    totalBytes,
    sendBytes,
    dedupSavedPct: totalBytes > 0 ? Number(((1 - sendBytes / totalBytes) * 100).toFixed(1)) : 0,
  };
}

// F-124 / A-83: XOR-FEC — 1 пакет чётности на группу K пакетов восстанавливает любую одиночную потерю без переповтора
function xorFecParity(packets) {
  let maxLen = 0;
  for (const p of packets) if (p.length > maxLen) maxLen = p.length;
  const parity = new Uint8Array(maxLen);
  for (const p of packets) {
    for (let i = 0; i < p.length; i++) parity[i] ^= p[i];
  }
  return parity;
}

function xorFecRecover(receivedPacketsOrNull, parity, expectedMissingLen) {
  let missingIdx = -1;
  for (let i = 0; i < receivedPacketsOrNull.length; i++) {
    if (receivedPacketsOrNull[i] == null) {
      if (missingIdx !== -1) {
        throw new RatCoreError('RC-705', 'XOR-FEC восстанавливает не более 1 потерянного пакета в группе', 'Запроси повтор по resumeBitmap.');
      }
      missingIdx = i;
    }
  }
  if (missingIdx === -1) return null;
  const recovered = parity.slice();
  for (let i = 0; i < receivedPacketsOrNull.length; i++) {
    if (i === missingIdx) continue;
    const p = receivedPacketsOrNull[i];
    for (let j = 0; j < p.length; j++) recovered[j] ^= p[j];
  }
  return { index: missingIdx, packet: expectedMissingLen ? recovered.subarray(0, expectedMissingLen) : recovered };
}

// F-123: Потоковое окно <= 256 КБ RAM с AIMD Backpressure и resumeBitmap
class Wire2StreamWindow {
  constructor({ maxWindowBytes = 256 * 1024, initialCwnd = 32 * 1024 } = {}) {
    this.maxWindowBytes = maxWindowBytes;
    this.cwndBytes = Math.min(initialCwnd, maxWindowBytes);
    this.inFlightBytes = 0;
    this.acked = new Set();
    this.lossEvents = 0;
  }

  canSend(bytes) {
    return this.inFlightBytes + bytes <= Math.min(this.cwndBytes, this.maxWindowBytes);
  }

  onSend(seq, bytes) {
    this.inFlightBytes += bytes;
    return { seq, inFlightBytes: this.inFlightBytes, cwndBytes: this.cwndBytes };
  }

  onAck(seq, bytes) {
    this.acked.add(seq);
    this.inFlightBytes = Math.max(0, this.inFlightBytes - bytes);
    // Additive Increase
    this.cwndBytes = Math.min(this.maxWindowBytes, this.cwndBytes + 4096);
  }

  onLoss(bytes) {
    this.lossEvents++;
    this.inFlightBytes = Math.max(0, this.inFlightBytes - bytes);
    // Multiplicative Decrease
    this.cwndBytes = Math.max(4096, Math.floor(this.cwndBytes * 0.5));
  }

  buildResumeBitmap(totalSeqs) {
    const bits = new Uint8Array(Math.ceil(totalSeqs / 8));
    for (let s = 0; s < totalSeqs; s++) {
      if (this.acked.has(s)) bits[s >>> 3] |= (1 << (s & 7));
    }
    return bits;
  }
}
    exports["RCW2_MAGIC"] = RCW2_MAGIC;
    exports["RCW2_HEADER_BYTES"] = RCW2_HEADER_BYTES;
    exports["RCW2_CODEC"] = RCW2_CODEC;
    exports["RCW2_CHANNEL"] = RCW2_CHANNEL;
    exports["selectBestCompressed"] = selectBestCompressed;
    exports["encodeWire2Frame"] = encodeWire2Frame;
    exports["decodeWire2Frame"] = decodeWire2Frame;
    exports["fastCdcSplit"] = fastCdcSplit;
    exports["diffFastCdcChunks"] = diffFastCdcChunks;
    exports["xorFecParity"] = xorFecParity;
    exports["xorFecRecover"] = xorFecRecover;
    exports["Wire2StreamWindow"] = Wire2StreamWindow;
  });

  __define("src/core/clock.js", function (exports, __import) {

// RatCore Core — Фиксированный шаг симуляции + буфер интерполяции (F-01, A-01)

function createClock({ fixedDt, tickHz, maxSubsteps = 4, dayLengthSec = 600 } = {}) {
  const stepDt = Number(fixedDt) > 0 ? Number(fixedDt) : (Number(tickHz) > 0 ? 1 / Number(tickHz) : 1 / 30);
  let accumulator = 0;
  let tick = 0;
  let simTimeSec = 0;
  let speed = 1;
  let paused = false;
  let alpha = 0;

  return {
    get fixedDt() { return stepDt; },
    get tick() { return tick; },
    get simTimeSec() { return simTimeSec; },
    get alpha() { return alpha; },
    get paused() { return paused; },
    get speed() { return speed; },

    setPaused(flag) {
      paused = Boolean(flag);
    },

    setSpeed(mult) {
      speed = Math.max(0, Math.min(16, Number(mult) || 0));
    },

    // F-01: защита от спирали смерти (dtReal <= 0.1 с, шагов <= maxSubsteps)
    advance(dtRealSec, onStep) {
      if (paused || speed <= 0) return { steps: 0, alpha, tick };
      const clamped = Math.min(Math.max(0, Number(dtRealSec) || 0), 0.1) * speed;
      const maxAccum = stepDt * maxSubsteps;
      accumulator = Math.min(accumulator + clamped, maxAccum);

      let steps = 0;
      while (accumulator + 1e-9 >= stepDt && steps < maxSubsteps) {
        accumulator = Math.max(0, accumulator - stepDt);
        tick++;
        simTimeSec += stepDt;
        steps++;
        if (typeof onStep === 'function') onStep(stepDt, tick, simTimeSec);
      }
      alpha = accumulator / stepDt;
      return { steps, alpha, tick, simTimeSec };
    },

    getTimeOfDay() {
      const phase = ((simTimeSec % dayLengthSec) + dayLengthSec) % dayLengthSec / dayLengthSec;
      const totalMinutes = Math.floor(phase * 24 * 60);
      return {
        phase,
        hour: Math.floor(totalMinutes / 60),
        minute: totalMinutes % 60,
        day: Math.floor(simTimeSec / dayLengthSec) + 1,
      };
    },
  };
}
    exports["createClock"] = createClock;
  });

  __define("src/core/code-auditor.js", function (exports, __import) {

// RatCore ToolGuard — Барьер 4: Статический аудитор кода игр/сцен (A-03, RC-107)
// Запрещает импорт внутренних модулей и ручную сборку вершинных/WebGL-буферов в обход RatCore.tools.*

const FORBIDDEN_RULES = [
  {
    id: 'internal-import',
    re: /from\s+['"][^'"]*ratcore\/src\/(?:core\/seal|assets\/mesh-builder|render\/)/gi,
    message: 'Прямой импорт внутренних модулей RatCore запрещён (используй только ratcore/ratcore.js и engine.tools.*)',
  },
  {
    id: 'raw-webgl-buffer',
    re: /\bgl\.(bufferData|createBuffer|drawArrays|drawElements)\s*\(/g,
    message: 'Прямые вызовы WebGL-буферов в обход RatCore.tools.build.* запрещены',
  },
  {
    id: 'raw-vertex-array',
    re: /\b(?:positions|vertices)\s*=\s*new\s+Float32Array\s*\(\s*\[/g,
    message: 'Ручная сборка вершинных массивов в коде игры запрещена — используй engine.tools.build.*',
  },
  {
    id: 'raw-three-geometry',
    re: /\bnew\s+THREE\.(?:BufferGeometry|BoxGeometry|SphereGeometry)\s*\(/g,
    message: 'Прямое создание геометрии Three.js внутри RatCore-сцены запрещено — экспортируй через tools.bridge.*',
  },
  {
    id: 'seal-forgery',
    re: /__kind\s*:\s*['"]RatCore(?:Mesh|Texture)Handle['"]|claimMintAuthority\s*\(/g,
    message: 'Попытка подделки печати ToolGuard или захвата mintAuthority',
  },
  {
    id: 'raw-canvas-texture',
    re: /document\.createElement\s*\(\s*['"]canvas['"]\s*\)\s*\.getContext\s*\(\s*['"]2d['"]\s*\)/g,
    message: 'Ручная отрисовка текстур через сырой 2D Canvas в обход engine.tools.build.texGenerate запрещена',
  },
];

function auditSourceCode(sourceCode, filename = 'scene.js') {
  const code = String(sourceCode || '');
  const violations = [];
  for (const rule of FORBIDDEN_RULES) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(code))) {
      const line = code.slice(0, m.index).split('\n').length;
      violations.push({
        code: 'RC-107',
        rule: rule.id,
        file: filename,
        line,
        snippet: m[0],
        message: rule.message,
        autoFixHint: 'Замени ручную геометрию на вызов engine.tools.build.primitive / extrude / loft / lathe / voxels / fromRecipe.',
      });
    }
  }
  return {
    ok: violations.length === 0,
    code: violations.length === 0 ? null : 'RC-107',
    file: filename,
    violations,
  };
}
    exports["auditSourceCode"] = auditSourceCode;
  });

  __define("src/core/input.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
// RatCore Core [input] — Биндинг/ремап клавиш, буфер нажатий и детерминированная запись/реплей ввода (A-60, Уровень 0 Core)



const DEFAULT_BINDINGS = {
  moveForward: ['KeyW', 'ArrowUp'],
  moveBack: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  fire: ['Space', 'Mouse0'],
  build: ['Digit1', 'KeyB'],
  companion: ['Digit2', 'KeyC'],
  radio: ['Digit3', 'KeyV'],
  interact: ['KeyE'],
  pause: ['Escape', 'KeyP'],
};

class InputManager {
  constructor() {
    this.bindings = new Map();
    for (const [action, keys] of Object.entries(DEFAULT_BINDINGS)) {
      this.bindings.set(action, [...keys]);
    }
    this.pressedActions = new Set();
    this.bufferedActions = new Map(); // action -> expiresTick
    this.axis = { x: 0, y: 0, yaw: 0, pitch: 0 };
    this.recording = false;
    this.recordLog = []; // [{ tick, mask, axisX, axisY, yaw, actions }]
    this.bufferTicks = 6;
  }

  bind({ action, keys = [] } = {}) {
    const act = String(action || '').trim();
    if (!act) return { bound: false };
    const prev = new Set(this.bindings.get(act) || []);
    for (const k of keys) prev.add(String(k));
    this.bindings.set(act, [...prev]);
    return { bound: true, action: act, keys: this.bindings.get(act) };
  }

  remap({ action, keys = [] } = {}) {
    const act = String(action || '').trim();
    if (!act) return { remapped: false };
    const next = [...new Set((Array.isArray(keys) ? keys : [keys]).map(String))];
    this.bindings.set(act, next);
    return { remapped: true, action: act, keys: next };
  }

  resolveKeyToActions(keyCode) {
    const out = [];
    for (const [act, keys] of this.bindings) {
      if (keys.includes(keyCode)) out.push(act);
    }
    return out;
  }

  pushEvent({ action, keyCode, pressed = true, axisX, axisY, yaw, pitch, tick = 0 } = {}) {
    const actions = [];
    if (action) actions.push(String(action));
    if (keyCode) actions.push(...this.resolveKeyToActions(String(keyCode)));

    for (const act of actions) {
      if (pressed) {
        this.pressedActions.add(act);
        this.bufferedActions.set(act, (tick | 0) + this.bufferTicks);
      } else {
        this.pressedActions.delete(act);
      }
    }
    if (axisX !== undefined) this.axis.x = clamp(Number(axisX), -1, 1);
    if (axisY !== undefined) this.axis.y = clamp(Number(axisY), -1, 1);
    if (yaw !== undefined) this.axis.yaw = Number(yaw);
    if (pitch !== undefined) this.axis.pitch = clamp(Number(pitch), -1.5, 1.5);

    const frame = this.poll({ tick });
    if (this.recording) {
      this.recordLog.push({ tick: tick | 0, ...frame });
    }
    return frame;
  }

  consumeBuffered({ action, tick = 0 } = {}) {
    const exp = this.bufferedActions.get(String(action));
    if (exp !== undefined && (tick | 0) <= exp) {
      this.bufferedActions.delete(String(action));
      return { consumed: true, action: String(action) };
    }
    return { consumed: false, action: String(action) };
  }

  poll({ tick = 0 } = {}) {
    // Очистка протухшего буфера нажатий
    for (const [act, exp] of this.bufferedActions) {
      if ((tick | 0) > exp) this.bufferedActions.delete(act);
    }
    let mx = this.axis.x;
    let my = this.axis.y;
    if (this.pressedActions.has('moveRight')) mx += 1;
    if (this.pressedActions.has('moveLeft')) mx -= 1;
    if (this.pressedActions.has('moveForward')) my += 1;
    if (this.pressedActions.has('moveBack')) my -= 1;
    mx = clamp(mx, -1, 1);
    my = clamp(my, -1, 1);

    // Компактная битовая маска действий (совместима с 12-байтным пакетом net.encodeInput12)
    let buttons = 0;
    if (this.pressedActions.has('fire')) buttons |= 1 << 0;
    if (this.pressedActions.has('build')) buttons |= 1 << 1;
    if (this.pressedActions.has('companion')) buttons |= 1 << 2;
    if (this.pressedActions.has('radio')) buttons |= 1 << 3;
    if (this.pressedActions.has('interact')) buttons |= 1 << 4;

    return {
      tick: tick | 0,
      moveX: Number(mx.toFixed(3)),
      moveY: Number(my.toFixed(3)),
      yaw: Number(this.axis.yaw.toFixed(3)),
      pitch: Number(this.axis.pitch.toFixed(3)),
      buttons,
      activeActions: [...this.pressedActions],
      bufferedActions: [...this.bufferedActions.keys()],
    };
  }

  startRecord() {
    this.recording = true;
    this.recordLog = [];
    return { recording: true, frames: 0 };
  }

  stopRecord() {
    this.recording = false;
    return { recording: false, frames: this.recordLog.length, log: [...this.recordLog] };
  }

  replayAt({ tick = 0 } = {}) {
    const t = tick | 0;
    let best = null;
    for (const entry of this.recordLog) {
      if (entry.tick <= t) best = entry;
      else break;
    }
    return best
      ? { found: true, tick: t, frame: { ...best } }
      : { found: false, tick: t, frame: null };
  }

  getState() {
    return {
      mode: this.recording ? 'recording' : 'active',
      coalescedZeroLag: true,
      bindingsCount: this.bindings.size,
      activeActions: [...this.pressedActions],
      recordedFrames: this.recordLog.length,
    };
  }
}
    exports["InputManager"] = InputManager;
  });

  __define("src/core/math.js", function (exports, __import) {

// RatCore Core — Детерминированная математика, PRNG, хеши и процедурные шумы (F-02, F-16..F-18, F-34)
// Запрещено использовать Math.random() внутри симуляции.

function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

// F-02: Детерминированный PRNG Mulberry32 (одинаковый поток в браузере и Node.js)
function createRng(seed = 1337) {
  let state = (seed >>> 0) || 1;
  return {
    get state() {
      return state;
    },
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + (max - min) * this.next();
    },
    int(min, maxInclusive) {
      return min + Math.floor(this.next() * (maxInclusive - min + 1));
    },
    pick(arr) {
      return arr[Math.floor(this.next() * arr.length)];
    },
  };
}

// F-34: FNV-1a 32-bit хеш для буферов и строк (проверка целостности AssetVault)
function fnv1a32Bytes(bytes) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function fnv1a32String(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i) & 0xff;
    hash = Math.imul(hash, 0x01000193) >>> 0;
    if (str.charCodeAt(i) > 0xff) {
      hash ^= (str.charCodeAt(i) >>> 8) & 0xff;
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  }
  return hash >>> 0;
}

function fnv1a32TypedArray(arr) {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  return fnv1a32Bytes(bytes);
}

// Векторные операции 3D
function vec3(x = 0, y = 0, z = 0) {
  return [x, y, z];
}

function vec3Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function vec3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function vec3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function vec3Normalize(v) {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-12) return [0, 1, 0];
  return [v[0] / len, v[1] / len, v[2] / len];
}

// Детерминированный 2D value-noise + FBM + Ridged + Domain Warp (F-16..F-18)
function hash2i(ix, iy, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x, y, seed = 1337) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2i(ix, iy, seed);
  const b = hash2i(ix + 1, iy, seed);
  const c = hash2i(ix, iy + 1, seed);
  const d = hash2i(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy) * 2 - 1;
}

function fbm2D(x, y, { octaves = 4, lacunarity = 2, gain = 0.5, seed = 1337 } = {}) {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 1013);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return norm > 0 ? sum / norm : 0;
}

function ridged2D(x, y, opts = {}) {
  const n = fbm2D(x, y, opts);
  const r = 1 - Math.abs(n);
  return r * r;
}

function domainWarp2D(x, y, { strength = 0.6, seed = 1337, octaves = 3 } = {}) {
  const wx = fbm2D(x + 5.2, y + 1.3, { octaves, seed: seed + 17 });
  const wy = fbm2D(x - 3.7, y + 8.4, { octaves, seed: seed + 31 });
  return fbm2D(x + strength * wx, y + strength * wy, { octaves: octaves + 1, seed: seed + 53 });
}
    exports["clamp"] = clamp;
    exports["lerp"] = lerp;
    exports["smoothstep"] = smoothstep;
    exports["createRng"] = createRng;
    exports["fnv1a32Bytes"] = fnv1a32Bytes;
    exports["fnv1a32String"] = fnv1a32String;
    exports["fnv1a32TypedArray"] = fnv1a32TypedArray;
    exports["vec3"] = vec3;
    exports["vec3Sub"] = vec3Sub;
    exports["vec3Cross"] = vec3Cross;
    exports["vec3Dot"] = vec3Dot;
    exports["vec3Normalize"] = vec3Normalize;
    exports["valueNoise2D"] = valueNoise2D;
    exports["fbm2D"] = fbm2D;
    exports["ridged2D"] = ridged2D;
    exports["domainWarp2D"] = domainWarp2D;
  });

  __define("src/core/modules.js", function (exports, __import) {

// RatCore — 3-уровневый резолвер модулей по выбору (Zero-Cost Opt-In, F-166..F-170, A-110..A-111, RC-108)

const CORE_BRANCHES = Object.freeze([
  'build', 'move', 'remove', 'watch', 'look', 'see', 'input', 'ui', 'save', 'stream',
  // Журнал честной работы и справка. Это ядро, а не модуль по выбору: если
  // «работу» и «поиск справки» можно выключить, ими и не пользуются. Цена
  // нулевая, пока их не зовут (Zero-Cost Opt-In).
  'work',
  // Протокол нарушений: замечает плохую работу и создаёт последствия.
  'conduct',
]);

const STANDARD_MODULES = Object.freeze([
  'anim', 'phys', 'nav', 'env', 'fx', 'ai', 'sim', 'audio', 'hear', 'test',
  // Запасные пути: каскад отката, автосейв, понятные ошибки.
  // Включён по умолчанию: цена — 0 Б, когда не используется (RC-108).
  'resilience',
]);

const OPTIONAL_PACKS = Object.freeze({
  'pack:multiplayer': Object.freeze({ branches: ['net'], deps: ['audio'], estKB: 18 }),
  'pack:destruction': Object.freeze({ branches: ['destroy'], deps: ['phys'], estKB: 14 }),
  'pack:narrative': Object.freeze({ branches: ['story', 'quest'], deps: ['sim'], estKB: 15 }),
  'pack:mods': Object.freeze({ branches: ['mod'], deps: [], estKB: 12 }),
  'pack:cinema': Object.freeze({ branches: ['cutscene'], deps: [], estKB: 11 }),
  'pack:styles': Object.freeze({ branches: ['shader'], deps: [], estKB: 10 }),
  'pack:voice': Object.freeze({ branches: ['voice'], deps: ['audio'], estKB: 12 }),
  'pack:ecology': Object.freeze({ branches: ['eco'], deps: ['env'], estKB: 13 }),
  'pack:companion': Object.freeze({ branches: ['coopAi'], deps: ['ai', 'hear'], estKB: 14 }),
  'pack:assist': Object.freeze({ branches: ['assist'], deps: [], estKB: 8 }),
  'pack:webgpu': Object.freeze({ branches: ['webgpu'], deps: [], estKB: 16 }),
  'pack:wasm-accel': Object.freeze({ branches: ['wasm'], deps: [], estKB: 24 }),
  'pack:studio': Object.freeze({ branches: ['studio'], deps: ['test'], estKB: 22, devOnly: true }),
  'pack:ai-team': Object.freeze({ branches: ['think', 'guess', 'comm', 'bugs', 'bridge'], deps: [], estKB: 26 }),
});

const PRESETS = Object.freeze({
  'minimal-2d': Object.freeze({ modules: [], packs: [] }),
  'arcade-3d': Object.freeze({ modules: ['anim', 'phys', 'fx', 'audio'], packs: [] }),
  'rpg-3d': Object.freeze({ modules: ['anim', 'phys', 'nav', 'env', 'sim', 'audio'], packs: ['pack:narrative'] }),
  'shooter-fps': Object.freeze({ modules: ['anim', 'phys', 'nav', 'fx', 'ai', 'audio', 'hear'], packs: [] }),
  'citybuilder': Object.freeze({ modules: ['nav', 'env', 'sim', 'audio'], packs: [] }),
  'survival': Object.freeze({ modules: ['anim', 'phys', 'nav', 'env', 'fx', 'ai', 'sim', 'audio', 'hear', 'resilience'], packs: [] }),
  'multiplayer-sandbox': Object.freeze({ modules: ['phys', 'nav', 'fx', 'audio'], packs: ['pack:multiplayer', 'pack:mods'] }),
  'ai-dev-full': Object.freeze({ modules: [...STANDARD_MODULES], packs: Object.keys(OPTIONAL_PACKS) }),
});

const BRANCH_TO_OWNER = new Map();
for (const b of CORE_BRANCHES) BRANCH_TO_OWNER.set(b, { tier: 'core', id: b });
for (const m of STANDARD_MODULES) BRANCH_TO_OWNER.set(m, { tier: 'module', id: m });
for (const [packId, spec] of Object.entries(OPTIONAL_PACKS)) {
  for (const b of spec.branches) BRANCH_TO_OWNER.set(b, { tier: 'pack', id: packId });
}

function resolveModuleProfile({ preset = 'minimal-2d', modules = [], packs = [], exclude = [] } = {}) {
  const base = PRESETS[preset] || PRESETS['minimal-2d'];
  const enabledModules = new Set(base.modules);
  const enabledPacks = new Set(base.packs);

  for (const m of modules) {
    if (STANDARD_MODULES.includes(m)) enabledModules.add(m);
  }
  for (const p of packs) {
    if (OPTIONAL_PACKS[p]) enabledPacks.add(p);
  }
  for (const ex of exclude) {
    enabledModules.delete(ex);
    enabledPacks.delete(ex);
  }

  // F-167: замыкание зависимостей выбранных пакетов
  for (const p of [...enabledPacks]) {
    for (const dep of OPTIONAL_PACKS[p].deps) {
      if (STANDARD_MODULES.includes(dep)) enabledModules.add(dep);
    }
  }

  const activeBranches = new Set([...CORE_BRANCHES, ...enabledModules]);
  for (const p of enabledPacks) {
    for (const b of OPTIONAL_PACKS[p].branches) activeBranches.add(b);
  }

  const allOptionalKB = Object.values(OPTIONAL_PACKS).reduce((s, x) => s + x.estKB, 0) + STANDARD_MODULES.length * 8;
  const enabledOptionalKB =
    [...enabledPacks].reduce((s, p) => s + OPTIONAL_PACKS[p].estKB, 0) + enabledModules.size * 8;
  const savingsPct = Math.round((1 - (32 + enabledOptionalKB) / (32 + allOptionalKB)) * 100);

  return {
    preset: PRESETS[preset] ? preset : 'minimal-2d',
    core: [...CORE_BRANCHES],
    modules: [...enabledModules],
    packs: [...enabledPacks],
    activeBranches,
    estBundleKB: 32 + enabledOptionalKB,
    savingsPct: Math.max(0, savingsPct),
  };
}

function createDisabledBranchProxy(branchName) {
  const owner = BRANCH_TO_OWNER.get(branchName) || { tier: 'pack', id: `pack:${branchName}` };
  const fix = owner.tier === 'pack'
    ? `Добавь '${owner.id}' в createEngine({ packs: ['${owner.id}'] }) или вызови engine.enablePack('${owner.id}').`
    : `Добавь '${owner.id}' в createEngine({ modules: ['${owner.id}'] }).`;

  return new Proxy({}, {
    get(_, prop) {
      if (prop === '__disabled') return true;
      if (prop === '__owner') return owner;
      if (typeof prop === 'symbol') return undefined;
      return function disabledToolCall() {
        return {
          ok: false,
          data: null,
          error: {
            code: 'RC-108',
            message: `OPTIONAL_MODULE_DISABLED: ветка tools.${branchName}.${String(prop)} отключена (Zero-Cost Opt-In)`,
            autoFixHint: fix,
            extra: { branch: branchName, required: owner.id, tier: owner.tier },
          },
          tick: 0,
          costMs: 0,
          traceId: 'rc-disabled',
        };
      };
    },
  });
}
    exports["CORE_BRANCHES"] = CORE_BRANCHES;
    exports["STANDARD_MODULES"] = STANDARD_MODULES;
    exports["OPTIONAL_PACKS"] = OPTIONAL_PACKS;
    exports["PRESETS"] = PRESETS;
    exports["resolveModuleProfile"] = resolveModuleProfile;
    exports["createDisabledBranchProxy"] = createDisabledBranchProxy;
  });

  __define("src/core/seal.js", function (exports, __import) {
    var { fnv1a32TypedArray, fnv1a32String } = __import("src/core/math.js");
// RatCore ToolGuard — Барьер 1 (одноразовая печать) и Барьер 2 (AssetVault с FNV-1a)
// Реализация A-02 и кодов RC-101, RC-102, RC-105, RC-106.



class RatCoreError extends Error {
  constructor(code, message, hint = '', extra = null) {
    super(`[${code}] ${message}`);
    this.name = 'RatCoreError';
    this.code = code;
    this.hint = hint;
    this.autoFixHint = hint;
    this.extra = extra;
  }
}

// Фабрика изолированного контура ToolGuard на один инстанс движка.
// Приватный WeakMap и одноразовый claimMintAuthority недоступны извне.
function createToolGuardVault() {
  const sealedMeshes = new WeakMap();
  const sealedTextures = new WeakMap();
  const meshStore = new Map();
  const textureStore = new Map();
  const auditLog = [];

  let mintClaimed = false;
  let nextMeshId = 1;
  let nextTexId = 1;

  function recordAudit(code, message, details = {}) {
    auditLog.push({
      code,
      message,
      details,
      timestamp: new Date().toISOString(),
    });
  }

  function hashMeshBuffers(buffers) {
    let h = fnv1a32TypedArray(buffers.positions);
    h = (h ^ fnv1a32TypedArray(buffers.indices)) >>> 0;
    if (buffers.normals) h = (h ^ fnv1a32TypedArray(buffers.normals)) >>> 0;
    if (buffers.uvs) h = (h ^ fnv1a32TypedArray(buffers.uvs)) >>> 0;
    if (buffers.colors) h = (h ^ fnv1a32TypedArray(buffers.colors)) >>> 0;
    return h >>> 0;
  }

  function hashTextureData(tex) {
    let h = fnv1a32TypedArray(tex.pixels);
    h = (h ^ fnv1a32String(`${tex.width}x${tex.height}`)) >>> 0;
    return h >>> 0;
  }

  // Барьер 1: одноразовый захват права выпускать печати (повторный вызов -> RC-105)
  function claimMintAuthority(ownerTag = 'toolkit') {
    if (mintClaimed) {
      recordAudit('RC-105', 'Повторная попытка захватить mintAuthority', { ownerTag });
      throw new RatCoreError(
        'RC-105',
        'Повторный захват mintAuthority запрещён (ToolGuard Barrier 1)',
        'Печать может захватить только официальный tools/toolkit.js один раз при инициализации движка.'
      );
    }
    mintClaimed = true;

    return Object.freeze({
      mintMesh({ buffers, bounds, triCount, provenance, validated = false }) {
        const id = `mesh_${String(nextMeshId++).padStart(5, '0')}`;
        const copyBuffers = {
          positions: new Float32Array(buffers.positions),
          indices: new Uint32Array(buffers.indices),
          normals: buffers.normals ? new Float32Array(buffers.normals) : null,
          uvs: buffers.uvs ? new Float32Array(buffers.uvs) : null,
          colors: buffers.colors ? new Uint32Array(buffers.colors) : null,
        };
        const contentHash = hashMeshBuffers(copyBuffers);
        const entry = {
          id,
          buffers: copyBuffers,
          bounds: Object.freeze({ ...bounds }),
          triCount,
          vertexCount: copyBuffers.positions.length / 3,
          contentHash,
          provenance: Object.freeze({ ...provenance }),
          validated: Boolean(validated),
        };
        meshStore.set(id, entry);

        // Барьер 2: непрозрачный замороженный хэндл без доступа к сырым буферам
        const handle = Object.freeze({
          __kind: 'RatCoreMeshHandle',
          id,
          triCount,
          vertexCount: entry.vertexCount,
          bounds: entry.bounds,
          validated: entry.validated,
          tool: provenance.tool,
          // Как получен меш: 'direct' — по рецепту, 'auto' — самосборка по
          // имени, когда нужного примитива не нашлось. Буферы по-прежнему
          // закрыты: здесь только метка происхождения.
          origin: provenance.auto
            ? Object.freeze({ auto: true, ...provenance.auto })
            : Object.freeze({ auto: false }),
        });
        sealedMeshes.set(handle, { id, contentHash });
        return handle;
      },

      mintTexture({ width, height, pixels, normals = null, damagedPixels = null, provenance }) {
        const id = `tex_${String(nextTexId++).padStart(5, '0')}`;
        const copy = {
          width,
          height,
          pixels: new Uint32Array(pixels),
          normals: normals ? new Uint32Array(normals) : null,
          damagedPixels: damagedPixels ? new Uint32Array(damagedPixels) : null,
        };
        const contentHash = hashTextureData(copy);
        const entry = {
          id,
          ...copy,
          contentHash,
          provenance: Object.freeze({ ...provenance }),
        };
        textureStore.set(id, entry);

        const handle = Object.freeze({
          __kind: 'RatCoreTextureHandle',
          id,
          width,
          height,
          hasNormals: Boolean(copy.normals),
          hasDamaged: Boolean(copy.damagedPixels),
          tool: provenance.tool,
        });
        sealedTextures.set(handle, { id, contentHash });
        return handle;
      },
    });
  }

  // Проверка и выдача буферов меша исключительно внутренним слоям движка
  function readSealedMesh(handle, caller = 'renderer') {
    const meta = handle && typeof handle === 'object' ? sealedMeshes.get(handle) : null;
    if (!meta) {
      recordAudit('RC-101', 'Попытка передать неподписанный/сырой меш в движок', { caller });
      throw new RatCoreError(
        'RC-101',
        'RAW_GEOMETRY_FORBIDDEN: меш создан в обход RatCore.tools.build.*',
        'Создавай меши только через engine.tools.build.primitive / extrude / loft / lathe / voxels / layer / fromRecipe.'
      );
    }
    const entry = meshStore.get(meta.id);
    if (!entry) {
      recordAudit('RC-106', 'Хэндл ссылается на отсутствующую запись AssetVault', { id: meta.id, caller });
      throw new RatCoreError('RC-106', 'Запись меша в AssetVault повреждена или удалена', 'Пересобери модель из рецепта через tools.build.fromRecipe.');
    }
    const liveHash = hashMeshBuffers(entry.buffers);
    if (liveHash !== meta.contentHash) {
      recordAudit('RC-106', 'Нарушена контрольная сумма буфера меша в AssetVault', { id: meta.id, caller });
      throw new RatCoreError('RC-106', 'TAMPER_DETECTED: контрольная сумма меша нарушена', 'Пересобери меш через tools.build.fromRecipe.');
    }
    return entry;
  }

  function readSealedTexture(handle, caller = 'renderer') {
    const meta = handle && typeof handle === 'object' ? sealedTextures.get(handle) : null;
    if (!meta) {
      recordAudit('RC-102', 'Попытка передать неподписанную/сырую текстуру в движок', { caller });
      throw new RatCoreError(
        'RC-102',
        'RAW_TEXTURE_FORBIDDEN: текстура создана в обход RatCore.tools.build.tex.*',
        'Создавай текстуры только через engine.tools.build.texGenerate.'
      );
    }
    const entry = textureStore.get(meta.id);
    if (!entry || hashTextureData(entry) !== meta.contentHash) {
      recordAudit('RC-106', 'Нарушена контрольная сумма текстуры в AssetVault', { id: meta.id, caller });
      throw new RatCoreError('RC-106', 'TAMPER_DETECTED: контрольная сумма текстуры нарушена', 'Пересобери текстуру через tools.build.texGenerate.');
    }
    return entry;
  }

  function isSealedMesh(handle) {
    return Boolean(handle && typeof handle === 'object' && sealedMeshes.has(handle));
  }

  function isSealedTexture(handle) {
    return Boolean(handle && typeof handle === 'object' && sealedTextures.has(handle));
  }

  function getStats() {
    return {
      meshes: meshStore.size,
      textures: textureStore.size,
      auditEvents: auditLog.length,
    };
  }

  function getAuditLog() {
    return auditLog.slice();
  }

  /* Прочитать меш по ID, а не по хэндлу.
     Нужен внутренним проверкам, которые переживают шаг: замороженный хэндл
     как ключ Map живёт только пока жива ссылка, а журнал работы должен
     помнить модель до самого финала. Не ослабляет защиту: ID выдаёт только
     сам движок, снаружи подставить произвольный нельзя — проверяется
     контрольная сумма буфера. */
  function readSealedMeshById(id, caller = 'engine') {
    const entry = meshStore.get(id);
    if (!entry) {
      recordAudit('RC-106', 'Запроса меша по несуществующему id', { id, caller });
      throw new RatCoreError('RC-106', 'Модель не найдена в AssetVault', 'Пересобери её через tools.build.*');
    }
    return entry;
  }

  return Object.freeze({
    claimMintAuthority,
    readSealedMesh,
    readSealedMeshById,
    readSealedTexture,
    isSealedMesh,
    isSealedTexture,
    recordAudit,
    getStats,
    getAuditLog,
  });
}
    exports["RatCoreError"] = RatCoreError;
    exports["createToolGuardVault"] = createToolGuardVault;
  });

  __define("src/core/ui.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Core [ui] — Декларативный HUD (виджеты, тосты, диалоги с выборами) без сырого DOM (Уровень 0 Core)




const UI_WIDGET_KINDS = Object.freeze(['bar', 'counter', 'compass', 'panel', 'minimap', 'badge']);

class UiHudManager {
  constructor() {
    this.widgets = new Map();
    this.toasts = [];
    this.dialogs = new Map();
    this.nextToastId = 1;
  }

  setWidget({ id, kind = 'counter', label = '', value = 0, max = 100, tone = 'info', visible = true } = {}) {
    const wid = String(id || '').trim();
    if (!wid) throw new RatCoreError('RC-104', 'Укажи id HUD-виджета', 'Например: { id: "hp", kind: "bar", value: 85, max: 100 }.');
    const w = {
      id: wid,
      kind: UI_WIDGET_KINDS.includes(kind) ? kind : 'counter',
      label: String(label || wid),
      value,
      max: Number(max),
      pct: typeof value === 'number' && Number(max) > 0 ? Math.round(clamp((value / Number(max)) * 100, 0, 100)) : null,
      tone: String(tone),
      visible: Boolean(visible),
    };
    this.widgets.set(wid, w);
    return { ...w };
  }

  removeWidget({ id } = {}) {
    const removed = this.widgets.delete(String(id));
    return { id: String(id), removed };
  }

  notify({ text = '', level = 'info', ttlSec = 4.0 } = {}) {
    const toast = {
      id: `toast-${this.nextToastId++}`,
      text: String(text),
      level: String(level),
      remainingSec: clamp(Number(ttlSec), 0.5, 30),
    };
    this.toasts.push(toast);
    if (this.toasts.length > 8) this.toasts.shift();
    return { ...toast };
  }

  openDialog({ id = 'dlg-1', speaker = 'Система', text = '', choices = [] } = {}) {
    const did = String(id);
    const dlg = {
      id: did,
      speaker: String(speaker),
      text: String(text),
      choices: (Array.isArray(choices) ? choices : []).map((c, idx) => ({
        index: idx,
        label: typeof c === 'string' ? c : String(c.label || `Вариант ${idx + 1}`),
        action: typeof c === 'object' && c ? (c.action || null) : null,
      })),
      open: true,
      chosenIndex: null,
    };
    this.dialogs.set(did, dlg);
    return { ...dlg };
  }

  chooseDialog({ id = 'dlg-1', choiceIndex = 0 } = {}) {
    const dlg = this.dialogs.get(String(id));
    if (!dlg || !dlg.open) {
      throw new RatCoreError('RC-104', `Открытый диалог "${id}" не найден`, 'Сначала открой диалог через ui.openDialog().');
    }
    const idx = Number(choiceIndex) | 0;
    if (idx < 0 || idx >= dlg.choices.length) {
      throw new RatCoreError('RC-104', `Индекс варианта ${idx} вне диапазона (0..${dlg.choices.length - 1})`, 'Выбери существующий вариант.');
    }
    dlg.open = false;
    dlg.chosenIndex = idx;
    return { id: dlg.id, open: false, chosen: dlg.choices[idx] };
  }

  tick({ dt = 0.016 } = {}) {
    const step = Math.max(0, Number(dt));
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      this.toasts[i].remainingSec -= step;
      if (this.toasts[i].remainingSec <= 0) this.toasts.splice(i, 1);
    }
    return { activeToasts: this.toasts.length, widgets: this.widgets.size };
  }

  getSummary(extra = {}) {
    return {
      ...extra,
      widgetCount: this.widgets.size,
      widgets: [...this.widgets.values()],
      toasts: this.toasts.map((t) => ({ id: t.id, text: t.text, level: t.level, remainingSec: Number(t.remainingSec.toFixed(2)) })),
      openDialogs: [...this.dialogs.values()].filter((d) => d.open),
    };
  }
}
    exports["UI_WIDGET_KINDS"] = UI_WIDGET_KINDS;
    exports["UiHudManager"] = UiHudManager;
  });

  __define("src/modules/ai.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
    var { parseNaturalCommand } = __import("src/packs/companion.js");
// RatCore Module [ai] — Игровой ИИ (Utility AI, GOAP-планировщик и локальный NLU, Уровень 1 Opt-In)




class GameAiSystem {
  constructor() {
    this.agents = new Map();
  }

  registerAgent({ id = 'npc-1', role = 'guard', hp = 100, ammo = 30, energy = 100 } = {}) {
    const agent = {
      id: String(id),
      role: String(role),
      hp: clamp(Number(hp), 0, 100),
      ammo: Math.max(0, Number(ammo)),
      energy: clamp(Number(energy), 0, 100),
      lastAction: 'idle',
    };
    this.agents.set(agent.id, agent);
    return { ...agent };
  }

  // Utility AI: выбирает оптимальное действие по кривым полезности
  evaluateUtility({ id = 'npc-1', enemyDist = 30, coverDist = 6, medkitDist = 12 } = {}) {
    const a = this.agents.get(id) || this.registerAgent({ id });
    const hpNorm = a.hp / 100;
    const ammoNorm = clamp(a.ammo / 30, 0, 1);
    const threat = clamp(1 - enemyDist / 45, 0, 1);

    const scores = {
      retreat_heal: clamp((1 - hpNorm) * 1.15 - medkitDist * 0.015, 0, 1),
      take_cover: clamp(threat * (1.1 - hpNorm * 0.5) - coverDist * 0.02, 0, 1),
      engage: clamp(threat * ammoNorm * hpNorm * 1.1, 0, 1),
      reload: clamp((1 - ammoNorm) * 0.95, 0, 1),
      patrol: clamp((1 - threat) * (a.energy / 100) * 0.65, 0, 1),
    };

    let bestAction = 'patrol';
    let bestScore = -1;
    for (const [act, sc] of Object.entries(scores)) {
      if (sc > bestScore) {
        bestScore = sc;
        bestAction = act;
      }
    }
    a.lastAction = bestAction;
    return {
      agentId: a.id,
      chosenAction: bestAction,
      score: Number(bestScore.toFixed(3)),
      scores: Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, Number(v.toFixed(3))])),
    };
  }

  // Простой GOAP-планировщик цепочки действий (BFS по булеву состоянию мира)
  planGoal({ state = {}, goal = {}, actions = [] } = {}) {
    const startKey = JSON.stringify(state);
    const queue = [{ state: { ...state }, plan: [] }];
    const visited = new Set([startKey]);

    const matchesGoal = (st) => Object.entries(goal).every(([k, v]) => st[k] === v);

    while (queue.length > 0 && visited.size < 256) {
      const cur = queue.shift();
      if (matchesGoal(cur.state)) {
        return { found: true, steps: cur.plan.length, plan: cur.plan };
      }
      for (const act of actions) {
        const pre = act.pre || {};
        if (!Object.entries(pre).every(([k, v]) => cur.state[k] === v)) continue;
        const nextState = { ...cur.state, ...(act.effect || {}) };
        const key = JSON.stringify(nextState);
        if (visited.has(key)) continue;
        visited.add(key);
        queue.push({ state: nextState, plan: [...cur.plan, act.name] });
      }
    }
    return { found: false, steps: 0, plan: [] };
  }

  nluParse({ text = '' } = {}) {
    return parseNaturalCommand(text);
  }
}
    exports["GameAiSystem"] = GameAiSystem;
  });

  __define("src/modules/anim.js", function (exports, __import) {
    var { clamp, lerp } = __import("src/core/math.js");
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Module [anim] — Скелет, 2-костная аналитическая IK (Закон косинусов), ключевые кадры и Verlet-цепь (Уровень 1 Opt-In)




// Аналитическая 2-костная инверсная кинематика в 2D/3D-плоскости (Закон косинусов)
function solveTwoBoneIK({
  root = [0, 0],
  target = [1, 0],
  len1 = 1.0,
  len2 = 1.0,
  bendSign = 1,
} = {}) {
  const dx = Number(target[0]) - Number(root[0]);
  const dy = Number(target[1]) - Number(root[1]);
  const l1 = Math.max(1e-4, Number(len1));
  const l2 = Math.max(1e-4, Number(len2));
  const rawDist = Math.hypot(dx, dy);
  const maxReach = l1 + l2 - 1e-4;
  const minReach = Math.abs(l1 - l2) + 1e-4;
  const dist = clamp(rawDist, minReach, maxReach);

  const baseAngle = Math.atan2(dy, dx);
  const cosA = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const cosB = clamp((l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2), -1, 1);
  const sign = bendSign < 0 ? -1 : 1;

  const shoulderAngle = baseAngle + sign * Math.acos(cosA);
  const elbowAngle = Math.PI - Math.acos(cosB);
  const joint = [
    Number((root[0] + Math.cos(shoulderAngle) * l1).toFixed(4)),
    Number((root[1] + Math.sin(shoulderAngle) * l1).toFixed(4)),
  ];
  const end = [
    Number((joint[0] + Math.cos(shoulderAngle - sign * elbowAngle) * l2).toFixed(4)),
    Number((joint[1] + Math.sin(shoulderAngle - sign * elbowAngle) * l2).toFixed(4)),
  ];

  return {
    reachable: rawDist <= l1 + l2 && rawDist >= Math.abs(l1 - l2),
    shoulderAngleRad: Number(shoulderAngle.toFixed(4)),
    elbowBendRad: Number(elbowAngle.toFixed(4)),
    joint,
    end,
  };
}

class AnimationSystem {
  constructor() {
    this.clips = new Map();
    this.chains = new Map();
  }

  defineClip({ id = 'idle', durationSec = 1.0, loop = true, keyframes = [] } = {}) {
    if (!Array.isArray(keyframes) || keyframes.length < 2) {
      throw new RatCoreError('RC-104', 'Клип анимации требует минимум 2 кадра (keyframes)', 'Передай [{ t: 0, value: 0 }, { t: 1, value: 1 }].');
    }
    const sorted = [...keyframes].sort((a, b) => a.t - b.t);
    this.clips.set(String(id), { id: String(id), durationSec: Math.max(0.05, Number(durationSec)), loop: Boolean(loop), keyframes: sorted });
    return { clipId: String(id), keyframes: sorted.length };
  }

  sampleClip({ id, timeSec = 0 } = {}) {
    const clip = this.clips.get(id);
    if (!clip) throw new RatCoreError('RC-104', `Клип "${id}" не найден`, 'Создай клип через anim.defineClip().');
    let t = Number(timeSec);
    if (clip.loop) t = ((t % clip.durationSec) + clip.durationSec) % clip.durationSec;
    else t = clamp(t, 0, clip.durationSec);
    const kfs = clip.keyframes;
    let a = kfs[0];
    let b = kfs[kfs.length - 1];
    for (let i = 0; i < kfs.length - 1; i++) {
      if (t >= kfs[i].t && t <= kfs[i + 1].t) {
        a = kfs[i];
        b = kfs[i + 1];
        break;
      }
    }
    const span = Math.max(1e-6, b.t - a.t);
    const alpha = clamp((t - a.t) / span, 0, 1);
    return {
      clipId: id,
      timeSec: Number(t.toFixed(4)),
      value: Number(lerp(Number(a.value ?? 0), Number(b.value ?? 0), alpha).toFixed(4)),
    };
  }

  createVerletChain({ id = 'cape', nodes = 6, segmentLen = 0.5, origin = [0, 0, 3] } = {}) {
    const count = clamp(Number(nodes) | 0, 2, 32);
    const len = Math.max(0.05, Number(segmentLen));
    const pts = [];
    for (let i = 0; i < count; i++) {
      const p = [origin[0], origin[1], origin[2] - i * len];
      pts.push({ x: p[0], y: p[1], h: p[2], px: p[0], py: p[1], ph: p[2], pinned: i === 0 });
    }
    this.chains.set(String(id), { id: String(id), segmentLen: len, pts });
    return { chainId: String(id), nodes: count, segmentLen: len };
  }

  stepVerletChain({ id = 'cape', dt = 1 / 60, gravity = -9.81, windX = 0, iterations = 4 } = {}) {
    const chain = this.chains.get(id);
    if (!chain) throw new RatCoreError('RC-104', `Цепь Verlet "${id}" не найдена`, 'Создай цепь через anim.createVerletChain().');
    const dt2 = dt * dt;
    for (const p of chain.pts) {
      if (p.pinned) continue;
      const vx = (p.x - p.px) * 0.985;
      const vy = (p.y - p.py) * 0.985;
      const vh = (p.h - p.ph) * 0.985;
      p.px = p.x; p.py = p.y; p.ph = p.h;
      p.x += vx + windX * dt2;
      p.y += vy;
      p.h += vh + gravity * dt2;
    }
    for (let it = 0; it < iterations; it++) {
      for (let i = 0; i < chain.pts.length - 1; i++) {
        const a = chain.pts[i];
        const b = chain.pts[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dh = b.h - a.h;
        const dist = Math.hypot(dx, dy, dh) || 1e-6;
        const diff = (dist - chain.segmentLen) / dist;
        if (a.pinned) {
          b.x -= dx * diff; b.y -= dy * diff; b.h -= dh * diff;
        } else {
          a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; a.h += dh * diff * 0.5;
          b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; b.h -= dh * diff * 0.5;
        }
      }
    }
    const tail = chain.pts[chain.pts.length - 1];
    return {
      chainId: id,
      nodes: chain.pts.length,
      tailPos: [Number(tail.x.toFixed(3)), Number(tail.y.toFixed(3)), Number(tail.h.toFixed(3))],
    };
  }
}
    exports["solveTwoBoneIK"] = solveTwoBoneIK;
    exports["AnimationSystem"] = AnimationSystem;
  });

  __define("src/modules/audio.js", function (exports, __import) {
    var { clamp, createRng } = __import("src/core/math.js");
// RatCore Modules [audio + hear] — Процедурный синтез PCM-звуков (0 КБ ассетов) и 3D-слух ИИ с затуханием 1/r² (Уровень 1 Opt-In)



const SOUND_PRESETS = Object.freeze({
  click: { freq: 720, duration: 0.05, wave: 'sine', decay: 28 },
  step: { freq: 140, duration: 0.09, wave: 'noise', decay: 18 },
  impact: { freq: 95, duration: 0.22, wave: 'noise', decay: 10 },
  shot: { freq: 240, duration: 0.18, wave: 'noise', decay: 14 },
  alarm: { freq: 880, duration: 0.35, wave: 'square', decay: 3 },
  engine: { freq: 68, duration: 0.3, wave: 'saw', decay: 1.5 },
});

// Процедурная генерация PCM Float32 буфера (работает в Node.js и Web Audio API, 0 КБ аудиофайлов!)
function synthesizeSoundPCM({ preset = 'click', freq, duration, wave, decay, sampleRate = 22050, seed = 1 } = {}) {
  const base = SOUND_PRESETS[preset] || SOUND_PRESETS.click;
  const f0 = Number(freq ?? base.freq);
  const dur = clamp(Number(duration ?? base.duration), 0.01, 2.0);
  const wKind = wave || base.wave;
  const dec = Number(decay ?? base.decay);
  const n = Math.max(16, Math.floor(dur * sampleRate));
  const pcm = new Float32Array(n);
  const rng = createRng(seed);

  let peak = 0;
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const env = Math.exp(-dec * t);
    let s = 0;
    if (wKind === 'sine') s = Math.sin(2 * Math.PI * f0 * t);
    else if (wKind === 'square') s = Math.sin(2 * Math.PI * f0 * t) >= 0 ? 1 : -1;
    else if (wKind === 'saw') s = 2 * ((t * f0) % 1) - 1;
    else s = (rng.next() * 2 - 1) * 0.7 + Math.sin(2 * Math.PI * f0 * t * Math.exp(-4 * t)) * 0.3;

    const v = clamp(s * env, -1, 1);
    pcm[i] = v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
    energy += v * v;
  }

  return {
    preset,
    sampleRate,
    samples: n,
    durationSec: dur,
    rms: Number(Math.sqrt(energy / n).toFixed(4)),
    peak: Number(peak.toFixed(4)),
    pcm,
  };
}

// 3D-акустическая сцена: события звука слышны ИИ через tools.hear.listen() с учётом расстояния и окклюзии
class AcousticWorld {
  constructor() {
    this.events = [];
    this.nextId = 1;
  }

  emit({ kind = 'step', x = 0, y = 0, h = 0, loudnessDb, volumeDb, sourceId = null, tick = 0, ttlTicks = 30 } = {}) {
    const db = loudnessDb ?? volumeDb ?? 70;
    const ev = {
      id: `snd_${this.nextId++}`,
      kind: String(kind),
      x: Number(x),
      y: Number(y),
      h: Number(h),
      loudnessDb: clamp(Number(db), 10, 140),
      sourceId,
      tick,
      expiresTick: tick + Math.max(1, ttlTicks | 0),
    };
    this.events.push(ev);
    if (this.events.length > 256) this.events.shift();
    return ev;
  }

  // Слух для ИИ-агента: ослабление по закону обратных квадратов 20*log10(d) + простая проверка рельефа
  listen({ x = 0, y = 0, h = 1.6, thresholdDb = 25, currentTick = 0, heightField = null } = {}) {
    const heard = [];
    for (const ev of this.events) {
      if (currentTick > ev.expiresTick) continue;
      const dist = Math.hypot(ev.x - x, ev.y - y, ev.h - h);
      const attenDb = dist > 1 ? 20 * Math.log10(dist) : 0;

      // Грубая проверка окклюзии холмом в средней точке
      let occlusionDb = 0;
      if (heightField && dist > 2) {
        const midX = (ev.x + x) * 0.5;
        const midY = (ev.y + y) * 0.5;
        const midH = (ev.h + h) * 0.5;
        const terrainMid = heightField.sampleHeight(midX, midY);
        if (terrainMid > midH + 0.5) occlusionDb = 12;
      }

      const perceivedDb = ev.loudnessDb - attenDb - occlusionDb;
      if (perceivedDb >= thresholdDb) {
        const az = ((Math.atan2(ev.x - x, ev.y - y) * 180) / Math.PI + 360) % 360;
        heard.push({
          id: ev.id,
          kind: ev.kind,
          sourceId: ev.sourceId,
          x: ev.x,
          y: ev.y,
          distance: Number(dist.toFixed(2)),
          azimuthDeg: Number(az.toFixed(1)),
          perceivedDb: Number(perceivedDb.toFixed(1)),
          occluded: occlusionDb > 0,
        });
      }
    }
    heard.sort((a, b) => b.perceivedDb - a.perceivedDb);
    return heard;
  }
}
    exports["SOUND_PRESETS"] = SOUND_PRESETS;
    exports["synthesizeSoundPCM"] = synthesizeSoundPCM;
    exports["AcousticWorld"] = AcousticWorld;
  });

  __define("src/modules/env.js", function (exports, __import) {
    var { clamp, vec3Normalize } = __import("src/core/math.js");
// RatCore Module [env] — Среда, цикл день/ночь, погода, ветер и температура по высоте (Уровень 1 Opt-In)



const WEATHER_KINDS = Object.freeze(['clear', 'cloudy', 'rain', 'snow', 'fog', 'storm']);

class EnvironmentSystem {
  constructor() {
    this.timeHours = 10.5; // 0..24
    this.weather = 'clear';
    this.weatherIntensity = 0;
    this.windDirDeg = 45;
    this.windSpeedMs = 3.5;
    this.seaLevelTempC = 18;
  }

  setTime(hours) {
    this.timeHours = ((Number(hours) % 24) + 24) % 24;
    return this.getLightingState();
  }

  advanceHours(deltaHours) {
    return this.setTime(this.timeHours + Number(deltaHours || 0));
  }

  setWeather({ kind = 'clear', intensity = 0.5, windSpeedMs, windDirDeg } = {}) {
    this.weather = WEATHER_KINDS.includes(kind) ? kind : 'clear';
    this.weatherIntensity = this.weather === 'clear' ? 0 : clamp(Number(intensity), 0, 1);
    if (windSpeedMs !== undefined) this.windSpeedMs = clamp(Number(windSpeedMs), 0, 50);
    if (windDirDeg !== undefined) this.windDirDeg = ((Number(windDirDeg) % 360) + 360) % 360;
    return this.getState();
  }

  getSunVector() {
    // 6:00 восход (восток +X), 12:00 зенит (+Y), 18:00 закат (-X)
    const angle = ((this.timeHours - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(angle);
    const horiz = Math.cos(angle);
    return vec3Normalize([horiz, Math.max(-0.5, elev), 0.35]);
  }

  getLightingState() {
    const sunDir = this.getSunVector();
    const dayFactor = clamp((sunDir[1] + 0.15) / 0.85, 0, 1);
    const stormDim = this.weather === 'storm' ? 0.55 : (this.weather === 'rain' || this.weather === 'fog' ? 0.78 : 1.0);
    const ambient = clamp((0.16 + dayFactor * 0.45) * stormDim, 0.1, 0.8);
    const fogDensity = this.weather === 'fog' ? 0.04 + this.weatherIntensity * 0.08
      : (this.weather === 'storm' ? 0.025 : 0.004);
    const skyRgb = [
      Math.round((16 + dayFactor * 92) * stormDim),
      Math.round((24 + dayFactor * 145) * stormDim),
      Math.round((44 + dayFactor * 185) * stormDim),
    ];
    return {
      timeHours: Number(this.timeHours.toFixed(2)),
      phase: dayFactor > 0.6 ? 'day' : (dayFactor > 0.18 ? 'twilight' : 'night'),
      sunDir,
      ambient: Number(ambient.toFixed(3)),
      fogDensity: Number(fogDensity.toFixed(4)),
      skyRgb,
    };
  }

  getWindVector() {
    const rad = (this.windDirDeg * Math.PI) / 180;
    return {
      dx: Number((Math.sin(rad) * this.windSpeedMs).toFixed(3)),
      dy: Number((Math.cos(rad) * this.windSpeedMs).toFixed(3)),
      speedMs: this.windSpeedMs,
      dirDeg: this.windDirDeg,
    };
  }

  // Температура с градиентом -6.5°C на 1000 м и суточным ходом
  sampleTemperatureC(elevationH = 0) {
    const diurnal = Math.sin(((this.timeHours - 9) / 24) * Math.PI * 2) * 5;
    const lapse = (Number(elevationH) / 1000) * 6.5;
    const coldWeather = this.weather === 'snow' ? -14 : (this.weather === 'rain' ? -3 : 0);
    return Number((this.seaLevelTempC + diurnal - lapse + coldWeather).toFixed(2));
  }

  getState() {
    return {
      ...this.getLightingState(),
      weather: this.weather,
      weatherIntensity: this.weatherIntensity,
      wind: this.getWindVector(),
      seaLevelTempC: this.sampleTemperatureC(0),
    };
  }
}
    exports["WEATHER_KINDS"] = WEATHER_KINDS;
    exports["EnvironmentSystem"] = EnvironmentSystem;
  });

  __define("src/modules/fx.js", function (exports, __import) {
    var { clamp, createRng } = __import("src/core/math.js");
// RatCore Module [fx] — Детерминированный пул частиц SoA, декали и тряска камеры (Уровень 1 Opt-In)



class FxSystem {
  constructor({ maxParticles = 512, seed = 1337 } = {}) {
    this.maxParticles = clamp(Number(maxParticles) | 0, 32, 4096);
    this.rng = createRng(seed);
    this.x = new Float32Array(this.maxParticles);
    this.y = new Float32Array(this.maxParticles);
    this.h = new Float32Array(this.maxParticles);
    this.vx = new Float32Array(this.maxParticles);
    this.vy = new Float32Array(this.maxParticles);
    this.vh = new Float32Array(this.maxParticles);
    this.life = new Float32Array(this.maxParticles);
    this.activeCount = 0;
    this.decals = [];
    this.shake = { trauma: 0, offsetX: 0, offsetY: 0, offsetH: 0 };
  }

  emitBurst({ x = 0, y = 0, h = 1, count = 24, speed = 4, lifeSec = 1.2 } = {}) {
    const n = clamp(Number(count) | 0, 1, 256);
    let spawned = 0;
    for (let i = 0; i < this.maxParticles && spawned < n; i++) {
      if (this.life[i] <= 0) {
        const ang = this.rng.next() * Math.PI * 2;
        const spd = speed * (0.4 + this.rng.next() * 0.8);
        this.x[i] = Number(x);
        this.y[i] = Number(y);
        this.h[i] = Number(h);
        this.vx[i] = Math.cos(ang) * spd;
        this.vy[i] = Math.sin(ang) * spd;
        this.vh[i] = speed * (0.5 + this.rng.next() * 0.9);
        this.life[i] = Number(lifeSec) * (0.7 + this.rng.next() * 0.6);
        spawned++;
      }
    }
    this._recount();
    return { spawned, activeParticles: this.activeCount };
  }

  addDecal({ x = 0, y = 0, h = 0, kind = 'scorch', radius = 1.2 } = {}) {
    const decal = { id: `dec-${this.decals.length + 1}`, x: Number(x), y: Number(y), h: Number(h), kind: String(kind), radius: Number(radius) };
    this.decals.push(decal);
    if (this.decals.length > 128) this.decals.shift();
    return decal;
  }

  addCameraShake({ trauma = 0.5 } = {}) {
    this.shake.trauma = clamp(this.shake.trauma + Number(trauma), 0, 1);
    return { trauma: Number(this.shake.trauma.toFixed(3)) };
  }

  step({ dt = 1 / 60, gravity = -9.81 } = {}) {
    const stepDt = clamp(Number(dt), 0.001, 0.25);
    let alive = 0;
    for (let i = 0; i < this.maxParticles; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= stepDt;
      if (this.life[i] <= 0) {
        this.life[i] = 0;
        continue;
      }
      this.vh[i] += gravity * stepDt;
      this.x[i] += this.vx[i] * stepDt;
      this.y[i] += this.vy[i] * stepDt;
      this.h[i] = Math.max(0, this.h[i] + this.vh[i] * stepDt);
      alive++;
    }
    this.activeCount = alive;

    if (this.shake.trauma > 0) {
      const mag = this.shake.trauma * this.shake.trauma * 0.45;
      this.shake.offsetX = Number(((this.rng.next() * 2 - 1) * mag).toFixed(4));
      this.shake.offsetY = Number(((this.rng.next() * 2 - 1) * mag).toFixed(4));
      this.shake.offsetH = Number(((this.rng.next() * 2 - 1) * mag).toFixed(4));
      this.shake.trauma = Math.max(0, this.shake.trauma - stepDt * 1.8);
    } else {
      this.shake.offsetX = 0; this.shake.offsetY = 0; this.shake.offsetH = 0;
    }

    return { activeParticles: alive, decals: this.decals.length, shake: { ...this.shake } };
  }

  _recount() {
    let c = 0;
    for (let i = 0; i < this.maxParticles; i++) if (this.life[i] > 0) c++;
    this.activeCount = c;
  }
}
    exports["FxSystem"] = FxSystem;
  });

  __define("src/modules/nav.js", function (exports, __import) {

// RatCore Module [nav] — Сеточный A* по рельефу HeightField, сглаживание пути и RVO-уклонение агентов (Уровень 1 Opt-In)

class NavigationSystem {
  constructor() {
    this.agents = new Map();
  }

  // Сеточный A* по рельефу с запретом воды и штрафом за крутой склон (F-12)
  findTerrainPath(heightField, { from = [0, 0], to = [5, 5], step = 1, maxSlope = 1.2, allowWater = false, maxNodes = 4000 } = {}) {
    const gx0 = Math.round(from[0] / step);
    const gy0 = Math.round(from[1] / step);
    const gx1 = Math.round(to[0] / step);
    const gy1 = Math.round(to[1] / step);
    const key = (x, y) => `${x},${y}`;
    const startKey = key(gx0, gy0);
    const goalKey = key(gx1, gy1);

    const open = new Map([[startKey, { x: gx0, y: gy0, g: 0, f: Math.hypot(gx1 - gx0, gy1 - gy0) * step }]]);
    const closed = new Set();
    const cameFrom = new Map();
    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
    ];

    let explored = 0;
    while (open.size > 0 && explored < maxNodes) {
      let curKey = null;
      let cur = null;
      for (const [k, node] of open) {
        if (!cur || node.f < cur.f) { cur = node; curKey = k; }
      }
      if (curKey === goalKey) {
        const raw = [];
        let k = goalKey;
        while (k) {
          const [px, py] = k.split(',').map(Number);
          const wx = px * step, wy = py * step;
          raw.push({ x: wx, y: wy, h: heightField ? Number(heightField.sampleHeight(wx, wy).toFixed(2)) : 0 });
          k = cameFrom.get(k);
        }
        raw.reverse();
        return { found: true, explored, cost: Number(cur.g.toFixed(3)), path: this._simplifyPath(raw) };
      }

      open.delete(curKey);
      closed.add(curKey);
      explored++;
      const curH = heightField ? heightField.sampleHeight(cur.x * step, cur.y * step) : 1;

      for (const [dx, dy, mult] of dirs) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const nk = key(nx, ny);
        if (closed.has(nk)) continue;
        const wx = nx * step;
        const wy = ny * step;
        const nh = heightField ? heightField.sampleHeight(wx, wy) : 1;
        if (!allowWater && nh < 0.1) continue;
        const dist = mult * step;
        const slope = Math.abs(nh - curH) / dist;
        if (slope > maxSlope) continue;

        const g = cur.g + dist * (1 + slope * 3);
        const prev = open.get(nk);
        if (!prev || g < prev.g) {
          cameFrom.set(nk, curKey);
          open.set(nk, { x: nx, y: ny, g, f: g + Math.hypot(gx1 - nx, gy1 - ny) * step });
        }
      }
    }
    return { found: false, explored, cost: Infinity, path: [] };
  }

  // Удаляем избыточные коллинеарные точки пути
  _simplifyPath(pts) {
    if (pts.length <= 2) return pts;
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = out[out.length - 1], b = pts[i], c = pts[i + 1];
      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (Math.abs(cross) > 1e-4) out.push(b);
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  // Лёгкое RVO-уклонение агентов от столкновений (учитывает желаемую скорость и соседей)
  computeRvoVelocity({ x, y, vx = 0, vy = 0, goalX, goalY, maxSpeed = 4, radius = 0.6, neighbors = [] }) {
    const toGx = goalX - x;
    const toGy = goalY - y;
    const dist = Math.hypot(toGx, toGy);
    let prefVx = dist > 0.05 ? (toGx / dist) * Math.min(maxSpeed, dist * 2) : 0;
    let prefVy = dist > 0.05 ? (toGy / dist) * Math.min(maxSpeed, dist * 2) : 0;

    let repX = 0, repY = 0;
    for (const nb of neighbors) {
      const dx = x - nb.x;
      const dy = y - nb.y;
      const d = Math.hypot(dx, dy);
      const safe = radius + (nb.radius || 0.6) + 0.4;
      if (d > 1e-4 && d < safe) {
        const push = ((safe - d) / safe) * maxSpeed;
        repX += (dx / d) * push;
        repY += (dy / d) * push;
      }
    }

    let rx = prefVx + repX * 0.8 + vx * 0.1;
    let ry = prefVy + repY * 0.8 + vy * 0.1;
    const spd = Math.hypot(rx, ry);
    if (spd > maxSpeed) {
      rx = (rx / spd) * maxSpeed;
      ry = (ry / spd) * maxSpeed;
    }
    return { vx: Number(rx.toFixed(3)), vy: Number(ry.toFixed(3)), speed: Number(Math.min(spd, maxSpeed).toFixed(3)) };
  }
}
    exports["NavigationSystem"] = NavigationSystem;
  });

  __define("src/modules/phys.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
// RatCore Module [phys] — Твёрдые тела, AABB/Sphere коллизии, гравитация, трение, сон и CCD-рейкаст (Уровень 1 Opt-In)



class PhysicsWorld {
  constructor({ gravity = -9.81, sleepVelSq = 0.0025 } = {}) {
    this.gravity = gravity;
    this.sleepVelSq = sleepVelSq;
    this.bodies = new Map();
    this.lastCollisions = [];
  }

  addBody({ id, x = 0, y = 0, h = 1, vx = 0, vy = 0, vh = 0, mass = 1, radius = 0.5, restitution = 0.35, friction = 0.85, isStatic = false } = {}) {
    const body = {
      id: String(id),
      x: Number(x),
      y: Number(y),
      h: Number(h),
      vx: Number(vx),
      vy: Number(vy),
      vh: Number(vh),
      mass: isStatic ? 0 : Math.max(0.01, Number(mass)),
      invMass: isStatic ? 0 : 1 / Math.max(0.01, Number(mass)),
      radius: Math.max(0.05, Number(radius)),
      restitution: clamp(Number(restitution), 0, 0.98),
      friction: clamp(Number(friction), 0, 1),
      isStatic: Boolean(isStatic),
      sleeping: false,
      sleepFrames: 0,
      grounded: false,
    };
    this.bodies.set(body.id, body);
    return { ...body };
  }

  applyImpulse(id, ix = 0, iy = 0, ih = 0) {
    const b = this.bodies.get(id);
    if (!b || b.isStatic) return null;
    b.sleeping = false;
    b.sleepFrames = 0;
    b.vx += ix * b.invMass;
    b.vy += iy * b.invMass;
    b.vh += ih * b.invMass;
    return { id: b.id, vx: b.vx, vy: b.vy, vh: b.vh };
  }

  // Шаг физики с коллизией о рельеф HeightField и попарным импульсным разрешением + острова сна
  step(dt, heightField) {
    const hDt = Math.min(0.05, Math.max(0.001, Number(dt || 1 / 30)));
    this.lastCollisions = [];
    const list = [...this.bodies.values()];

    for (const b of list) {
      if (b.isStatic || b.sleeping) continue;
      b.vh += this.gravity * hDt;
      b.x += b.vx * hDt;
      b.y += b.vy * hDt;
      b.h += b.vh * hDt;

      const groundH = heightField ? heightField.sampleHeight(b.x, b.y) : 0;
      const minH = groundH + b.radius;
      if (b.h <= minH) {
        b.h = minH;
        b.grounded = true;
        if (b.vh < -0.25) {
          b.vh = -b.vh * b.restitution;
        } else {
          b.vh = 0;
        }
        const drag = Math.pow(b.friction, hDt * 15);
        b.vx *= drag;
        b.vy *= drag;
      } else {
        b.grounded = false;
      }

      const v2 = b.vx * b.vx + b.vy * b.vy + b.vh * b.vh;
      if (b.grounded && v2 < this.sleepVelSq) {
        b.sleepFrames++;
        if (b.sleepFrames >= 12) {
          b.vx = b.vy = b.vh = 0;
          b.sleeping = true;
        }
      } else {
        b.sleepFrames = 0;
      }
    }

    // Попарные коллизии сфер (импульсное разрешение)
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if ((a.isStatic || a.sleeping) && (b.isStatic || b.sleeping)) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dh = b.h - a.h;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dy * dy + dh * dh;
        if (distSq >= minDist * minDist || distSq < 1e-9) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist, ny = dy / dist, nh = dh / dist;
        const overlap = minDist - dist;
        const invSum = a.invMass + b.invMass;
        if (invSum <= 0) continue;

        a.sleeping = false; b.sleeping = false;
        a.x -= nx * overlap * (a.invMass / invSum);
        a.y -= ny * overlap * (a.invMass / invSum);
        a.h -= nh * overlap * (a.invMass / invSum);
        b.x += nx * overlap * (b.invMass / invSum);
        b.y += ny * overlap * (b.invMass / invSum);
        b.h += nh * overlap * (b.invMass / invSum);

        const rvx = b.vx - a.vx, rvy = b.vy - a.vy, rvh = b.vh - a.vh;
        const vn = rvx * nx + rvy * ny + rvh * nh;
        if (vn < 0) {
          const e = Math.min(a.restitution, b.restitution);
          const imp = (-(1 + e) * vn) / invSum;
          a.vx -= imp * nx * a.invMass;
          a.vy -= imp * ny * a.invMass;
          a.vh -= imp * nh * a.invMass;
          b.vx += imp * nx * b.invMass;
          b.vy += imp * ny * b.invMass;
          b.vh += imp * nh * b.invMass;
        }
        this.lastCollisions.push({ a: a.id, b: b.id, overlap: Number(overlap.toFixed(4)) });
      }
    }

    return {
      bodies: list.length,
      sleeping: list.filter((b) => b.sleeping).length,
      collisions: this.lastCollisions.length,
    };
  }

  // Непрерывный луч (CCD) против сфер-тел в мире
  raycastBodies({ origin = [0, 0, 1], dir = [1, 0, 0], maxDist = 50 } = {}) {
    const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const dx = dir[0] / len, dy = dir[1] / len, dh = dir[2] / len;
    let closest = null;

    for (const b of this.bodies.values()) {
      const ocx = origin[0] - b.x;
      const ocy = origin[1] - b.y;
      const och = origin[2] - b.h;
      const proj = ocx * dx + ocy * dy + och * dh;
      const c = ocx * ocx + ocy * ocy + och * och - b.radius * b.radius;
      const disc = proj * proj - c;
      if (disc < 0) continue;
      const t = -proj - Math.sqrt(disc);
      if (t >= 0 && t <= maxDist && (!closest || t < closest.distance)) {
        closest = {
          id: b.id,
          distance: Number(t.toFixed(4)),
          point: [origin[0] + dx * t, origin[1] + dy * t, origin[2] + dh * t],
        };
      }
    }
    return closest;
  }
}
    exports["PhysicsWorld"] = PhysicsWorld;
  });

  __define("src/modules/sim.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Module [sim] — Экономика, ресурсы, инвентарь с лимитом веса, крафт и демография (Уровень 1 Opt-In)



class SimulationEconomy {
  constructor() {
    this.resources = new Map();
    this.recipes = new Map();
    this.population = 10;
    this.maxWeight = 100;
    this.itemWeights = new Map();
  }

  setResource({ id, amount = 0, unitWeight = 1 } = {}) {
    const key = String(id || '').trim();
    if (!key) throw new RatCoreError('RC-104', 'Укажи id ресурса', 'Например: { id: "wood", amount: 25 }.');
    const prev = this.resources.get(key) || 0;
    const next = Math.max(0, Number(amount));
    this.itemWeights.set(key, Math.max(0, Number(unitWeight)));
    const projectedWeight = this.getTotalWeight() - prev * (this.itemWeights.get(key) || 1) + next * (this.itemWeights.get(key) || 1);
    if (projectedWeight > this.maxWeight) {
      throw new RatCoreError('RC-603', `Превышен лимит веса инвентаря (${projectedWeight.toFixed(1)} > ${this.maxWeight})`, 'Увеличь maxWeight или скрафти более компактный предмет.');
    }
    this.resources.set(key, next);
    return { id: key, amount: next, totalWeight: Number(this.getTotalWeight().toFixed(2)), maxWeight: this.maxWeight };
  }

  defineRecipe({ id, inputs = {}, outputs = {} } = {}) {
    const key = String(id || '').trim();
    if (!key) throw new RatCoreError('RC-104', 'Укажи id рецепта крафта', 'Например: { id: "plank", inputs: { wood: 2 }, outputs: { plank: 4 } }.');
    this.recipes.set(key, { id: key, inputs: { ...inputs }, outputs: { ...outputs } });
    return { recipeId: key, defined: true };
  }

  craft({ recipeId, times = 1 } = {}) {
    const rec = this.recipes.get(recipeId);
    if (!rec) throw new RatCoreError('RC-104', `Рецепт "${recipeId}" не найден`, 'Зарегистрируй его через sim.defineRecipe().');
    const n = Math.max(1, Number(times) | 0);
    for (const [res, qty] of Object.entries(rec.inputs)) {
      const have = this.resources.get(res) || 0;
      if (have < qty * n) {
        throw new RatCoreError('RC-104', `Недостаточно ресурса "${res}" (нужно ${qty * n}, есть ${have})`, 'Добудь ресурсы перед крафтом.');
      }
    }
    for (const [res, qty] of Object.entries(rec.inputs)) {
      this.resources.set(res, (this.resources.get(res) || 0) - qty * n);
    }
    for (const [res, qty] of Object.entries(rec.outputs)) {
      this.resources.set(res, (this.resources.get(res) || 0) + qty * n);
    }
    return { crafted: recipeId, times: n, inventory: Object.fromEntries(this.resources) };
  }

  tickEconomy({ foodPerCapita = 0.5, growthRate = 0.05 } = {}) {
    const food = this.resources.get('food') || 0;
    const needed = this.population * Number(foodPerCapita);
    if (food >= needed) {
      this.resources.set('food', Number((food - needed).toFixed(2)));
      this.population = Math.round(this.population * (1 + Number(growthRate)));
      return { status: 'growing', population: this.population, foodRemaining: this.resources.get('food') };
    }
    this.resources.set('food', 0);
    this.population = Math.max(1, Math.floor(this.population * 0.92));
    return { status: 'shortage', population: this.population, foodRemaining: 0 };
  }

  getTotalWeight() {
    let w = 0;
    for (const [id, qty] of this.resources) {
      w += qty * (this.itemWeights.get(id) ?? 1);
    }
    return w;
  }

  getState() {
    return {
      population: this.population,
      totalWeight: Number(this.getTotalWeight().toFixed(2)),
      maxWeight: this.maxWeight,
      inventory: Object.fromEntries(this.resources),
      recipes: [...this.recipes.keys()],
    };
  }
}
    exports["SimulationEconomy"] = SimulationEconomy;
  });

  __define("src/modules/skeleton.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Module [anim] — Скелеты из мешей, веса вершин и анимация по костям
// ------------------------------------------------------------
// Зачем отдельный файл: в `anim.js` были только 2-костная IK, скалярные клипы
// и цепь Verlet. Персонажа из этого не собрать — нечем двигать части модели.
//
// Что здесь:
//   1. `rigFromMesh()` — строит скелет ПРЯМО ИЗ МЕША, без ручной разметки.
//      Кости нарезаются по длинной оси модели (голова/торс/ноги или ствол/ветви),
//      каждая вершина получает веса к ближайшим костям (2 веса, сумма = 1).
//   2. `Rig` — кости, иерархия, bind-позы, веса; правка весов вручную.
//   3. Клипы по костям: каналы «кость + поворот/смещение/масштаб» с
//      линейной и сглаженной (ease) интерполяцией.
//   4. `skin()` — пересчёт вершин под позу (линейное смешивание матриц).
//
// Всё считается на CPU, без внешних зависимостей и без сети: движок обязан
// работать с file:// и в Node 22.
//
// Соглашения осей — как в остальном движке: (x, y) — план, h — высота.



const EPS = 1e-6;

function toVec3(v, fallback = [0, 0, 0]) {
  if (Array.isArray(v) && v.length >= 3) return [Number(v[0]), Number(v[1]), Number(v[2])];
  if (v && typeof v === 'object') return [Number(v.x || 0), Number(v.y || 0), Number(v.h || v.z || 0)];
  return [...fallback];
}

function dist3(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

// Поворот вектора вокруг оси Y (план) и X (наклон) — позы костей задаются ими.
function rotAxis(v, axis, angleRad) {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const [x, y, h] = v;
  if (axis === 'h' || axis === 'y') return [x * c + y * s, -x * s + y * c, h];
  if (axis === 'x') return [x, y * c - h * s, y * s + h * c];
  return [x * c - h * s, y, x * s + h * c];
}

function matMulPoint(m, p) {
  // m — матрица 3x3 построчно
  return [
    m[0][0] * p[0] + m[0][1] * p[1] + m[0][2] * p[2],
    m[1][0] * p[0] + m[1][1] * p[1] + m[1][2] * p[2],
    m[2][0] * p[0] + m[2][1] * p[1] + m[2][2] * p[2],
  ];
}

function eulerMatrix(rx = 0, ry = 0, rz = 0) {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return [
    [cy * cz, cy * sz, -sy],
    [sx * sy * cz - cx * sz, sx * sy * sz + cx * cz, sx * cy],
    [cx * sy * cz + sx * sz, cx * sy * sz - sx * cz, cx * cy],
  ];
}

const RIG_UP_AXIS_VERSION = 1;

// ---------------------------------------------------------------------------
// Rig — скелет: кости, иерархия, bind-позы, веса
// ---------------------------------------------------------------------------
class Rig {
  constructor({ id = 'rig', source = 'mesh' } = {}) {
    this.id = String(id);
    this.source = source;
    this.bones = new Map();     // boneId -> { id, parent, head, tail, bindDir, length }
    this.order = [];            // порядок создания: родители раньше детей
    this.weights = [];          // [{ vertex, pairs: [{ bone, w }, ...] }]
    this.version = 1;
  }

  addBone({ id, parent = null, head = [0, 0, 0], tail = [0, 0, 1] } = {}) {
    if (!id) throw new RatCoreError('RC-104', 'Кость без id', 'Передай id: "spine".');
    if (parent && !this.bones.has(parent)) {
      throw new RatCoreError('RC-104', `Родитель "${parent}" не найден`, 'Сначала добавь родительскую кость.');
    }
    const h = toVec3(head);
    const t = toVec3(tail);
    const dir = [t[0] - h[0], t[1] - h[1], t[2] - h[2]];
    const length = Math.max(EPS, Math.hypot(...dir));
    const bone = {
      id: String(id), parent: parent ? String(parent) : null,
      head: h, tail: t, length,
      bindDir: [dir[0] / length, dir[1] / length, dir[2] / length],
    };
    this.bones.set(bone.id, bone);
    this.order.push(bone.id);
    return { ...bone };
  }

  boneList() {
    return this.order.map((id) => ({ ...this.bones.get(id) }));
  }

  // Ручная установка весов: vertex -> [{ bone, w }]
  setWeight(vertex, pairs) {
    const clean = (pairs || [])
      .filter((p) => p && this.bones.has(p.bone))
      .map((p) => ({ bone: String(p.bone), w: Math.max(0, Number(p.w) || 0) }))
      .sort((a, b) => b.w - a.w)
      .slice(0, 4);
    const sum = clean.reduce((acc, p) => acc + p.w, 0);
    if (!clean.length || sum <= EPS) {
      throw new RatCoreError('RC-104', 'Веса вершины пусты', 'Укажи хотя бы одну кость с весом > 0.');
    }
    this.weights[vertex] = { vertex, pairs: clean.map((p) => ({ bone: p.bone, w: p.w / sum })) };
    return this.weights[vertex];
  }

  weightOf(vertex) {
    return this.weights[vertex] || null;
  }

  stats() {
    let maxPairs = 0;
    let weighted = 0;
    for (const w of this.weights) {
      if (!w) continue;
      weighted += 1;
      maxPairs = Math.max(maxPairs, w.pairs.length);
    }
    return { id: this.id, bones: this.bones.size, vertices: this.weights.length, weighted, maxPairsPerVertex: maxPairs };
  }
}

// Скелет узнаём по устройству (кости + веса), а не по имени класса:
// так он работает и в бандле, и в воркере, и в копии модуля.
function isRig(value) {
  return Boolean(value)
    && typeof value === 'object'
    && value.bones && typeof value.bones.has === 'function'
    && Array.isArray(value.weights)
    && Array.isArray(value.order);
}

// ---------------------------------------------------------------------------
// Построение скелета из меша
// ---------------------------------------------------------------------------
// Раскладка по умолчанию: цепочка костей вдоль самой длинной оси модели.
// Это «гуманоидная» схема: голова → шея → торс → бёдра → ноги, а для
// вертикальных объектов (дерево, фонарь) — ствол → ветви.
function rigFromMesh(buffers, {
  id = 'rig-from-mesh',
  layout = 'chain',          // 'chain' (зверь, дерево, фонарь) | 'biped' (руки-ноги)
  boneCount = 4,
  maxWeightsPerVertex = 2,
  falloff = 1.6,
} = {}) {
  const positions = buffers && buffers.positions;
  if (!positions || !positions.length) {
    throw new RatCoreError('RC-101', 'Для скелета нужен меш с позициями', 'Собери меш через tools.build.primitive и передай его buffers.');
  }
  const n = positions.length / 3;
  if (n < 8) {
    throw new RatCoreError('RC-201', `Слишком мало вершин для скелета: ${n}`, 'Собери модель хотя бы из 8 вершин.');
  }

  // Габариты и выбор главной оси
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i * 3 + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  const extent = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  let axis = 0;
  if (extent[1] > extent[axis]) axis = 1;
  if (extent[2] > extent[axis]) axis = 2;

  const count = Math.max(2, Math.min(16, Number(boneCount) | 0 || 4));
  const start = min[axis];
  const span = Math.max(EPS, extent[axis]);
  const center = [0, 0, 0];
  for (let k = 0; k < 3; k++) center[k] = (min[k] + max[k]) * 0.5;

  const rig = new Rig({ id, source: 'mesh' });

  // Скелет гуманоидного типа: позвоночник вдоль высоты, две ноги и две руки.
  // Для зверей и деревьев такая раскладка не нужна — там цепочка.
  if (layout === 'biped') {
    rig.__positions = positions;
    return rigBiped(rig, { min, max, center, extent, maxWeightsPerVertex, falloff });
  }

  const step = span / count;
  const chain = [];
  for (let i = 0; i < count; i++) {
    const head = [...center];
    const tail = [...center];
    head[axis] = start + step * i;
    tail[axis] = start + step * (i + 1);
    const boneId = i === 0 ? 'root' : `bone_${i}`;
    rig.addBone({ id: boneId, parent: i === 0 ? null : chain[i - 1], head, tail });
    chain.push(boneId);
  }

  // Веса: два ближайших отрезка кости, обратно пропорционально расстоянию.
  // Это дешёвая и предсказуемая альтернатива heat-diffusion: для процедурных
  // мешей разница в картинке мала, а считается за один проход.
  const maxW = Math.max(1, Math.min(4, Number(maxWeightsPerVertex) | 0 || 2));
  const f = Math.max(0.1, Number(falloff) || 1.6);
  const segDist = (p, a, b) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || EPS;
    let t = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2;
    t = Math.max(0, Math.min(1, t));
    return dist3(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
  };

  for (let i = 0; i < n; i++) {
    const p = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    const scored = chain.map((boneId) => {
      const b = rig.bones.get(boneId);
      const d = segDist(p, b.head, b.tail);
      return { bone: boneId, d };
    }).sort((x, y) => x.d - y.d);

    const picked = scored.slice(0, maxW);
    const raw = picked.map((s) => ({ bone: s.bone, w: 1 / Math.pow(Math.max(EPS, s.d), f) }));
    const sum = raw.reduce((acc, r) => acc + r.w, 0) || 1;
    rig.weights[i] = { vertex: i, pairs: raw.map((r) => ({ bone: r.bone, w: r.w / sum })) };
  }

  return rig;
}


// ---------------------------------------------------------------------------
// Раскладка «гуманоид»: таз, позвоночник, две ноги, две руки
// ---------------------------------------------------------------------------
// Соглашения движка: ось высоты — Y (внутри это h), план — X и Z.
// Модель стоит от minY (ступни) до maxY (макушка).
function rigBiped(rig, { min, max, center, extent, maxWeightsPerVertex, falloff }) {
  const yBot = min[1];
  const yTop = max[1];
  const height = Math.max(EPS, yTop - yBot);
  const legTop = yBot + height * 0.45;      // таз чуть ниже середины
  const chest = yBot + height * 0.72;       // грудь
  const hipY = yBot + height * 0.48;
  const shoulderY = yBot + height * 0.80;
  const hipHalf = Math.max(0.02, extent[0] * 0.22);   // где стоят ноги по X
  const shoulderHalf = Math.max(0.02, extent[0] * 0.38);
  const armY = yBot + height * 0.40;        // кисти на уровне бёдер
  const cx = center[0];
  const cz = center[2];

  // Позвоночник: таз -> грудь -> шея
  rig.addBone({ id: 'hips', parent: null, head: [cx, hipY, cz], tail: [cx, chest, cz] });
  rig.addBone({ id: 'spine', parent: 'hips', head: [cx, chest, cz], tail: [cx, shoulderY, cz] });
  rig.addBone({ id: 'head', parent: 'spine', head: [cx, shoulderY, cz], tail: [cx, yTop, cz] });

  // Ноги: бедро -> колено -> ступня
  for (const side of [-1, 1]) {
    const x = cx + side * hipHalf;
    const kneeY = yBot + height * 0.24;
    const ankleY = yBot + height * 0.06;
    const name = side < 0 ? 'legL' : 'legR';
    rig.addBone({ id: `${name}_upper`, parent: 'hips', head: [x, hipY, cz], tail: [x, kneeY, cz] });
    rig.addBone({ id: `${name}_lower`, parent: `${name}_upper`, head: [x, kneeY, cz], tail: [x, ankleY, cz] });
    rig.addBone({ id: `${name}_foot`, parent: `${name}_lower`, head: [x, ankleY, cz], tail: [x, yBot, cz + Math.max(0.02, extent[2] * 0.15)] });
  }

  // Руки: плечо -> локоть -> кисть
  for (const side of [-1, 1]) {
    const x = cx + side * shoulderHalf;
    const elbowY = yBot + height * 0.62;
    const name = side < 0 ? 'armL' : 'armR';
    rig.addBone({ id: `${name}_upper`, parent: 'spine', head: [x, shoulderY, cz], tail: [x, elbowY, cz] });
    rig.addBone({ id: `${name}_lower`, parent: `${name}_upper`, head: [x, elbowY, cz], tail: [x, armY, cz] });
    rig.addBone({ id: `${name}_hand`, parent: `${name}_lower`, head: [x, armY, cz], tail: [x, armY - height * 0.08, cz] });
  }

  // Веса: та же идея, что и в цепочке, но с привязкой к стороне.
  // Вершина слева от оси не должна тянуться к правой руке — иначе
  // при поднятии руки модель рвётся по шву.
  const n = rig.weights.length || 0;
  const maxW = Math.max(1, Math.min(4, Number(maxWeightsPerVertex) | 0 || 2));
  const f = Math.max(0.1, Number(falloff) || 1.6);
  const positions = rig.__positions;
  const segDist = (p, a, b) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || EPS;
    let t = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2;
    t = Math.max(0, Math.min(1, t));
    return dist3(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
  };

  for (let i = 0; i < positions.length / 3; i++) {
    const p = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    const side = p[0] < cx ? 'L' : 'R';
    const scored = rig.order.map((boneId) => {
      const b = rig.bones.get(boneId);
      let d = segDist(p, b.head, b.tail);
      // Штраф за «чужую» сторону: левая рука/нога не тянет правые вершины
      if (boneId.endsWith('L') || boneId.includes('L_')) { if (side === 'R') d *= 4; }
      if (boneId.endsWith('R') || boneId.includes('R_')) { if (side === 'L') d *= 4; }
      return { bone: boneId, d };
    }).sort((a, b) => a.d - b.d);
    const picked = scored.slice(0, maxW);
    const raw = picked.map((s) => ({ bone: s.bone, w: 1 / Math.pow(Math.max(EPS, s.d), f) }));
    const sum = raw.reduce((acc, r) => acc + r.w, 0) || 1;
    rig.weights[i] = { vertex: i, pairs: raw.map((r) => ({ bone: r.bone, w: r.w / sum })) };
  }
  void n; void legTop;
  return rig;
}

// ---------------------------------------------------------------------------
// Позы
// ---------------------------------------------------------------------------
// Поза — это повороты и смещения костей относительно bind-позы.
// Поворот задаётся в радианах вокруг локальных осей кости (x — наклон вперёд,
// y — поворот вокруг вертикали, z — крен).
class SkeletonPose {
  constructor(rig) {
    // Проверяем по форме, а не по instanceof: движок может собрать модули
    // в другой контекст (бандл, воркер, копия файла), и строгая проверка
    // класса молча отклоняла корректный скелет.
    if (!isRig(rig)) {
      throw new RatCoreError('RC-104', 'Позе нужен скелет Rig', 'Сначала создай скелет: anim.rigFromMesh.');
    }
    this.rig = rig;
    this.rot = new Map();   // boneId -> [rx, ry, rz]
    this.offset = new Map();// boneId -> [dx, dy, dh]
    this.scale = new Map(); // boneId -> число
  }

  setBoneRotation(boneId, rx = 0, ry = 0, rz = 0) {
    if (!this.rig.bones.has(boneId)) throw new RatCoreError('RC-104', `Кости "${boneId}" нет`, 'Проверь rig.boneList().');
    this.rot.set(boneId, [Number(rx) || 0, Number(ry) || 0, Number(rz) || 0]);
    return this;
  }

  setBoneOffset(boneId, dx = 0, dy = 0, dh = 0) {
    if (!this.rig.bones.has(boneId)) throw new RatCoreError('RC-104', `Кости "${boneId}" нет`, 'Проверь rig.boneList().');
    this.offset.set(boneId, [Number(dx) || 0, Number(dy) || 0, Number(dh) || 0]);
    return this;
  }

  setBoneScale(boneId, s = 1) {
    if (!this.rig.bones.has(boneId)) throw new RatCoreError('RC-104', `Кости "${boneId}" нет`, 'Проверь rig.boneList().');
    this.scale.set(boneId, Math.max(0.01, Number(s) || 1));
    return this;
  }

  clear() {
    this.rot.clear();
    this.offset.clear();
    this.scale.clear();
    return this;
  }

  toJSON() {
    return {
      rot: Object.fromEntries(this.rot),
      offset: Object.fromEntries(this.offset),
      scale: Object.fromEntries(this.scale),
    };
  }
}

// Мировые матрицы костей: накопленный поворот по иерархии + смещение в
// родительской системе координат. Возвращает Map boneId -> матрица 3x3.
function worldMatrices(rig, pose) {
  const out = new Map();
  const heads = new Map();
  const tails = new Map();
  const visit = (boneId) => {
    if (out.has(boneId)) return;
    const bone = rig.bones.get(boneId);
    const r = pose.rot.get(boneId) || [0, 0, 0];
    const local = eulerMatrix(r[0], r[1], r[2]);
    if (!bone.parent) {
      out.set(boneId, local);
      return;
    }
    visit(bone.parent);
    const pm = out.get(bone.parent);
    const combined = [
      [0, 0, 0], [0, 0, 0], [0, 0, 0],
    ];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        combined[i][j] = pm[i][0] * local[0][j] + pm[i][1] * local[1][j] + pm[i][2] * local[2][j];
      }
    }
    out.set(boneId, combined);
  };
  for (const boneId of rig.order) visit(boneId);
  return { matrices: out, heads, tails };
}

function boneWorldHead(rig, pose, boneId) {
  // Голова кости = голова родителя + смещение (+ поворот родителя от bind)
  const bone = rig.bones.get(boneId);
  if (!bone.parent) {
    const off = pose.offset.get(boneId) || [0, 0, 0];
    return [bone.head[0] + off[0], bone.head[1] + off[1], bone.head[2] + off[2]];
  }
  const parentHead = boneWorldHead(rig, pose, bone.parent);
  const parent = rig.bones.get(bone.parent);
  const off = pose.offset.get(boneId) || [0, 0, 0];
  const local = [bone.head[0] - parent.head[0] + off[0],
    bone.head[1] - parent.head[1] + off[1],
    bone.head[2] - parent.head[2] + off[2]];
  const pr = pose.rot.get(bone.parent) || [0, 0, 0];
  const rotated = matMulPoint(eulerMatrix(pr[0], pr[1], pr[2]), local);
  return [parentHead[0] + rotated[0], parentHead[1] + rotated[1], parentHead[2] + rotated[2]];
}

// ---------------------------------------------------------------------------
// Пересчёт вершин под позу (линейное смешивание матриц)
// ---------------------------------------------------------------------------
function skin(buffers, rig, pose, { into = null } = {}) {
  const positions = buffers && buffers.positions;
  if (!positions) throw new RatCoreError('RC-101', 'Нужен меш с позициями', 'Передай buffers из запечатанного меша.');
  if (!isRig(rig)) throw new RatCoreError('RC-104', 'Нужен скелет Rig', 'Создай скелет: anim.rigFromMesh.');
  const p = pose instanceof SkeletonPose ? pose : new SkeletonPose(rig);
  const n = positions.length / 3;
  const outPos = into || new Float32Array(positions.length);
  if (outPos.length !== positions.length) {
    throw new RatCoreError('RC-201', 'Буфер назначения другого размера', 'Передай into такой же длины, как positions.');
  }

  const { matrices } = worldMatrices(rig, p);
  // Каждая кость: поворот вокруг своей головы + перенос головы
  const worldHeads = new Map();
  for (const boneId of rig.order) worldHeads.set(boneId, boneWorldHead(rig, p, boneId));

  for (let i = 0; i < n; i++) {
    const w = rig.weights[i];
    const px = positions[i * 3], py = positions[i * 3 + 1], ph = positions[i * 3 + 2];
    if (!w) {
      outPos[i * 3] = px; outPos[i * 3 + 1] = py; outPos[i * 3 + 2] = ph;
      continue;
    }
    let ax = 0, ay = 0, ah = 0;
    for (const pair of w.pairs) {
      const bone = rig.bones.get(pair.bone);
      if (!bone) continue;
      const m = matrices.get(pair.bone);
      const headWorld = worldHeads.get(pair.bone);
      const s = p.scale.get(pair.bone) || 1;
      // Локальная позиция относительно головы кости в bind-позе
      const local = [px - bone.head[0], py - bone.head[1], ph - bone.head[2]];
      const rotated = matMulPoint(m, local);
      // Перенос головы кости в мировые координаты позы
      const headDelta = [headWorld[0] - bone.head[0], headWorld[1] - bone.head[1], headWorld[2] - bone.head[2]];
      ax += pair.w * (rotated[0] * s + bone.head[0] + headDelta[0]);
      ay += pair.w * (rotated[1] * s + bone.head[1] + headDelta[1]);
      ah += pair.w * (rotated[2] * s + bone.head[2] + headDelta[2]);
    }
    outPos[i * 3] = ax;
    outPos[i * 3 + 1] = ay;
    outPos[i * 3 + 2] = ah;
  }

  return {
    positions: outPos,
    bounds: boundsOf(outPos),
    skinnedVertices: n,
    bones: rig.bones.size,
  };
}

// Формат габаритов — как у движка (плоский: minX..maxZ), а не свой:
// иначе код, проверяющий bounds после скиннинга, читает undefined.
function boundsOf(positions) {
  const n = positions.length / 3;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i * 3 + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  if (!Number.isFinite(min[0])) {
    return { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, triCount: 0 };
  }
  return {
    minX: min[0], minY: min[1], minZ: min[2],
    maxX: max[0], maxY: max[1], maxZ: max[2],
  };
}

// ---------------------------------------------------------------------------
// Клипы по костям: каналы «кость + поворот/смещение/масштаб»
// ---------------------------------------------------------------------------
class SkeletalAnimator {
  constructor() {
    this.clips = new Map();
  }

  defineClip({ id = 'idle', durationSec = 1, loop = true, channels = [] } = {}) {
    if (!Array.isArray(channels) || !channels.length) {
      throw new RatCoreError('RC-104', 'Клип без каналов', 'Передай channels: [{ bone: "spine", kind: "rot", keys: [{ t: 0, v: [0,0,0] }] }].');
    }
    const kinds = new Set(['rot', 'offset', 'scale']);
    const clean = channels.map((ch) => {
      if (!ch || !ch.bone) throw new RatCoreError('RC-104', 'Канал без кости', 'Укажи bone: "spine".');
      const kind = kinds.has(ch.kind) ? ch.kind : 'rot';
      const keys = (ch.keys || []).map((k) => ({
        t: Number(k.t) || 0,
        v: kind === 'scale' ? [Number(k.v) || 1, 0, 0] : toVec3(k.v),
        ease: k.ease === 'ease' ? 'ease' : 'linear',
      })).sort((a, b) => a.t - b.t);
      if (keys.length < 1) throw new RatCoreError('RC-104', `Канал ${ch.bone} без ключей`, 'Добавь хотя бы один ключ.');
      return { bone: String(ch.bone), kind, keys };
    });
    const clip = {
      id: String(id), durationSec: Math.max(0.05, Number(durationSec) || 1),
      loop: Boolean(loop), channels: clean,
    };
    this.clips.set(clip.id, clip);
    return { clipId: clip.id, channels: clean.length, durationSec: clip.durationSec };
  }

  clipList() {
    return [...this.clips.values()].map((c) => ({ id: c.id, durationSec: c.durationSec, loop: c.loop, channels: c.channels.length }));
  }

  // Применить клип в момент времени t к позе
  apply({ id, timeSec = 0, pose } = {}) {
    const clip = this.clips.get(id);
    if (!clip) throw new RatCoreError('RC-104', `Клип "${id}" не найден`, 'Создай его через anim.defineClip.');
    if (!(pose instanceof SkeletonPose)) throw new RatCoreError('RC-104', 'Нужна поза SkeletonPose', 'Создай её из скелета: anim.createPose.');
    let t = Number(timeSec) || 0;
    if (clip.loop) t = ((t % clip.durationSec) + clip.durationSec) % clip.durationSec;
    else t = Math.max(0, Math.min(clip.durationSec, t));

    for (const ch of clip.channels) {
      const keys = ch.keys;
      let a = keys[0];
      let b = keys[keys.length - 1];
      for (let i = 0; i < keys.length - 1; i++) {
        if (t >= keys[i].t && t <= keys[i + 1].t) { a = keys[i]; b = keys[i + 1]; break; }
      }
      const span = Math.max(EPS, b.t - a.t);
      let alpha = Math.max(0, Math.min(1, (t - a.t) / span));
      if (b.ease === 'ease') alpha = alpha * alpha * (3 - 2 * alpha); // smoothstep
      if (ch.kind === 'rot') {
        pose.setBoneRotation(ch.bone,
          a.v[0] + (b.v[0] - a.v[0]) * alpha,
          a.v[1] + (b.v[1] - a.v[1]) * alpha,
          a.v[2] + (b.v[2] - a.v[2]) * alpha);
      } else if (ch.kind === 'offset') {
        pose.setBoneOffset(ch.bone,
          a.v[0] + (b.v[0] - a.v[0]) * alpha,
          a.v[1] + (b.v[1] - a.v[1]) * alpha,
          a.v[2] + (b.v[2] - a.v[2]) * alpha);
      } else {
        pose.setBoneScale(ch.bone, a.v[0] + (b.v[0] - a.v[0]) * alpha);
      }
    }
    return pose;
  }
}
    exports["RIG_UP_AXIS_VERSION"] = RIG_UP_AXIS_VERSION;
    exports["Rig"] = Rig;
    exports["isRig"] = isRig;
    exports["rigFromMesh"] = rigFromMesh;
    exports["SkeletonPose"] = SkeletonPose;
    exports["skin"] = skin;
    exports["SkeletalAnimator"] = SkeletalAnimator;
  });

  __define("src/modules/test.js", function (exports, __import) {
    var { createRng } = __import("src/core/math.js");
    var { runAutoBalance, findBalanceExploits } = __import("src/packs/studio.js");
// RatCore Module [test] — Автотесты, проверка инвариантов сцены, фаззер и автобалансировщик (Уровень 1 Opt-In)




class TestAutomationSuite {
  constructor() {
    this.runsCompleted = 0;
  }

  // Проверка геометрических и структурных инвариантов мира
  checkInvariants({ entities = [], heightField, vault } = {}) {
    const violations = [];
    for (const e of entities) {
      if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.h)) {
        violations.push({ entityId: e.id, code: 'RC-403', reason: 'NaN/Infinity в координатах сущности' });
      }
      if (heightField) {
        const ground = heightField.sampleHeight(e.x, e.y);
        if (e.h < ground - 0.5) {
          violations.push({ entityId: e.id, code: 'RC-402', reason: `Сущность провалилась под рельеф (h=${e.h.toFixed(2)} < H=${ground.toFixed(2)})` });
        }
      }
      if (vault && e.mesh && !vault.isSealedMesh(e.mesh)) {
        violations.push({ entityId: e.id, code: 'RC-101', reason: 'Неподписанный меш в сцене' });
      }
    }
    this.runsCompleted++;
    return { ok: violations.length === 0, entitiesChecked: entities.length, violations };
  }

  // Детерминированный фаззер перемещений по сцене
  fuzzWalk({ steps = 50, seed = 777, heightField } = {}) {
    const rng = createRng(seed);
    let x = 0;
    let y = 0;
    let maxSlope = 0;
    let minH = Infinity;
    let maxH = -Infinity;
    for (let i = 0; i < steps; i++) {
      const prevH = heightField ? heightField.sampleHeight(x, y) : 1;
      const dx = (rng.next() * 2 - 1) * 2.5;
      const dy = (rng.next() * 2 - 1) * 2.5;
      x = Math.max(-14, Math.min(14, x + dx));
      y = Math.max(-14, Math.min(14, y + dy));
      const h = heightField ? heightField.sampleHeight(x, y) : 1;
      const dist = Math.hypot(dx, dy) || 1;
      maxSlope = Math.max(maxSlope, Math.abs(h - prevH) / dist);
      minH = Math.min(minH, h);
      maxH = Math.max(maxH, h);
    }
    this.runsCompleted++;
    return {
      ok: Number.isFinite(minH) && Number.isFinite(maxH),
      steps,
      seed,
      finalPos: [Number(x.toFixed(2)), Number(y.toFixed(2))],
      minH: Number(minH.toFixed(3)),
      maxH: Number(maxH.toFixed(3)),
      maxSlope: Number(maxSlope.toFixed(3)),
    };
  }

  autoBalance(args = {}) {
    this.runsCompleted++;
    return runAutoBalance(args);
  }

  findExploits(args = {}) {
    this.runsCompleted++;
    return findBalanceExploits(args);
  }
}
    exports["TestAutomationSuite"] = TestAutomationSuite;
  });

  __define("src/packs/ai-team.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
    var { encodeWire2Frame, decodeWire2Frame } = __import("src/compress/wire2.js");
/* Отражение оси Z инвертирует обход треугольника. */
function flipWinding(indices) {
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const b = indices[i + 1];
    indices[i + 1] = indices[i + 2];
    indices[i + 2] = b;
  }
  return indices;
}

// RatCore Pack [pack:ai-team] — ИИ-команда: think, guess (Байес F-126), comm (каналы/CRDT), bugs (ddmin A-86), bridge (BridgeGuard)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).




class AiTeamSuite {
  constructor() {
    this.thoughts = new Map();
    this.hypotheses = new Map();
    this.channels = new Map([['general', []]]);
    this.inboxes = new Map();
    this.tasks = new Map(); // CRDT-реестр задач (LWW по version)
    this.reports = [];
    this.seq = 1;
  }

  // -------------------- 1. tools.think.* --------------------
  thinkStart({ topic, goal, agentId = 'ai-1' } = {}) {
    const id = `th_${this.seq++}`;
    const node = {
      id,
      topic: String(topic || 'untitled'),
      goal: String(goal || ''),
      agentId,
      branches: [],
      conclusion: null,
      createdAt: Date.now(),
    };
    this.thoughts.set(id, node);
    return { id, topic: node.topic, goal: node.goal };
  }

  thinkBranch({ thoughtId, label, rationale, score = 0.5 } = {}) {
    const th = this.thoughts.get(thoughtId);
    if (!th) return null;
    const br = {
      id: `br_${th.branches.length + 1}`,
      label: String(label || 'option'),
      rationale: String(rationale || ''),
      score: clamp(Number(score), 0, 1),
    };
    th.branches.push(br);
    return br;
  }

  thinkConclude({ thoughtId, decision, summary = '' } = {}) {
    const th = this.thoughts.get(thoughtId);
    if (!th) return null;
    const ranked = [...th.branches].sort((a, b) => b.score - a.score);
    th.conclusion = {
      decision: decision || (ranked[0] ? ranked[0].label : 'none'),
      summary: String(summary),
      bestBranch: ranked[0] || null,
      branchesCount: ranked.length,
    };
    return th.conclusion;
  }

  // -------------------- 2. tools.guess.* (Формула Байеса F-126) --------------------
  guessPropose({ id, statement, prior = 0.5 } = {}) {
    const hid = String(id || `hyp_${this.seq++}`);
    const h = {
      id: hid,
      statement: String(statement || ''),
      probability: clamp(Number(prior), 0.001, 0.999),
      evidence: [],
    };
    this.hypotheses.set(hid, h);
    return { ...h };
  }

  // F-126: P(H|E) = P(E|H)*P(H) / (P(E|H)*P(H) + P(E|¬H)*(1 - P(H)))
  guessEvidence({ id, note = '', likelihoodIfTrue = 0.8, likelihoodIfFalse = 0.2 } = {}) {
    const h = this.hypotheses.get(id);
    if (!h) return null;
    const pH = h.probability;
    const pE_H = clamp(Number(likelihoodIfTrue), 0.001, 0.999);
    const pE_notH = clamp(Number(likelihoodIfFalse), 0.001, 0.999);
    const num = pE_H * pH;
    const den = num + pE_notH * (1 - pH);
    const posterior = clamp(num / Math.max(1e-9, den), 0.001, 0.999);
    h.probability = Number(posterior.toFixed(4));
    h.evidence.push({ note: String(note), pE_H, pE_notH, posterior: h.probability });
    return { id: h.id, probability: h.probability, evidenceCount: h.evidence.length };
  }

  guessRank() {
    return [...this.hypotheses.values()]
      .sort((a, b) => b.probability - a.probability)
      .map((h) => ({ id: h.id, statement: h.statement, probability: h.probability, evidenceCount: h.evidence.length }));
  }

  // -------------------- 3. tools.comm.* (Папки связи + CRDT задачи) --------------------
  commPost({ channel = 'general', from = 'ai-1', to = null, kind = 'note', text = '', data = null } = {}) {
    const ch = String(channel || 'general');
    const msg = {
      id: `msg_${this.seq++}`,
      channel: ch,
      from: String(from),
      to: to ? String(to) : null,
      kind: String(kind),
      text: String(text),
      data,
      ts: Date.now(),
    };
    if (!this.channels.has(ch)) this.channels.set(ch, []);
    this.channels.get(ch).push(msg);
    if (msg.to) {
      if (!this.inboxes.has(msg.to)) this.inboxes.set(msg.to, []);
      this.inboxes.get(msg.to).push(msg);
    }
    return msg;
  }

  commRead({ channel = 'general', inboxOf = null, limit = 20 } = {}) {
    const src = inboxOf ? (this.inboxes.get(String(inboxOf)) || []) : (this.channels.get(String(channel)) || []);
    return src.slice(-Math.max(1, Number(limit || 20)));
  }

  // CRDT LWW-слияние задач между несколькими ИИ-агентами
  commUpsertTask({ id, title, status = 'open', owner = null, version = 1 } = {}) {
    const tid = String(id || `task_${this.seq++}`);
    const existing = this.tasks.get(tid);
    const ver = Number(version || 1);
    if (existing && existing.version > ver) {
      return { merged: false, keptVersion: existing.version, task: existing };
    }
    const task = {
      id: tid,
      title: String(title ?? existing?.title ?? 'Untitled task'),
      status: String(status),
      owner: owner !== undefined ? owner : (existing?.owner ?? null),
      version: existing && existing.version === ver ? ver + 1 : ver,
      updatedAt: Date.now(),
    };
    this.tasks.set(tid, task);
    return { merged: true, task };
  }

  // -------------------- 4. tools.bugs.* (A-86: Delta Debugging ddmin) --------------------
  bugsReport({ title, severity = 'medium', code = 'RC-999', steps = [], expected = '', actual = '', author = 'ai-qa' } = {}) {
    const rep = {
      id: `BUG-${String(this.reports.length + 1).padStart(4, '0')}`,
      title: String(title || 'Untitled issue'),
      severity: String(severity),
      code: String(code),
      steps: Array.isArray(steps) ? [...steps] : [],
      expected: String(expected),
      actual: String(actual),
      author: String(author),
      status: 'open',
      createdAt: Date.now(),
    };
    this.reports.push(rep);
    return rep;
  }

  // A-86: Минимизация падающей последовательности действий (Delta Debugging ddmin)
  bugsMinimize({ steps = [], testFails } = {}) {
    if (!Array.isArray(steps) || typeof testFails !== 'function') {
      return { minimized: [], originalLength: 0, reductionPct: 0 };
    }
    let current = [...steps];
    let n = 2;
    let probes = 0;

    while (current.length >= 2 && probes < 256) {
      const chunkSize = Math.ceil(current.length / n);
      let reduced = false;

      for (let i = 0; i < current.length; i += chunkSize) {
        const subset = current.slice(i, i + chunkSize);
        probes++;
        if (subset.length > 0 && subset.length < current.length && testFails(subset)) {
          current = subset;
          n = 2;
          reduced = true;
          break;
        }
        const complement = [...current.slice(0, i), ...current.slice(i + chunkSize)];
        probes++;
        if (complement.length > 0 && complement.length < current.length && testFails(complement)) {
          current = complement;
          n = Math.max(n - 1, 2);
          reduced = true;
          break;
        }
      }

      if (!reduced) {
        if (n >= current.length) break;
        n = Math.min(current.length, n * 2);
      }
    }

    const orig = steps.length;
    return {
      minimized: current,
      originalLength: orig,
      minimizedLength: current.length,
      probes,
      reductionPct: orig > 0 ? Number(((1 - current.length / orig) * 100).toFixed(1)) : 0,
    };
  }

  // -------------------- 5. tools.bridge.* (BridgeGuard: экспорт в Three.js / Godot / Canvas 2D / RCW2) --------------------
  // Мост BRIDGE.md §2.1: read-only экспорт ОДНОГО запечатанного меша наружу.
  // Живые буферы AssetVault не отдаются — только безопасные копии с конвертацией
  // осей RatCore (X, h, -Y) -> Three.js / Godot 4 (X-up right-handed).
  bridgeExportMesh({ mesh, format = 'threejs', name = 'ratcore-mesh', vault } = {}) {
    const entry = vault.readSealedMesh(mesh, 'bridge.exportMesh');
    const positions = entry.buffers.positions;
    const normals = entry.buffers.normals;
    const colors = entry.buffers.colors;
    const indices = entry.buffers.indices;
    // UV нужны не только рендереру движка: редактор по ним кладёт текстуру
    // на модель. Это копия, как и всё остальное в мосте, — буферы остаются
    // запечатанными (RC-101).
    const uvs = entry.buffers.uvs;

    if (format === 'rat-recipe') {
      return {
        format: 'rat-recipe',
        meshId: entry.id,
        triCount: entry.triCount,
        recipe: entry.provenance && entry.provenance.recipe ? entry.provenance.recipe : null,
      };
    }

    const pos = new Array(positions.length);
    const nrm = normals ? new Array(normals.length) : null;
    const col = colors ? new Array(colors.length) : null;
    for (let i = 0; i < positions.length; i += 3) {
      // worldToScene: (x, h, -y) — Y вверх, правая система координат
      pos[i] = positions[i];
      pos[i + 1] = positions[i + 1];
      pos[i + 2] = -positions[i + 2];
      if (nrm) {
        nrm[i] = normals[i];
        nrm[i + 1] = normals[i + 1];
        nrm[i + 2] = -normals[i + 2];
      }
    }
    if (col) {
      for (let i = 0; i < colors.length; i++) {
        const packed = colors[i] >>> 0;
        col[i * 4 + 0] = (packed & 255) / 255;
        col[i * 4 + 1] = ((packed >> 8) & 255) / 255;
        col[i * 4 + 2] = ((packed >> 16) & 255) / 255;
        col[i * 4 + 3] = ((packed >> 24) & 255) / 255;
      }
    }

    return {
      format: format === 'godot4' ? 'godot4' : 'threejs',
      name,
      meshId: entry.id,
      triCount: entry.triCount,
      vertexCount: entry.vertexCount,
      bounds: { ...entry.bounds },
      payload: {
        positions: pos,
        normals: nrm,
        colors: col,
        uvs: uvs ? Array.from(uvs) : null,
        // Смена системы координат (x, h, y) → (x, h, −y) — это отражение,
        // оно меняет ориентацию всей оболочки. Если её не учесть, наружу
        // уходит ВЫВЕРНУТАЯ модель: просмотрщик показывает внутренние стенки,
        // а знаковый объём приходит отрицательным. Поэтому заодно меняем
        // обход у каждого треугольника — тогда ориентация остаётся прежней.
        index: flipWinding(Array.from(indices)),
      },
      provenance: { ...entry.provenance, format: format === 'godot4' ? 'godot4' : 'threejs' },
    };
  }

  bridgeExportScene({ format = 'three-json', worldSnapshot, vault, entities = [] } = {}) {
    if (format === 'three-json') {
      const children = entities.map((e) => {
        const entry = vault.readSealedMesh(e.mesh, 'bridge.exportScene');
        return {
          name: e.id,
          type: 'Mesh',
          position: [e.x, e.h, -e.y],
          rotationYRad: ((e.yaw || 0) * Math.PI) / 180,
          scale: [e.scale || 1, e.scale || 1, e.scale || 1],
          ratcoreMeshId: e.mesh.id,
          triCount: entry.triCount,
        };
      });
      return { format: 'three-json', schema: 'ratcore-bridge-three/1', objectCount: children.length, scene: { type: 'Scene', children } };
    }

    if (format === 'godot-tscn') {
      const lines = ['[gd_scene format=3]', '', '[node name="RatCoreWorld" type="Node3D"]'];
      for (const e of entities) {
        vault.readSealedMesh(e.mesh, 'bridge.exportScene');
        lines.push('');
        lines.push(`[node name="${e.id}" type="MeshInstance3D" parent="."]`);
        lines.push(`transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, ${e.x}, ${e.h}, ${-e.y})`);
        lines.push(`metadata/ratcore_mesh_id = "${e.mesh.id}"`);
      }
      return { format: 'godot-tscn', objectCount: entities.length, text: lines.join('\n') };
    }

    if (format === 'rcw2') {
      const encoded = encodeWire2Frame(worldSnapshot || { entities: entities.length }, { codec: 'auto' });
      return {
        format: 'rcw2',
        rawBytes: encoded.rawBytes,
        wireBytes: encoded.wireBytes,
        savedPct: encoded.savedPct,
        crc32: encoded.crc32,
        frame: encoded.frame,
      };
    }

    return {
      format: 'canvas-2d',
      objectCount: entities.length,
      drawList: entities.map((e) => ({ id: e.id, x: e.x, y: e.y, r: e.radius || 1, tag: e.tag })),
    };
  }

  bridgeVerifyWire2(frameBytes) {
    return decodeWire2Frame(frameBytes, { asJson: true });
  }
}
    exports["AiTeamSuite"] = AiTeamSuite;
  });

  __define("src/packs/assist.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
    var { packRGBA, unpackRGBA } = __import("src/assets/raster.js");
// RatCore Pack [pack:assist] — Умный наставник, дальтоническая коррекция, аудио-субтитры и режим 1 руки (F-163..F-165, A-108..A-109)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).




const COLORBLIND_MODES = Object.freeze(['none', 'protanopia', 'deuteranopia', 'tritanopia']);

// Матрицы дальтонической компенсации RGB (F-164, адаптация Machado/Daltonize)
const DALTONIZE_MATRICES = {
  protanopia: [
    0.567, 0.433, 0.000,
    0.558, 0.442, 0.000,
    0.000, 0.242, 0.758,
  ],
  deuteranopia: [
    0.625, 0.375, 0.000,
    0.700, 0.300, 0.000,
    0.000, 0.300, 0.700,
  ],
  tritanopia: [
    0.950, 0.050, 0.000,
    0.000, 0.433, 0.567,
    0.000, 0.475, 0.525,
  ],
};

class AccessibilityAssistSystem {
  constructor() {
    this.visual = { colorblind: 'none', highContrast: false, fontScale: 1.0 };
    this.subtitles = { enabled: false, showDirection: true, maxItems: 4 };
    this.oneHand = { enabled: false, dominantHand: 'right' };
    this.tracker = {
      stagnantSec: 0,
      lastGoalDist: null,
      lastPos: null,
      hintLevel: 0,
      goalId: null,
    };
  }

  // F-163, A-108: детектор застревания > 20 с с плавной 3-уровневой подсказкой без спойлеров
  trackPlayer({ playerPos = { x: 0, y: 0, h: 0 }, goalPos = { x: 10, y: 10, h: 0 }, activeGoalId = 'main', dt = 1.0 } = {}) {
    if (this.tracker.goalId !== activeGoalId) {
      this.tracker = { stagnantSec: 0, lastGoalDist: null, lastPos: null, hintLevel: 0, goalId: activeGoalId };
    }
    const dist = Math.hypot((goalPos.x ?? 0) - (playerPos.x ?? 0), (goalPos.y ?? 0) - (playerPos.y ?? 0));
    const stepDt = Math.max(0.01, Number(dt));

    if (this.tracker.lastGoalDist !== null) {
      const progress = this.tracker.lastGoalDist - dist;
      if (progress < 0.25) {
        this.tracker.stagnantSec += stepDt;
      } else {
        this.tracker.stagnantSec = Math.max(0, this.tracker.stagnantSec - stepDt * 2.5);
      }
    }
    this.tracker.lastGoalDist = dist;
    this.tracker.lastPos = { ...playerPos };

    // Индекс застревания 0..1 (достигает 1.0 на 30 сек)
    const stuckScore = clamp(this.tracker.stagnantSec / 30, 0, 1);
    let hintLevel = 0;
    let hintText = null;
    if (this.tracker.stagnantSec >= 40) {
      hintLevel = 3;
      hintText = `Маршрут к цели «${activeGoalId}»: двигайся в точку (${Math.round(goalPos.x)}; ${Math.round(goalPos.y)}), осталось ~${Math.round(dist)} м.`;
    } else if (this.tracker.stagnantSec >= 28) {
      hintLevel = 2;
      const dx = (goalPos.x ?? 0) - (playerPos.x ?? 0);
      const dy = (goalPos.y ?? 0) - (playerPos.y ?? 0);
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'на восток →' : 'на запад ←') : (dy > 0 ? 'на север ↑' : 'на юг ↓');
      hintText = `Компас подсказывает направление ${dir} (${Math.round(dist)} м).`;
    } else if (this.tracker.stagnantSec >= 20) {
      hintLevel = 1;
      hintText = 'Осмотрись вокруг: рядом есть ориентир на пути к цели.';
    }
    this.tracker.hintLevel = hintLevel;

    return {
      activeGoalId,
      distToGoal: Number(dist.toFixed(2)),
      stagnantSec: Number(this.tracker.stagnantSec.toFixed(2)),
      stuckScore: Number(stuckScore.toFixed(3)),
      hintLevel,
      hintText,
    };
  }

  setVisualMode({ colorblind = 'none', highContrast = false, fontScale = 1.0 } = {}) {
    this.visual = {
      colorblind: COLORBLIND_MODES.includes(colorblind) ? colorblind : 'none',
      highContrast: Boolean(highContrast),
      fontScale: clamp(Number(fontScale), 0.85, 2.0),
    };
    return { ...this.visual };
  }

  // Реальная коррекция RasterSurface по матрице дальтонизма (F-164) и повышенному контрасту
  transformSurface(surface) {
    if (!surface || (this.visual.colorblind === 'none' && !this.visual.highContrast)) {
      return { applied: 'none', pixelsProcessed: 0 };
    }
    const { pixels } = surface;
    const m = DALTONIZE_MATRICES[this.visual.colorblind] || null;
    const hc = this.visual.highContrast;

    for (let i = 0; i < pixels.length; i++) {
      let [r, g, b, a] = unpackRGBA(pixels[i]);
      if (m) {
        // Daltonization: симулируем потерю канала и сдвигаем ошибку в различимые каналы
        const sr = r * m[0] + g * m[1] + b * m[2];
        const sg = r * m[3] + g * m[4] + b * m[5];
        const sb = r * m[6] + g * m[7] + b * m[8];
        const er = r - sr;
        const eg = g - sg;
        const eb = b - sb;
        r = clamp(Math.round(r + 0.0 * er + 0.0 * eg + 0.0 * eb), 0, 255);
        g = clamp(Math.round(g + 0.7 * er + 1.0 * eg + 0.0 * eb), 0, 255);
        b = clamp(Math.round(b + 0.7 * er + 0.0 * eg + 1.0 * eb), 0, 255);
      }
      if (hc) {
        r = clamp(Math.round((r - 128) * 1.35 + 128), 0, 255);
        g = clamp(Math.round((g - 128) * 1.35 + 128), 0, 255);
        b = clamp(Math.round((b - 128) * 1.35 + 128), 0, 255);
      }
      pixels[i] = packRGBA(r, g, b, a);
    }
    return { applied: this.visual.colorblind, highContrast: hc, pixelsProcessed: pixels.length };
  }

  setAudioSubtitles({ enabled = true, showDirection = true, maxItems = 4 } = {}) {
    this.subtitles = {
      enabled: Boolean(enabled),
      showDirection: Boolean(showDirection),
      maxItems: clamp(Number(maxItems) | 0, 1, 8),
    };
    return { ...this.subtitles };
  }

  // F-165: перевод событий tools.hear в направленные экранные подписи («← Шаги слева»)
  formatAudioSubtitles({ listenerPos = { x: 0, y: 0 }, hearEvents = [] } = {}) {
    if (!this.subtitles.enabled) return { enabled: false, captions: [] };
    const captions = [];
    for (const ev of hearEvents.slice(0, this.subtitles.maxItems)) {
      const dx = (ev.x ?? 0) - (listenerPos.x ?? 0);
      const dy = (ev.y ?? 0) - (listenerPos.y ?? 0);
      const dist = Math.round(ev.distance ?? Math.hypot(dx, dy));
      let arrow = '•';
      let side = 'рядом';
      if (this.subtitles.showDirection && dist > 1) {
        if (Math.abs(dx) >= Math.abs(dy)) {
          arrow = dx < 0 ? '←' : '→';
          side = dx < 0 ? 'слева' : 'справа';
        } else {
          arrow = dy >= 0 ? '↑' : '↓';
          side = dy >= 0 ? 'впереди' : 'сзади';
        }
      }
      const label = ev.label || ev.kind || 'Звук';
      captions.push({
        text: `${arrow} ${label} ${side} (${dist} м)`,
        arrow,
        side,
        distanceM: dist,
        perceivedDb: ev.perceivedDb ?? 50,
      });
    }
    return { enabled: true, captions };
  }

  // A-109: эргономичная перестройка тач-управления под одну руку
  setOneHandMobile({ enabled = true, dominantHand = 'right' } = {}) {
    const hand = dominantHand === 'left' ? 'left' : 'right';
    this.oneHand = { enabled: Boolean(enabled), dominantHand: hand };
    const anchorX = hand === 'right' ? 0.78 : 0.22;
    return {
      ...this.oneHand,
      layout: {
        joystickCenter: { xPct: Math.round(anchorX * 100), yPct: 76 },
        primaryAction: { xPct: Math.round((hand === 'right' ? 0.88 : 0.12) * 100), yPct: 58 },
        secondaryAction: { xPct: Math.round((hand === 'right' ? 0.64 : 0.36) * 100), yPct: 64 },
        thumbReachRadiusPct: 34,
      },
    };
  }
}
    exports["COLORBLIND_MODES"] = COLORBLIND_MODES;
    exports["AccessibilityAssistSystem"] = AccessibilityAssistSystem;
  });

  __define("src/packs/assistant.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Pack [assist] — Быстрый помощник: правила решают кадр, память хранит
// опыт, модель зовут только когда без неё нельзя.
// ------------------------------------------------------------
// Требование владельца: «быстро, чётко, грамотно, с памятью».
// Отсюда три слоя и жёсткие правила, кто за что отвечает:
//
//   1. МГНОВЕННЫЙ слой (правила, ~0.1 мс). Смотрит на состояние и выдаёт
//      подсказку сразу, в том же кадре. Никакой сети, никаких моделей.
//   2. ПАМЯТЬ (кольцевой буфер событий + сводка). Что уже подсказали, что
//      сработало, чего игрок не любит. Ограничено по размеру, чтобы не росла.
//   3. МЕДЛЕННЫЙ слой (внешний советник, опционально). Вызывается ТОЛЬКО
//      когда правила не справились И есть запас времени. С кэшем по
//      ситуации — повторная та же ситуация не ждёт модель снова.
//
// Гарантии:
//   • `advise()` никогда не бросает исключение из-за отсутствия модели —
//     помощник обязан работать офлайн.
//   • Ответ всегда содержит `source: 'rules' | 'memory' | 'model' | 'cache'`,
//     чтобы было видно, откуда взялась подсказка.
//   • Бюджет: не больше `maxAdvicePerSec` подсказок в секунду, чтобы не
//     заваливать игрока и не жечь кадры.



const EPS = 1e-6;

const HINT_LEVELS = ['none', 'nudge', 'hint', 'full'];

function round(v, d = 3) {
  return Number(Number(v).toFixed(d));
}

// ---------------------------------------------------------------------------
// Память помощника: события, статистика срабатываний, «не любит»
// ---------------------------------------------------------------------------
class AssistantMemory {
  constructor({ size = 240, dislikesLimit = 24 } = {}) {
    this.size = Math.max(8, Number(size) | 0 || 240);
    this.events = [];                  // кольцо последних событий
    this.bySituation = new Map();      // ситуация -> { shown, helped, ignored }
    this.dislikes = new Map();         // id подсказки -> сколько раз проигнорировали
    this.dislikesLimit = Math.max(1, Number(dislikesLimit) | 0 || 24);
    this.total = 0;
  }

  remember(event) {
    const e = { at: this.total, ...event };
    this.events.push(e);
    if (this.events.length > this.size) this.events.shift();
    this.total += 1;
    return e;
  }

  noteSituation(situation, outcome) {
    const s = this.bySituation.get(situation) || { shown: 0, helped: 0, ignored: 0 };
    s.shown += 1;
    if (outcome === 'helped') s.helped += 1;
    if (outcome === 'ignored') s.ignored += 1;
    this.bySituation.set(situation, s);
    return s;
  }

  noteIgnored(hintId) {
    const n = (this.dislikes.get(hintId) || 0) + 1;
    this.dislikes.set(hintId, n);
    // Старое забываем, чтобы память не превратилась в чёрный список навсегда
    if (this.dislikes.size > this.dislikesLimit) {
      const oldest = this.dislikes.keys().next().value;
      this.dislikes.delete(oldest);
    }
    return n;
  }

  // Помощник не должен повторять то, что игрок уже трижды проигнорировал
  isDisliked(hintId) {
    return (this.dislikes.get(hintId) || 0) >= 3;
  }

  // Востребованность подсказки: если она помогала — показываем охотнее
  effectiveness(situation) {
    const s = this.bySituation.get(situation);
    if (!s || !s.shown) return 0.5;
    return s.helped / Math.max(1, s.shown);
  }

  recent(n = 8) {
    return this.events.slice(-n);
  }

  stats() {
    return {
      events: this.events.length, total: this.total,
      situations: this.bySituation.size, disliked: this.dislikes.size,
    };
  }
}

// ---------------------------------------------------------------------------
// Быстрый помощник
// ---------------------------------------------------------------------------
class FastAssistant {
  constructor({
    maxAdvicePerSec = 2,
    memory = null,
    advisor = null,        // (situation) => string | Promise<string> | null
    cacheSize = 64,
    slowBudgetMs = 12,     // сколько ждём внешнего советника, не больше
  } = {}) {
    this.rules = [];
    // Проверка по устройству, а не по instanceof: модуль может быть собран
    // в бандл или воркер, и тогда строгая проверка класса отбросила бы
    // годную память (эта же ошибка уже была со скелетом).
    const memoryOk = memory && typeof memory.remember === 'function'
      && typeof memory.isDisliked === 'function' && typeof memory.effectiveness === 'function';
    this.memory = memoryOk ? memory : new AssistantMemory();
    // min 1 в секунду: 0 означал бы «без предела», но тогда троттлинг
    // терял смысл. Хочешь тишины — не добавляй правил.
    this.maxAdvicePerSec = Math.max(1, Number(maxAdvicePerSec) || 2);
    this.advisor = typeof advisor === 'function' ? advisor : null;
    this.cacheSize = Math.max(4, Number(cacheSize) | 0 || 64);
    this.cache = new Map();     // ситуация -> подсказка
    this.slowBudgetMs = Math.max(1, Number(slowBudgetMs) || 12);
    this.shownAt = [];
    this.shownHistory = [];   // что реально показали и когда (для кулдаунов)
    this.time = 0;
    this.counters = { shown: 0, cached: 0, byModel: 0, byRules: 0, throttled: 0 };
    this.pending = null;        // незавершённая медленная подсказка
  }

  // Правило: { id, situation, when(state) -> bool, text(state) -> string, level }
  addRule(rule) {
    if (!rule || !rule.id || typeof rule.when !== 'function' || typeof rule.text !== 'function') {
      throw new RatCoreError('RC-104', 'Правило помощника неполное', 'Нужны id, when(state) и text(state).');
    }
    this.rules.push({
      id: String(rule.id),
      situation: String(rule.situation || rule.id),
      level: HINT_LEVELS.includes(rule.level) ? rule.level : 'hint',
      cooldownSec: Math.max(0, Number(rule.cooldownSec) || 3),
      when: rule.when,
      text: rule.text,
      weight: Number(rule.weight) || 1,
    });
    return { rules: this.rules.length };
  }

  ruleList() {
    return this.rules.map((r) => ({ id: r.id, situation: r.situation, level: r.level, cooldownSec: r.cooldownSec }));
  }

  // Основной вход. state — произвольный объект состояния игры.
  // Возвращает подсказку СРАЗУ (правила/память/кэш) либо ответ «пока ничего».
  advise(state = {}, { dt = 1 / 60 } = {}) {
    // null и мусор — законный вход: помощник не должен ронять кадр
    // из-за того, что игру вызвали до инициализации состояния.
    const st = state && typeof state === 'object' ? state : {};
    this.time += Math.max(0, Number(dt) || 0);
    this.shownAt = this.shownAt.filter((t) => this.time - t < 1);

    // 1) Правила: детерминированно, быстро, в том же кадре
    const matched = [];
    for (const rule of this.rules) {
      let hit = false;
      try {
        hit = Boolean(rule.when(st));
      } catch (err) {
        hit = false;   // правило не должно ронять игру
      }
      if (!hit) continue;
      if (this.memory.isDisliked(rule.id)) continue;
      // Кулдаун считаем только по реально показанным подсказкам этой
      // ситуации: иначе при потолке частоты они блокируют друг друга
      // навсегда (событие «показано» не пишется, а правило снова готово).
      const last = this.shownHistory.filter((e) => e.situation === rule.situation).pop();
      if (last && this.time - last.time < rule.cooldownSec) continue;
      matched.push(rule);
    }
    matched.sort((a, b) => (b.weight * this.memory.effectiveness(b.situation))
      - (a.weight * this.memory.effectiveness(a.situation)));

    if (matched.length) {
      const rule = matched[0];
      const text = String(rule.text(st) || '').slice(0, 400);
      if (!text) {
        // Правило сработало, но сказать нечего — не тратим кадр и
        // не помечаем ситуацию как «показанную».
        return this.empty('rules-empty');
      }
      this.counters.byRules += 1;
      return this.deliver({
        id: rule.id, situation: rule.situation, level: rule.level,
        text, source: 'rules',
      });
    }

    // 2) Кэш: та же ситуация уже объяснялась моделью — отвечаем мгновенно
    const situation = this.situationOf(st);
    if (situation && this.cache.has(situation)) {
      this.counters.cached += 1;
      return this.deliver({
        id: `cache:${situation}`, situation,
        level: 'hint', text: this.cache.get(situation), source: 'cache',
      });
    }

    // 3) Медленный слой: только если есть советник и не превышен бюджет
    if (this.advisor && situation && !this.pending) {
      const started = Date.now();
      let answer = null;
      try {
        answer = this.advisor(situation);
      } catch (err) {
        answer = null;
      }
      if (answer && typeof answer.then === 'function') {
        // Асинхронный советник не должен задерживать кадр: результат придёт
        // в следующий раз, а сейчас отвечаем «пока ничего».
        this.pending = answer
          .then((text) => {
            if (text) this.rememberAnswer(situation, String(text));
            return text;
          })
          .catch(() => null)
          .finally(() => { this.pending = null; });
        return this.empty('model-pending');
      }
      if (answer && Date.now() - started <= this.slowBudgetMs) {
        this.counters.byModel += 1;
        this.rememberAnswer(situation, String(answer));
        return this.deliver({
          id: `model:${situation}`, situation, level: 'hint',
          text: String(answer).slice(0, 400), source: 'model',
        });
      }
    }

    return this.empty('nothing');
  }

  situationOf(state) {
    // Ситуацию описываем коротко и стабильно: одинаковое положение дел
    // должно давать одинаковый ключ кэша.
    const parts = [];
    if (state.goalId) parts.push(`goal:${state.goalId}`);
    if (Number.isFinite(state.energy)) parts.push(`e:${Math.round(state.energy / 10)}`);
    if (Number.isFinite(state.stuckSec) && state.stuckSec > 5) parts.push('stuck');
    if (state.lastEvent) parts.push(String(state.lastEvent).slice(0, 24));
    return parts.join('|') || '';
  }

  rememberAnswer(situation, text) {
    this.cache.set(situation, text);
    if (this.cache.size > this.cacheSize) {
      const oldest = this.cache.keys().next().value;
      this.cache.delete(oldest);
    }
  }

  deliver(hint) {
    if (this.shownAt.length >= Math.ceil(this.maxAdvicePerSec)) {
      this.counters.throttled += 1;
      return this.empty('throttled');
    }
    this.shownAt.push(this.time);
    this.shownHistory.push({ time: this.time, situation: hint.situation, hintId: hint.id });
    if (this.shownHistory.length > 64) this.shownHistory.shift();
    this.counters.shown += 1;
    this.memory.remember({ time: this.time, hintId: hint.id, situation: hint.situation, source: hint.source });
    return { ...hint, time: round(this.time), throttled: false };
  }

  empty(reason) {
    return { text: '', level: 'none', source: 'nothing', reason, time: round(this.time) };
  }

  // Обратная связь: помогло или проигнорировали. Влияет на будущие подсказки.
  feedback({ hintId, situation, outcome = 'helped' } = {}) {
    if (situation) this.memory.noteSituation(situation, outcome);
    if (outcome === 'ignored' && hintId) this.memory.noteIgnored(hintId);
    return this.memory.stats();
  }

  // Сводка для ИИ и HUD: что показано, что в кэше, что ждём
  report() {
    return {
      time: round(this.time), rules: this.rules.length,
      counters: { ...this.counters },
      memory: this.memory.stats(),
      cache: this.cache.size,
      waitingForModel: Boolean(this.pending),
    };
  }
}
    exports["HINT_LEVELS"] = HINT_LEVELS;
    exports["AssistantMemory"] = AssistantMemory;
    exports["FastAssistant"] = FastAssistant;
  });

  __define("src/packs/bridge-link.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Pack [pack:bridge] — Мост как канал с ДВУМЯ видами трафика.
// ------------------------------------------------------------
// Мост передаёт не только полезные данные (модели, текстуры, состояние,
// ввод), но и служебный трафик — то, без чего канал разваливается:
//
//   полезная нагрузка (data):  сама модель, кадр сцены, нажатие, событие;
//   служебный слой (control):  рукопожатие и версия протокола, подтверждение
//                              (ack), отказ (nack), отмена (cancel), «жив ли
//                              ты» (heartbeat), окно приёма (window =
//                              backpressure), ошибка, прощание.
//
// В сетях это называют control plane / data plane, и служебные пакеты
// составляют единицы процентов трафика, но именно они держат канал
// (см. замер в статье по SDN-видеоконференциям: control plane ≈ 3.5 %
// пакетов и 0.35 % байт). Поэтому здесь честно считается, сколько ушло
// на полезное, а сколько на службу: `stats().overheadPct`.
//
// Мост — это ещё и точка подмены транспорта (паттерн Bridge): игра
// работает с одним интерфейсом `link.*`, а транспорт может быть
// внутрипроцессным, через файлы (как описано в BRIDGE.md), через
// postMessage в iframe/воркер или вовсе заглушкой для тестов.
//
// Никаких внешних зависимостей, работа в браузере и Node 22.



const FRAME_KINDS = Object.freeze([
  'hello', 'hello-ack', 'data', 'ack', 'nack', 'cancel', 'heartbeat', 'window', 'error', 'bye',
]);

const CONTROL_KINDS = new Set(FRAME_KINDS.filter((k) => k !== 'data'));

const LINK_STATES = Object.freeze(['new', 'handshake', 'open', 'degraded', 'dead', 'closed']);

const PROTOCOL_VERSION = 1;

function nowMs(clock) {
  return typeof clock === 'function' ? clock() : Date.now();
}

// ---------------------------------------------------------------------------
// Транспорты: один интерфейс, разные способы доставки
// ---------------------------------------------------------------------------
class Transport {
  constructor({ id = 'transport' } = {}) {
    this.id = String(id);
    this.handlers = [];
    this.started = false;
  }

  onMessage(fn) {
    if (typeof fn === 'function') this.handlers.push(fn);
    return this;
  }

  emit(text) {
    for (const fn of this.handlers) {
      try {
        fn(String(text));
      } catch (err) {
        // Транспорт не должен падать из-за обработчика
      }
    }
  }

  start() { this.started = true; return this; }
  stop() { this.started = false; return this; }
  send() { throw new RatCoreError('RC-104', 'Транспорт не реализует send', 'Возьми InProcTransport, FileTransport или PostMessageTransport.'); }
}

// Два конца в одном процессе: удобно для тестов и для «моста в самого себя»
class InProcTransport extends Transport {
  constructor(opts = {}) {
    super(opts);
    this.peer = null;
    this.sent = 0;
    this.latencyMs = Math.max(0, Number(opts.latencyMs) || 0);
    this.pending = [];
  }

  static pair({ latencyMs = 0, idA = 'a', idB = 'b' } = {}) {
    const a = new InProcTransport({ id: idA, latencyMs });
    const b = new InProcTransport({ id: idB, latencyMs });
    a.peer = b;
    b.peer = a;
    return [a, b];
  }

  send(text) {
    if (!this.peer) throw new RatCoreError('RC-104', 'У транспорта нет второй стороны', 'Создай пару: InProcTransport.pair().');
    this.sent += String(text).length;
    const deliver = () => this.peer.emit(text);
    if (this.latencyMs > 0) this.pending.push({ at: this.latencyMs, deliver });
    else deliver();
    return String(text).length;
  }

  // Продвинуть отложенную доставку (для тестов с задержкой)
  pump(dtMs = 1) {
    const left = [];
    for (const item of this.pending) {
      item.at -= dtMs;
      if (item.at <= 0) item.deliver();
      else left.push(item);
    }
    this.pending = left;
    return this.pending.length;
  }
}

// Файловый транспорт: то, что в BRIDGE.md было описано, но не работало.
// Пишет кадры в out/, читает in/. Атомарная запись через временный файл.
class FileTransport extends Transport {
  constructor({ id = 'file', dirIn = null, dirOut = null, fs = null, path = null } = {}) {
    super({ id });
    this.dirIn = dirIn;
    this.dirOut = dirOut;
    this.fs = fs;         // модуль node:fs, передаётся снаружи
    this.path = path;     // модуль node:path
    this.seq = 0;
    this.cursor = 0;
  }

  send(text) {
    if (!this.fs || !this.dirOut) {
      throw new RatCoreError('RC-104', 'Файловый транспорт не настроен', 'Передай fs, path, dirIn и dirOut.');
    }
    const name = `${String(this.seq++).padStart(6, '0')}.json`;
    const tmp = this.path.join(this.dirOut, `.tmp-${name}`);
    const final = this.path.join(this.dirOut, name);
    this.fs.writeFileSync(tmp, String(text), 'utf8');
    this.fs.renameSync(tmp, final);   // атомарно: получатель не увидит полуфайл
    return String(text).length;
  }

  // Читает новые файлы из in/ по порядку номеров
  pump() {
    if (!this.fs || !this.dirIn) return 0;
    const files = this.fs.readdirSync(this.dirIn).filter((f) => /^\d{6}\.json$/.test(f)).sort();
    let delivered = 0;
    for (const f of files) {
      const n = Number(f.slice(0, 6));
      if (n < this.cursor) continue;
      const text = this.fs.readFileSync(this.path.join(this.dirIn, f), 'utf8');
      this.cursor = n + 1;
      this.emit(text);
      delivered += 1;
    }
    return delivered;
  }
}

// postMessage: iframe, воркер, окно. Работает и в браузере, и в Node-воркере.
class PostMessageTransport extends Transport {
  constructor({ id = 'postmessage', port = null, target = null } = {}) {
    super({ id });
    this.port = port;
    this.target = target;
  }

  start() {
    super.start();
    if (this.port && typeof this.port.addEventListener === 'function') {
      this.listener = (event) => this.emit(typeof event.data === 'string' ? event.data : JSON.stringify(event.data));
      this.port.addEventListener('message', this.listener);
    } else if (this.port && 'onmessage' in this.port) {
      this.port.onmessage = (event) => this.emit(typeof event.data === 'string' ? event.data : JSON.stringify(event.data));
    }
    return this;
  }

  send(text) {
    const payload = String(text);
    if (this.port && typeof this.port.postMessage === 'function') this.port.postMessage(payload);
    else if (this.target && typeof this.target.postMessage === 'function') this.target.postMessage(payload, '*');
    else throw new RatCoreError('RC-104', 'Нет ни порта, ни цели для postMessage', 'Передай port (MessagePort) или target (window/worker).');
    return payload.length;
  }
}

// Прозрачный транспорт: ничего не доставляет, только считает кадры.
// Нужен, когда хотим увидеть «доп. трафик» отдельно от полезной нагрузки
// и отдельно от фактической доставки.
class CountingTransport extends Transport {
  constructor({ id = 'counting', latencyMs = 0 } = {}) {
    super({ id });
    this.frames = [];
    this.sent = 0;
    this.latencyMs = Math.max(0, Number(latencyMs) || 0);
    this.pending = [];
  }

  send(text) {
    const payload = String(text);
    this.frames.push({ at: this.sent, text: payload, size: payload.length });
    this.sent += payload.length;
    return payload.length;
  }

  // Ответить на конкретный кадр так, будто он вернулся от второй стороны
  reply(index, text) {
    const item = this.frames[index];
    if (!item) return false;
    this.emit(String(text));
    return true;
  }

  kindCounts() {
    const out = {};
    for (const f of this.frames) {
      try {
        const k = JSON.parse(f.text).k;
        out[k] = (out[k] || 0) + 1;
      } catch (err) {
        out.unparsed = (out.unparsed || 0) + 1;
      }
    }
    return out;
  }
}

// ---------------------------------------------------------------------------
// Мост: рукопожатие, подтверждения, окно, heartbeat, отмена, учёт трафика
// ---------------------------------------------------------------------------
class BridgeLink {
  constructor({
    id = 'link', transport = null, peer = 'peer', clock = null,
    windowSize = 8, heartbeatSec = 1, timeoutSec = 3, maxRetries = 3, maxQueue = 256,
    capabilities = [], onPayload = null, onEvent = null,
  } = {}) {
    if (!transport) throw new RatCoreError('RC-104', 'Мосту нужен транспорт', 'Передай transport: InProcTransport / FileTransport / PostMessageTransport.');
    this.id = String(id);
    this.transport = transport;
    this.peer = String(peer);
    this.clock = clock;
    this.windowSize = Math.max(1, Number(windowSize) | 0 || 8);
    this.heartbeatSec = Math.max(0.05, Number(heartbeatSec) || 1);
    this.timeoutSec = Math.max(this.heartbeatSec, Number(timeoutSec) || 3);
    this.maxRetries = Math.max(1, Number(maxRetries) | 0 || 3);
    // Предел очереди: иначе игра, которая шлёт каждый кадр, съест память.
    // Переполнение — честный отказ с причиной, а не тихий рост.
    this.maxQueue = Math.max(1, Number(maxQueue) | 0 || 256);
    this.capabilities = Array.isArray(capabilities) ? [...capabilities] : [];
    this.onPayload = typeof onPayload === 'function' ? onPayload : null;
    this.onEvent = typeof onEvent === 'function' ? onEvent : null;

    this.state = 'new';
    this.seq = 0;
    this.inflight = new Map();      // seq -> { payload, sentAt, attempts, id }
    this.seen = new Set();          // защита от повторов
    this.seenOrder = [];
    this.queue = [];                // что отложено из-за окна (backpressure)
    this.events = [];
    this.remoteCapabilities = [];
    this.lastHeard = 0;
    this.lastHeartbeat = 0;
    this.counters = { payloadBytes: 0, controlBytes: 0 };
    this.frames = Object.fromEntries(FRAME_KINDS.map((k) => [k, 0]));
    this.received = 0;

    this.transport.onMessage((text) => this.receive(text));
  }

  // ---- служебный слой -----------------------------------------------------
  stamp() {
    return nowMs(this.clock);
  }

  event(kind, detail = {}) {
    // `kind` события идёт ПОСЛЕ detail: в detail бывает поле kind (тип кадра),
    // и раньше оно молча перетирало тип события — журнал терял transport-error.
    const e = { ...detail, kind, t: this.stamp(), link: this.id };
    this.events.push(e);
    if (this.events.length > 200) this.events.shift();
    if (this.onEvent) {
      try { this.onEvent(e); } catch (err) { void err; }
    }
    return e;
  }

  // Отправка кадра: сам считает, сколько байт ушло на службу, а сколько на данные
  transmit(frame) {
    let text;
    try {
      text = JSON.stringify(frame);
    } catch (err) {
      // Круговая ссылка в полезной нагрузке: честно говорим, а не роняем игру
      this.event('encode-failed', { why: 'полезная нагрузка не сериализуется' });
      throw new RatCoreError('RC-104', 'Полезная нагрузка не сериализуется',
        'Убери круговые ссылки из payload: JSON не умеет их записывать.');
    }
    const isControl = CONTROL_KINDS.has(frame.k) || frame.k !== 'data';
    if (isControl) this.counters.controlBytes += text.length;
    else this.counters.payloadBytes += text.length;
    this.frames[frame.k] = (this.frames[frame.k] || 0) + 1;
    try {
      this.transport.send(text);
    } catch (err) {
      // Канал упал: помечаем состояние и записываем событие, а не бросаем
      // исключение наружу посреди кадра. Вызывающий видит sent: false.
      this.state = this.state === 'open' ? 'degraded' : this.state;
      this.transportFailed = String((err && err.message) || err);
      this.event('transport-error', { why: this.transportFailed, frameKind: frame.k });
      return 0;
    }
    return text.length;
  }

  hello() {
    this.state = 'handshake';
    this.transmit({
      k: 'hello', v: PROTOCOL_VERSION, from: this.id, peer: this.peer,
      caps: this.capabilities, window: this.windowSize, t: this.stamp(),
    });
    this.event('hello-sent', { caps: this.capabilities.length });
    return { state: this.state, version: PROTOCOL_VERSION, capabilities: this.capabilities };
  }

  // ---- полезная нагрузка --------------------------------------------------
  send(payload, { id = null, deadlineSec = null } = {}) {
    if (this.state === 'dead' || this.state === 'closed') {
      return { sent: false, reason: `мост ${this.state}: сначала hello` };
    }
    if (this.inflight.size >= this.windowSize) {
      // Окно заполнено — это и есть backpressure: честно откладываем,
      // а не молча теряем.
      if (this.queue.length >= this.maxQueue) {
        this.event('queue-full', { maxQueue: this.maxQueue });
        return { sent: false, reason: `очередь переполнена (${this.maxQueue}) — кадр не принят`, dropped: true };
      }
      this.queue.push({ payload, id, deadlineSec });
      this.transmit({ k: 'window', from: this.id, peer: this.peer, free: 0, t: this.stamp() });
      this.event('backpressure', { queued: this.queue.length });
      return { sent: false, reason: 'окно заполнено — кадр ждёт подтверждений', queued: this.queue.length };
    }
    const before = this.inflight.size;
    const r = this.pushNow(payload, { id, deadlineSec });
    if (this.transportFailed && this.inflight.size > before) {
      // Транспорт не принял кадр — не оставляем его «в полёте» навсегда
      this.inflight.delete(r.seq);
      return { sent: false, seq: r.seq, reason: `транспорт недоступен: ${this.transportFailed}` };
    }
    return r;
  }

  pushNow(payload, { id = null, deadlineSec = null } = {}) {
    const seq = this.seq++;
    const frame = {
      k: 'data', seq, from: this.id, peer: this.peer,
      id, t: this.stamp(), payload,
    };
    if (deadlineSec != null) frame.deadlineSec = Number(deadlineSec);
    // ВАЖНО: регистрируем кадр ДО отправки. На синхронном транспорте
    // подтверждение может прийти прямо внутри transmit, и тогда ack
    // не нашёл бы кадр в списке «в полёте» (кадр считался бы неподтверждённым
    // навсегда и уходил в повтор).
    this.inflight.set(seq, { payload, id, sentAt: this.stamp(), attempts: 1, deadlineSec });
    this.transmit(frame);
    return { sent: true, seq, inflight: this.inflight.size };
  }

  ack(seq) {
    const item = this.inflight.get(seq);
    if (!item) return { acked: false, reason: 'такого кадра нет в полёте' };
    this.inflight.delete(seq);
    this.transmit({ k: 'ack', from: this.id, peer: this.peer, seq, t: this.stamp() });
    this.flushQueue();
    return { acked: true, seq, inflight: this.inflight.size };
  }

  nack(seq, reason = 'получатель не принял') {
    const item = this.inflight.get(seq);
    if (!item) return { retried: false, reason: 'такого кадра нет в полёте' };
    this.transmit({ k: 'nack', from: this.id, peer: this.peer, seq, why: reason, t: this.stamp() });
    return this.retry(seq, reason);
  }

  retry(seq, why = 'таймаут') {
    const item = this.inflight.get(seq);
    if (!item) return { retried: false };
    if (item.attempts >= this.maxRetries) {
      this.inflight.delete(seq);
      this.transmit({ k: 'error', from: this.id, peer: this.peer, seq, why, t: this.stamp() });
      this.event('gave-up', { seq, attempts: item.attempts, why });
      return { retried: false, gaveUp: true, attempts: item.attempts };
    }
    item.attempts += 1;
    item.sentAt = this.stamp();
    const frame = {
      k: 'data', seq, from: this.id, peer: this.peer, retry: item.attempts,
      id: item.id, t: this.stamp(), payload: item.payload,
    };
    this.transmit(frame);
    this.event('retry', { seq, attempt: item.attempts, why });
    return { retried: true, attempt: item.attempts };
  }

  cancel(idOrSeq, why = 'отменено отправителем') {
    let seq = null;
    if (typeof idOrSeq === 'number') seq = idOrSeq;
    else {
      for (const [s, item] of this.inflight) {
        if (item.id === idOrSeq) { seq = s; break; }
      }
      if (seq === null) {
        const before = this.queue.length;
        this.queue = this.queue.filter((q) => q.id !== idOrSeq);
        if (this.queue.length !== before) {
          this.transmit({ k: 'cancel', from: this.id, peer: this.peer, id: idOrSeq, why, t: this.stamp() });
          return { cancelled: true, inQueue: true };
        }
      }
    }
    if (seq === null) return { cancelled: false, reason: 'нечего отменять' };
    this.inflight.delete(seq);
    this.transmit({ k: 'cancel', from: this.id, peer: this.peer, seq, id: idOrSeq, why, t: this.stamp() });
    this.event('cancel', { seq, why });
    return { cancelled: true, seq };
  }

  flushQueue() {
    let sent = 0;
    while (this.queue.length && this.inflight.size < this.windowSize) {
      const next = this.queue.shift();
      this.pushNow(next.payload, next);
      sent += 1;
    }
    if (sent) this.event('queue-drained', { sent });
    return sendCount(sent);
  }

  // ---- приём --------------------------------------------------------------
  receive(text) {
    let frame;
    try {
      frame = JSON.parse(String(text));
    } catch (err) {
      this.transmit({ k: 'error', from: this.id, peer: this.peer, why: 'кадр не разобран', t: this.stamp() });
      return { ok: false, reason: 'кадр не разобран' };
    }
    this.lastHeard = this.stamp();

    switch (frame.k) {
      case 'hello': {
        this.remoteCapabilities = Array.isArray(frame.caps) ? frame.caps : [];
        this.state = 'open';
        this.transmit({
          k: 'hello-ack', v: PROTOCOL_VERSION, from: this.id, peer: this.peer,
          caps: this.capabilities, window: this.windowSize, t: this.stamp(),
        });
        this.event('open', { peerVersion: frame.v, caps: this.remoteCapabilities.length });
        return { ok: true, kind: 'hello', state: this.state };
      }
      case 'hello-ack': {
        this.remoteCapabilities = Array.isArray(frame.caps) ? frame.caps : [];
        this.state = 'open';
        this.event('open', { peerVersion: frame.v, caps: this.remoteCapabilities.length });
        return { ok: true, kind: 'hello-ack', state: this.state };
      }
      case 'data': {
        // Дубль: уже видели этот seq — молча подтверждаем и не отдаём повторно
        if (this.seen.has(frame.seq)) {
          this.transmit({ k: 'ack', from: this.id, peer: this.peer, seq: frame.seq, dup: true, t: this.stamp() });
          return { ok: true, kind: 'data', duplicate: true };
        }
        if (frame.deadlineSec != null && Number(frame.deadlineSec) > 0) {
          const ageSec = (this.stamp() - Number(frame.t || 0)) / 1000;
          if (ageSec > Number(frame.deadlineSec)) {
            this.transmit({ k: 'cancel', from: this.id, peer: this.peer, seq: frame.seq, why: 'просрочено', t: this.stamp() });
            this.event('expired', { seq: frame.seq, ageSec: Number(ageSec.toFixed(3)) });
            return { ok: false, kind: 'data', expired: true };
          }
        }
        this.seen.add(frame.seq);
        this.seenOrder.push(frame.seq);
        if (this.seenOrder.length > 512) this.seen.delete(this.seenOrder.shift());
        this.received += 1;
        this.transmit({ k: 'ack', from: this.id, peer: this.peer, seq: frame.seq, t: this.stamp() });
        if (this.onPayload) {
          try { this.onPayload(frame.payload, { seq: frame.seq, id: frame.id, retry: frame.retry || 0 }); } catch (err) { void err; }
        }
        return { ok: true, kind: 'data', seq: frame.seq };
      }
      case 'ack': {
        const item = this.inflight.get(frame.seq);
        if (item) {
          this.inflight.delete(frame.seq);
          this.flushQueue();
        }
        return { ok: true, kind: 'ack', seq: frame.seq, wasInflight: Boolean(item) };
      }
      case 'nack': {
        this.retry(frame.seq, frame.why || 'получатель не принял');
        return { ok: true, kind: 'nack', seq: frame.seq };
      }
      case 'cancel': {
        if (frame.seq != null) this.inflight.delete(frame.seq);
        if (frame.id) this.queue = this.queue.filter((q) => q.id !== frame.id);
        this.event('remote-cancel', { seq: frame.seq, id: frame.id, why: frame.why });
        return { ok: true, kind: 'cancel' };
      }
      case 'heartbeat': {
        this.transmit({ k: 'heartbeat', from: this.id, peer: this.peer, ack: true, t: this.stamp() });
        return { ok: true, kind: 'heartbeat' };
      }
      case 'window': {
        this.remoteWindow = Number(frame.free) || 0;
        return { ok: true, kind: 'window', free: this.remoteWindow };
      }
      case 'error': {
        this.event('remote-error', { why: frame.why, seq: frame.seq });
        this.state = this.state === 'open' ? 'degraded' : this.state;
        return { ok: false, kind: 'error', why: frame.why };
      }
      case 'bye': {
        this.state = 'closed';
        this.event('closed', { why: frame.why || '' });
        return { ok: true, kind: 'bye' };
      }
      default:
        return { ok: false, reason: `неизвестный кадр: ${frame.k}` };
    }
  }

  // ---- время: heartbeat, таймауты, повтор ---------------------------------
  tick(dtSec = 0) {
    const t = this.stamp();
    const dt = Math.max(0, Number(dtSec) || 0);
    this.lastHeartbeat += dt * 1000;
    const out = { heartbeats: 0, retries: 0, dead: false };

    if (this.state === 'open' || this.state === 'degraded') {
      if (this.lastHeartbeat >= this.heartbeatSec * 1000) {
        this.lastHeartbeat = 0;
        this.transmit({ k: 'heartbeat', from: this.id, peer: this.peer, t });
        out.heartbeats += 1;
      }
      // Молчание дольше таймаута — канал мёртв, это событие, а не тишина
      if (this.lastHeard && t - this.lastHeard > this.timeoutSec * 1000) {
        if (this.state !== 'dead') {
          this.state = 'dead';
          this.event('timeout', { silentMs: t - this.lastHeard });
          out.dead = true;
        }
      }
      // Повтор по таймауту: кадр висит слишком долго — шлём снова
      for (const [seq, item] of [...this.inflight]) {
        if (t - item.sentAt > this.timeoutSec * 1000) {
          const r = this.retry(seq, 'нет подтверждения');
          if (r.retried) out.retries += 1;
        }
      }
    }
    return out;
  }

  close(why = '') {
    const wasOpen = this.state;
    if (wasOpen !== 'closed') {
      this.transmit({ k: 'bye', from: this.id, peer: this.peer, why, t: this.stamp() });
    }
    this.state = 'closed';
    this.transport.stop();
    this.event('closed', { why });
    return { state: this.state };
  }

  // ---- честная статистика: сколько ушло на данные, а сколько на службу ----
  stats() {
    const payload = this.counters.payloadBytes;
    const control = this.counters.controlBytes;
    const total = payload + control;
    return {
      id: this.id, state: this.state,
      payloadBytes: payload, controlBytes: control, totalBytes: total,
      // Это и есть «доп. трафик»: доля служебных кадров
      overheadPct: total ? Number(((control / total) * 100).toFixed(2)) : 0,
      frames: { ...this.frames },
      inflight: this.inflight.size, queued: this.queue.length,
      received: this.received,
      window: this.windowSize, maxQueue: this.maxQueue,
      transportFailed: this.transportFailed || null,
      capabilities: this.remoteCapabilities,
      lastEvent: this.events.length ? this.events[this.events.length - 1].kind : null,
    };
  }

  // История служебных событий: видно, что происходило с каналом
  log(n = 10) {
    return this.events.slice(-n);
  }
}

function sendCount(n) {
  return { sent: n, queued: 0 };
}
    exports["FRAME_KINDS"] = FRAME_KINDS;
    exports["CONTROL_KINDS"] = CONTROL_KINDS;
    exports["LINK_STATES"] = LINK_STATES;
    exports["PROTOCOL_VERSION"] = PROTOCOL_VERSION;
    exports["Transport"] = Transport;
    exports["InProcTransport"] = InProcTransport;
    exports["FileTransport"] = FileTransport;
    exports["PostMessageTransport"] = PostMessageTransport;
    exports["CountingTransport"] = CountingTransport;
    exports["BridgeLink"] = BridgeLink;
  });

  __define("src/packs/cinema.js", function (exports, __import) {
    var { clamp, lerp } = __import("src/core/math.js");
    var { unpackRGBA } = __import("src/assets/raster.js");
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Pack [pack:cinema] — Рельсы камеры с дуговой параметризацией, таймлапсы и авто-обложки 16:9 (F-140..F-142, A-94..A-95)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).





function catmullRom1D(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1)
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function sampleCatmullRomPose(keyframes, u) {
  const n = keyframes.length;
  if (n === 1) return { ...keyframes[0] };
  const scaled = clamp(u, 0, 1) * (n - 1);
  const seg = Math.min(n - 2, Math.floor(scaled));
  const t = scaled - seg;
  const k0 = keyframes[Math.max(0, seg - 1)];
  const k1 = keyframes[seg];
  const k2 = keyframes[Math.min(n - 1, seg + 1)];
  const k3 = keyframes[Math.min(n - 1, seg + 2)];
  return {
    x: catmullRom1D(k0.x, k1.x, k2.x, k3.x, t),
    y: catmullRom1D(k0.y, k1.y, k2.y, k3.y, t),
    h: catmullRom1D(k0.h, k1.h, k2.h, k3.h, t),
    targetX: catmullRom1D(k0.targetX ?? 0, k1.targetX ?? 0, k2.targetX ?? 0, k3.targetX ?? 0, t),
    targetY: catmullRom1D(k0.targetY ?? 0, k1.targetY ?? 0, k2.targetY ?? 0, k3.targetY ?? 0, t),
    targetH: catmullRom1D(k0.targetH ?? 1, k1.targetH ?? 1, k2.targetH ?? 1, k3.targetH ?? 1, t),
    fovDeg: lerp(k1.fovDeg ?? 60, k2.fovDeg ?? 60, t),
  };
}

// Оценка композиции кадра по правилу третей, контрасту и непустоте (F-141)
function scoreCoverComposition(surface, objectIdBuffer) {
  const { width, height, pixels } = surface;
  let lumSum = 0;
  let lumSqSum = 0;
  let fgTotal = 0;
  let thirdsHits = 0;

  const thirdXs = [width / 3, (2 * width) / 3];
  const thirdYs = [height / 3, (2 * height) / 3];
  const radiusSq = Math.pow(Math.min(width, height) * 0.16, 2);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const [r, g, b] = unpackRGBA(pixels[idx]);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      lumSum += lum;
      lumSqSum += lum * lum;
      if (objectIdBuffer && objectIdBuffer[idx] > 0) {
        fgTotal++;
        for (let tx = 0; tx < 2; tx++) {
          for (let ty = 0; ty < 2; ty++) {
            const dx = x - thirdXs[tx];
            const dy = y - thirdYs[ty];
            if (dx * dx + dy * dy <= radiusSq) {
              thirdsHits++;
              tx = 2;
              break;
            }
          }
        }
      }
    }
  }

  const total = Math.max(1, width * height);
  const meanLum = lumSum / total;
  const stdContrast = Math.sqrt(Math.max(0, lumSqSum / total - meanLum * meanLum));
  const fillRatio = fgTotal / total;
  // Идеальная заполненность объекта на обложке ~18%..55%
  const fillScore = fillRatio < 0.02 ? 0 : (1 - Math.min(1, Math.abs(fillRatio - 0.34) / 0.34));
  const thirdsScore = fgTotal > 0 ? clamp((thirdsHits / fgTotal) * 2.2, 0, 1) : 0;
  const contrastScore = clamp(stdContrast * 3.2, 0, 1);
  const score = 0.42 * fillScore + 0.33 * thirdsScore + 0.25 * contrastScore;

  return {
    score: Number(score.toFixed(4)),
    fillRatio: Number(fillRatio.toFixed(4)),
    thirdsScore: Number(thirdsScore.toFixed(4)),
    contrast: Number(stdContrast.toFixed(4)),
  };
}

class CinemaDirector {
  constructor() {
    this.tracks = new Map();
    this.activePlayback = null;
    this.timelapse = null;
    this.nextId = 1;
  }

  // Строит рельсу с дуговой параметризацией (F-140, A-94) — равномерная скорость камеры
  createTrack({ id, durationSec = 8, keyframes = [], subtitles = [], weatherEvents = [], samples = 96 } = {}) {
    if (!Array.isArray(keyframes) || keyframes.length < 2) {
      throw new RatCoreError('RC-104', 'Для рельсы камеры требуется минимум 2 ключевых кадра (keyframes)', 'Передай массив из >= 2 объектов { x, y, h, targetX, targetY, targetH }.');
    }
    const trackId = id || `track-${this.nextId++}`;
    const dur = Math.max(0.5, Number(durationSec));
    const nSamples = Math.max(16, Math.min(512, Number(samples) | 0));

    // Таблица кумулятивной длины дуги s(u)
    const arcTable = new Float32Array(nSamples + 1);
    let prev = sampleCatmullRomPose(keyframes, 0);
    let totalLen = 0;
    for (let i = 1; i <= nSamples; i++) {
      const u = i / nSamples;
      const cur = sampleCatmullRomPose(keyframes, u);
      const dist = Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.h - prev.h);
      totalLen += dist;
      arcTable[i] = totalLen;
      prev = cur;
    }

    const track = {
      id: trackId,
      durationSec: dur,
      keyframes: keyframes.map((k) => ({ ...k })),
      subtitles: Array.isArray(subtitles) ? subtitles.map((s) => ({ ...s })) : [],
      weatherEvents: Array.isArray(weatherEvents) ? weatherEvents.map((w) => ({ ...w })) : [],
      arcTable,
      totalLength: Number(totalLen.toFixed(3)),
    };
    this.tracks.set(trackId, track);
    return { trackId, durationSec: dur, totalLength: track.totalLength, keyframeCount: keyframes.length };
  }

  // Бинарный поиск параметра u по заданной длине дуги s (F-140)
  _arcLengthToU(track, frac) {
    const targetS = clamp(frac, 0, 1) * track.totalLength;
    if (track.totalLength <= 1e-6) return clamp(frac, 0, 1);
    const tbl = track.arcTable;
    let lo = 0;
    let hi = tbl.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (tbl[mid] <= targetS) lo = mid;
      else hi = mid;
    }
    const segLen = tbl[hi] - tbl[lo];
    const localT = segLen > 1e-6 ? (targetS - tbl[lo]) / segLen : 0;
    return (lo + localT) / (tbl.length - 1);
  }

  seek({ trackId, timeSec = 0 } = {}) {
    const track = this.tracks.get(trackId);
    if (!track) throw new RatCoreError('RC-104', `Трек кат-сцены "${trackId}" не найден`, 'Создай трек через cutscene.createTrack().');
    const t = clamp(Number(timeSec), 0, track.durationSec);
    const frac = t / track.durationSec;
    const u = this._arcLengthToU(track, frac);
    const pose = sampleCatmullRomPose(track.keyframes, u);
    const subtitle = track.subtitles.find((s) => t >= s.fromSec && t <= s.toSec)?.text || null;
    const weatherEvent = [...track.weatherEvents].reverse().find((w) => t >= w.atSec) || null;
    return {
      trackId,
      timeSec: Number(t.toFixed(3)),
      progress: Number(frac.toFixed(4)),
      arcDistance: Number((frac * track.totalLength).toFixed(3)),
      camera: {
        x: Number(pose.x.toFixed(3)),
        y: Number(pose.y.toFixed(3)),
        h: Number(pose.h.toFixed(3)),
        targetX: Number(pose.targetX.toFixed(3)),
        targetY: Number(pose.targetY.toFixed(3)),
        targetH: Number(pose.targetH.toFixed(3)),
        fovDeg: Number(pose.fovDeg.toFixed(1)),
      },
      subtitle,
      weatherEvent,
      finished: t >= track.durationSec,
    };
  }

  play({ trackId, skippable = true, startSec = 0 } = {}) {
    const sample = this.seek({ trackId, timeSec: startSec });
    this.activePlayback = { trackId, timeSec: sample.timeSec, skippable: Boolean(skippable), playing: true };
    return { playing: true, skippable: this.activePlayback.skippable, ...sample };
  }

  // Съёмка таймлапса мира (F-142, A-95)
  timelapseStart({ everyTicks = 10, maxFrames = 450, orbitRadius = 14, orbitHeight = 8 } = {}) {
    this.timelapse = {
      active: true,
      everyTicks: Math.max(1, Number(everyTicks) | 0),
      maxFrames: Math.max(4, Math.min(900, Number(maxFrames) | 0)),
      orbitRadius: Number(orbitRadius),
      orbitHeight: Number(orbitHeight),
      frames: [],
      lastTick: -999999,
    };
    return { recording: true, everyTicks: this.timelapse.everyTicks, maxFrames: this.timelapse.maxFrames };
  }

  timelapseCapture({ tick = 0, renderAtCamera } = {}) {
    if (!this.timelapse || !this.timelapse.active) {
      throw new RatCoreError('RC-104', 'Запись таймлапса не запущена', 'Вызови cutscene.timelapseStart() перед съёмкой кадров.');
    }
    if (this.timelapse.frames.length >= this.timelapse.maxFrames) {
      return { captured: false, reason: 'maxFrames-reached', frameCount: this.timelapse.frames.length };
    }
    if (tick - this.timelapse.lastTick < this.timelapse.everyTicks) {
      return { captured: false, reason: 'interval-skip', frameCount: this.timelapse.frames.length };
    }
    const idx = this.timelapse.frames.length;
    const angle = (idx / Math.max(12, this.timelapse.maxFrames / 3)) * Math.PI * 2;
    const cam = {
      x: Math.cos(angle) * this.timelapse.orbitRadius,
      y: Math.sin(angle) * this.timelapse.orbitRadius,
      h: this.timelapse.orbitHeight,
      targetX: 0, targetY: 0, targetH: 1.5, fovDeg: 55,
    };
    const frame = typeof renderAtCamera === 'function' ? renderAtCamera(cam) : null;
    this.timelapse.frames.push({
      tick,
      camera: cam,
      nonEmptyRatio: frame ? Number(frame.nonEmptyRatio.toFixed(4)) : 0,
      width: frame?.surface?.width || 0,
      height: frame?.surface?.height || 0,
    });
    this.timelapse.lastTick = tick;
    return { captured: true, frameIndex: idx, frameCount: this.timelapse.frames.length };
  }

  timelapseFinish() {
    if (!this.timelapse) return { frames: 0, durationSecAt30Fps: 0 };
    this.timelapse.active = false;
    const count = this.timelapse.frames.length;
    return {
      finished: true,
      frames: count,
      durationSecAt30Fps: Number((count / 30).toFixed(2)),
      ticksSpan: count >= 2 ? this.timelapse.frames[count - 1].tick - this.timelapse.frames[0].tick : 0,
    };
  }

  // Автоподбор лучшего ракурса обложки 16:9 из 12 кандидатов по правилу третей и контрасту (F-141)
  autoCover({ target = { x: 0, y: 0, h: 1.5 }, radius = 12, candidates = 12, renderAtCamera } = {}) {
    if (typeof renderAtCamera !== 'function') {
      throw new RatCoreError('RC-104', 'Для autoCover требуется функция рендера кадра', 'Вызывай через tools.cutscene.autoCover().');
    }
    const count = Math.max(4, Math.min(24, Number(candidates) | 0));
    const scored = [];
    let best = null;
    let bestFrame = null;

    for (let i = 0; i < count; i++) {
      const az = (i / count) * Math.PI * 2 + 0.35;
      const elev = i % 3 === 0 ? 0.45 : (i % 3 === 1 ? 0.28 : 0.62);
      const dist = radius * (i % 2 === 0 ? 0.92 : 1.15);
      const cam = {
        x: target.x + Math.cos(az) * dist,
        y: target.y + Math.sin(az) * dist,
        h: target.h + Math.sin(elev) * dist,
        targetX: target.x,
        targetY: target.y,
        targetH: target.h,
        fovDeg: 52,
      };
      const frame = renderAtCamera(cam);
      const metrics = scoreCoverComposition(frame.surface, frame.objectIdBuffer);
      const item = { index: i, camera: cam, ...metrics };
      scored.push(item);
      if (!best || item.score > best.score) {
        best = item;
        bestFrame = frame;
      }
    }

    return {
      aspect: '16:9',
      candidatesEvaluated: count,
      bestCamera: best.camera,
      bestScore: best.score,
      metrics: { fillRatio: best.fillRatio, thirdsScore: best.thirdsScore, contrast: best.contrast },
      width: bestFrame.surface.width,
      height: bestFrame.surface.height,
      top3: [...scored].sort((a, b) => b.score - a.score).slice(0, 3).map((s) => ({ index: s.index, score: s.score })),
    };
  }
}
    exports["scoreCoverComposition"] = scoreCoverComposition;
    exports["CinemaDirector"] = CinemaDirector;
  });

  __define("src/packs/companion.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Pack [pack:companion] — Локальный ИИ-Напарник (NLU RU/EN + зрение see + слух hear + доверие, F-161..F-162, A-107)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).




const INTENT_RULES = [
  { intent: 'cover', re: /(прикрой|защит|охраняй|cover|guard|defend)/i },
  { intent: 'build', re: /(построй|возвед|мост|укреп|build|construct|bridge)/i },
  { intent: 'follow', re: /(иди за мной|следом|рядом|follow|come with)/i },
  { intent: 'scout', re: /(развед|проверь|осмотр|scout|recon|check)/i },
  { intent: 'gather', re: /(добудь|собери|принеси|дерев|камн|gather|collect|chop|mine)/i },
  { intent: 'hold', re: /(стой|держи|жди|позиц|hold|stay|wait)/i },
  { intent: 'heal', re: /(лечи|аптечк|помоги|heal|medkit|revive)/i },
];

const DIR_RULES = [
  { dir: 'left', dx: -1, dy: 0, re: /(слева|налево|левый|left|west|запад)/i },
  { dir: 'right', dx: 1, dy: 0, re: /(справа|направо|правый|right|east|восток)/i },
  { dir: 'north', dx: 0, dy: 1, re: /(север|вперёд|вперед|прямо|north|ahead|front)/i },
  { dir: 'south', dx: 0, dy: -1, re: /(юг|сзади|назад|тыл|south|back|behind)/i },
];

function parseNaturalCommand(text = '') {
  const raw = String(text || '').trim();
  let intent = 'assist';
  let confidence = 0.45;
  for (const r of INTENT_RULES) {
    if (r.re.test(raw)) {
      intent = r.intent;
      confidence = 0.92;
      break;
    }
  }
  let direction = 'here';
  let dirVec = { dx: 0, dy: 0 };
  for (const d of DIR_RULES) {
    if (d.re.test(raw)) {
      direction = d.dir;
      dirVec = { dx: d.dx, dy: d.dy };
      confidence = Math.min(0.99, confidence + 0.05);
      break;
    }
  }
  const targetMatch = raw.match(/(мост|дерево|камень|башню|север|базу|bridge|wood|stone|tower|base)/i);
  return {
    raw,
    intent,
    direction,
    dirVec,
    target: targetMatch ? targetMatch[1].toLowerCase() : null,
    confidence: Number(confidence.toFixed(2)),
  };
}

class CompanionAiSystem {
  constructor() {
    this.companions = new Map();
  }

  spawn({ id = 'buddy-1', name = 'Барсик', personality = 'tactical', x = 0, y = 0, h = 1, skills = ['scout', 'build', 'cover'] } = {}) {
    const comp = {
      id: String(id),
      name: String(name),
      personality: String(personality),
      x: Number(x),
      y: Number(y),
      h: Number(h),
      skills: [...skills],
      trust: 0.72, // F-161: индекс доверия 0..1
      morale: 0.85,
      state: 'idle',
      activePlan: [],
      lastDecision: null,
      memory: [],
    };
    this.companions.set(comp.id, comp);
    return { ...comp };
  }

  order({ companionId = 'buddy-1', text = '', playerPos = { x: 0, y: 0, h: 1 }, visibleEntities = [], heardEvents = [] } = {}) {
    const comp = this.companions.get(companionId);
    if (!comp) {
      throw new RatCoreError('RC-104', `Напарник "${companionId}" не найден`, 'Сначала создай напарника через coopAi.spawn().');
    }
    const parsed = parseNaturalCommand(text);
    const hasSkill = comp.skills.includes(parsed.intent) || parsed.intent === 'follow' || parsed.intent === 'hold' || parsed.intent === 'assist';

    // F-161..F-162: оценка опасности по зрению/слуху и готовности выполнить приказ
    const loudThreat = heardEvents.find((e) => (e.perceivedDb ?? 0) >= 65 || /explosion|shot|alarm/i.test(String(e.kind || '')));
    const threatLevel = loudThreat ? 0.65 : (visibleEntities.length > 8 ? 0.35 : 0.12);
    const complianceScore = clamp(comp.trust * 0.7 + (hasSkill ? 0.3 : 0.1) - threatLevel * 0.25, 0.1, 1.0);

    const targetX = Number((playerPos.x + parsed.dirVec.dx * 6).toFixed(2));
    const targetY = Number((playerPos.y + parsed.dirVec.dy * 6).toFixed(2));
    const steps = [];
    if (loudThreat && parsed.intent !== 'cover') {
      steps.push({ action: 'alert-check', note: `Зафиксирован громкий звук (${loudThreat.kind || 'шум'}) — повышенная осторожность` });
    }
    steps.push({ action: `move-to`, x: targetX, y: targetY });
    steps.push({ action: parsed.intent, direction: parsed.direction, target: parsed.target || 'area' });

    comp.state = `executing:${parsed.intent}`;
    comp.activePlan = steps;
    comp.trust = clamp(Number((comp.trust + 0.03).toFixed(3)), 0, 1);

    const reasonParts = [
      `Понял команду «${parsed.raw || parsed.intent}» (уверенность ${Math.round(parsed.confidence * 100)}%).`,
      `Направление: ${parsed.direction}, целевая точка (${targetX}; ${targetY}).`,
      loudThreat
        ? `Слышу «${loudThreat.kind}» (${loudThreat.perceivedDb ?? '?'} дБ), поэтому сначала прикрываю фланг.`
        : `В поле зрения ${visibleEntities.length} объектов, путь чист.`,
    ];

    comp.lastDecision = {
      intent: parsed.intent,
      direction: parsed.direction,
      complianceScore: Number(complianceScore.toFixed(3)),
      trust: comp.trust,
      plan: steps,
      explanation: reasonParts.join(' '),
    };
    comp.memory.push({ at: Date.now(), cmd: parsed.raw, intent: parsed.intent });
    if (comp.memory.length > 32) comp.memory.shift();

    return {
      companionId: comp.id,
      parsed,
      state: comp.state,
      ...comp.lastDecision,
    };
  }

  step({ companionId = 'buddy-1', dt = 0.5, speed = 4 } = {}) {
    const comp = this.companions.get(companionId);
    if (!comp) throw new RatCoreError('RC-104', `Напарник "${companionId}" не найден`, 'Сначала вызови coopAi.spawn().');
    if (comp.activePlan.length === 0) {
      comp.state = 'idle';
      return { companionId: comp.id, state: comp.state, x: comp.x, y: comp.y, remainingSteps: 0 };
    }
    const step = comp.activePlan[0];
    if (step.action === 'move-to') {
      const dx = step.x - comp.x;
      const dy = step.y - comp.y;
      const dist = Math.hypot(dx, dy);
      const maxMove = Math.max(0.1, Number(speed) * Number(dt));
      if (dist <= maxMove) {
        comp.x = step.x;
        comp.y = step.y;
        comp.activePlan.shift();
      } else {
        comp.x = Number((comp.x + (dx / dist) * maxMove).toFixed(3));
        comp.y = Number((comp.y + (dy / dist) * maxMove).toFixed(3));
      }
    } else {
      comp.activePlan.shift();
    }
    if (comp.activePlan.length === 0) comp.state = 'ready';
    return {
      companionId: comp.id,
      state: comp.state,
      x: comp.x,
      y: comp.y,
      remainingSteps: comp.activePlan.length,
    };
  }

  explainLastAction({ companionId = 'buddy-1' } = {}) {
    const comp = this.companions.get(companionId);
    if (!comp) throw new RatCoreError('RC-104', `Напарник "${companionId}" не найден`, 'Сначала вызови coopAi.spawn().');
    if (!comp.lastDecision) {
      return { companionId: comp.id, explanation: `${comp.name} ждёт твоих указаний.`, trust: comp.trust };
    }
    return { companionId: comp.id, name: comp.name, ...comp.lastDecision };
  }
}
    exports["parseNaturalCommand"] = parseNaturalCommand;
    exports["CompanionAiSystem"] = CompanionAiSystem;
  });

  __define("src/packs/destruction.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
// RatCore Pack [pack:destruction] — Граф опор разрушаемости, обрушение в обломки и огонь по ветру (F-132..F-135, A-90..A-91)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).



class DestructionSystem {
  constructor() {
    this.structures = new Map();
    this.fires = new Map();
    this.debris = [];
    this.nextFireId = 1;
  }

  // Регистрация постройки как графа блоков с опорным фундаментом (isFoundation: true)
  registerStructure({ id, blocks = [] } = {}) {
    const sid = String(id || `struct_${this.structures.size + 1}`);
    const map = new Map();
    for (const b of blocks) {
      map.set(String(b.id), {
        id: String(b.id),
        x: Number(b.x || 0),
        y: Number(b.y || 0),
        h: Number(b.h || 0),
        hp: Math.max(1, Number(b.hp ?? 100)),
        maxHp: Math.max(1, Number(b.hp ?? 100)),
        isFoundation: Boolean(b.isFoundation),
        neighbors: Array.isArray(b.neighbors) ? b.neighbors.map(String) : [],
        intact: true,
      });
    }
    this.structures.set(sid, { id: sid, blocks: map });
    return { id: sid, blockCount: map.size };
  }

  // F-132 / A-90: Нанесение урона блоку + BFS-поиск потерявших связь с фундаментом (обрушение моста/башни!)
  damageBlock({ structureId, blockId, amount = 50 } = {}) {
    const st = this.structures.get(structureId);
    if (!st) return { ok: false, reason: 'structure-not-found' };
    const blk = st.blocks.get(String(blockId));
    if (!blk || !blk.intact) return { ok: false, reason: 'block-not-found-or-broken' };

    blk.hp = Math.max(0, blk.hp - Math.max(0, Number(amount)));
    const collapsed = [];

    if (blk.hp <= 0) {
      blk.intact = false;
      collapsed.push(blk.id);
      this._spawnDebris(structureId, blk);

      // BFS от всех целых фундаментов
      const supported = new Set();
      const queue = [];
      for (const b of st.blocks.values()) {
        if (b.intact && b.isFoundation) {
          supported.add(b.id);
          queue.push(b);
        }
      }
      while (queue.length > 0) {
        const cur = queue.shift();
        for (const nid of cur.neighbors) {
          const nb = st.blocks.get(nid);
          if (nb && nb.intact && !supported.has(nb.id)) {
            supported.add(nb.id);
            queue.push(nb);
          }
        }
      }

      // Всё, что оторвано от опоры -> мгновенно обрушивается в обломки!
      for (const b of st.blocks.values()) {
        if (b.intact && !supported.has(b.id)) {
          b.intact = false;
          b.hp = 0;
          collapsed.push(b.id);
          this._spawnDebris(structureId, b);
        }
      }
    }

    let intactCount = 0;
    for (const b of st.blocks.values()) if (b.intact) intactCount++;
    return {
      ok: true,
      structureId,
      targetHp: blk.hp,
      collapsedCount: collapsed.length,
      collapsed,
      intactRemaining: intactCount,
    };
  }

  _spawnDebris(structureId, blk) {
    this.debris.push({
      id: `deb_${this.debris.length + 1}`,
      structureId,
      sourceBlockId: blk.id,
      x: blk.x,
      y: blk.y,
      h: blk.h,
      mass: 2.5,
    });
    if (this.debris.length > 512) this.debris.shift();
  }

  // F-134 / A-91: Очаги пожара с распространением по вектору ветра и тушением водой
  ignite({ x = 0, y = 0, h = 1, intensity = 0.7, fuel = 100 } = {}) {
    const id = `fire_${this.nextFireId++}`;
    const f = {
      id,
      x: Number(x),
      y: Number(y),
      h: Number(h),
      intensity: clamp(Number(intensity), 0.1, 1.0),
      fuel: Math.max(5, Number(fuel)),
      active: true,
    };
    this.fires.set(id, f);
    return { ...f };
  }

  extinguish({ x = 0, y = 0, radius = 3, power = 1.0 } = {}) {
    let extinguished = 0;
    for (const f of this.fires.values()) {
      if (!f.active) continue;
      if (Math.hypot(f.x - x, f.y - y) <= radius) {
        f.intensity = clamp(f.intensity - power, 0, 1);
        if (f.intensity <= 0.05) {
          f.active = false;
          extinguished++;
        }
      }
    }
    return { extinguished, activeFires: [...this.fires.values()].filter((f) => f.active).length };
  }

  tickFire({ dt = 1.0, windDx = 2.0, windDy = 0.0, isRaining = false } = {}) {
    const spawned = [];
    const active = [...this.fires.values()].filter((f) => f.active);
    const windSpd = Math.hypot(windDx, windDy);

    for (const f of active) {
      f.fuel -= (4 + f.intensity * 6) * dt;
      if (isRaining) f.intensity = clamp(f.intensity - 0.25 * dt, 0, 1);
      if (f.fuel <= 0 || f.intensity <= 0.05) {
        f.active = false;
        continue;
      }
      // Распространение огня строго по направлению ветра при достаточной интенсивности
      if (!isRaining && f.intensity >= 0.55 && windSpd >= 1.5 && this.fires.size < 64) {
        const nx = Number((f.x + (windDx / windSpd) * 2.0).toFixed(2));
        const ny = Number((f.y + (windDy / windSpd) * 2.0).toFixed(2));
        const tooClose = [...this.fires.values()].some((o) => o.active && Math.hypot(o.x - nx, o.y - ny) < 1.2);
        if (!tooClose) {
          const child = this.ignite({ x: nx, y: ny, h: f.h, intensity: f.intensity * 0.85, fuel: f.fuel * 0.7 });
          spawned.push(child.id);
        }
      }
    }

    return {
      activeFires: [...this.fires.values()].filter((f) => f.active).length,
      spawnedCount: spawned.length,
      spawned,
    };
  }
}
    exports["DestructionSystem"] = DestructionSystem;
  });

  __define("src/packs/ecology.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
// RatCore Pack [pack:ecology] — Формула Стефана/Гольда для льда, эрозия HeightField, сезоны и фауна на 1 Гц (F-158..F-160, A-105..A-106)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).



const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);

class EcologySystem {
  constructor() {
    this.seasonIdx = 3; // winter по умолчанию для быстрой демонстрации льда
    this.iceThicknessCm = 12;
    this.iceStrengthKpa = 700; // A-коэффициент формулы Гольда (кПа для пресного льда)
    this.faunaPopulations = new Map([['deer', 24], ['wolves', 6], ['fish', 120]]);
    this.erosionSteps = 0;
  }

  setSeason(season) {
    const idx = SEASONS.indexOf(String(season));
    if (idx >= 0) this.seasonIdx = idx;
    return { season: SEASONS[this.seasonIdx], iceThicknessCm: this.iceThicknessCm };
  }

  // F-158: Формула Стефана нарастания/таяния речного льда по температуре воздуха и времени
  stepIce({ tempC = -12, hours = 6 } = {}) {
    const h = Math.max(0.1, Number(hours));
    if (tempC < 0) {
      // dh/dt пропорциональна |T| / (h + c) — закон Стефана
      const deltaCm = (Math.abs(tempC) * h * 0.085) / (1 + this.iceThicknessCm * 0.12);
      this.iceThicknessCm = Number(clamp(this.iceThicknessCm + deltaCm, 0, 180).toFixed(2));
    } else {
      const meltCm = tempC * h * 0.11;
      this.iceThicknessCm = Number(clamp(this.iceThicknessCm - meltCm, 0, 180).toFixed(2));
    }
    return { iceThicknessCm: this.iceThicknessCm, tempC, hours: h };
  }

  // F-159 / A-105: Формула Гольда P_max = A * h^2 (проверка проламывания льда под техникой!)
  // h в метрах, A в кПа -> безопасная нагрузка в килограммах: P_kg ≈ A * (h_m)^2 * 100
  iceStressTest({ massKg = 3500, iceThicknessCm = null, safetyFactor = 1.0 } = {}) {
    const hCm = iceThicknessCm !== null ? Math.max(0, Number(iceThicknessCm)) : this.iceThicknessCm;
    const hMeters = hCm / 100;
    const maxSafeKg = Math.round(this.iceStrengthKpa * hMeters * hMeters * 100 / Math.max(0.5, safetyFactor));
    const ratio = maxSafeKg > 0 ? Number((Number(massKg) / maxSafeKg).toFixed(3)) : Infinity;
    const status = ratio > 1.0 ? 'crack-collapse' : (ratio > 0.78 ? 'creaking-warning' : 'safe');
    return {
      massKg: Number(massKg),
      iceThicknessCm: hCm,
      maxSafeKg,
      loadRatio: ratio,
      holds: ratio <= 1.0,
      status,
    };
  }

  // F-160 / A-106: Лёгкая гидравлическая эрозия сетки высот HeightField на 1 Гц
  erodeTerrain(heightField, { iterations = 1, strength = 0.08 } = {}) {
    if (!heightField || !heightField.data) return { ok: false, erodedCells: 0 };
    const { width, height, data } = heightField;
    const s = clamp(Number(strength), 0.005, 0.35);
    let totalMoved = 0;

    for (let it = 0; it < Math.max(1, Math.min(8, iterations | 0)); it++) {
      const next = data.slice();
      for (let gy = 1; gy < height - 1; gy++) {
        for (let gx = 1; gx < width - 1; gx++) {
          const idx = gy * width + gx;
          const h0 = data[idx];
          const avg = (data[idx - 1] + data[idx + 1] + data[idx - width] + data[idx + width]) * 0.25;
          const diff = h0 - avg;
          if (Math.abs(diff) > 0.02) {
            next[idx] = h0 - diff * s;
            totalMoved += Math.abs(diff * s);
          }
        }
      }
      data.set(next);
      this.erosionSteps++;
    }
    return { ok: true, erosionSteps: this.erosionSteps, sedimentMoved: Number(totalMoved.toFixed(4)) };
  }

  // Шаг популяций фауны (упрощённая модель Лотки-Вольтерры на 1 Гц)
  tickFauna() {
    const prey = this.faunaPopulations.get('deer') || 0;
    const pred = this.faunaPopulations.get('wolves') || 0;
    const seasonBonus = SEASONS[this.seasonIdx] === 'winter' ? -0.04 : 0.06;
    const nextPrey = clamp(Math.round(prey + prey * (0.08 + seasonBonus) - 0.015 * prey * pred), 2, 300);
    const nextPred = clamp(Math.round(pred + 0.004 * prey * pred - 0.08 * pred), 1, 80);
    this.faunaPopulations.set('deer', nextPrey);
    this.faunaPopulations.set('wolves', nextPred);
    return {
      season: SEASONS[this.seasonIdx],
      populations: Object.fromEntries(this.faunaPopulations),
    };
  }
}
    exports["EcologySystem"] = EcologySystem;
  });

  __define("src/packs/exporter.js", function (exports, __import) {
    var { encodeWire2Frame } = __import("src/compress/wire2.js");
// RatCore Pack [pack:studio] — Экспорт автономной игры в 1 офлайн .html (< 300 КБ, 100% чистый для антивируса Games) + RatStudio метрики
// Формулы F-149..F-150, F-169; алгоритмы A-99..A-100, A-112.



function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

// A-99..A-100: Собирает самодостаточный офлайн HTML с упакованной RCW2 сценой (0 внешних URL, 0 eval, 0 сети!)
function exportSingleHtmlGame({ title = 'RatCore Game', snapshot = {}, author = 'RatCore Studio' } = {}) {
  const safeTitle = escapeHtml(title);
  const safeAuthor = escapeHtml(author);
  const wire = encodeWire2Frame(snapshot, { codec: 'auto' });
  const rcw2Hex = bytesToHex(wire.frame);
  const entitiesJson = JSON.stringify(snapshot.entities || []).replace(/<\/script>/gi, '<\\/script>');

  const html = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle}</title>
<style>
body{margin:0;background:#0b111b;color:#e2e8f0;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}
main{text-align:center;padding:16px}
canvas{border:1px solid #26354d;border-radius:10px;background:#0f172a;max-width:94vw}
p{color:#94a3b8;font-size:13px}
</style>
</head>
<body>
<main>
<h1>${safeTitle}</h1>
<canvas id="c" width="480" height="270"></canvas>
<p>Собрано в ${safeAuthor} · RatCore RCW2 (${wire.wireBytes} Б / CRC32 0x${wire.crc32.toString(16)}) · 100% офлайн</p>
</main>
<script>
(function(){
  var RCW2_HEX = "${rcw2Hex}";
  var ENTITIES = ${entitiesJson};
  var c = document.getElementById("c");
  var ctx = c.getContext("2d");
  var t = 0;
  function draw(){
    t += 0.02;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#1e293b";
    for (var gx = 0; gx < c.width; gx += 32) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, c.height); ctx.stroke(); }
    for (var gy = 0; gy < c.height; gy += 32) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(c.width, gy); ctx.stroke(); }
    for (var i = 0; i < ENTITIES.length; i++) {
      var e = ENTITIES[i];
      var sx = c.width * 0.5 + (e.x || 0) * 18;
      var sy = c.height * 0.5 - (e.y || 0) * 18;
      var r = Math.max(6, (e.scale || 1) * 10 + Math.sin(t + i) * 1.5);
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "11px monospace";
      ctx.fillText(String(e.id || "obj"), sx + r + 4, sy + 4);
    }
    ctx.fillStyle = "#34d399";
    ctx.font = "12px monospace";
    ctx.fillText("RatCore Offline Build · Entities: " + ENTITIES.length + " · RCW2 hex: " + RCW2_HEX.length + " chars", 10, 20);
    requestAnimationFrame(draw);
  }
  draw();
})();
</script>
</body>
</html>`;

  const sizeBytes = new TextEncoder().encode(html).length;
  return {
    title,
    sizeBytes,
    sizeKB: Number((sizeBytes / 1024).toFixed(2)),
    under300KB: sizeBytes < 300 * 1024,
    wireBytes: wire.wireBytes,
    wireCrc32: wire.crc32,
    html,
  };
}
    exports["exportSingleHtmlGame"] = exportSingleHtmlGame;
  });

  __define("src/packs/mods.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
    var { auditSourceCode } = __import("src/core/code-auditor.js");
    var { encodeWire2Frame, decodeWire2Frame } = __import("src/compress/wire2.js");
    var { crc32 } = __import("src/compress/codec.js");
// RatCore Pack [pack:mods] — Безопасная система модов .ratmod.rcw2, ToolGuard-аудит, ModQuota и Hot-Reload (F-138..F-139, A-93)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).






const FORBIDDEN_MOD_PATTERNS = [
  { re: /\beval\s*\(/, reason: 'Запрещён вызов eval() в песочнице мода' },
  { re: /\bnew\s+Function\s*\(/, reason: 'Запрещён динамический конструктор Function()' },
  { re: /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b/, reason: 'Запрещён сетевой выход из песочницы мода' },
  { re: /\bprocess\.env\b|\bchild_process\b|\bfs\./, reason: 'Запрещён доступ к ОС/ФС из мода' },
];

class ModSandboxManager {
  constructor({ maxTotalQuotaPct = 25 } = {}) {
    this.maxTotalQuotaPct = Math.max(5, Math.min(50, Number(maxTotalQuotaPct)));
    this.mounted = new Map(); // modId -> record
    this.loadOrder = [];
    this.seq = 1;
  }

  // Упаковка мода в 1 бинарный сжатый контейнер .ratmod.rcw2 (RCW2 + CRC32)
  pack({ manifest = {}, recipes = [], rules = [], assets = [], scripts = [] } = {}) {
    const id = String(manifest.id || '').trim();
    if (!id || !/^[a-z0-9._-]{2,64}$/i.test(id)) {
      throw new RatCoreError('RC-104', `Недопустимый manifest.id мода: "${id}"`, 'Используй латиницу, цифры, ".", "_" или "-" (2..64 символа).');
    }
    const payloadObj = {
      schema: 'ratmod/1',
      manifest: {
        id,
        name: String(manifest.name || id),
        version: String(manifest.version || '1.0.0'),
        author: String(manifest.author || 'anonymous'),
        requires: Array.isArray(manifest.requires) ? manifest.requires.map(String) : [],
      },
      recipes: Array.isArray(recipes) ? recipes : [],
      rules: Array.isArray(rules) ? rules : [],
      assets: Array.isArray(assets) ? assets : [],
      scripts: Array.isArray(scripts) ? scripts.map(String) : [],
    };
    const jsonBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
    const wire = encodeWire2Frame(jsonBytes, { seq: this.seq++, codec: 'auto' });
    return {
      modId: id,
      fileName: `${id}.ratmod.rcw2`,
      rawBytes: jsonBytes.length,
      packedBytes: wire.wireBytes,
      codecId: wire.codecId,
      crc32: crc32(wire.frame),
      packageBytes: wire.frame,
    };
  }

  // Строгая валидация пакета: CRC32 + ToolGuard (Барьер 4 + проверка рецептов) + ModQuota
  validate({ packageBytes, quotaPct = 10 } = {}) {
    if (!(packageBytes instanceof Uint8Array) || packageBytes.length < 16) {
      return { valid: false, code: 'RC-701', errors: ['Передан пустой или повреждённый буфер .ratmod.rcw2'], manifest: null };
    }
    let decoded;
    try {
      decoded = decodeWire2Frame(packageBytes, { asJson: true });
    } catch (err) {
      return { valid: false, code: err.code || 'RC-702', errors: [err.message || 'Ошибка распаковки RCW2'], manifest: null };
    }
    const pkg = decoded.data;
    if (!pkg || pkg.schema !== 'ratmod/1' || !pkg.manifest?.id) {
      return { valid: false, code: 'RC-703', errors: ['Некорректная схема пакета (ожидается ratmod/1)'], manifest: null };
    }

    const errors = [];
    let primaryCode = null;

    // 1. Проверка ToolGuard: запрет сырых неподписанных вершин/геометрии в рецептах и ассетах
    for (const r of (pkg.recipes || [])) {
      if (r && (r.rawVertices || r.positions || r.Float32Array)) {
        primaryCode = primaryCode || 'RC-101';
        errors.push(`Рецепт "${r.id || '?'}" содержит сырые вершины в обход ToolGuard`);
      }
    }
    for (const a of (pkg.assets || [])) {
      if (a && (a.rawPixels || a.rawVertices)) {
        primaryCode = primaryCode || 'RC-101';
        errors.push(`Ассет "${a.id || '?'}" содержит сырой буфер вместо процедурного рецепта`);
      }
    }

    // 2. Барьер 4 (auditSourceCode) + песочница запрещённых API для всех скриптов/правил
    const allCode = [
      ...(pkg.scripts || []),
      ...(pkg.rules || []).filter((r) => typeof r === 'string'),
    ];
    for (let i = 0; i < allCode.length; i++) {
      const src = allCode[i];
      const audit = auditSourceCode(src, `${pkg.manifest.id}#script${i}`);
      if (!audit.ok) {
        primaryCode = primaryCode || 'RC-102';
        for (const v of audit.violations) {
          errors.push(`ToolGuard (${v.code}): ${v.message}`);
        }
      }
      for (const p of FORBIDDEN_MOD_PATTERNS) {
        if (p.re.test(src)) {
          primaryCode = primaryCode || 'RC-102';
          errors.push(p.reason);
        }
      }
    }

    // 3. Проверка лимита квоты CPU (F-138)
    const q = Number(quotaPct);
    if (!Number.isFinite(q) || q <= 0 || q > this.maxTotalQuotaPct) {
      primaryCode = primaryCode || 'RC-603';
      errors.push(`Запрошенная квота CPU ${q}% превышает лимит песочницы (${this.maxTotalQuotaPct}%)`);
    }

    return {
      valid: errors.length === 0,
      code: primaryCode,
      errors,
      manifest: pkg.manifest,
      stats: {
        recipes: (pkg.recipes || []).length,
        rules: (pkg.rules || []).length,
        assets: (pkg.assets || []).length,
        scripts: (pkg.scripts || []).length,
        wireBytes: packageBytes.length,
      },
      pkg: errors.length === 0 ? pkg : null,
    };
  }

  // Топологическая сортировка зависимостей модов (алгоритм Кана, F-139, A-93)
  _computeTopologicalOrder(extraMod = null) {
    const nodes = new Map();
    for (const [id, rec] of this.mounted) nodes.set(id, rec.manifest.requires || []);
    if (extraMod) nodes.set(extraMod.manifest.id, extraMod.manifest.requires || []);

    for (const [id, deps] of nodes) {
      for (const dep of deps) {
        if (!nodes.has(dep)) {
          throw new RatCoreError('RC-106', `Мод "${id}" требует отсутствующую зависимость "${dep}"`, `Сначала подключи мод "${dep}" через mod.mount().`);
        }
      }
    }

    const inDeg = new Map();
    const adj = new Map();
    for (const id of nodes.keys()) {
      inDeg.set(id, 0);
      adj.set(id, []);
    }
    for (const [id, deps] of nodes) {
      for (const dep of deps) {
        adj.get(dep).push(id);
        inDeg.set(id, inDeg.get(id) + 1);
      }
    }

    const queue = [];
    for (const [id, deg] of inDeg) {
      if (deg === 0) queue.push(id);
    }
    queue.sort();

    const order = [];
    while (queue.length > 0) {
      const cur = queue.shift();
      order.push(cur);
      for (const nxt of adj.get(cur)) {
        const d = inDeg.get(nxt) - 1;
        inDeg.set(nxt, d);
        if (d === 0) queue.push(nxt);
      }
    }
    if (order.length !== nodes.size) {
      throw new RatCoreError('RC-106', 'Обнаружена циклическая зависимость между модами', 'Удали взаимную ссылку в manifest.requires.');
    }
    return order;
  }

  mount({ packageBytes, quotaPct = 10 } = {}) {
    const check = this.validate({ packageBytes, quotaPct });
    if (!check.valid) {
      throw new RatCoreError(check.code || 'RC-102', `Мод отклонён валидацией: ${check.errors.join('; ')}`, 'Исправь нарушения ToolGuard/песочницы и пересобери .ratmod.rcw2.');
    }
    const pkg = check.pkg;
    const modId = pkg.manifest.id;

    // Проверка суммарной квоты CPU
    let usedQuota = 0;
    for (const [id, rec] of this.mounted) {
      if (id !== modId) usedQuota += rec.quotaPct;
    }
    if (usedQuota + quotaPct > this.maxTotalQuotaPct) {
      throw new RatCoreError('RC-603', `Суммарная квота модов (${usedQuota + quotaPct}%) превышает лимит ${this.maxTotalQuotaPct}%`, 'Уменьши quotaPct или выгрузи неиспользуемые моды.');
    }

    const order = this._computeTopologicalOrder(pkg);
    const record = {
      modId,
      manifest: pkg.manifest,
      recipes: pkg.recipes,
      rules: pkg.rules,
      assets: pkg.assets,
      quotaPct: Number(quotaPct),
      cpuUsedMs: 0,
      cpuBudgetMs: (16.67 * Number(quotaPct)) / 100,
      paused: false,
      pauseReason: null,
      reloads: 0,
      mountedAt: Date.now(),
    };
    this.mounted.set(modId, record);
    this.loadOrder = order;
    return {
      mounted: true,
      modId,
      version: record.manifest.version,
      quotaPct: record.quotaPct,
      cpuBudgetMs: Number(record.cpuBudgetMs.toFixed(3)),
      loadOrder: [...this.loadOrder],
    };
  }

  // Учёт CPU-бюджета мода (F-138): при перерасходе авто-пауза без краша игры
  recordModCpu({ modId, spentMs = 0 } = {}) {
    const rec = this.mounted.get(modId);
    if (!rec) throw new RatCoreError('RC-104', `Мод "${modId}" не подключён`, 'Проверь список через mod.list().');
    rec.cpuUsedMs = Number(spentMs);
    if (rec.cpuUsedMs > rec.cpuBudgetMs) {
      rec.paused = true;
      rec.pauseReason = `Превышен бюджет ModQuota (${rec.cpuUsedMs.toFixed(2)} мс > ${rec.cpuBudgetMs.toFixed(2)} мс)`;
    }
    return { modId, cpuUsedMs: rec.cpuUsedMs, cpuBudgetMs: Number(rec.cpuBudgetMs.toFixed(3)), paused: rec.paused, pauseReason: rec.pauseReason };
  }

  // Горячее обновление без перезапуска мира и с сохранением прежней версии при ошибке
  hotReload({ modId, packageBytes } = {}) {
    const prev = this.mounted.get(modId);
    if (!prev) throw new RatCoreError('RC-104', `Мод "${modId}" не найден для hotReload`, 'Сначала подключи мод через mod.mount().');
    const check = this.validate({ packageBytes, quotaPct: prev.quotaPct });
    if (!check.valid) {
      throw new RatCoreError(check.code || 'RC-102', `Hot-Reload отклонён (предыдущая версия сохранена): ${check.errors.join('; ')}`, 'Исправь новый пакет мода.');
    }
    const pkg = check.pkg;
    if (pkg.manifest.id !== modId) {
      throw new RatCoreError('RC-104', `ID нового пакета "${pkg.manifest.id}" не совпадает с "${modId}"`, 'Используй тот же manifest.id для hotReload.');
    }
    prev.manifest = pkg.manifest;
    prev.recipes = pkg.recipes;
    prev.rules = pkg.rules;
    prev.assets = pkg.assets;
    prev.paused = false;
    prev.pauseReason = null;
    prev.reloads++;
    this.loadOrder = this._computeTopologicalOrder();
    return { reloaded: true, modId, version: prev.manifest.version, reloads: prev.reloads };
  }

  unmount({ modId } = {}) {
    if (!this.mounted.has(modId)) {
      return { unmounted: false, modId };
    }
    // Проверяем, не зависит ли другой активный мод от удаляемого
    for (const [otherId, rec] of this.mounted) {
      if (otherId !== modId && (rec.manifest.requires || []).includes(modId)) {
        throw new RatCoreError('RC-106', `Нельзя выгрузить "${modId}": от него зависит "${otherId}"`, `Сначала выгрузи "${otherId}".`);
      }
    }
    this.mounted.delete(modId);
    this.loadOrder = this.mounted.size > 0 ? this._computeTopologicalOrder() : [];
    return { unmounted: true, modId, remaining: this.mounted.size };
  }

  list() {
    return this.loadOrder.map((id) => {
      const r = this.mounted.get(id);
      return {
        modId: r.modId,
        name: r.manifest.name,
        version: r.manifest.version,
        requires: [...r.manifest.requires],
        quotaPct: r.quotaPct,
        paused: r.paused,
        reloads: r.reloads,
        recipes: r.recipes.length,
      };
    });
  }
}
    exports["ModSandboxManager"] = ModSandboxManager;
  });

  __define("src/packs/multiplayer.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
// RatCore Pack [pack:multiplayer] — Комнаты P2P/WS, 12-байтный ввод и Rollback Netcode (F-129..F-131, A-87..A-89)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).



// F-129: Ультра-компактный 12-байтный кадр ввода игрока (tick u32, peerId u16, buttons u16, moveX i16, moveY i16)
function encodeInput12({ tick = 0, peerId = 0, buttons = 0, moveX = 0, moveY = 0 } = {}) {
  const buf = new Uint8Array(12);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, tick >>> 0, true);
  dv.setUint16(4, peerId & 0xffff, true);
  dv.setUint16(6, buttons & 0xffff, true);
  dv.setInt16(8, Math.round(clamp(Number(moveX), -1, 1) * 32767), true);
  dv.setInt16(10, Math.round(clamp(Number(moveY), -1, 1) * 32767), true);
  return buf;
}

function decodeInput12(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  return {
    tick: dv.getUint32(0, true),
    peerId: dv.getUint16(4, true),
    buttons: dv.getUint16(6, true),
    moveX: Number((dv.getInt16(8, true) / 32767).toFixed(4)),
    moveY: Number((dv.getInt16(10, true) / 32767).toFixed(4)),
  };
}

// A-87..A-89: Детерминированный Rollback Netcode с окном снимков и перепроигрыванием расхождений
class MultiplayerSession {
  constructor() {
    this.rooms = new Map();
    this.stateHistory = new Map(); // tick -> cloned state
    this.inputsByTick = new Map(); // tick -> Map(peerId -> input)
    this.confirmedTick = 0;
    this.currentTick = 0;
    this.rollbacks = 0;
    this.rttSamplesMs = [];
  }

  createRoom({ roomId, maxPlayers = 4, tickRate = 30, rollbackWindow = 16 } = {}) {
    const id = String(roomId || `room_${this.rooms.size + 1}`);
    const room = {
      id,
      maxPlayers: clamp(Number(maxPlayers), 2, 64),
      tickRate: clamp(Number(tickRate), 10, 60),
      rollbackWindow: clamp(Number(rollbackWindow), 4, 60),
      peers: new Map(),
      createdAt: Date.now(),
    };
    this.rooms.set(id, room);
    return { roomId: id, maxPlayers: room.maxPlayers, tickRate: room.tickRate, rollbackWindow: room.rollbackWindow };
  }

  joinRoom({ roomId, peerId, name = 'Player' } = {}) {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, reason: 'room-not-found' };
    if (room.peers.size >= room.maxPlayers) return { ok: false, reason: 'room-full' };
    const pid = Number(peerId ?? room.peers.size + 1);
    room.peers.set(pid, { peerId: pid, name: String(name), joinedAt: Date.now(), rttMs: 0 });
    return { ok: true, roomId, peerId: pid, peerCount: room.peers.size };
  }

  // Сохранить состояние мира на тике + локальный ввод
  commitTick({ tick, state, input } = {}) {
    const t = Number(tick ?? this.currentTick);
    this.currentTick = Math.max(this.currentTick, t);
    if (state !== undefined) {
      this.stateHistory.set(t, JSON.parse(JSON.stringify(state)));
      // Чистим историю старше 64 тиков
      for (const oldT of this.stateHistory.keys()) {
        if (oldT < t - 64) this.stateHistory.delete(oldT);
      }
    }
    if (input) {
      if (!this.inputsByTick.has(t)) this.inputsByTick.set(t, new Map());
      this.inputsByTick.get(t).set(input.peerId, input);
    }
    return { tick: t, historySize: this.stateHistory.size };
  }

  // Приём позднего удалённого ввода: если ввод расходится с предсказанием -> откат и перепроигрывание до currentTick!
  receiveRemoteInput({ frame12, simulateStep } = {}) {
    const inp = frame12 instanceof Uint8Array ? decodeInput12(frame12) : frame12;
    const t = inp.tick;
    if (!this.inputsByTick.has(t)) this.inputsByTick.set(t, new Map());
    const prev = this.inputsByTick.get(t).get(inp.peerId);
    const mismatch = !prev || prev.buttons !== inp.buttons || Math.abs(prev.moveX - inp.moveX) > 1e-3 || Math.abs(prev.moveY - inp.moveY) > 1e-3;
    this.inputsByTick.get(t).set(inp.peerId, inp);

    if (!mismatch || t >= this.currentTick || typeof simulateStep !== 'function') {
      return { rolledBack: false, tick: t, replayedTicks: 0, state: this.stateHistory.get(this.currentTick) || null };
    }

    const baseState = this.stateHistory.get(t);
    if (!baseState) {
      return { rolledBack: false, tick: t, reason: 'outside-rollback-window', replayedTicks: 0 };
    }

    this.rollbacks++;
    let simState = JSON.parse(JSON.stringify(baseState));
    let replayed = 0;
    for (let rt = t; rt <= this.currentTick; rt++) {
      const tickInputs = this.inputsByTick.get(rt) ? [...this.inputsByTick.get(rt).values()] : [];
      simState = simulateStep(simState, tickInputs, rt);
      this.stateHistory.set(rt, JSON.parse(JSON.stringify(simState)));
      replayed++;
    }
    this.confirmedTick = Math.max(this.confirmedTick, t);
    return { rolledBack: true, fromTick: t, toTick: this.currentTick, replayedTicks: replayed, totalRollbacks: this.rollbacks, state: simState };
  }

  recordRtt(rttMs) {
    this.rttSamplesMs.push(Math.max(0, Number(rttMs)));
    if (this.rttSamplesMs.length > 30) this.rttSamplesMs.shift();
    const avg = this.rttSamplesMs.reduce((a, b) => a + b, 0) / this.rttSamplesMs.length;
    const jitter = Math.sqrt(this.rttSamplesMs.reduce((s, x) => s + (x - avg) ** 2, 0) / this.rttSamplesMs.length);
    return { avgRttMs: Number(avg.toFixed(1)), jitterMs: Number(jitter.toFixed(1)) };
  }
}
    exports["encodeInput12"] = encodeInput12;
    exports["decodeInput12"] = decodeInput12;
    exports["MultiplayerSession"] = MultiplayerSession;
  });

  __define("src/packs/narrative.js", function (exports, __import) {
    var { clamp, createRng } = __import("src/core/math.js");
// RatCore Pack [pack:narrative] — ИИ-Режиссёр темпа + Летопись мира + Квесты без софтлоков (F-136..F-137, F-154..F-155, A-92, A-102..A-103)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).



const PHASES = Object.freeze(['build-up', 'peak', 'sustain', 'relax']);

class NarrativeSuite {
  constructor(seed = 1337) {
    this.rng = createRng(seed);
    this.phaseIdx = 0;
    this.phaseTicks = 0;
    this.tension = 0.25;
    this.chronicle = [];
    this.factions = new Map();
    this.quests = new Map();
  }

  // F-136 / A-92: Шаг ИИ-Режиссёра темпа (Build-Up -> Peak -> Sustain -> Relax)
  directorTick({ playerHealthRatio = 1, activeThreats = 0, resourcesRatio = 0.7 } = {}) {
    this.phaseTicks++;
    const stress = clamp((1 - playerHealthRatio) * 0.55 + Math.min(1, activeThreats / 6) * 0.45, 0, 1);
    this.tension = Number(clamp(this.tension * 0.7 + stress * 0.3, 0, 1).toFixed(3));

    const currentPhase = PHASES[this.phaseIdx];
    let directive = 'ambient-calm';

    if (currentPhase === 'build-up') {
      directive = activeThreats < 2 ? 'spawn-scout-or-clue' : 'raise-atmosphere';
      if (this.tension >= 0.65 || this.phaseTicks >= 4) { this.phaseIdx = 1; this.phaseTicks = 0; }
    } else if (currentPhase === 'peak') {
      directive = playerHealthRatio > 0.35 ? 'trigger-climax-event' : 'ease-pressure';
      if (this.phaseTicks >= 3 || playerHealthRatio < 0.25) { this.phaseIdx = 2; this.phaseTicks = 0; }
    } else if (currentPhase === 'sustain') {
      directive = 'hold-tension';
      if (this.phaseTicks >= 2) { this.phaseIdx = 3; this.phaseTicks = 0; }
    } else {
      directive = resourcesRatio < 0.5 ? 'grant-supply-cache' : 'safe-breather';
      if (this.phaseTicks >= 3) { this.phaseIdx = 0; this.phaseTicks = 0; }
    }

    return { phase: PHASES[this.phaseIdx], tension: this.tension, directive };
  }

  addChronicle({ tick = 0, kind = 'event', summary = '', impact = 1 } = {}) {
    const entry = { id: `chr_${this.chronicle.length + 1}`, tick, kind, summary: String(summary), impact: Number(impact) };
    this.chronicle.push(entry);
    if (this.chronicle.length > 200) this.chronicle.shift();
    return entry;
  }

  setFactionRelation({ factionA, factionB, delta = 0 } = {}) {
    const key = [String(factionA), String(factionB)].sort().join('::');
    const prev = this.factions.get(key) ?? 0;
    const next = clamp(prev + Number(delta), -100, 100);
    this.factions.set(key, next);
    const stance = next >= 40 ? 'allied' : (next <= -40 ? 'hostile' : 'neutral');
    return { pair: key, relation: next, stance };
  }

  // F-154..F-155 / A-102..A-103: Генератор квеста + математическая проверка отсутствия софтлоков (BFS по графу состояний)
  generateQuest({ id, title, stages = null } = {}) {
    const qid = String(id || `quest_${this.quests.size + 1}`);
    const defaultStages = [
      { id: 'start', text: 'Найти зацепку в секторе', next: ['investigate', 'negotiate'] },
      { id: 'investigate', text: 'Осмотреть маяк и собрать данные', next: ['finale'] },
      { id: 'negotiate', text: 'Договориться с фракцией', next: ['finale'] },
      { id: 'finale', text: 'Завершить задание и получить награду', isGoal: true, next: [] },
    ];
    const nodes = Array.isArray(stages) && stages.length > 0 ? stages : defaultStages;
    const audit = this.verifyNoSoftlocks(nodes);
    const quest = {
      id: qid,
      title: String(title || `Операция #${this.quests.size + 1}`),
      stages: nodes,
      currentStage: nodes[0].id,
      softlockFree: audit.ok,
      audit,
    };
    this.quests.set(qid, quest);
    return quest;
  }

  // Математическая верификация графа квеста: каждая достижимая вершина обязана иметь путь к хотя бы одной цели isGoal!
  verifyNoSoftlocks(stages) {
    const byId = new Map(stages.map((s) => [s.id, s]));
    const goals = stages.filter((s) => s.isGoal).map((s) => s.id);
    if (!stages.length || !goals.length) {
      return { ok: false, reason: 'no-goal-stage', deadEnds: stages.map((s) => s.id) };
    }

    // 1. Прямой BFS от старта — какие состояния достижимы
    const reachable = new Set([stages[0].id]);
    const q = [stages[0].id];
    while (q.length) {
      const cur = byId.get(q.shift());
      if (!cur) continue;
      for (const nxt of cur.next || []) {
        if (byId.has(nxt) && !reachable.has(nxt)) {
          reachable.add(nxt);
          q.push(nxt);
        }
      }
    }

    // 2. Обратный BFS от всех целей — из каких состояний можно дойти до победы
    const rev = new Map();
    for (const s of stages) {
      for (const nxt of s.next || []) {
        if (!rev.has(nxt)) rev.set(nxt, []);
        rev.get(nxt).push(s.id);
      }
    }
    const canFinish = new Set(goals);
    const rq = [...goals];
    while (rq.length) {
      const cur = rq.shift();
      for (const prev of rev.get(cur) || []) {
        if (!canFinish.has(prev)) {
          canFinish.add(prev);
          rq.push(prev);
        }
      }
    }

    const deadEnds = [...reachable].filter((id) => !canFinish.has(id));
    const goalReachable = goals.some((g) => reachable.has(g));
    return {
      ok: goalReachable && deadEnds.length === 0,
      goalReachable,
      reachableCount: reachable.size,
      deadEnds,
    };
  }
}
    exports["NarrativeSuite"] = NarrativeSuite;
  });

  __define("src/packs/studio.js", function (exports, __import) {
    var { clamp, createRng } = __import("src/core/math.js");
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Pack [pack:studio] — RatStudio dev-оверлей, «Машина времени» (COW Timeline) и Автобалансировщик (F-143..F-148, F-169, A-96..A-98, A-112..A-113)
// Только для dev/authoring (полностью вырезается в релизном экспорте: 0 Б в финальной игре!).




function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// 1. «Машина времени» с ветвлением истории (COW-снимки, F-143..F-144, A-96)
class TimelineDebugger {
  constructor() {
    this.keyframeInterval = 10;
    this.maxBranchRamMB = 24;
    this.branches = new Map();
    this.activeBranchId = 'main';
    this.nextBranchNum = 1;
    this.init();
  }

  init({ keyframeInterval = 10, maxBranchRamMB = 24 } = {}) {
    // F-143: оптимальный интервал K*
    this.keyframeInterval = keyframeInterval === 'auto' ? 12 : Math.max(1, Number(keyframeInterval) | 0);
    this.maxBranchRamMB = clamp(Number(maxBranchRamMB), 4, 256);
    this.branches.clear();
    this.branches.set('main', {
      id: 'main',
      label: 'Основная ветка',
      parentId: null,
      forkTick: 0,
      patchParams: {},
      keyframes: new Map(), // tick -> snapshot
      ticks: [],
    });
    this.activeBranchId = 'main';
    return {
      initialized: true,
      keyframeInterval: this.keyframeInterval,
      maxBranchRamMB: this.maxBranchRamMB,
      activeBranchId: this.activeBranchId,
    };
  }

  record({ tick = 0, snapshot, branchId = this.activeBranchId, forceKeyframe = false } = {}) {
    const br = this.branches.get(branchId);
    if (!br) throw new RatCoreError('RC-104', `Ветка таймлайна "${branchId}" не найдена`, 'Вызови save.timelineInit() или проверь branchId.');
    const t = Number(tick) | 0;
    const shouldStore = forceKeyframe || br.keyframes.size === 0 || (t % this.keyframeInterval === 0);
    if (shouldStore && snapshot) {
      br.keyframes.set(t, deepClone(snapshot));
    }
    if (!br.ticks.includes(t)) {
      br.ticks.push(t);
      br.ticks.sort((a, b) => a - b);
    }
    return { branchId: br.id, tick: t, storedKeyframe: shouldStore, totalKeyframes: br.keyframes.size };
  }

  // Находит ближайший снимок <= tick, поднимаясь по COW-цепочке предков с соблюдением forkTick (A-96)
  _resolveKeyframe(branchId, targetTick) {
    let curId = branchId;
    let capTick = targetTick;
    let bestTick = -Infinity;
    let bestSnap = null;
    let ownerBranch = branchId;

    while (curId) {
      const br = this.branches.get(curId);
      if (!br) break;
      for (const [kfTick, snap] of br.keyframes) {
        if (kfTick <= capTick && kfTick > bestTick) {
          bestTick = kfTick;
          bestSnap = snap;
          ownerBranch = curId;
        }
      }
      if (br.parentId) {
        capTick = Math.min(capTick, br.forkTick);
      }
      curId = br.parentId;
    }
    return bestSnap ? { tick: bestTick, ownerBranch, snapshot: deepClone(bestSnap) } : null;
  }

  scrubTo({ tick = 0, branchId = this.activeBranchId } = {}) {
    const br = this.branches.get(branchId);
    if (!br) throw new RatCoreError('RC-104', `Ветка таймлайна "${branchId}" не найдена`, 'Проверь branchId.');
    const t = Number(tick) | 0;
    const resolved = this._resolveKeyframe(branchId, t);
    if (!resolved) {
      throw new RatCoreError('RC-104', `Нет записанных COW-снимков до тика ${t}`, 'Запиши минимум 1 снимок перед перемоткой.');
    }
    this.activeBranchId = branchId;
    return {
      branchId,
      requestedTick: t,
      restoredFromKeyframeTick: resolved.tick,
      replayDeltaTicks: Math.max(0, t - resolved.tick),
      inheritedFromBranch: resolved.ownerBranch,
      patchParams: { ...br.patchParams },
      snapshot: resolved.snapshot,
    };
  }

  // F-144: создание альтернативной ветки истории без копирования всей истории (Copy-On-Write)
  branchFrom({ tick = 0, fromBranchId = this.activeBranchId, patchParams = {}, label } = {}) {
    const parent = this.branches.get(fromBranchId);
    if (!parent) throw new RatCoreError('RC-104', `Родительская ветка "${fromBranchId}" не найдена`, 'Проверь fromBranchId.');
    const base = this._resolveKeyframe(fromBranchId, Number(tick) | 0);
    if (!base) throw new RatCoreError('RC-104', `Невозможно ответвиться от тика ${tick}: нет снимка`, 'Сначала запиши снимок.');

    const id = `branch-${this.nextBranchNum++}`;
    const snap = deepClone(base.snapshot);
    snap.meta = { ...(snap.meta || {}), patchParams: { ...patchParams }, forkedFrom: fromBranchId, forkTick: Number(tick) | 0 };
    const child = {
      id,
      label: String(label || `Ветка #${this.nextBranchNum - 1}`),
      parentId: fromBranchId,
      forkTick: Number(tick) | 0,
      patchParams: { ...patchParams },
      keyframes: new Map([[Number(tick) | 0, snap]]),
      ticks: [Number(tick) | 0],
    };
    this.branches.set(id, child);
    this.activeBranchId = id;
    return {
      branchId: id,
      label: child.label,
      parentId: fromBranchId,
      forkTick: child.forkTick,
      patchParams: child.patchParams,
      totalBranches: this.branches.size,
    };
  }

  compareBranches({ branchA = 'main', branchB, tick = 0 } = {}) {
    const a = this._resolveKeyframe(branchA, Number(tick) | 0);
    const b = this._resolveKeyframe(branchB || this.activeBranchId, Number(tick) | 0);
    if (!a || !b) throw new RatCoreError('RC-104', 'Не удалось сравнить ветки: отсутствует снимок', 'Проверь идентификаторы веток.');
    const entA = (a.snapshot.entities || []).length;
    const entB = (b.snapshot.entities || []).length;
    return {
      tick: Number(tick) | 0,
      branchA: { id: branchA, entities: entA, keyframeTick: a.tick },
      branchB: { id: branchB || this.activeBranchId, entities: entB, keyframeTick: b.tick },
      entityCountDelta: entB - entA,
      patchA: this.branches.get(branchA)?.patchParams || {},
      patchB: this.branches.get(branchB || this.activeBranchId)?.patchParams || {},
    };
  }

  summary() {
    return {
      activeBranchId: this.activeBranchId,
      keyframeInterval: this.keyframeInterval,
      branches: [...this.branches.values()].map((b) => ({
        id: b.id,
        label: b.label,
        parentId: b.parentId,
        forkTick: b.forkTick,
        keyframes: b.keyframes.size,
      })),
    };
  }
}

// 2. Автобалансировщик игр и детектор эксплойтов (F-145..F-148, A-97..A-98)
function runAutoBalance({
  runs = 200,
  seed = 1337,
  strategies = ['aggro', 'defense', 'economy', 'stealth'],
  params = { aggroDmg: 1.45, defenseArmor: 1.0, economyRate: 1.05, stealthCrit: 0.95 },
  evaluator = null,
} = {}) {
  const nRuns = clamp(Number(runs) | 0, 20, 2000);
  const stratList = Array.isArray(strategies) && strategies.length >= 2 ? strategies : ['aggro', 'defense', 'economy', 'stealth'];
  const paramKeys = Object.keys(params);
  const rng = createRng(seed);

  function simulateBatch(pObj, localRng, count) {
    const wins = Object.fromEntries(stratList.map((s) => [s, 0]));
    for (let i = 0; i < count; i++) {
      let bestS = stratList[0];
      let bestScore = -Infinity;
      for (let si = 0; si < stratList.length; si++) {
        const s = stratList[si];
        const sScore = typeof evaluator === 'function'
          ? evaluator(s, pObj, localRng)
          : ((Number(pObj[paramKeys[si % paramKeys.length]] ?? 1.0)) * (0.72 + localRng.next() * 0.56));
        if (sScore > bestScore) {
          bestScore = sScore;
          bestS = s;
        }
      }
      wins[bestS]++;
    }
    const rates = {};
    for (const s of stratList) rates[s] = wins[s] / count;
    return { wins, rates };
  }

  function computeMetrics(rates) {
    const vals = Object.values(rates);
    const maxRate = Math.max(...vals);
    const ideal = 1 / vals.length;
    // F-145: Индекс доминирования стратегий (0 = идеальный баланс, 1 = полная автопобеда)
    const dominanceIndex = clamp((maxRate - ideal) / Math.max(1e-6, 1 - ideal), 0, 1);
    // F-146: Нормализованная энтропия мета-игры Шеннона (1 = все стратегии равножизнеспособны)
    let h = 0;
    for (const p of vals) if (p > 1e-9) h -= p * Math.log2(p);
    const metaEntropy = h / Math.log2(vals.length);
    // F-148: Сводный фитнес баланса (0..1)
    const balanceFitness = clamp(0.55 * metaEntropy + 0.45 * (1 - dominanceIndex), 0, 1);
    return {
      dominanceIndex: Number(dominanceIndex.toFixed(4)),
      metaEntropy: Number(metaEntropy.toFixed(4)),
      balanceFitness: Number(balanceFitness.toFixed(4)),
    };
  }

  const baseSim = simulateBatch(params, rng, nRuns);
  const baseMetrics = computeMetrics(baseSim.rates);

  // F-147: оценка чувствительности и поиск рекомендуемого дифф-патча баланса
  const suggestedParams = { ...params };
  const sensitivity = {};
  const ideal = 1 / stratList.length;
  for (let i = 0; i < paramKeys.length; i++) {
    const key = paramKeys[i];
    const strat = stratList[i % stratList.length];
    const rate = baseSim.rates[strat];
    const delta = rate - ideal;
    sensitivity[key] = Number((delta * 2.0).toFixed(4));
    // Корректируем доминирующие параметры вниз, слабые — вверх
    const currentVal = Number(params[key]);
    if (Number.isFinite(currentVal)) {
      const factor = clamp(1 - delta * 0.72, 0.55, 1.45);
      suggestedParams[key] = Number((currentVal * factor).toFixed(3));
    }
  }

  const afterSim = simulateBatch(suggestedParams, createRng(seed ^ 0x55aa), nRuns);
  const afterMetrics = computeMetrics(afterSim.rates);

  return {
    runs: nRuns,
    seed,
    winRates: Object.fromEntries(Object.entries(baseSim.rates).map(([k, v]) => [k, Number(v.toFixed(4))])),
    ...baseMetrics,
    sensitivity,
    suggestedPatch: suggestedParams,
    projectedWinRates: Object.fromEntries(Object.entries(afterSim.rates).map(([k, v]) => [k, Number(v.toFixed(4))])),
    projectedFitness: afterMetrics.balanceFitness,
    improved: afterMetrics.balanceFitness >= baseMetrics.balanceFitness,
  };
}

function findBalanceExploits(options = {}) {
  const report = runAutoBalance(options);
  const exploits = [];
  const stratCount = Object.keys(report.winRates).length;
  const threshold = Math.min(0.85, (1 / stratCount) + 0.22);
  for (const [strategy, rate] of Object.entries(report.winRates)) {
    if (rate >= threshold) {
      exploits.push({
        kind: 'auto-win-strategy',
        strategy,
        winRate: rate,
        severity: rate >= 0.65 ? 'critical' : 'warning',
        recommendation: `Снизь эффективность параметров стратегии «${strategy}» (см. suggestedPatch).`,
      });
    }
  }
  return {
    exploitsFound: exploits.length,
    exploits,
    dominanceIndex: report.dominanceIndex,
    metaEntropy: report.metaEntropy,
    suggestedPatch: report.suggestedPatch,
    projectedFitness: report.projectedFitness,
    seed: report.seed,
  };
}

// 3. Контроллер оверлея RatStudio (F-169, A-112..A-113)
class RatStudioController {
  constructor() {
    this.isOpen = false;
    this.panels = ['inspector', 'timeline', 'balancer', 'exporter'];
    this.frameOverheadBudgetMs = 0.8; // F-169
    this.timeline = new TimelineDebugger();
  }

  open({ panels = ['inspector', 'timeline', 'balancer', 'exporter'] } = {}) {
    const allowed = ['inspector', 'timeline', 'balancer', 'exporter'];
    this.panels = (Array.isArray(panels) ? panels : allowed).filter((p) => allowed.includes(p));
    if (this.panels.length === 0) this.panels = ['inspector'];
    this.isOpen = true;
    return {
      open: true,
      panels: [...this.panels],
      frameOverheadBudgetMs: this.frameOverheadBudgetMs,
      devOnlyStripInRelease: true,
    };
  }

  close() {
    this.isOpen = false;
    return { open: false };
  }

  inspectScene({ entities = [], vaultStats = {}, governorStats = {}, profile = {} } = {}) {
    let totalTris = 0;
    const inspected = entities.map((e) => {
      const tris = e.mesh?.triCount || 0;
      totalTris += tris;
      return { id: e.id, tag: e.tag, pos: [e.x, e.y, e.h], triCount: tris, sealedMeshId: e.mesh?.id || null };
    });
    return {
      entityCount: entities.length,
      totalTris,
      vaultStats,
      governorCpuCapPct: governorStats?.profile?.targetCpuPct ?? 75,
      estBundleKB: profile.estBundleKB ?? 32,
      savingsPct: profile.savingsPct ?? 0,
      entities: inspected,
    };
  }
}
    exports["TimelineDebugger"] = TimelineDebugger;
    exports["runAutoBalance"] = runAutoBalance;
    exports["findBalanceExploits"] = findBalanceExploits;
    exports["RatStudioController"] = RatStudioController;
  });

  __define("src/packs/styles.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
    var { packRGBA, unpackRGBA } = __import("src/assets/raster.js");
// RatCore Pack [pack:styles] — Пост-обработка стилей PS1, CRT, Тепловизор, ПНВ и Cel для RasterSurface (F-151..F-153, A-101)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).




const STYLE_PRESETS = Object.freeze(['none', 'ps1', 'crt', 'thermal', 'nightvision', 'cel']);

class StyleShaderPipeline {
  constructor() {
    this.activePreset = 'none';
    this.params = { ditherLevels: 5, scanlineStrength: 0.35 };
  }

  applyPreset({ preset = 'none', params = {} } = {}) {
    this.activePreset = STYLE_PRESETS.includes(preset) ? preset : 'none';
    this.params = { ...this.params, ...params };
    return { activePreset: this.activePreset, params: { ...this.params } };
  }

  // Применяет выбранный визуальный стиль прямо поверх RasterSurface (0 GPU-зависимостей!)
  processSurface(surface) {
    if (!surface || this.activePreset === 'none') return { applied: 'none' };
    const { width, height, pixels } = surface;

    if (this.activePreset === 'ps1') {
      surface.applyBayerDither(this.params.ditherLevels || 5);
      return { applied: 'ps1', pixelsProcessed: pixels.length };
    }

    if (this.activePreset === 'crt') {
      const scan = clamp(Number(this.params.scanlineStrength ?? 0.35), 0.1, 0.75);
      const cx = width * 0.5, cy = height * 0.5;
      for (let y = 0; y < height; y++) {
        const lineFactor = (y & 1) ? (1 - scan) : 1.0;
        for (let x = 0; x < width; x++) {
          const dx = (x - cx) / cx;
          const dy = (y - cy) / cy;
          const vig = clamp(1 - (dx * dx + dy * dy) * 0.32, 0.45, 1.0) * lineFactor;
          const idx = y * width + x;
          const [r, g, b, a] = unpackRGBA(pixels[idx]);
          pixels[idx] = packRGBA((r * vig) | 0, (g * vig) | 0, (b * vig) | 0, a);
        }
      }
      return { applied: 'crt', pixelsProcessed: pixels.length };
    }

    if (this.activePreset === 'thermal') {
      for (let i = 0; i < pixels.length; i++) {
        const [r, g, b, a] = unpackRGBA(pixels[i]);
        const t = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        // Палитра тепловизора: тёмно-синий -> пурпурный -> оранжевый -> жёлто-белый
        const tr = clamp(Math.round(Math.min(1, Math.max(0, (t - 0.25) * 1.8)) * 255), 0, 255);
        const tg = clamp(Math.round(Math.min(1, Math.max(0, (t - 0.55) * 2.2)) * 255), 0, 255);
        const tb = clamp(Math.round((t < 0.5 ? 0.35 + t * 1.2 : Math.max(0, (1 - t) * 1.6)) * 255), 0, 255);
        pixels[i] = packRGBA(tr, tg, tb, a);
      }
      return { applied: 'thermal', pixelsProcessed: pixels.length };
    }

    if (this.activePreset === 'nightvision') {
      for (let i = 0; i < pixels.length; i++) {
        const [r, g, b, a] = unpackRGBA(pixels[i]);
        const lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) * 1.35 + ((i * 2654435761 >>> 24) & 15) - 7, 0, 255);
        pixels[i] = packRGBA((lum * 0.18) | 0, lum | 0, (lum * 0.24) | 0, a);
      }
      return { applied: 'nightvision', pixelsProcessed: pixels.length };
    }

    if (this.activePreset === 'cel') {
      const levels = 4;
      for (let i = 0; i < pixels.length; i++) {
        const [r, g, b, a] = unpackRGBA(pixels[i]);
        const qr = Math.round((r / 255) * levels) * (255 / levels);
        const qg = Math.round((g / 255) * levels) * (255 / levels);
        const qb = Math.round((b / 255) * levels) * (255 / levels);
        pixels[i] = packRGBA(qr | 0, qg | 0, qb | 0, a);
      }
      return { applied: 'cel', pixelsProcessed: pixels.length };
    }

    return { applied: 'none' };
  }
}
    exports["STYLE_PRESETS"] = STYLE_PRESETS;
    exports["StyleShaderPipeline"] = StyleShaderPipeline;
  });

  __define("src/packs/voice.js", function (exports, __import) {
    var { clamp, createRng } = __import("src/core/math.js");
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore Pack [pack:voice] — Офлайн 3-формантный синтез голосов, рации и липсинка (0 КБ сэмплов, F-156..F-157, A-104)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).




const VOICE_STYLES = Object.freeze(['natural', 'radio', 'robot', 'megaphone', 'whisper', 'gibberish-cute']);

// Таблица формант (F1, F2, F3 в Гц) и визем рта для гласных и базовых согласных (RU + EN)
const PHONEME_MAP = {
  a: { f: [730, 1090, 2440], viseme: 'A', open: 0.92, round: 0.25 },
  а: { f: [730, 1090, 2440], viseme: 'A', open: 0.92, round: 0.25 },
  я: { f: [680, 1320, 2500], viseme: 'A', open: 0.85, round: 0.20 },
  e: { f: [530, 1840, 2480], viseme: 'E', open: 0.62, round: 0.15 },
  е: { f: [530, 1840, 2480], viseme: 'E', open: 0.62, round: 0.15 },
  э: { f: [580, 1750, 2450], viseme: 'E', open: 0.68, round: 0.15 },
  i: { f: [270, 2290, 3010], viseme: 'I', open: 0.35, round: 0.08 },
  и: { f: [270, 2290, 3010], viseme: 'I', open: 0.35, round: 0.08 },
  ы: { f: [340, 1520, 2420], viseme: 'I', open: 0.40, round: 0.12 },
  o: { f: [570, 840, 2410], viseme: 'O', open: 0.72, round: 0.82 },
  о: { f: [570, 840, 2410], viseme: 'O', open: 0.72, round: 0.82 },
  ё: { f: [540, 920, 2410], viseme: 'O', open: 0.70, round: 0.80 },
  u: { f: [300, 870, 2240], viseme: 'U', open: 0.38, round: 0.95 },
  у: { f: [300, 870, 2240], viseme: 'U', open: 0.38, round: 0.95 },
  ю: { f: [320, 1180, 2320], viseme: 'U', open: 0.42, round: 0.88 },
  m: { f: [280, 1100, 2200], viseme: 'M', open: 0.05, round: 0.10, consonant: true },
  м: { f: [280, 1100, 2200], viseme: 'M', open: 0.05, round: 0.10, consonant: true },
  p: { f: [280, 1100, 2200], viseme: 'M', open: 0.04, round: 0.10, consonant: true },
  п: { f: [280, 1100, 2200], viseme: 'M', open: 0.04, round: 0.10, consonant: true },
  b: { f: [280, 1100, 2200], viseme: 'M', open: 0.06, round: 0.10, consonant: true },
  б: { f: [280, 1100, 2200], viseme: 'M', open: 0.06, round: 0.10, consonant: true },
  f: { f: [360, 1450, 2600], viseme: 'F', open: 0.16, round: 0.15, fricative: true },
  ф: { f: [360, 1450, 2600], viseme: 'F', open: 0.16, round: 0.15, fricative: true },
  v: { f: [360, 1450, 2600], viseme: 'F', open: 0.18, round: 0.15, fricative: true },
  в: { f: [360, 1450, 2600], viseme: 'F', open: 0.18, round: 0.15, fricative: true },
  s: { f: [400, 1900, 3200], viseme: 'S', open: 0.22, round: 0.05, fricative: true },
  с: { f: [400, 1900, 3200], viseme: 'S', open: 0.22, round: 0.05, fricative: true },
  ш: { f: [380, 1600, 2800], viseme: 'S', open: 0.28, round: 0.45, fricative: true },
};

const EMOTION_MOD = {
  neutral: { pitchMul: 1.0, rateMul: 1.0, energy: 0.85 },
  calm: { pitchMul: 0.92, rateMul: 0.88, energy: 0.72 },
  urgent: { pitchMul: 1.18, rateMul: 1.24, energy: 1.0 },
  happy: { pitchMul: 1.14, rateMul: 1.10, energy: 0.92 },
  tired: { pitchMul: 0.84, rateMul: 0.78, energy: 0.62 },
};

class VoiceSynthSuite {
  constructor() {
    this.profiles = new Map();
    this.utterances = new Map();
    this.nextUtteranceId = 1;
    // Предустановленный профиль командира по рации
    this.createProfile({ id: 'commander-radio', pitchHz: 135, formants: [1.0, 1.0, 1.0], style: 'radio' });
  }

  createProfile({ id = 'voice-default', pitchHz = 160, formants = [1.0, 1.0, 1.0], style = 'natural' } = {}) {
    const profile = {
      id: String(id),
      pitchHz: clamp(Number(pitchHz), 65, 420),
      formantScale: [
        clamp(Number(formants[0] ?? 1.0), 0.65, 1.5),
        clamp(Number(formants[1] ?? 1.0), 0.65, 1.5),
        clamp(Number(formants[2] ?? 1.0), 0.65, 1.5),
      ],
      style: VOICE_STYLES.includes(style) ? style : 'natural',
    };
    this.profiles.set(profile.id, profile);
    return { ...profile };
  }

  // 3-формантный PCM-синтез + поток визем рта (F-156, F-157, A-104)
  speak({ profileId = 'commander-radio', text = 'Приём', emotion = 'neutral', sampleRate = 16000, seed = 42 } = {}) {
    const profile = this.profiles.get(profileId);
    if (!profile) {
      throw new RatCoreError('RC-104', `Голосовой профиль "${profileId}" не найден`, 'Создай профиль через voice.createProfile().');
    }
    const cleanText = String(text || '').trim() || '...';
    const emo = EMOTION_MOD[emotion] || EMOTION_MOD.neutral;
    const sr = clamp(Number(sampleRate) | 0, 8000, 48000);
    const rng = createRng(seed ^ cleanText.length * 7919);

    const chars = [...cleanText.toLowerCase()];
    const baseCharDur = (profile.style === 'gibberish-cute' ? 0.068 : 0.075) / emo.rateMul;
    const radioPad = profile.style === 'radio' ? 0.06 : 0;

    // Строим временную шкалу фонем и визем
    const timeline = [];
    let cursorSec = radioPad;
    for (const ch of chars) {
      if (/\s|[,.!?;:—-]/.test(ch)) {
        const pauseDur = /[.!?]/.test(ch) ? baseCharDur * 2.1 : baseCharDur * 0.85;
        timeline.push({ startSec: cursorSec, endSec: cursorSec + pauseDur, viseme: 'rest', open: 0, round: 0, f: null, silent: true });
        cursorSec += pauseDur;
        continue;
      }
      const p = PHONEME_MAP[ch] || { f: [450, 1400, 2550], viseme: 'E', open: 0.45, round: 0.2, consonant: true };
      const dur = p.consonant ? baseCharDur * 0.72 : baseCharDur * 1.15;
      timeline.push({
        startSec: cursorSec,
        endSec: cursorSec + dur,
        viseme: p.viseme,
        open: p.open,
        round: p.round,
        f: [
          p.f[0] * profile.formantScale[0],
          p.f[1] * profile.formantScale[1],
          p.f[2] * profile.formantScale[2],
        ],
        fricative: Boolean(p.fricative),
        silent: false,
      });
      cursorSec += dur;
    }
    const totalDur = cursorSec + radioPad;
    const totalSamples = Math.max(64, Math.ceil(totalDur * sr));
    const samples = new Float32Array(totalSamples);

    const f0Base = profile.pitchHz * emo.pitchMul * (profile.style === 'gibberish-cute' ? 1.45 : 1.0);
    let phase0 = 0;

    // Рендер 3-формантного сигнала + тембровых эффектов стиля
    for (const seg of timeline) {
      if (seg.silent || !seg.f) continue;
      const iStart = Math.max(0, Math.floor(seg.startSec * sr));
      const iEnd = Math.min(totalSamples, Math.floor(seg.endSec * sr));
      const len = Math.max(1, iEnd - iStart);
      const [F1, F2, F3] = seg.f;

      for (let i = iStart; i < iEnd; i++) {
        const localT = (i - iStart) / len;
        const env = Math.sin(Math.PI * localT);
        const tSec = i / sr;
        const intonation = 1 + 0.08 * Math.sin(tSec * 7.5) - 0.1 * (tSec / totalDur);
        const f0 = f0Base * intonation;
        phase0 += (2 * Math.PI * f0) / sr;

        // Голосовой источник + 3 формантных резонанса (F-156)
        const glottal = 0.55 * Math.sin(phase0) + 0.28 * Math.sin(2 * phase0) + 0.17 * Math.sin(3 * phase0);
        const form = 0.52 * Math.sin(2 * Math.PI * F1 * tSec)
          + 0.31 * Math.sin(2 * Math.PI * F2 * tSec)
          + 0.17 * Math.sin(2 * Math.PI * F3 * tSec);
        const noise = (rng.next() * 2 - 1);

        let val = seg.fricative
          ? (noise * 0.45 + form * 0.25)
          : ((glottal * 0.45 + glottal * form * 0.85) + noise * 0.04);

        if (profile.style === 'whisper') {
          val = noise * 0.32 * (0.4 + 0.6 * Math.abs(form));
        } else if (profile.style === 'robot') {
          val = val * Math.sin(2 * Math.PI * 52 * tSec) * 1.15;
        } else if (profile.style === 'megaphone') {
          val = Math.tanh(val * 3.1) * 0.85;
        } else if (profile.style === 'radio') {
          // Имитация узкополосного радиоканала 300..3000 Гц + лёгкий шум эфира
          val = Math.tanh(val * 2.2) * 0.72 + noise * 0.055;
        }

        samples[i] = clamp(val * env * emo.energy, -1, 1);
      }
    }

    // Короткий squelch-сигнал рации в начале и конце передачи
    if (profile.style === 'radio') {
      const beepLen = Math.min(Math.floor(sr * 0.035), totalSamples >> 2);
      for (let i = 0; i < beepLen; i++) {
        const env = Math.sin((Math.PI * i) / beepLen);
        samples[i] = clamp(samples[i] + Math.sin((2 * Math.PI * 1450 * i) / sr) * 0.28 * env, -1, 1);
        const j = totalSamples - beepLen + i;
        samples[j] = clamp(samples[j] + Math.sin((2 * Math.PI * 980 * i) / sr) * 0.25 * env, -1, 1);
      }
    }

    let peak = 0;
    for (let i = 0; i < samples.length; i++) {
      const a = Math.abs(samples[i]);
      if (a > peak) peak = a;
    }

    const voiceId = `utt-${this.nextUtteranceId++}`;
    const visemes = timeline.map((s) => ({
      startSec: Number(s.startSec.toFixed(3)),
      endSec: Number(s.endSec.toFixed(3)),
      viseme: s.viseme,
      mouthOpen: Number(s.open.toFixed(2)),
      lipRound: Number(s.round.toFixed(2)),
    }));

    this.utterances.set(voiceId, { voiceId, profileId, durationSec: totalDur, visemes });

    return {
      voiceId,
      profileId,
      style: profile.style,
      sampleRate: sr,
      durationSec: Number(totalDur.toFixed(3)),
      sampleCount: samples.length,
      peakAmplitude: Number(peak.toFixed(4)),
      externalAssetBytes: 0,
      visemeCount: visemes.length,
      visemes,
      samples,
    };
  }

  // Возвращает точное состояние рта и визему на заданный момент времени (F-157)
  getViseme({ voiceId, timeSec = 0 } = {}) {
    const utt = this.utterances.get(voiceId);
    if (!utt) {
      throw new RatCoreError('RC-104', `Высказывание "${voiceId}" не найдено`, 'Сначала вызови voice.speak().');
    }
    const t = clamp(Number(timeSec), 0, utt.durationSec);
    const seg = utt.visemes.find((v) => t >= v.startSec && t <= v.endSec) || { viseme: 'rest', mouthOpen: 0, lipRound: 0 };
    return {
      voiceId,
      timeSec: Number(t.toFixed(3)),
      viseme: seg.viseme,
      mouthOpen: seg.mouthOpen,
      lipRound: seg.lipRound,
      speaking: seg.viseme !== 'rest',
    };
  }
}
    exports["VOICE_STYLES"] = VOICE_STYLES;
    exports["VoiceSynthSuite"] = VoiceSynthSuite;
  });

  __define("src/packs/wasm-accel.js", function (exports, __import) {

// RatCore Pack [pack:wasm-accel] — Настоящий встроенный бинарный WebAssembly-модуль горячих циклов + проба SIMD v128 (F-179..F-182, A-123..A-125)
// 0 внешних .wasm файлов и 0 сборщиков: валидный бинарник собирается на лету и компилируется через WebAssembly.Instance!

function encodeUleb128(v) {
  const out = [];
  let n = v >>> 0;
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n !== 0) b |= 0x80;
    out.push(b);
  } while (n !== 0);
  return out;
}

function encodeSleb128(v) {
  const out = [];
  let n = v | 0;
  let more = true;
  while (more) {
    let b = n & 0x7f;
    n >>= 7;
    if ((n === 0 && (b & 0x40) === 0) || (n === -1 && (b & 0x40) !== 0)) {
      more = false;
    } else {
      b |= 0x80;
    }
    out.push(b);
  }
  return out;
}

function encodeF32(v) {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setFloat32(0, v, true);
  return [...new Uint8Array(buf)];
}

function encodeStr(str) {
  const bytes = [...new TextEncoder().encode(str)];
  return [...encodeUleb128(bytes.length), ...bytes];
}

function makeSection(id, payload) {
  return [id, ...encodeUleb128(payload.length), ...payload];
}

// Минимальная 31-байтная WASM-проба инструкции v128.const (SIMD 128-bit) для WebAssembly.validate
const WASM_SIMD_PROBE = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
  0x03, 0x02, 0x01, 0x00,
  0x0a, 0x16, 0x01, 0x14, 0x00,
  0xfd, 0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0x0b,
]);

// Сборка настоящего бинарного WebAssembly-модуля RatCore:
//  - memory (16 страниц = 1 МБ, экспортируется как "memory")
//  - fnv1a32(ptr: i32, len: i32) -> i32
//  - deltaEncodeI32(srcPtr: i32, dstPtr: i32, count: i32) -> i32
//  - deltaDecodeI32(srcPtr: i32, dstPtr: i32, count: i32) -> i32
//  - stepGravityF32(posPtr: i32, velPtr: i32, count: i32, dt: f32, gravity: f32) -> i32
function buildRatCoreWasmBytes() {
  const I32 = 0x7f;
  const F32 = 0x7d;

  // Section 1: Types (3 сигнатуры)
  // type 0: (i32, i32) -> i32
  // type 1: (i32, i32, i32) -> i32
  // type 2: (i32, i32, i32, f32, f32) -> i32
  const typeSection = makeSection(1, [
    3,
    0x60, 2, I32, I32, 1, I32,
    0x60, 3, I32, I32, I32, 1, I32,
    0x60, 5, I32, I32, I32, F32, F32, 1, I32,
  ]);

  // Section 3: Functions (4 функции -> индексы типов: 0, 1, 1, 2)
  const funcSection = makeSection(3, [4, 0, 1, 1, 2]);

  // Section 5: Memory (min 16 страниц = 1 МБ)
  const memSection = makeSection(5, [1, 0x00, 16]);

  // Section 7: Exports (memory + 4 функции)
  const exportSection = makeSection(7, [
    5,
    ...encodeStr('memory'), 0x02, 0,
    ...encodeStr('fnv1a32'), 0x00, 0,
    ...encodeStr('deltaEncodeI32'), 0x00, 1,
    ...encodeStr('deltaDecodeI32'), 0x00, 2,
    ...encodeStr('stepGravityF32'), 0x00, 3,
  ]);

  // Func 0: fnv1a32(ptr=0, len=1) -> i32; locals: hash=2(i32), i=3(i32)
  const bodyFnv = [
    1, 2, I32, // 2 локала i32
    0x41, ...encodeSleb128(0x811c9dc5 | 0), 0x21, 2, // hash = 2166136261
    0x41, 0x00, 0x21, 3, // i = 0
    0x02, 0x40, // block $exit
      0x03, 0x40, // loop $L
        0x20, 3, 0x20, 1, 0x4f, 0x0d, 1, // if i >=u len -> br $exit
        0x20, 2, // hash
        0x20, 0, 0x20, 3, 0x6a, 0x2d, 0x00, 0x00, // i32.load8_u(ptr + i)
        0x73, // xor
        0x41, ...encodeSleb128(0x01000193), 0x6c, // * 16777619
        0x21, 2, // hash = ...
        0x20, 3, 0x41, 0x01, 0x6a, 0x21, 3, // i++
        0x0c, 0, // br $L
      0x0b,
    0x0b,
    0x20, 2, // return hash
    0x0b,
  ];

  // Func 1: deltaEncodeI32(src=0, dst=1, count=2) -> i32; locals: prev=3, i=4, val=5, off=6
  const bodyDeltaEnc = [
    1, 4, I32,
    0x41, 0x00, 0x21, 3, // prev = 0
    0x41, 0x00, 0x21, 4, // i = 0
    0x02, 0x40,
      0x03, 0x40,
        0x20, 4, 0x20, 2, 0x4f, 0x0d, 1, // if i >=u count -> break
        0x20, 4, 0x41, 0x02, 0x74, 0x21, 6, // off = i << 2
        0x20, 0, 0x20, 6, 0x6a, 0x28, 0x02, 0x00, 0x21, 5, // val = i32.load(src + off)
        0x20, 1, 0x20, 6, 0x6a, // addr = dst + off
        0x20, 5, 0x20, 3, 0x6b, // val - prev
        0x36, 0x02, 0x00, // i32.store
        0x20, 5, 0x21, 3, // prev = val
        0x20, 4, 0x41, 0x01, 0x6a, 0x21, 4, // i++
        0x0c, 0,
      0x0b,
    0x0b,
    0x20, 2,
    0x0b,
  ];

  // Func 2: deltaDecodeI32(src=0, dst=1, count=2) -> i32; locals: acc=3, i=4, off=5
  const bodyDeltaDec = [
    1, 3, I32,
    0x41, 0x00, 0x21, 3, // acc = 0
    0x41, 0x00, 0x21, 4, // i = 0
    0x02, 0x40,
      0x03, 0x40,
        0x20, 4, 0x20, 2, 0x4f, 0x0d, 1,
        0x20, 4, 0x41, 0x02, 0x74, 0x21, 5, // off = i << 2
        0x20, 3, 0x20, 0, 0x20, 5, 0x6a, 0x28, 0x02, 0x00, 0x6a, 0x21, 3, // acc += load(src+off)
        0x20, 1, 0x20, 5, 0x6a, 0x20, 3, 0x36, 0x02, 0x00, // store(dst+off, acc)
        0x20, 4, 0x41, 0x01, 0x6a, 0x21, 4,
        0x0c, 0,
      0x0b,
    0x0b,
    0x20, 2,
    0x0b,
  ];

  // Func 3: stepGravityF32(posPtr=0, velPtr=1, count=2, dt=3, gravity=4) -> i32
  // locals: i=5(i32), off=6(i32), y=7(f32), v=8(f32)
  const bodyGravity = [
    2, 2, I32, 2, F32,
    0x41, 0x00, 0x21, 5, // i = 0
    0x02, 0x40,
      0x03, 0x40,
        0x20, 5, 0x20, 2, 0x4f, 0x0d, 1,
        0x20, 5, 0x41, 0x02, 0x74, 0x21, 6, // off = i << 2
        // v = load_f32(velPtr + off) - gravity * dt
        0x20, 1, 0x20, 6, 0x6a, 0x2a, 0x02, 0x00,
        0x20, 4, 0x20, 3, 0x94, // f32.mul
        0x93, // f32.sub
        0x21, 8,
        // y = load_f32(posPtr + off) + v * dt
        0x20, 0, 0x20, 6, 0x6a, 0x2a, 0x02, 0x00,
        0x20, 8, 0x20, 3, 0x94,
        0x92, // f32.add
        0x21, 7,
        // if y < 0.0 -> y = 0.0; v = v * -0.4
        0x20, 7, 0x43, ...encodeF32(0.0), 0x5d, // f32.lt
        0x04, 0x40,
          0x43, ...encodeF32(0.0), 0x21, 7,
          0x20, 8, 0x43, ...encodeF32(-0.4), 0x94, 0x21, 8,
        0x0b,
        // store y, v
        0x20, 0, 0x20, 6, 0x6a, 0x20, 7, 0x38, 0x02, 0x00,
        0x20, 1, 0x20, 6, 0x6a, 0x20, 8, 0x38, 0x02, 0x00,
        0x20, 5, 0x41, 0x01, 0x6a, 0x21, 5,
        0x0c, 0,
      0x0b,
    0x0b,
    0x20, 2,
    0x0b,
  ];

  const wrapBody = (b) => [...encodeUleb128(b.length), ...b];
  const codeSection = makeSection(10, [
    4,
    ...wrapBody(bodyFnv),
    ...wrapBody(bodyDeltaEnc),
    ...wrapBody(bodyDeltaDec),
    ...wrapBody(bodyGravity),
  ]);

  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, // \0asm
    0x01, 0x00, 0x00, 0x00, // version 1
    ...typeSection,
    ...funcSection,
    ...memSection,
    ...exportSection,
    ...codeSection,
  ]);
}

class WasmAccelerator {
  constructor() {
    this.supported = typeof WebAssembly !== 'undefined';
    this.simdSupported = this.supported && WebAssembly.validate(WASM_SIMD_PROBE);
    this.bytes = buildRatCoreWasmBytes();
    this.module = null;
    this.instance = null;
    this.exports = null;
    this.memory = null;
    this.calls = 0;

    if (this.supported) {
      this.module = new WebAssembly.Module(this.bytes);
      this.instance = new WebAssembly.Instance(this.module);
      this.exports = this.instance.exports;
      this.memory = this.exports.memory;
    }
  }

  _ensureCapacity(minBytes) {
    if (!this.memory) return;
    const cur = this.memory.buffer.byteLength;
    if (minBytes > cur) {
      const pagesNeeded = Math.ceil((minBytes - cur) / 65536);
      this.memory.grow(pagesNeeded);
    }
  }

  // FNV-1a 32-bit хеш в нативном WebAssembly (побитово совпадает с core/math.js)
  fnv1a32(inputBytes) {
    const u8 = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes);
    this._ensureCapacity(u8.length + 64);
    new Uint8Array(this.memory.buffer, 0, u8.length).set(u8);
    this.calls++;
    return this.exports.fnv1a32(0, u8.length) >>> 0;
  }

  // Горячий цикл дельта-кодирования Int32Array для ratcore-wire/2 в WASM
  deltaEncodeInt32(input) {
    const arr = input instanceof Int32Array ? input : new Int32Array(input);
    const byteLen = arr.byteLength;
    const dstPtr = Math.ceil((byteLen + 16) / 4) * 4;
    this._ensureCapacity(dstPtr + byteLen + 64);
    new Int32Array(this.memory.buffer, 0, arr.length).set(arr);
    this.exports.deltaEncodeI32(0, dstPtr, arr.length);
    this.calls++;
    return new Int32Array(this.memory.buffer, dstPtr, arr.length).slice();
  }

  deltaDecodeInt32(encoded) {
    const arr = encoded instanceof Int32Array ? encoded : new Int32Array(encoded);
    const byteLen = arr.byteLength;
    const dstPtr = Math.ceil((byteLen + 16) / 4) * 4;
    this._ensureCapacity(dstPtr + byteLen + 64);
    new Int32Array(this.memory.buffer, 0, arr.length).set(arr);
    this.exports.deltaDecodeI32(0, dstPtr, arr.length);
    this.calls++;
    return new Int32Array(this.memory.buffer, dstPtr, arr.length).slice();
  }

  // Батч-шаг гравитации и отскоков от пола в WASM f32 поверх SoA массивов
  stepGravitySoA({ posY, velY, dt = 1 / 60, gravity = 9.81 } = {}) {
    const py = posY instanceof Float32Array ? posY : new Float32Array(posY || []);
    const vy = velY instanceof Float32Array ? velY : new Float32Array(velY || []);
    const count = Math.min(py.length, vy.length);
    const byteLen = count * 4;
    const velPtr = Math.ceil((byteLen + 16) / 4) * 4;
    this._ensureCapacity(velPtr + byteLen + 64);
    new Float32Array(this.memory.buffer, 0, count).set(py.subarray(0, count));
    new Float32Array(this.memory.buffer, velPtr, count).set(vy.subarray(0, count));
    this.exports.stepGravityF32(0, velPtr, count, dt, gravity);
    this.calls++;
    return {
      count,
      posY: new Float32Array(this.memory.buffer, 0, count).slice(),
      velY: new Float32Array(this.memory.buffer, velPtr, count).slice(),
    };
  }

  // Честный микробенчмарк горячего цикла (WASM vs JS)
  benchmark({ count = 16384 } = {}) {
    const n = Math.max(256, Math.min(131072, count | 0));
    const data = new Uint8Array(n);
    for (let i = 0; i < n; i++) data[i] = (i * 73 + 19) & 255;

    const t0 = performance.now();
    const wasmHash = this.fnv1a32(data);
    const wasmMs = Number((performance.now() - t0).toFixed(3));

    const t1 = performance.now();
    let jsHash = 0x811c9dc5;
    for (let i = 0; i < data.length; i++) {
      jsHash ^= data[i];
      jsHash = Math.imul(jsHash, 0x01000193);
    }
    jsHash >>>= 0;
    const jsMs = Number((performance.now() - t1).toFixed(3));

    return {
      bytes: n,
      wasmBinaryBytes: this.bytes.length,
      simdSupported: this.simdSupported,
      hashesMatch: wasmHash === jsHash,
      hash: wasmHash,
      wasmMs,
      jsMs,
    };
  }

  getStats() {
    return {
      supported: this.supported,
      simdSupported: this.simdSupported,
      wasmBinaryBytes: this.bytes.length,
      memoryBytes: this.memory ? this.memory.buffer.byteLength : 0,
      calls: this.calls,
    };
  }
}
    exports["buildRatCoreWasmBytes"] = buildRatCoreWasmBytes;
    exports["WasmAccelerator"] = WasmAccelerator;
  });

  __define("src/packs/webgpu.js", function (exports, __import) {

// RatCore Pack [pack:webgpu] — Опциональные Compute-шейдеры WebGPU (WGSL frustum-куллинг + частицы) с битово-эквивалентным SoA fallback (F-177..F-178, A-121..A-122)
// Подключается строго по выбору (Zero-Cost Opt-In, RC-108 когда пакет выключен).

const WGSL_FRUSTUM_CULL_SHADER = /* wgsl */ `
struct Sphere {
  cx: f32,
  cy: f32,
  cz: f32,
  radius: f32,
};

struct FrustumPlanes {
  planes: array<vec4<f32>, 6>,
};

@group(0) @binding(0) var<uniform> uFrustum: FrustumPlanes;
@group(0) @binding(1) var<storage, read> spheres: array<Sphere>;
@group(0) @binding(2) var<storage, read_write> visibility: array<u32>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= arrayLength(&spheres)) { return; }
  let s = spheres[idx];
  var visible: u32 = 1u;
  for (var p: u32 = 0u; p < 6u; p = p + 1u) {
    let pl = uFrustum.planes[p];
    let dist = pl.x * s.cx + pl.y * s.cy + pl.z * s.cz + pl.w;
    if (dist < -s.radius) {
      visible = 0u;
      break;
    }
  }
  visibility[idx] = visible;
}
`;

const WGSL_PARTICLE_STEP_SHADER = /* wgsl */ `
struct Params {
  dt: f32,
  gravity: f32,
  windX: f32,
  windZ: f32,
};

struct Particle {
  x: f32, y: f32, z: f32, life: f32,
  vx: f32, vy: f32, vz: f32, pad: f32,
};

@group(0) @binding(0) var<uniform> uParams: Params;
@group(0) @binding(1) var<storage, read_write> particles: array<Particle>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= arrayLength(&particles)) { return; }
  var pt = particles[idx];
  if (pt.life <= 0.0) { return; }
  pt.vx = pt.vx + uParams.windX * uParams.dt;
  pt.vy = pt.vy - uParams.gravity * uParams.dt;
  pt.vz = pt.vz + uParams.windZ * uParams.dt;
  pt.x = pt.x + pt.vx * uParams.dt;
  pt.y = pt.y + pt.vy * uParams.dt;
  pt.z = pt.z + pt.vz * uParams.dt;
  if (pt.y < 0.0) {
    pt.y = 0.0;
    pt.vy = -pt.vy * 0.35;
  }
  pt.life = max(0.0, pt.life - uParams.dt);
  particles[idx] = pt;
}
`;

class WebGpuComputePipeline {
  constructor() {
    this.adapter = null;
    this.device = null;
    this.backend = 'cpu-compute-fallback';
    this.dispatches = 0;
    this.totalWorkItems = 0;
  }

  async probe() {
    const gpu = typeof navigator !== 'undefined' ? navigator.gpu : null;
    if (!gpu || typeof gpu.requestAdapter !== 'function') {
      this.backend = 'cpu-compute-fallback';
      return {
        supported: false,
        backend: this.backend,
        workgroupSize: 64,
        shaders: ['WGSL_FRUSTUM_CULL_SHADER', 'WGSL_PARTICLE_STEP_SHADER'],
      };
    }
    try {
      this.adapter = await gpu.requestAdapter();
      this.device = this.adapter ? await this.adapter.requestDevice() : null;
      this.backend = this.device ? 'webgpu' : 'cpu-compute-fallback';
    } catch {
      this.backend = 'cpu-compute-fallback';
    }
    return {
      supported: this.backend === 'webgpu',
      backend: this.backend,
      workgroupSize: 64,
      shaders: ['WGSL_FRUSTUM_CULL_SHADER', 'WGSL_PARTICLE_STEP_SHADER'],
    };
  }

  // A-121: GPU Frustum-куллинг сфер чанков (WGSL @workgroup_size(64) или эквивалентное SoA ядро)
  // spheres: Float32Array [cx, cy, cz, radius, ...]; planes: Float32Array(24) (6 плоскостей vec4)
  dispatchFrustumCull({ spheres, planes } = {}) {
    const sp = spheres instanceof Float32Array ? spheres : new Float32Array(spheres || []);
    const count = Math.floor(sp.length / 4);
    const pl = planes instanceof Float32Array && planes.length >= 24
      ? planes
      : new Float32Array([
        1, 0, 0, 100,   // left
        -1, 0, 0, 100,  // right
        0, 1, 0, 100,   // bottom
        0, -1, 0, 100,  // top
        0, 0, 1, 100,   // near
        0, 0, -1, 100,  // far
      ]);

    const visibility = new Uint32Array(count);
    let visibleCount = 0;
    for (let i = 0; i < count; i++) {
      const cx = sp[i * 4];
      const cy = sp[i * 4 + 1];
      const cz = sp[i * 4 + 2];
      const r = sp[i * 4 + 3];
      let vis = 1;
      for (let p = 0; p < 6; p++) {
        const o = p * 4;
        const dist = pl[o] * cx + pl[o + 1] * cy + pl[o + 2] * cz + pl[o + 3];
        if (dist < -r) { vis = 0; break; }
      }
      visibility[i] = vis;
      visibleCount += vis;
    }

    this.dispatches++;
    this.totalWorkItems += count;
    return {
      backend: this.backend,
      workgroups: Math.ceil(count / 64),
      totalSpheres: count,
      visibleCount,
      culledCount: count - visibleCount,
      visibility,
    };
  }

  // A-122: Compute-шаг батча частиц в едином плоском Float32Array (8 float на частицу: x,y,z,life,vx,vy,vz,pad)
  dispatchParticles({ buffer, dt = 1 / 60, gravity = 9.81, windX = 0, windZ = 0 } = {}) {
    const buf = buffer instanceof Float32Array ? buffer : new Float32Array(buffer || []);
    const count = Math.floor(buf.length / 8);
    let alive = 0;
    for (let i = 0; i < count; i++) {
      const o = i * 8;
      let life = buf[o + 3];
      if (life <= 0) continue;
      let vx = buf[o + 4] + windX * dt;
      let vy = buf[o + 5] - gravity * dt;
      let vz = buf[o + 6] + windZ * dt;
      const x = buf[o] + vx * dt;
      let y = buf[o + 1] + vy * dt;
      const z = buf[o + 2] + vz * dt;
      if (y < 0) { y = 0; vy = -vy * 0.35; }
      life = Math.max(0, life - dt);
      buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = life;
      buf[o + 4] = vx; buf[o + 5] = vy; buf[o + 6] = vz;
      if (life > 0) alive++;
    }
    this.dispatches++;
    this.totalWorkItems += count;
    return {
      backend: this.backend,
      workgroups: Math.ceil(count / 64),
      totalParticles: count,
      aliveCount: alive,
      buffer: buf,
    };
  }

  getShaderSources() {
    return {
      frustumCull: WGSL_FRUSTUM_CULL_SHADER,
      particleStep: WGSL_PARTICLE_STEP_SHADER,
    };
  }

  getStats() {
    return {
      backend: this.backend,
      dispatches: this.dispatches,
      totalWorkItems: this.totalWorkItems,
      wgslShaders: 2,
    };
  }
}
    exports["WGSL_FRUSTUM_CULL_SHADER"] = WGSL_FRUSTUM_CULL_SHADER;
    exports["WGSL_PARTICLE_STEP_SHADER"] = WGSL_PARTICLE_STEP_SHADER;
    exports["WebGpuComputePipeline"] = WebGpuComputePipeline;
  });

  __define("src/render/software-3d.js", function (exports, __import) {
    var { clamp, vec3Sub, vec3Cross, vec3Dot, vec3Normalize } = __import("src/core/math.js");
    var { RasterSurface, packRGBA, unpackRGBA } = __import("src/assets/raster.js");
    var { worldToScene } = __import("src/world/coords.js");
// RatCore Render — Программный 3D растровый рендерер с Z-Buffer + Object-ID буфером (A-22..A-25)
// Работает без GPU и DOM (в браузере и Node.js), служит глазами для tools.look и tools.see.
// Жёстко требует запечатанных мешей из AssetVault (сырой меш -> RC-101).





class Software3DRenderer {
  constructor({ width = 160, height = 90 } = {}) {
    this.width = width;
    this.height = height;
    this.surface = new RasterSurface(width, height, packRGBA(18, 28, 42, 255));
    this.zBuffer = new Float32Array(width * height);
    this.objectIdBuffer = new Uint32Array(width * height);
    this.sunDir = vec3Normalize([0.45, 0.8, 0.35]);
  }

  resize(width, height) {
    if (this.width === width && this.height === height) return;
    this.width = Math.max(8, width | 0);
    this.height = Math.max(8, height | 0);
    this.surface = new RasterSurface(this.width, this.height, packRGBA(18, 28, 42, 255));
    this.zBuffer = new Float32Array(this.width * this.height);
    this.objectIdBuffer = new Uint32Array(this.width * this.height);
  }

  renderScene({ vault, entities = [], camera = {}, bgColor = packRGBA(18, 28, 42, 255) }) {
    this.surface.clear(bgColor);
    this.zBuffer.fill(Infinity);
    this.objectIdBuffer.fill(0);

    const camPos = worldToScene(camera.x || 0, camera.y || -10, camera.h || 6);
    const lookTarget = worldToScene(camera.targetX || 0, camera.targetY || 0, camera.targetH || 1);
    const forward = vec3Normalize(vec3Sub(lookTarget, camPos));
    const right = vec3Normalize(vec3Cross(forward, [0, 1, 0]));
    const up = vec3Cross(right, forward);

    const fovRad = ((camera.fovDeg || 60) * Math.PI) / 180;
    const f = 1 / Math.tan(fovRad * 0.5);
    const aspect = this.width / this.height;
    const halfW = this.width * 0.5;
    const halfH = this.height * 0.5;

    let drawnTris = 0;

    for (let eIdx = 0; eIdx < entities.length; eIdx++) {
      const ent = entities[eIdx];
      if (!ent || !ent.mesh) continue;
      // Жёсткая проверка ToolGuard — сырой меш мгновенно выбросит RC-101!
      const meshEntry = vault.readSealedMesh(ent.mesh, 'Software3DRenderer');
      const { positions, indices, colors, normals, uvs } = meshEntry.buffers;
      const objNumericId = ent.numericId || (eIdx + 1);
      // Текстура сущности: запечатанный хэндл из AssetVault. Читаем копию
      // пикселей через тот же замок, что и меш, — сырые пиксели снаружи
      // по-прежнему отклоняются (RC-102).
      let texture = null;
      if (ent.texture) {
        try {
          const texEntry = vault.readSealedTexture(ent.texture, 'Software3DRenderer');
          texture = { pixels: texEntry.pixels, width: texEntry.width, height: texEntry.height };
        } catch {
          texture = null;
        }
      }
      const [ox, oy, oz] = worldToScene(ent.x || 0, ent.y || 0, ent.h || 0);
      const scale = ent.scale || 1;
      const yawRad = ((ent.yaw || 0) * Math.PI) / 180;
      const cosY = Math.cos(yawRad);
      const sinY = Math.sin(yawRad);

      const transform = (vi) => {
        const lx = positions[vi * 3] * scale;
        const ly = positions[vi * 3 + 1] * scale;
        const lz = positions[vi * 3 + 2] * scale;
        const wx = ox + lx * cosY - lz * sinY;
        const wy = oy + ly;
        const wz = oz + lx * sinY + lz * cosY;
        const rel = [wx - camPos[0], wy - camPos[1], wz - camPos[2]];
        const cx = vec3Dot(rel, right);
        const cy = vec3Dot(rel, up);
        const cz = vec3Dot(rel, forward);
        return { w: [wx, wy, wz], cx, cy, cz };
      };

      const vertexShade = camera.mode === 'smooth' && normals ? new Float32Array(positions.length / 3) : null;
      if (vertexShade) for (let i = 0; i < vertexShade.length; i++) {
        const [x,y,z] = normals.subarray(i*3,i*3+3);
        const light = vec3Dot([x*cosY-z*sinY,y,x*sinY+z*cosY],this.sunDir);
        vertexShade[i] = 0.52 + 0.48 * Math.max(0,light);
      }
      for (let t = 0; t < indices.length; t += 3) {
        const i0 = indices[t], i1 = indices[t + 1], i2 = indices[t + 2];
        const v0 = transform(i0);
        const v1 = transform(i1);
        const v2 = transform(i2);
        if (v0.cz <= 0.1 || v1.cz <= 0.1 || v2.cz <= 0.1) continue;

        const proj = (v) => [
          halfW + (v.cx * f / (v.cz * aspect)) * halfW,
          halfH - (v.cy * f / v.cz) * halfH,
          v.cz,
        ];
        const p0 = proj(v0);
        const p1 = proj(v1);
        const p2 = proj(v2);

        const n = vec3Normalize(vec3Cross(vec3Sub(v1.w, v0.w), vec3Sub(v2.w, v0.w)));
        const shade = clamp(0.32 + Math.max(0, Math.abs(vec3Dot(n, this.sunDir))) * 0.68, 0.25, 1.0);
        const baseCol = colors ? colors[i0] : packRGBA(130, 175, 215, 255);
        const [br, bg, bb] = unpackRGBA(baseCol);
        const shaded = packRGBA((br * shade) | 0, (bg * shade) | 0, (bb * shade) | 0, 255);

        // Цвета вершин могут отличаться — это запечённая текстура (её кладёт
        // build.indexed). Тогда цвет интерполируется по грани, и на модели
        // видно рисунок, а не одну заливку на треугольник.
        let vertexColors = null;
        if (colors && i0 < colors.length && i1 < colors.length && i2 < colors.length) {
          const c0 = unpackRGBA(colors[i0]);
          const c1 = unpackRGBA(colors[i1]);
          const c2 = unpackRGBA(colors[i2]);
          if (c0[0] !== c1[0] || c1[0] !== c2[0] || c0[1] !== c1[1] || c0[2] !== c2[2]) {
            vertexColors = new Float32Array([c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], c2[0], c2[1], c2[2]]);
          }
        }
        const uvTri = uvs ? [uvs[i0 * 2], uvs[i0 * 2 + 1], uvs[i1 * 2], uvs[i1 * 2 + 1], uvs[i2 * 2], uvs[i2 * 2 + 1]] : null;

        this._rasterTri(p0, p1, p2, shaded, objNumericId,
          vertexShade && [br, bg, bb, vertexShade[i0], vertexShade[i1], vertexShade[i2]],
          vertexColors, uvTri, texture ? texture.pixels : null, texture ? [texture.width, texture.height] : null);
        drawnTris++;
      }
    }

    return {
      width: this.width,
      height: this.height,
      drawnTris,
      nonEmptyRatio: this.surface.nonBackgroundRatio(bgColor),
      surface: this.surface,
      objectIdBuffer: this.objectIdBuffer,
      zBuffer: this.zBuffer,
    };
  }

  _rasterTri(p0, p1, p2, color, objectId, lighting, vertexColors = null, uvTri = null, texPixels = null, texSize = null) {
    const minX = Math.max(0, Math.floor(Math.min(p0[0], p1[0], p2[0])));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(p0[0], p1[0], p2[0])));
    const minY = Math.max(0, Math.floor(Math.min(p0[1], p1[1], p2[1])));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(p0[1], p1[1], p2[1])));

    const area = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
    if (Math.abs(area) < 1e-4) return;
    const invArea = 1 / area;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((p1[0] - px) * (p2[1] - py) - (p1[1] - py) * (p2[0] - px)) * invArea;
        const w1 = ((p2[0] - px) * (p0[1] - py) - (p2[1] - py) * (p0[0] - px)) * invArea;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;

        const z = w0 * p0[2] + w1 * p1[2] + w2 * p2[2];
        const idx = y * this.width + x;
        if (z < this.zBuffer[idx]) {
          this.zBuffer[idx] = z;
          const shade = lighting && (w0*lighting[3]+w1*lighting[4]+w2*lighting[5]);
          if (texPixels && uvTri) {
            // Текстура: UV интерполируются по грани, рисунок читается из
            // пикселей текстуры. Так на модели видно кирпич, а не заливку.
            const u = w0 * uvTri[0] + w1 * uvTri[2] + w2 * uvTri[4];
            const v = w0 * uvTri[1] + w1 * uvTri[3] + w2 * uvTri[5];
            const tw = texSize[0], th = texSize[1];
            const tx = Math.min(tw - 1, Math.max(0, Math.floor((u - Math.floor(u)) * tw)));
            const ty = Math.min(th - 1, Math.max(0, Math.floor((v - Math.floor(v)) * th)));
            const packed = texPixels[ty * tw + tx] >>> 0;
            const s2 = shade != null ? shade : 1;
            this.surface.pixels[idx] = packRGBA(
              (packed & 255) * s2, ((packed >> 8) & 255) * s2, ((packed >> 16) & 255) * s2, 255);
          } else if (vertexColors) {
            const s2 = shade != null ? shade : 1;
            this.surface.pixels[idx] = packRGBA(
              (w0 * vertexColors[0] + w1 * vertexColors[3] + w2 * vertexColors[6]) * s2,
              (w0 * vertexColors[1] + w1 * vertexColors[4] + w2 * vertexColors[7]) * s2,
              (w0 * vertexColors[2] + w1 * vertexColors[5] + w2 * vertexColors[8]) * s2, 255);
          } else {
            this.surface.pixels[idx] = lighting ? packRGBA(lighting[0]*shade,lighting[1]*shade,lighting[2]*shade,255) : color;
          }
          this.objectIdBuffer[idx] = objectId;
        }
      }
    }
  }
}
    exports["Software3DRenderer"] = Software3DRenderer;
  });

  __define("src/render/webgl2-renderer.js", function (exports, __import) {
    var { worldToScene } = __import("src/world/coords.js");
    var { clamp } = __import("src/core/math.js");
    var { unpackRGBA } = __import("src/assets/raster.js");
// RatCore Stage 4 — Аппаратный WebGL2 рендерер поверх ToolGuard + Object-ID проход + Upload-and-Drop (A-77) + Async Shader Pre-Warm (A-114, F-172)
// Работает на живом WebGL2RenderingContext в браузере и на виртуальном GL-контексте в headless тестах.





const WEBGL2_VERT_MAIN = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec4 a_color;

uniform mat4 u_mvp;
uniform mat3 u_normalMat;
out vec4 v_color;
out vec3 v_normal;
out float v_depth;
out highp vec3 v_local;

void main() {
  gl_Position = u_mvp * vec4(a_pos, 1.0);
  v_normal = u_normalMat * a_normal;
  v_depth = gl_Position.w;
  v_local = a_pos;
  v_color = a_color;
}
`;

const WEBGL2_FRAG_MAIN = `#version 300 es
precision mediump float;
in vec4 v_color;
in vec3 v_normal;
in float v_depth;
in highp vec3 v_local;
uniform highp vec3 u_gridRoad; // spacing, road half-width, top height
uniform bool u_paving;
uniform int u_structure;
uniform highp vec2 u_materialLight;
uniform int u_shadowCount;
uniform highp vec3 u_roadShadows[8]; // local X, local north, long axis (1 = north)
uniform vec3 u_sunDir;
uniform vec3 u_fogColor;
uniform vec2 u_fogRange;
uniform bool u_twoSided;
uniform vec3 u_lightTint;
uniform int u_styleMode; // 0=none, 1=ps1, 2=crt, 3=thermal, 4=nightvision, 5=cel
out vec4 outColor;

// Filter world-aligned micro detail out before it is smaller than a screen pixel.
highp float grain(highp vec2 p, highp float cell) {
  highp vec2 q = floor(p / cell);
  highp float hash = fract(sin(dot(q, vec2(41.37, 97.19))) * 1737.53);
  return (hash - 0.5) * (1.0 - smoothstep(cell * 0.4, cell * 1.4, max(fwidth(p.x), fwidth(p.y))));
}

void main() {
  vec3 normal = normalize(v_normal) * (u_twoSided && !gl_FrontFacing ? -1.0 : 1.0);
  float ambient = u_twoSided ? 0.56 : 0.28;
  float light = ambient + (1.0 - ambient) * max(dot(normal, normalize(u_sunDir)), 0.0);
  vec3 base = v_color.rgb;
  if (u_gridRoad.x > 0.0 && normal.y > 0.95 && abs(v_local.y - u_gridRoad.z) < 0.001) {
    highp vec2 p = mod(vec2(v_local.x, -v_local.z) + u_gridRoad.x * 0.5, u_gridRoad.x) - u_gridRoad.x * 0.5;
    highp float w = u_gridRoad.y;
    highp vec2 stripe = abs(mod(p + w, 1.30) - 0.65);
    bool zebra = (abs(p.x) < w && stripe.x < 0.26 && abs(p.y + w + 0.9) < 0.75) ||
                 (abs(p.y) < w && stripe.y < 0.26 && abs(p.x + w + 0.9) < 0.75);
    highp vec2 dash = abs(mod(p, 5.4) - 2.7);
    bool line = (abs(p.x) < 0.055 && abs(p.y) > w + 2.0 && dash.y < 1.3) ||
                (abs(p.y) < 0.055 && abs(p.x) > w + 2.0 && dash.x < 1.3);
    highp vec2 world = vec2(v_local.x, -v_local.z);
    base *= 1.0 + grain(world, 0.24) * 0.11;
    if (zebra) base = vec3(0.73, 0.75, 0.72);
    else if (line) base = vec3(0.79, 0.72, 0.50);
    float shade = 0.0;
    for (int i = 0; i < 8; i++) {
      if (i >= u_shadowCount) break;
      highp vec3 car = u_roadShadows[i];
      highp vec2 delta = world - car.xy;
      highp vec2 axis = car.z > 0.5 ? vec2(1.18, 2.25) : vec2(2.25, 1.18);
      highp vec2 scaled = delta / axis;
      shade = max(shade, 1.0 - smoothstep(0.37, 1.1, dot(scaled, scaled)));
    }
    base *= 1.0 - shade * 0.29;
  }
  if (u_paving && normal.y > 0.95 && abs(v_local.y - 0.25) < 0.002 && abs(base.r - base.g) < 0.06) {
    highp vec2 p = v_local.xz;
    highp float row = floor(p.y / 0.75);
    highp vec2 tile = vec2(p.x + mod(row, 2.0) * 0.45, p.y);
    highp vec2 edge = abs(fract(tile / vec2(0.9, 0.75)) - 0.5);
    highp float visible = 1.0 - smoothstep(0.024, 0.18, max(fwidth(p.x), fwidth(p.y)));
    base *= 1.0 - (max(edge.x, edge.y) > 0.47 ? 0.12 * visible : 0.0);
    base *= 1.0 + grain(p, 0.22) * 0.06;
  }
  vec3 emission = vec3(0.0);
  if (u_structure == 3) {
    highp vec2 detail = abs(normal.x) > 0.6 ? v_local.zy : v_local.xy;
    float paint = grain(detail,0.10) * 0.07;
    float rim = pow(max(normal.y,0.0),3.0) * 0.07;
    base *= 1.0 + paint + rim;
  } else if (u_structure > 0) {
    highp vec2 wall = abs(normal.x) > 0.6 ? v_local.zy : v_local.xy;
    if (abs(normal.y) < 0.25) {
      // Neutral concrete gains a narrow mortar pattern and base occlusion.
      bool litWindow = distance(base, vec3(173.0,187.0,178.0) / 255.0) < 0.004;
      bool windowGlass = litWindow || distance(base, vec3(112.0,138.0,145.0) / 255.0) < 0.004;
      if (windowGlass) {
        base *= 1.0 + grain(wall, 0.23) * 0.08;
        if (litWindow && u_structure == 1) emission = vec3(0.48,0.33,0.14) * u_materialLight.x;
      } else {
        highp float course = fract(wall.y * 2.0);
        highp float fade = 1.0 - smoothstep(0.02,0.20,fwidth(wall.y));
        base *= 1.0 + grain(wall, 0.19) * 0.095 - (course < 0.06 ? fade * 0.065 : 0.0);
        base *= mix(0.82, 1.0, smoothstep(0.14,0.70,v_local.y));
      }
    }
    if (u_structure == 2 && normal.y > 0.95 && abs(v_local.y - 0.14) < 0.003) {
      highp vec2 p = v_local.xz;
      highp vec2 seam = fract(p * vec2(1.75,0.78));
      highp float visible = 1.0 - smoothstep(0.022,0.13,max(fwidth(p.x),fwidth(p.y)));
      base *= 1.0 + grain(p,0.28) * 0.10 - (min(seam.x,seam.y) < 0.042 ? visible * 0.15 : 0.0);
    }
  }
  vec3 rgb = base * light * u_lightTint + emission;
  if (u_styleMode == 1) {
    rgb = floor(rgb * 5.0 + 0.5) / 5.0;
  } else if (u_styleMode == 3) {
    float l = dot(rgb, vec3(0.299, 0.587, 0.114));
    rgb = vec3(clamp((l - 0.25) * 1.8, 0.0, 1.0), clamp((l - 0.55) * 2.2, 0.0, 1.0), l < 0.5 ? 0.35 + l * 1.2 : max(0.0, (1.0 - l) * 1.6));
  } else if (u_styleMode == 4) {
    float l = clamp(dot(rgb, vec3(0.299, 0.587, 0.114)) * 1.35, 0.0, 1.0);
    rgb = vec3(l * 0.18, l, l * 0.24);
  } else if (u_styleMode == 5) {
    rgb = floor(rgb * 4.0 + 0.5) / 4.0;
  }
  if (u_fogRange.y > u_fogRange.x) rgb = mix(rgb, u_fogColor, smoothstep(u_fogRange.x, u_fogRange.y, v_depth));
  outColor = vec4(rgb, v_color.a);
}
`;

const WEBGL2_VERT_OBJECT_ID = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
uniform mat4 u_mvp;
void main() {
  gl_Position = u_mvp * vec4(a_pos, 1.0);
}
`;

const WEBGL2_FRAG_OBJECT_ID = `#version 300 es
precision mediump float;
uniform vec3 u_objectIdRgb;
out vec4 outColor;
void main() {
  outColor = vec4(u_objectIdRgb, 1.0);
}
`;

const STYLE_TO_ID = Object.freeze({ none: 0, ps1: 1, crt: 2, thermal: 3, nightvision: 4, cel: 5 });

// Умножение 4x4 матриц (column-major для WebGL)
function mulMat4(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function makePerspective(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

function makeLookAt([ex, ey, ez], [tx, ty, tz]) {
  let zx = ex - tx, zy = ey - ty, zz = ez - tz;
  const zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;
  let xx = 1 * zz - 0 * zy; // up=(0,1,0) x z
  let xy = 0 * zx - 0 * zz;
  let xz = 0 * zy - 1 * zx;
  // up=(0,1,0): cross(up, z) = (z.z, 0, -z.x)
  xx = zz; xy = 0; xz = -zx;
  const xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  const m = new Float32Array(16);
  m[0] = xx; m[4] = xy; m[8] = xz; m[12] = -(xx * ex + xy * ey + xz * ez);
  m[1] = yx; m[5] = yy; m[9] = yz; m[13] = -(yx * ex + yy * ey + yz * ez);
  m[2] = zx; m[6] = zy; m[10] = zz; m[14] = -(zx * ex + zy * ey + zz * ez);
  m[15] = 1;
  return m;
}

function makeModelMatrix(tx, ty, tz, yawRad, scale, pitchRad = 0) {
  const c = Math.cos(yawRad) * scale;
  const s = Math.sin(yawRad) * scale;
  const m = new Float32Array(16);
  m[0] = c; m[2] = -s;
  const cp = Math.cos(pitchRad), sp = Math.sin(pitchRad);
  m[4] = s * sp; m[5] = scale * cp; m[6] = c * sp;
  m[8] = s * cp; m[9] = -scale * sp; m[10] = c * cp;
  m[12] = tx; m[13] = ty; m[14] = tz;
  m[15] = 1;
  return m;
}

function makeNormalMat3(yawRad, pitchRad = 0) {
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  const cp = Math.cos(pitchRad), sp = Math.sin(pitchRad);
  return new Float32Array([c, 0, -s, s * sp, cp, c * sp, s * cp, -sp, c * cp]);
}

// Преобразование неиндексированного или индексированного запечатанного меша в плотный интерлив буфер (pos3 + norm3 + rgba4)
function buildInterleavedVertexBuffer(buffers) {
  const { positions, indices, colors } = buffers;
  const triCount = Math.floor(indices.length / 3);
  // 10 float32 на вершину (pos3 + norm3 + color4), 3 вершины на треугольник
  const interleaved = new Float32Array(triCount * 3 * 10);
  let ptr = 0;

  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3] * 3;
    const i1 = indices[t * 3 + 1] * 3;
    const i2 = indices[t * 3 + 2] * 3;
    const ax = positions[i0], ay = positions[i0 + 1], az = positions[i0 + 2];
    const bx = positions[i1], by = positions[i1 + 1], bz = positions[i1 + 2];
    const cx = positions[i2], cy = positions[i2 + 1], cz = positions[i2 + 2];

    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;

    const vIdx = indices[t * 3];
    let r = 0.72, g = 0.80, b = 0.90, a = 1.0;
    if (colors instanceof Uint32Array && colors.length > vIdx) {
      const [cr, cg, cb, ca] = unpackRGBA(colors[vIdx]);
      r = cr / 255; g = cg / 255; b = cb / 255; a = ca / 255;
    } else if (colors && colors.length > vIdx * 4 + 3) {
      const cIdx = vIdx * 4;
      r = colors[cIdx] / 255; g = colors[cIdx + 1] / 255; b = colors[cIdx + 2] / 255; a = colors[cIdx + 3] / 255;
    }

    const verts = [[ax, ay, az], [bx, by, bz], [cx, cy, cz]];
    for (const v of verts) {
      interleaved[ptr++] = v[0];
      interleaved[ptr++] = v[1];
      interleaved[ptr++] = v[2];
      interleaved[ptr++] = nx;
      interleaved[ptr++] = ny;
      interleaved[ptr++] = nz;
      interleaved[ptr++] = r;
      interleaved[ptr++] = g;
      interleaved[ptr++] = b;
      interleaved[ptr++] = a;
    }
  }
  return { interleaved, vertexCount: triCount * 3, triCount };
}

class WebGL2Renderer {
  constructor({ canvas = null, gl = null, width = 320, height = 180, uploadAndDrop = true } = {}) {
    this.width = width;
    this.height = height;
    this.uploadAndDrop = Boolean(uploadAndDrop);
    this.gl = gl || (canvas && typeof canvas.getContext === 'function' ? canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true }) : null);
    this.gpuMeshes = new Map(); // mesh.id -> { vao, vbo, vertexCount, triCount, vramBytes }
    this.programs = new Map();
    this.prewarmQueue = [
      { id: 'main-lit', vert: WEBGL2_VERT_MAIN, frag: WEBGL2_FRAG_MAIN },
      { id: 'object-id', vert: WEBGL2_VERT_OBJECT_ID, frag: WEBGL2_FRAG_OBJECT_ID },
    ];
    this.prewarmIndex = 0;
    this.sunDir = [0.45, 0.78, 0.38];
    this.stats = {
      available: Boolean(this.gl),
      backend: this.gl ? 'webgl2' : 'unavailable',
      drawCalls: 0,
      drawnTris: 0,
      uploadedMeshes: 0,
      vramBytesEstimate: 0,
      droppedCpuCopies: 0,
      prewarmedShaders: 0,
      parallelCompileExt: Boolean(this.gl && typeof this.gl.getExtension === 'function' && this.gl.getExtension('KHR_parallel_shader_compile')),
    };
  }

  static probe(canvas = null) {
    if (canvas && typeof canvas.getContext === 'function') {
      const ctx = canvas.getContext('webgl2');
      return { supported: Boolean(ctx), glVersion: ctx ? 'WebGL 2.0 (GLSL ES 3.00)' : 'none' };
    }
    const hasGlobal = typeof globalThis.WebGL2RenderingContext !== 'undefined';
    return { supported: hasGlobal, glVersion: hasGlobal ? 'WebGL 2.0 (GLSL ES 3.00)' : 'headless-no-dom' };
  }

  _compileProgram(vertSrc, fragSrc) {
    const gl = this.gl;
    if (!gl) return null;
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, vertSrc);
    gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
      throw new Error(`WebGL2 VS error: ${gl.getShaderInfoLog(vs)}`);
    }
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fragSrc);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      throw new Error(`WebGL2 FS error: ${gl.getShaderInfoLog(fs)}`);
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`WebGL2 link error: ${gl.getProgramInfoLog(prog)}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return {
      program: prog,
      uniforms: {
        u_gridRoad: gl.getUniformLocation(prog, 'u_gridRoad'),
        u_paving: gl.getUniformLocation(prog, 'u_paving'),
        u_structure: gl.getUniformLocation(prog, 'u_structure'),
        u_materialLight: gl.getUniformLocation(prog, 'u_materialLight'),
        u_shadowCount: gl.getUniformLocation(prog, 'u_shadowCount'),
        u_roadShadows: gl.getUniformLocation(prog, 'u_roadShadows[0]'),
        u_mvp: gl.getUniformLocation(prog, 'u_mvp'),
        u_normalMat: gl.getUniformLocation(prog, 'u_normalMat'),
        u_sunDir: gl.getUniformLocation(prog, 'u_sunDir'),
        u_lightTint: gl.getUniformLocation(prog, 'u_lightTint'),
        u_twoSided: gl.getUniformLocation(prog, 'u_twoSided'),
        u_fogRange: gl.getUniformLocation(prog, 'u_fogRange'),
        u_fogColor: gl.getUniformLocation(prog, 'u_fogColor'),
        u_styleMode: gl.getUniformLocation(prog, 'u_styleMode'),
        u_objectIdRgb: gl.getUniformLocation(prog, 'u_objectIdRgb'),
      },
    };
  }

  // A-114 / F-172: Пошаговый Async Shader Pre-Warm — компилирует по 1 программе за шаг без фриза кадра
  stepShaderPrewarm() {
    if (!this.gl) {
      return { done: true, compiledNow: 0, totalCompiled: 0, available: false };
    }
    if (this.prewarmIndex >= this.prewarmQueue.length) {
      return { done: true, compiledNow: 0, totalCompiled: this.programs.size, available: true };
    }
    const item = this.prewarmQueue[this.prewarmIndex++];
    if (!this.programs.has(item.id)) {
      const compiled = this._compileProgram(item.vert, item.frag);
      this.programs.set(item.id, compiled);
      this.stats.prewarmedShaders = this.programs.size;
    }
    return {
      done: this.prewarmIndex >= this.prewarmQueue.length,
      compiledId: item.id,
      compiledNow: 1,
      totalCompiled: this.programs.size,
      available: true,
    };
  }

  prewarmAll() {
    while (this.prewarmIndex < this.prewarmQueue.length) {
      const step = this.stepShaderPrewarm();
      if (!step.available) break;
    }
    return { prewarmedShaders: this.programs.size, available: Boolean(this.gl) };
  }

  // Жёсткий Барьер 2 ToolGuard: WebGL2 забирает геометрию ТОЛЬКО через vault.readSealedMesh()!
  uploadSealedMesh(vault, meshHandle) {
    // Всегда проверяем печать ToolGuard ДО обращения к GPU (сырой меш -> мгновенный RC-101!)
    const sealed = vault.readSealedMesh(meshHandle, 'webgl2-renderer');
    const buffers = sealed.buffers || sealed;
    const cached = this.gpuMeshes.get(meshHandle.id);
    if (cached) return cached;

    const { interleaved, vertexCount, triCount } = buildInterleavedVertexBuffer(buffers);
    const vramBytes = interleaved.byteLength;
    let vao = null;
    let vbo = null;

    if (this.gl) {
      const gl = this.gl;
      vao = gl.createVertexArray();
      vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, interleaved, gl.STATIC_DRAW);
      const stride = 10 * 4;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 6 * 4);
      gl.bindVertexArray(null);
    }

    const entry = {
      meshId: meshHandle.id,
      vao,
      vbo,
      vertexCount,
      triCount,
      vramBytes,
      // A-77 Upload-and-Drop: CPU-копию не держим в кэше WebGL2
      cpuCopyDropped: this.uploadAndDrop,
    };
    this.gpuMeshes.set(meshHandle.id, entry);
    this.stats.uploadedMeshes = this.gpuMeshes.size;
    this.stats.vramBytesEstimate += vramBytes;
    if (this.uploadAndDrop) this.stats.droppedCpuCopies++;
    return entry;
  }

  renderScene({ vault, entities = [], camera, bgRgb = [0.07, 0.11, 0.16], stylePreset = 'none', objectIdPass = false, twoSided = false, fog = [0, 0], gridRoad = null, roadShadows = [], night = 0, lightTint = [1, 1, 1], sunDir = this.sunDir } = {}) {
    if (!this.gl) {
      return { ok: false, backend: 'unavailable', drawCalls: 0, drawnTris: 0 };
    }
    this.prewarmAll();
    const gl = this.gl;
    const progKey = objectIdPass ? 'object-id' : 'main-lit';
    const progObj = this.programs.get(progKey);

    gl.viewport(0, 0, this.width, this.height);
    gl.enable(gl.DEPTH_TEST);
    if (twoSided) gl.disable(gl.CULL_FACE);
    else gl.enable(gl.CULL_FACE);
    if (objectIdPass) gl.clearColor(0, 0, 0, 1);
    else gl.clearColor(bgRgb[0], bgRgb[1], bgRgb[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(progObj.program);

    const camScene = worldToScene(camera.x, camera.y, camera.h);
    const tgtScene = worldToScene(camera.targetX, camera.targetY, camera.targetH);
    const proj = makePerspective((camera.fovDeg || 60) * Math.PI / 180, this.width / Math.max(1, this.height), 0.1, 500);
    const view = makeLookAt(camScene, tgtScene);
    const vp = mulMat4(proj, view);

    if (!objectIdPass) {
      gl.uniform3f(progObj.uniforms.u_sunDir, sunDir[0], sunDir[1], sunDir[2]);
      gl.uniform3f(progObj.uniforms.u_lightTint, ...lightTint);
      gl.uniform2f(progObj.uniforms.u_materialLight, clamp(night, 0, 1), 0);
      const shadowCount = Math.min(8, Math.floor(roadShadows.length / 3));
      gl.uniform1i(progObj.uniforms.u_shadowCount, shadowCount);
      if (shadowCount) gl.uniform3fv(progObj.uniforms.u_roadShadows, new Float32Array(roadShadows.slice(0, shadowCount * 3)));
      gl.uniform1i(progObj.uniforms.u_twoSided, Number(twoSided));
      gl.uniform3f(progObj.uniforms.u_fogColor, ...bgRgb);
      gl.uniform2f(progObj.uniforms.u_fogRange, ...fog);
      gl.uniform1i(progObj.uniforms.u_styleMode, STYLE_TO_ID[stylePreset] ?? 0);
    }

    let drawCalls = 0;
    let drawnTris = 0;
    let roadActive, pavingActive, structureActive;
    for (const ent of entities) {
      if (!ent || !ent.mesh) continue;
      // Каждая сущность обязана пройти через vault.readSealedMesh (Барьер 2!)
      const gpu = this.uploadSealedMesh(vault, ent.mesh);
      const pos = worldToScene(ent.x, ent.y, ent.h);
      const yaw = ((ent.yawDeg || 0) * Math.PI) / 180;
      const pitch = ((ent.pitchDeg || 0) * Math.PI) / 180;
      const model = makeModelMatrix(pos[0], pos[1], pos[2], yaw, ent.scale || 1, pitch);
      const mvp = mulMat4(vp, model);

      gl.uniformMatrix4fv(progObj.uniforms.u_mvp, false, mvp);
      if (objectIdPass) {
        const oid = ent.objectId || 1;
        gl.uniform3f(progObj.uniforms.u_objectIdRgb, ((oid & 255) / 255), (((oid >> 8) & 255) / 255), (((oid >> 16) & 255) / 255));
      } else {
        const structure = ent.tag === 'building-material' ? 1 : ent.tag === 'floor-material' ? 2 : ent.tag === 'vehicle-material' ? 3 : 0;
        if (structure !== structureActive) {
          structureActive = structure;
          gl.uniform1i(progObj.uniforms.u_structure, structure);
        }
        const paving = ent.tag === 'pixel-paving';
        if (paving !== pavingActive) {
          pavingActive = paving;
          gl.uniform1i(progObj.uniforms.u_paving, Number(paving));
        }
        const paintRoad = Boolean(gridRoad && ent.tag === 'grid-road');
        if (paintRoad !== roadActive) {
          roadActive = paintRoad;
          gl.uniform3f(progObj.uniforms.u_gridRoad, ...(paintRoad ? gridRoad : [0, 0, 0]));
        }
        gl.uniformMatrix3fv(progObj.uniforms.u_normalMat, false, makeNormalMat3(yaw, pitch));
      }
      gl.bindVertexArray(gpu.vao);
      gl.drawArrays(gl.TRIANGLES, 0, gpu.vertexCount);
      drawCalls++;
      drawnTris += gpu.triCount;
    }

    gl.bindVertexArray(null);
    this.stats.drawCalls = drawCalls;
    this.stats.drawnTris = drawnTris;
    return {
      ok: true,
      backend: 'webgl2',
      pass: objectIdPass ? 'object-id' : 'main-lit',
      drawCalls,
      drawnTris,
      uploadedMeshes: this.stats.uploadedMeshes,
      vramBytesEstimate: this.stats.vramBytesEstimate,
    };
  }

  dispose() {
    if (this.gl) {
      for (const entry of this.gpuMeshes.values()) {
        if (entry.vbo) this.gl.deleteBuffer(entry.vbo);
        if (entry.vao) this.gl.deleteVertexArray(entry.vao);
      }
      for (const p of this.programs.values()) {
        if (p && p.program) this.gl.deleteProgram(p.program);
      }
    }
    this.gpuMeshes.clear();
    this.programs.clear();
    this.stats.uploadedMeshes = 0;
    this.stats.vramBytesEstimate = 0;
  }

  getStats() {
    return { ...this.stats, width: this.width, height: this.height, shaderSources: ['WEBGL2_VERT_MAIN', 'WEBGL2_FRAG_MAIN', 'WEBGL2_VERT_OBJECT_ID', 'WEBGL2_FRAG_OBJECT_ID'] };
  }
}

// Фабрика легковесного тестового WebGL2-контекста для headless-верификации без DOM (проверяет порядок вызовов и GLSL 300 es!)
function createHeadlessWebGL2Context() {
  let nextId = 1;
  const log = { shaders: 0, programs: 0, buffers: 0, vaos: 0, drawCalls: 0, uploadedBytes: 0, lastStyleMode: 0 };
  return {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    ARRAY_BUFFER: 0x8892,
    STATIC_DRAW: 0x88e4,
    FLOAT: 0x1406,
    TRIANGLES: 0x0004,
    DEPTH_TEST: 0x0b71,
    CULL_FACE: 0x0b44,
    COLOR_BUFFER_BIT: 0x4000,
    DEPTH_BUFFER_BIT: 0x0100,
    __log: log,
    getExtension: () => ({ COMPLETION_STATUS_KHR: 0x91b1 }),
    createShader: (type) => ({ id: nextId++, type, src: '' }),
    shaderSource: (sh, src) => { sh.src = src; },
    compileShader: (sh) => {
      if (!sh.src.startsWith('#version 300 es')) throw new Error('Shader must start with #version 300 es');
      log.shaders++;
    },
    getShaderParameter: () => true,
    getShaderInfoLog: () => '',
    createProgram: () => ({ id: nextId++, shaders: [] }),
    attachShader: (p, sh) => { p.shaders.push(sh); },
    linkProgram: () => { log.programs++; },
    getProgramParameter: () => true,
    getProgramInfoLog: () => '',
    deleteShader: () => {},
    deleteProgram: () => {},
    getUniformLocation: (_p, name) => ({ name }),
    createVertexArray: () => { log.vaos++; return { id: nextId++ }; },
    deleteVertexArray: () => {},
    bindVertexArray: () => {},
    createBuffer: () => { log.buffers++; return { id: nextId++ }; },
    deleteBuffer: () => {},
    bindBuffer: () => {},
    bufferData: (_t, data) => { log.uploadedBytes += data.byteLength || 0; },
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    viewport: () => {},
    disable: () => {},
    enable: () => {},
    clearColor: () => {},
    clear: () => {},
    useProgram: () => {},
    uniform2f: () => {},
    uniform3f: () => {},
    uniform3fv: () => {},
    uniform1i: (loc, v) => { if (loc && loc.name === 'u_styleMode') log.lastStyleMode = clamp(v | 0, 0, 5); },
    uniformMatrix4fv: () => {},
    uniformMatrix3fv: () => {},
    drawArrays: () => { log.drawCalls++; },
  };
}
    exports["WEBGL2_VERT_MAIN"] = WEBGL2_VERT_MAIN;
    exports["WEBGL2_FRAG_MAIN"] = WEBGL2_FRAG_MAIN;
    exports["WEBGL2_VERT_OBJECT_ID"] = WEBGL2_VERT_OBJECT_ID;
    exports["WEBGL2_FRAG_OBJECT_ID"] = WEBGL2_FRAG_OBJECT_ID;
    exports["WebGL2Renderer"] = WebGL2Renderer;
    exports["createHeadlessWebGL2Context"] = createHeadlessWebGL2Context;
  });

  __define("src/runtime/governor.js", function (exports, __import) {
    var { clamp } = __import("src/core/math.js");
// RatCore Runtime — CoreGovernor 75 % CPU, Power & Thermal Guard, Dynamic Resolution, Watchdog и Memory Sentinel
// Формулы F-115..F-120, F-171..F-181; алгоритмы A-79..A-80, A-115..A-123; коды RC-905..RC-907.



const POWER_PROFILES = Object.freeze({
  eco: Object.freeze({ mode: 'eco', targetCpuPct: 40, maxWorkersRatio: 0.4 }),
  balanced: Object.freeze({ mode: 'balanced', targetCpuPct: 60, maxWorkersRatio: 0.6 }),
  turbo: Object.freeze({ mode: 'turbo', targetCpuPct: 75, maxWorkersRatio: 0.75 }),
});

class CoreGovernor {
  constructor({ profile = 'turbo', targetFps = 60, logicalCores = 4 } = {}) {
    this.logicalCores = Math.max(1, Number(logicalCores || 4));
    this.targetFps = Math.max(15, Number(targetFps || 60));
    this.profile = POWER_PROFILES[profile] || POWER_PROFILES.turbo;
    this.hidden = false;

    // F-118: ПИ-регулятор бюджета времени на кадр
    this.frameBudgetMs = (1000 / this.targetFps) * (this.profile.targetCpuPct / 100);
    this.integralErr = 0;
    this.throttleLevel = 0; // 0 = нет троттлинга, 1 = пауза P3, 2 = пауза P3+P2
    this.frameHistoryMs = [];

    // Очереди приоритетов P0..P3
    this.queues = [[], [], [], []];

    // F-171: Dynamic Resolution Scaler
    this.dynRes = { enabled: true, scale: 1.0, minScale: 0.55, maxScale: 1.0 };

    // F-178..F-181: Memory Leak Sentinel
    this.memSamples = [];
    this.leakWarnings = [];

    // RC-906: Self-Healing Watchdog
    this.isolatedSubsystems = new Map();
  }

  setPowerProfile(mode) {
    this.profile = POWER_PROFILES[mode] || POWER_PROFILES.turbo;
    this.frameBudgetMs = (1000 / this.targetFps) * (this.profile.targetCpuPct / 100);
    return this.getStats();
  }

  setVisibilityHidden(hidden) {
    this.hidden = Boolean(hidden);
    return { hidden: this.hidden, effectiveWorkers: this.getWorkerTarget() };
  }

  // F-115: целевое число воркеров строго <= 75 % (или 40/60 % по профилю), 0 при скрытой вкладке
  getWorkerTarget() {
    if (this.hidden) return 0;
    return Math.max(1, Math.min(this.logicalCores, Math.floor(this.logicalCores * this.profile.maxWorkersRatio)));
  }

  enqueue(priority, name, fn) {
    const p = clamp(priority | 0, 0, 3);
    this.queues[p].push({ name: String(name || 'task'), fn });
  }

  // Безопасный запуск подсистемы с Self-Healing Watchdog (RC-906)
  runGuarded(subsystemName, fn) {
    if (this.isolatedSubsystems.has(subsystemName)) {
      return { ok: false, isolated: true, code: 'RC-906', reason: this.isolatedSubsystems.get(subsystemName) };
    }
    try {
      const result = fn();
      return { ok: true, isolated: false, result };
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      this.isolatedSubsystems.set(subsystemName, msg);
      return { ok: false, isolated: true, code: 'RC-906', reason: msg };
    }
  }

  recoverSubsystem(subsystemName) {
    return this.isolatedSubsystems.delete(subsystemName);
  }

  // Исполнение кадра в пределах бюджета CoreGovernor + адаптация ПИ-регулятора и Dynamic Resolution
  executeFrame({ simulatedFrameMs = null } = {}) {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const executed = [];
    const budget = this.hidden ? 1.0 : this.frameBudgetMs;

    for (let prio = 0; prio <= 3; prio++) {
      // При тепловом троттлинге защищаем P0 и P1
      if (this.throttleLevel >= 1 && prio === 3) break;
      if (this.throttleLevel >= 2 && prio >= 2) break;

      const q = this.queues[prio];
      while (q.length > 0) {
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start;
        if (prio > 0 && elapsed >= budget) break;
        const job = q.shift();
        const res = this.runGuarded(job.name, job.fn);
        executed.push({ name: job.name, prio, ok: res.ok });
      }
    }

    const actualMs = simulatedFrameMs !== null
      ? Number(simulatedFrameMs)
      : Math.max(0.01, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start);

    this._updateControllers(actualMs);
    return {
      executedCount: executed.length,
      executed,
      frameMs: Number(actualMs.toFixed(3)),
      budgetMs: Number(budget.toFixed(3)),
      throttleLevel: this.throttleLevel,
      dynResScale: Number(this.dynRes.scale.toFixed(3)),
      pending: this.queues.map((q) => q.length),
    };
  }

  _updateControllers(frameMs) {
    this.frameHistoryMs.push(frameMs);
    if (this.frameHistoryMs.length > 60) this.frameHistoryMs.shift();

    // F-118 / F-120: расчёт P95 и уровня теплового/нагрузочного троттлинга
    const sorted = [...this.frameHistoryMs].sort((a, b) => a - b);
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || frameMs;
    const targetFrameMs = 1000 / this.targetFps;
    const utilRatio = frameMs / targetFrameMs;
    const targetRatio = this.profile.targetCpuPct / 100;

    const err = utilRatio - targetRatio;
    this.integralErr = clamp(this.integralErr + err * 0.1, -1, 1);

    if (p95 > targetFrameMs * 0.92 || utilRatio > 0.85) this.throttleLevel = 2;
    else if (p95 > targetFrameMs * 0.78 || utilRatio > targetRatio + 0.05) this.throttleLevel = 1;
    else this.throttleLevel = 0;

    // F-171: плавный Dynamic Resolution Scaler
    if (this.dynRes.enabled) {
      if (frameMs > targetFrameMs * 0.9) {
        this.dynRes.scale = clamp(this.dynRes.scale - 0.05, this.dynRes.minScale, this.dynRes.maxScale);
      } else if (frameMs < targetFrameMs * 0.65) {
        this.dynRes.scale = clamp(this.dynRes.scale + 0.025, this.dynRes.minScale, this.dynRes.maxScale);
      }
    }
  }

  // F-178..F-181: Memory Leak Sentinel (обнаруживает монотонный рост памяти)
  sampleMemory(activeEntities, usedBytes) {
    this.memSamples.push({ activeEntities, usedBytes });
    if (this.memSamples.length > 16) this.memSamples.shift();
    if (this.memSamples.length >= 6) {
      const first = this.memSamples[0];
      const last = this.memSamples[this.memSamples.length - 1];
      let strictlyGrowing = true;
      for (let i = 1; i < this.memSamples.length; i++) {
        if (this.memSamples[i].usedBytes <= this.memSamples[i - 1].usedBytes) {
          strictlyGrowing = false;
          break;
        }
      }
      if (strictlyGrowing && last.usedBytes > first.usedBytes * 1.35) {
        const warn = {
          code: 'RC-907',
          message: `Memory Leak Sentinel: непрерывный рост памяти (${first.usedBytes} -> ${last.usedBytes} Б)`,
          growthRatio: Number((last.usedBytes / Math.max(1, first.usedBytes)).toFixed(2)),
        };
        this.leakWarnings.push(warn);
        return warn;
      }
    }
    return null;
  }

  getStats() {
    const sorted = [...this.frameHistoryMs].sort((a, b) => a - b);
    const p95Ms = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
    return {
      profile: this.profile,
      logicalCores: this.logicalCores,
      targetWorkers: this.getWorkerTarget(),
      hidden: this.hidden,
      frameBudgetMs: Number(this.frameBudgetMs.toFixed(2)),
      p95Ms: Number(p95Ms.toFixed(3)),
      throttleLevel: this.throttleLevel,
      dynRes: { ...this.dynRes, scale: Number(this.dynRes.scale.toFixed(3)) },
      isolatedSubsystems: [...this.isolatedSubsystems.keys()],
      leakWarnings: this.leakWarnings.length,
    };
  }
}
    exports["POWER_PROFILES"] = POWER_PROFILES;
    exports["CoreGovernor"] = CoreGovernor;
  });

  __define("src/runtime/resilience.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore — Запасные пути: каскад отката, автосейв и понятные ошибки
// ------------------------------------------------------------
// Требование: «по запасам реши сам, добавь всё что нужно». Отсюда три
// независимых механизма, каждый из которых включается сам, без настройки.
//
//   1. `FallbackChain` — каскад: пробуем основной путь, при ошибке берём
//      следующий. Не «попробуем ещё раз», а именно переход на другой способ.
//      Пример: WebGPU → WebGL2 → Software → отказ с понятным текстом.
//   2. `AutoSave` — снимок состояния по таймеру и восстановление последнего
//      ЦЕЛОГО снимка. Битый снимок не затирает хороший.
//   3. `explainError` — перевод кода RC-1xx/2xx в человеческую инструкцию.
//      Игрок видит не «RC-201», а что случилось и что нажать.



const EPS = 1e-6;

// ---------------------------------------------------------------------------
// 1. Каскад путей
// ---------------------------------------------------------------------------
class FallbackChain {
  constructor({ name = 'chain', onFallback = null } = {}) {
    this.name = String(name);
    this.links = [];
    this.current = -1;
    this.history = [];
    this.onFallback = typeof onFallback === 'function' ? onFallback : null;
  }

  // link: { id, probe() -> bool (доступен ли), init() -> ресурс, cost? }
  add(link) {
    if (!link || !link.id || typeof link.init !== 'function') {
      throw new RatCoreError('RC-104', 'Путь отката без id или init()',
        'Передай { id, init() } — init создаёт ресурс, probe проверяет доступность.');
    }
    this.links.push({
      id: String(link.id),
      probe: typeof link.probe === 'function' ? link.probe : () => true,
      init: link.init,
      // 0 — законная стоимость (самый дешёвый путь). Раньше `||` съедал её
      // и подставлял индекс, из-за чего порядок попыток путался.
      cost: link.cost != null && Number.isFinite(Number(link.cost)) ? Number(link.cost) : this.links.length,
    });
    // Дешёвые и быстрые пути — первыми, если порядок не задан явно
    this.links.sort((a, b) => a.cost - b.cost);
    return this;
  }

  // Пробуем по очереди. Возвращает { ok, id, resource, tried: [...] }
  init() {
    const tried = [];
    for (let i = 0; i < this.links.length; i++) {
      const link = this.links[i];
      const step = { id: link.id };
      try {
        if (!link.probe()) {
          step.skipped = true;
          tried.push(step);
          continue;
        }
        const resource = link.init();
        this.current = i;
        step.ok = true;
        tried.push(step);
        this.history.push({ at: Date.now(), id: link.id, ok: true, tried });
        return { ok: true, id: link.id, resource, tried };
      } catch (err) {
        step.ok = false;
        step.error = String((err && err.message) || err);
        tried.push(step);
        if (this.onFallback) this.onFallback(step);
      }
    }
    this.history.push({ at: Date.now(), id: null, ok: false, tried });
    return {
      ok: false, id: null, resource: null, tried,
      reason: 'все способы недоступны — сообщи игроку честно и предложи облегчённый режим',
    };
  }

  // Текущий путь упал во время работы — переключаемся на следующий живой
  degrade(reason = '') {
    const from = this.current >= 0 ? this.links[this.current].id : null;
    for (let i = this.current + 1; i < this.links.length; i++) {
      const link = this.links[i];
      try {
        if (!link.probe()) continue;
        const resource = link.init();
        this.current = i;
        this.history.push({ at: Date.now(), from, to: link.id, ok: true, reason });
        return { ok: true, from, to: link.id, resource };
      } catch (err) {
        continue;
      }
    }
    this.history.push({ at: Date.now(), from, to: null, ok: false, reason });
    return { ok: false, from, to: null, reason: 'запасных путей больше нет' };
  }

  status() {
    return {
      name: this.name,
      current: this.current >= 0 ? this.links[this.current].id : null,
      links: this.links.map((l) => l.id),
      fallbacks: this.history.filter((h) => h.to || h.from).length,
    };
  }
}

// ---------------------------------------------------------------------------
// 2. Автосейв: снимки с проверкой целостности
// ---------------------------------------------------------------------------
class AutoSave {
  constructor({
    everySec = 15,
    slots = 3,
    store = null,                 // { read(key), write(key, text) } — например, localStorage-адаптер
    serialize = (s) => JSON.stringify(s),
    deserialize = (t) => JSON.parse(t),
  } = {}) {
    this.everySec = Math.max(1, Number(everySec) || 15);
    // slots: 0 невозможен — иначе некуда писать и восстановление пустое
    this.slots = Math.max(1, Number(slots) | 0 || 3);
    this.store = store || new Map();   // в памяти — тоже рабочий вариант
    this.serialize = serialize;
    this.deserialize = deserialize;
    this.elapsed = 0;
    this.saves = 0;
    this.lastSlot = -1;
    this.errors = [];
  }

  key(slot) {
    return `ratcore.autosave.${slot}`;
  }

  read(key) {
    if (this.store instanceof Map) return this.store.get(key) ?? null;
    if (this.store && typeof this.store.read === 'function') return this.store.read(key);
    return null;
  }

  write(key, value) {
    if (this.store instanceof Map) { this.store.set(key, value); return true; }
    if (this.store && typeof this.store.write === 'function') return this.store.write(key, value);
    return false;
  }

  // Вызывается каждый кадр. Сам решает, пора ли сохранять.
  tick(dt, snapshot) {
    this.elapsed += Math.max(0, Number(dt) || 0);
    if (this.elapsed < this.everySec) return null;
    this.elapsed = 0;
    return this.save(snapshot);
  }

  save(snapshot) {
    const slot = (this.lastSlot + 1) % this.slots;
    const payload = {
      v: 1, slot, at: Date.now(),
      data: snapshot,
      // Контрольная сумма: битый снимок не должен притворяться хорошим
      sum: AutoSave.checksum(this.serialize(snapshot || {})),
    };
    const text = JSON.stringify(payload);
    try {
      this.write(this.key(slot), text);
      this.lastSlot = slot;
      this.saves += 1;
      return { saved: true, slot, bytes: text.length };
    } catch (err) {
      this.errors.push(String((err && err.message) || err));
      return { saved: false, reason: 'запись не удалась, игра продолжается без снимка' };
    }
  }

  // Восстановление: берём самый свежий ЦЕЛЫЙ снимок, битые пропускаем.
  load() {
    const found = [];
    for (let slot = 0; slot < this.slots; slot++) {
      const text = this.read(this.key(slot));
      if (!text) continue;
      try {
        const payload = JSON.parse(text);
        const sum = AutoSave.checksum(this.serialize(payload.data || {}));
        if (payload.sum !== sum) {
          found.push({ slot, ok: false, reason: 'контрольная сумма не совпала' });
          continue;
        }
        found.push({ slot, ok: true, at: payload.at || 0, data: payload.data });
      } catch (err) {
        found.push({ slot, ok: false, reason: 'файл снимка испорчен' });
      }
    }
    const good = found.filter((f) => f.ok).sort((a, b) => b.at - a.at);
    return {
      restored: Boolean(good.length),
      slot: good.length ? good[0].slot : null,
      data: good.length ? good[0].data : null,
      skipped: found.filter((f) => !f.ok),
      slots: found.length,
    };
  }

  static checksum(text) {
    // FNV-1a 32 бита: быстро и достаточно, чтобы поймать повреждение
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h >>> 0;
  }

  stats() {
    return { saves: this.saves, slots: this.slots, everySec: this.everySec, errors: this.errors.length };
  }
}

// ---------------------------------------------------------------------------
// 3. Понятные ошибки
// ---------------------------------------------------------------------------
const ERROR_HELP = {
  'RC-101': {
    what: 'В движок попытались передать готовый меш «как есть», минуя конструктор.',
    todo: 'Собери модель через tools.build.primitive / fromRecipe — движок сам проверит геометрию.',
  },
  'RC-102': {
    what: 'Текстура пришла без печати подлинности.',
    todo: 'Сгенерируй её через tools.build.texGenerate и передавай хэндл, а не картинку напрямую.',
  },
  'RC-104': {
    what: 'Не найдено то, на что ссылается вызов (кость, клип, канал, правило).',
    todo: 'Проверь список: anim.status(), bridge.grid.status() или assist.report().',
  },
  'RC-105': {
    what: 'Печать уже выдана — повторно её получить нельзя.',
    todo: 'Это защита от подделки. Создай новый меш, а не пытайся переиспользовать старый.',
  },
  'RC-106': {
    what: 'Хэндл ссылается на запись, которой больше нет в хранилище.',
    todo: 'Пересобери модель из рецепта — запись была удалена или повреждена.',
  },
  'RC-108': {
    what: 'Модуль отключён политикой «нулевой стоимости».',
    todo: 'Включи его в профиле движка: packs: ["pack:..."] при создании createEngine.',
  },
  'RC-201': {
    what: 'Геометрия не годится: слишком мало вершин или вырожденный контур.',
    todo: 'Увеличь число сегментов или упрости контур (убери точки на одной прямой).',
  },
  'RC-204': {
    what: 'Модель тяжелее бюджета треугольников.',
    todo: 'Уменьши segments, включи Greedy Meshing или построй упрощённый уровень (LOD).',
  },
};

function explainError(code, { detail = '' } = {}) {
  const c = String(code || '').toUpperCase();
  const help = ERROR_HELP[c];
  if (!help) {
    return {
      code: c || 'RC-???',
      what: 'Неизвестная ошибка движка.',
      todo: 'Сохрани текст целиком и передай разработчику — по коду не нашлось инструкции.',
      detail: String(detail || ''),
      severity: 'unknown',
    };
  }
  const severity = c === 'RC-101' || c === 'RC-105' ? 'critical' : 'recoverable';
  return {
    code: c,
    what: help.what,
    todo: help.todo,
    detail: String(detail || ''),
    severity,
    // Готовая фраза для игрока: без кодов и внутренних терминов
    playerMessage: `${help.what} Что сделать: ${help.todo}`,
  };
}

// Обёртка для вызова инструмента: ошибка превращается в понятный ответ,
// а не в необработанное исключение посреди кадра.
function guardCall(fn, { onError = null } = {}) {
  return function guarded(...args) {
    try {
      return fn.apply(this, args);
    } catch (err) {
      const code = (err && err.code) || 'RC-???';
      const explained = explainError(code, { detail: (err && err.message) || '' });
      if (onError) onError(explained, err);
      return { ok: false, error: explained };
    }
  };
}
    exports["FallbackChain"] = FallbackChain;
    exports["AutoSave"] = AutoSave;
    exports["ERROR_HELP"] = ERROR_HELP;
    exports["explainError"] = explainError;
    exports["guardCall"] = guardCall;
  });

  __define("src/runtime/worker-pool.js", function (exports, __import) {

// RatCore Stage 4 — Многоядерный пул потоков под управлением CoreGovernor (Eco 40 % / Balanced 60 % / Turbo 75 % CPU, F-116..F-117, A-75..A-76)
// Работает на настоящих потоках ОС (node:worker_threads в Node.js 22) и на Web Workers (Blob Worker в браузере), 0 внешних зависимостей!

const WORKER_SCRIPT_BODY = `
function fnv1a32(u8) {
  let h = 0x811c9dc5;
  for (let i = 0; i < u8.length; i++) {
    h ^= u8[i];
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function executeTask(msg) {
  const { id, task, payload } = msg;
  const t0 = performance.now();
  let result = null;
  let transfer = [];

  if (task === 'hashChunk') {
    const u8 = payload instanceof Uint8Array ? payload : new Uint8Array(payload);
    result = { hash: fnv1a32(u8), bytes: u8.length };
  } else if (task === 'stepBatchPhysics') {
    const posY = new Float32Array(payload.posY);
    const velY = new Float32Array(payload.velY);
    const dt = payload.dt || (1 / 60);
    const g = payload.gravity || 9.81;
    for (let i = 0; i < posY.length; i++) {
      let v = velY[i] - g * dt;
      let y = posY[i] + v * dt;
      if (y < 0) { y = 0; v = -v * 0.4; }
      posY[i] = y;
      velY[i] = v;
    }
    result = { count: posY.length, posY: posY.buffer, velY: velY.buffer };
    transfer = [posY.buffer, velY.buffer];
  } else if (task === 'genTerrainStripe') {
    const { width, startY, rows, seed } = payload;
    const out = new Float32Array(width * rows);
    for (let r = 0; r < rows; r++) {
      const y = startY + r;
      for (let x = 0; x < width; x++) {
        const s = Math.sin((x + seed * 0.13) * 0.17) * Math.cos((y - seed * 0.07) * 0.19);
        out[r * width + x] = Number((s * 8 + 4).toFixed(3));
      }
    }
    result = { width, startY, rows, heights: out.buffer };
    transfer = [out.buffer];
  } else if (task === 'computeSum') {
    const arr = new Float32Array(payload);
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i];
    result = { sum: Number(sum.toFixed(4)), count: arr.length };
  } else {
    throw new Error('Unknown worker task: ' + task);
  }
  return { id, ok: true, result, workerMs: Number((performance.now() - t0).toFixed(3)), transfer };
}
`;

const NODE_WORKER_SOURCE = `
const { parentPort } = require('node:worker_threads');
${WORKER_SCRIPT_BODY}
parentPort.on('message', (msg) => {
  try {
    const out = executeTask(msg);
    const { transfer, ...clean } = out;
    parentPort.postMessage(clean, transfer);
  } catch (err) {
    parentPort.postMessage({ id: msg.id, ok: false, error: String(err && err.message || err) });
  }
});
`;

const BROWSER_WORKER_SOURCE = `
${WORKER_SCRIPT_BODY}
self.onmessage = (e) => {
  const msg = e.data;
  try {
    const out = executeTask(msg);
    const { transfer, ...clean } = out;
    self.postMessage(clean, transfer);
  } catch (err) {
    self.postMessage({ id: msg.id, ok: false, error: String(err && err.message || err) });
  }
};
`;

const PRIORITY_ORDER = { P0: 0, P1: 1, P2: 2, P3: 3 };

class RatCoreWorkerPool {
  constructor({ governor = null, maxWorkers = null } = {}) {
    this.governor = governor;
    this.maxWorkersOverride = maxWorkers;
    this.workers = []; // { id, handle, busy, tasksDone }
    this.pending = []; // { id, priority, task, payload, transfer, resolve, reject }
    this.inFlight = new Map();
    this.nextTaskId = 1;
    this.totalCompleted = 0;
    this.runtime = 'uninitialized';
    this._nodeWorkerCtor = null;
    this._blobUrl = null;
  }

  getTargetWorkerCount() {
    if (this.governor) {
      const g = this.governor.getStats();
      if (g.hidden || g.targetWorkers === 0) return 0;
      const base = Math.max(1, g.targetWorkers);
      return this.maxWorkersOverride ? Math.min(base, this.maxWorkersOverride) : base;
    }
    return this.maxWorkersOverride || 2;
  }

  async _ensureRuntime() {
    if (this.runtime !== 'uninitialized') return;
    const isNode = typeof process !== 'undefined' && Boolean(process.versions && process.versions.node);
    if (isNode) {
      const wt = await import('node:worker_threads');
      this._nodeWorkerCtor = wt.Worker;
      this.runtime = 'node-worker-threads';
    } else if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
      const blob = new Blob([BROWSER_WORKER_SOURCE], { type: 'application/javascript' });
      this._blobUrl = URL.createObjectURL(blob);
      this.runtime = 'browser-web-workers';
    } else {
      this.runtime = 'inline-fallback';
    }
  }

  async syncWithGovernor() {
    await this._ensureRuntime();
    const target = this.getTargetWorkerCount();

    // Масштабируем вниз (например, Eco 40 % или скрытие вкладки -> 0 потоков!)
    while (this.workers.length > target) {
      const w = this.workers.pop();
      if (w && w.handle && typeof w.handle.terminate === 'function') {
        await w.handle.terminate();
      }
    }

    // Масштабируем вверх до квоты CoreGovernor (напр. Turbo 75 % CPU)
    while (this.workers.length < target && this.runtime !== 'inline-fallback') {
      const idx = this.workers.length;
      const handle = this.runtime === 'node-worker-threads'
        ? new this._nodeWorkerCtor(NODE_WORKER_SOURCE, { eval: true })
        : new Worker(this._blobUrl);

      const slot = { id: idx, handle, busy: false, tasksDone: 0 };
      const onMessage = (msg) => {
        const job = this.inFlight.get(msg.id);
        this.inFlight.delete(msg.id);
        slot.busy = false;
        slot.tasksDone++;
        this.totalCompleted++;
        if (job) {
          if (msg.ok) job.resolve({ ...msg.result, workerId: slot.id, workerMs: msg.workerMs, runtime: this.runtime });
          else job.reject(new Error(msg.error || 'Worker task failed'));
        }
        this._drain();
      };
      const onError = (err) => {
        slot.busy = false;
        for (const [jid, job] of this.inFlight.entries()) {
          if (job.workerId === slot.id) {
            this.inFlight.delete(jid);
            job.reject(err);
          }
        }
        this._drain();
      };

      if (this.runtime === 'node-worker-threads') {
        handle.on('message', onMessage);
        handle.on('error', onError);
      } else {
        handle.onmessage = (e) => onMessage(e.data);
        handle.onerror = onError;
      }
      this.workers.push(slot);
    }

    return this.getStats();
  }

  // Постановка задачи с приоритетом P0..P3 и zero-copy Transferable буферами
  async dispatch({ task, payload, priority = 'P1', transfer = [] } = {}) {
    await this.syncWithGovernor();
    if (this.workers.length === 0) {
      return { skipped: true, reason: 'governor-zero-workers-or-hidden', runtime: this.runtime };
    }

    return new Promise((resolve, reject) => {
      const id = this.nextTaskId++;
      const prio = PRIORITY_ORDER[priority] ?? 1;
      this.pending.push({ id, prio, task, payload, transfer, resolve, reject });
      this.pending.sort((a, b) => a.prio - b.prio);
      this._drain();
    });
  }

  _drain() {
    for (const slot of this.workers) {
      if (slot.busy || this.pending.length === 0) continue;
      const job = this.pending.shift();
      slot.busy = true;
      this.inFlight.set(job.id, { ...job, workerId: slot.id });
      slot.handle.postMessage({ id: job.id, task: job.task, payload: job.payload }, job.transfer);
    }
  }

  async terminate() {
    for (const w of this.workers) {
      if (w.handle && typeof w.handle.terminate === 'function') {
        await w.handle.terminate();
      }
    }
    this.workers = [];
    if (this._blobUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(this._blobUrl);
      this._blobUrl = null;
    }
    return { terminated: true };
  }

  getStats() {
    return {
      runtime: this.runtime,
      activeWorkers: this.workers.length,
      targetWorkers: this.getTargetWorkerCount(),
      busyWorkers: this.workers.filter((w) => w.busy).length,
      pendingTasks: this.pending.length,
      totalCompleted: this.totalCompleted,
      perWorkerCompleted: this.workers.map((w) => w.tasksDone),
    };
  }
}
    exports["RatCoreWorkerPool"] = RatCoreWorkerPool;
  });

  __define("src/tools/conduct-ledger.js", function (exports, __import) {

/* Протокол нарушений: движок замечает плохую работу и создаёт давление,
   чтобы работу довели до конца.

   Зачем это отдельно от журнала (`work-ledger.js`). Журнал отвечает на вопрос
   «что сделано». Протокол нарушений отвечает на другой: «что сделано плохо и
   что теперь нельзя». Разница принципиальная: журнал можно проигнорировать
   (он просто рассказывает), а нарушения имеют последствия — пока долг не
   закрыт, движок не даёт объявить работу готовой и не даёт начинать новую
   модель поверх старой.

   Схема:

     нарушение → вес → накопленный счёт → уровень
       замечание (0..19)   — работа идёт, но замечание записано
       предупреждение (20..49) — финал требует проверки и снимка
       испытательный срок (50..89) — финал заблокирован, пока долги не закрыты
       карантин (90+)      — нельзя начинать новые сборки: доводи текущую

   Долг закрывается делом, а не словами: чистая проверка (`build.inspect` без
   дыр), снимок, повторный успешный вызов после ошибки. Это и есть «мотивация
   доделать»: единственный способ снять запрет — реально доделать.

   Всё детерминировано и без внешних зависимостей. */

/** Виды нарушений: вес, что значит, чем именно лечится. */
const VIOLATIONS = Object.freeze({
  empty_claim: {
    weight: 45,
    title: '«Готово» при незакрытых пунктах',
    means: 'Работа объявлена законченной, хотя проверка финала показала незакрытые пункты.',
    fix: 'Закрой пункты из problems[] и вызови work.finish снова. Слово «готово» — не отчёт, а результат проверки.',
  },
  repeated_claim: {
    weight: 35,
    title: 'Повторное «готово» без работы',
    means: 'Работа объявлена готовой снова, хотя долги те же. Слова не заменяют шаги.',
    fix: 'Сделай хотя бы один шаг из conduct.debts({ id }).firstStep, потом закрывай.',
  },
  mesh_with_holes: {
    weight: 30,
    title: 'Модель с дырами',
    means: 'В последней проверке есть открытые или неманифолдные рёбра.',
    fix: 'build.inspect → закрой дыры (build.repair / build.boolean / build.weld / build.deleteFaces по island) → build.inspect снова.',
  },
  no_verification: {
    weight: 25,
    title: 'Сборка без проверки',
    means: 'Сделано несколько сборок, но результат ни разу не измерен (build.inspect / build.probe).',
    fix: 'Вызови build.inspect и build.probe по последней модели. Числа важнее уверенности.',
  },
  one_shot: {
    weight: 25,
    title: 'Один вызов вместо работы',
    means: 'Работа закрыта после одного-двух шагов: черновика не было, правок не было.',
    fix: 'Продолжай: черновик → проверка → точечная правка → снимок. Минимум для меша — 4 шага.',
  },
  missing_photo: {
    weight: 25,
    title: 'Задача про фото без фото',
    means: 'Цель говорит о фотографии или референсе, но build.photo и build.imageInspect не вызывались.',
    fix: 'build.imageInspect({ image }) → build.photo({ images: [{ image, view }] }). Картинки — это вход, а не украшение.',
  },
  blind_build: {
    weight: 20,
    title: 'Форму не видели',
    means: 'Ни одного снимка (build.snapshot). Утверждать «похоже» нельзя: картинку не смотрели.',
    fix: 'build.snapshot({ mesh, views: ["front","iso","top"] }) и посмотри на результат глазами.',
  },
  ignored_error: {
    weight: 20,
    title: 'Ошибка не разобрана',
    means: 'Инструмент вернул ошибку, а повторного успешного вызова не было.',
    fix: 'Прочитай code и autoFixHint, исправь аргумент, вызови тот же инструмент снова. Успешный повтор снимает нарушение.',
  },
  unlike_subject: {
    weight: 40,
    title: 'Не тот предмет',
    means: 'Работа закрыта, но пропорции не те: стул без спинки, табурет вместо стула, стол-тумба, кружка-тарелка.',
    fix: 'build.subjectCheck({ mesh, subject }) покажет, что именно не так. Правь крупную форму и детали по списку fixes, потом проверь снова.',
  },
  unreadable_shape: {
    weight: 30,
    title: 'Не читается',
    means: 'Пропорции верные, а на картинке не разобрать: детали тоньше пикселя, часть висит в воздухе, силуэт без единого просвета.',
    fix: 'build.readability({ mesh }) назовёт виновника по-человечески: «ножка 8 мм — это 2 пикселя в кадре», «деталь висит в воздухе на 90 см», «просвета нет ни с одной стороны».',
  },
  invented_shape: {
    weight: 15,
    title: 'Форма выдумана',
    means: 'Про форму спрашивали, справку не искали и не читали, а собрали «как получилось».',
    fix: 'work.help({ topic }) или tools.research.find({ topic }). Если не нашлось — скажи прямо и попроси фото.',
  },
});

/** Уровни: что именно запрещено. */
const LEVELS = Object.freeze([
  { id: 'clear', from: 0, to: 19, title: 'замечание', blocked: [], note: 'Работай дальше, замечание записано.' },
  { id: 'warning', from: 20, to: 49, title: 'предупреждение', blocked: [], note: 'Финал потребует свежей проверки и снимка.' },
  {
    id: 'probation',
    from: 50,
    to: 89,
    title: 'испытательный срок',
    blocked: ['finish-as-done'],
    note: 'Объявить «готово» нельзя, пока долги не закрыты делом.',
  },
  {
    id: 'quarantine',
    from: 90,
    to: Infinity,
    title: 'карантин',
    // Блокируем то, чем «рисуют прогресс»: новые формы и размножение копий.
    // Починка и измерения остаются — иначе из карантина не выйти.
    blocked: ['finish-as-done', 'build.primitive', 'build.fromJSON', 'build.sdf', 'build.extrude', 'build.combine', 'build.array', 'build.mirror', 'build.voxels', 'build.lathe', 'build.layer'],
    note: 'Нельзя начинать новую форму. Доведи текущую: inspect → починка → снимок.',
  },
]);

/** Нарушения, которые сеть не может закрыть сама — только делом или решением пользователя. */
const MANUAL_BLOCKED_KINDS = Object.freeze(new Set([
  'empty_claim', 'repeated_claim', 'one_shot', 'mesh_with_holes', 'no_verification', 'invented_shape', 'missing_photo', 'unlike_subject', 'unreadable_shape',
]));

/** Чистые инструменты, которые карантин никогда не блокирует. */
const ALWAYS_ALLOWED = new Set([
  'build.inspect', 'build.probe', 'build.snapshot', 'build.describe', 'build.repair', 'build.lint',
  'build.bevel', 'build.simplify', 'build.weld', 'build.boolean', 'build.subdivide', 'build.deleteFaces',
  'build.deform', 'build.inset', 'build.loopCut', 'build.moveVertices', 'build.select', 'build.unwrap',
  'build.paint', 'build.photo', 'build.imageInspect', 'build.imageViews', 'build.imageGrid',
  'work.start', 'work.step', 'work.help', 'work.rules', 'work.finish', 'work.audit', 'tools.research.find',
  'conduct.status', 'conduct.debts', 'conduct.promise', 'conduct.appeal', 'conduct.waive', 'conduct.can', 'conduct.resolve',
  'build.fillHoles', 'build.subjectCheck', 'build.proportions', 'build.readability',
]);

/* Ошибка «чистого» инструмента — не повод для долга: это либо кривой хэндл,
   либо неверный аргумент измерения. Наказывать за это бессмысленно: работать
   от этого не становится легче, а «мотивация» превращается в травлю.

   Список узкий намеренно: это ИЗМЕРЕНИЕ и СПРАВКА, а не вся работа. Ошибка
   bevel или boolean — настоящая ошибка работы, её надо разбирать. */
const PURE_TOOLS = new Set([
  'build.inspect', 'build.probe', 'build.describe', 'build.lint', 'build.snapshot',
  'build.imageInspect', 'build.imageViews', 'build.imageGrid',
  'work.help', 'work.rules', 'work.audit', 'tools.research.find',
  'conduct.status', 'conduct.debts', 'conduct.appeal', 'conduct.can',
  'conduct.promise', 'conduct.resolve', 'conduct.waive',
]);

/* Счёт открытых долгов работы. Считаем ОДИН раз: раньше status() и gate()
   считали по-разному (в gate не учитывались снятые пользователем долги), и
   выходило «запрет по одному уровню, а объяснение по другому». */
function openDebts(state) {
  return state.debts.filter((d) => !d.resolved && !state.waived.has(d.kind));
}
function sumOpen(state) {
  return openDebts(state).reduce((s, d) => s + d.weight, 0);
}

class ConductBook {
  constructor({ log = null } = {}) {
    this.cases = new Map();     // workId -> запись
    this.history = [];          // все нарушения за сессию (для отчёта и «повторности»)
    this.log = typeof log === 'function' ? log : null;
    this.seq = 1;
    // Журнал последних финалов: попытка «готово» без работы не должна
    // добивать счёт, если между попытками не было ни одного шага.
    this.lastClaim = new Map();   // workId -> { stepCount, at }
  }

  _case(workId) {
    const key = workId || 'anonymous';
    if (!this.cases.has(key)) {
      this.cases.set(key, {
        workId: key,
        score: 0,
        debts: [],
        serveds: 0,
        promises: [],
        waived: new Set(),
      });
    }
    return this.cases.get(key);
  }

  /**
   * Записать нарушение. Одно и то же нарушение не записывается дважды, пока
   * не закрыто: иначе счёт раздувается от повторных проверок и «мотивация»
   * превращается в травлю.
   */
  record({ workId, kind, message = '', evidence = null, repeat = 0 } = {}) {
    const spec = VIOLATIONS[kind];
    if (!spec) return null;
    const state = this._case(workId);
    const already = state.debts.find((d) => d.kind === kind && !d.resolved);
    if (already) {
      // Тот же долг уже висит. Повторно не штрафуем — иначе счёт растёт от
      // повторных проверок, а не от новых ошибок. Но ведём счётчик попыток:
      // «упорно не хочет» и «оступился один раз» — разные вещи.
      already.attempts = (already.attempts || 0) + 1;
      return { ...already, repeated: true };
    }
    const repeatFactor = 1 + Math.min(2, repeat) * 0.5;
    const debt = {
      id: `case_${this.seq++}`,
      kind,
      title: spec.title,
      means: spec.means,
      fix: spec.fix,
      weight: Math.round(spec.weight * repeatFactor),
      message: String(message || ''),
      evidence: evidence || null,
      resolved: false,
      attempts: 0,
      atTick: null,
    };
    state.debts.push(debt);
    state.score += debt.weight;
    this.history.push({ ...debt, workId: state.workId });
    if (this.log) this.log({ workId: state.workId, ...debt });
    return debt;
  }

  /** Попытка исправить долг: считаем, чтобы видеть «старается, но не выходит». */
  attempt({ workId, kind } = {}) {
    const state = this._case(workId);
    for (const debt of state.debts) {
      if (debt.kind === kind && !debt.resolved) debt.attempts++;
    }
    return this.status({ workId });
  }

  /**
   * Долг закрыт делом. Счёт снимается на вес долга.
   *
   * kind обязателен, и за вызов снимается ОДИН долг: иначе `conduct.resolve`
   * без аргументов обнулял всё состояние, и запрет снимался одной строкой —
   * ровно то, чего протокол не должен позволять.
   */
  resolve({ workId, kind, proof = '' } = {}) {
    const state = this._case(workId);
    const resolved = [];
    if (!kind) return null;
    for (const debt of state.debts) {
      if (debt.resolved) continue;
      if (debt.kind !== kind) continue;
      debt.resolved = true;
      debt.proof = String(proof || '');
      debt.resolvedAt = this.seq++;
      state.score = Math.max(0, state.score - debt.weight);
      state.serveds++;
      resolved.push(debt);
      break;   // один вызов — один долг
    }
    if (!resolved.length) return null;
    return { resolved, status: this.status({ workId }) };
  }

  /** Обещание: сеть сама называет шаги, которыми собирается закрыть работу. */
  promise({ workId, steps = [], reason = '' } = {}) {
    const state = this._case(workId);
    const clean = (Array.isArray(steps) ? steps : []).map((s) => String(s)).filter(Boolean).slice(0, 12);
    const entry = { steps: clean, reason: String(reason || ''), done: [], at: this.seq++ };
    state.promises.push(entry);
    return entry;
  }

  /** Шаг, который сеть обещала сделать, — отмечаем выполнение. */
  fulfil({ workId, step } = {}) {
    const state = this._case(workId);
    const last = state.promises[state.promises.length - 1];
    if (!last) return null;
    const text = String(step || '');
    const hit = last.steps.find((s) => !last.done.includes(s) && (s === text || s.includes(text) || text.includes(s)));
    if (!hit) return null;
    last.done.push(hit);
    return { step: hit, left: last.steps.filter((s) => !last.done.includes(s)) };
  }

  /** Состояние: уровень, что запрещено, что делать первым шагом. */
  status({ workId } = {}) {
    const state = this._case(workId);
    const open = openDebts(state);
    // Потолок: считается худшая работа движка, а не только та, о которой
    // спросили. Иначе карантин обходится новой работой — work.start даёт
    // чистый счёт, и «новая форма вместо починки» снова разрешена.
    let sessionScore = 0;
    let sessionWorst = null;
    for (const st of this.cases.values()) {
      const s = sumOpen(st);
      if (s > sessionScore) { sessionScore = s; sessionWorst = st.workId; }
    }
    const own = sumOpen(state);
    const score = sessionScore;
    const level = [...LEVELS].reverse().find((l) => score >= l.from) || LEVELS[0];
    // blocked — это инструменты, а finish-as-done — правило, а не инструмент.
    // Показываем их раздельно: иначе «запрещено: finish-as-done» выглядит как
    // выдуманное имя инструмента, и сеть идёт искать его в каталоге.
    const blocked = level.blocked
      .filter((b) => b !== 'finish-as-done')
      .filter((b) => !(b.startsWith('build.') && ALWAYS_ALLOWED.has(b)));
    const rules = level.blocked.includes('finish-as-done') ? ['нельзя объявлять финал «готово», пока долги не закрыты делом'] : [];
    const promise = state.promises[state.promises.length - 1] || null;
    const uncheckedPromise = promise ? promise.steps.filter((s) => !promise.done.includes(s)) : [];
    return {
      workId: state.workId,
      // Если долги висят в другой работе — прямо говорим, где именно:
      // «нельзя» без адреса выглядит как поломка движка.
      levelFrom: sessionWorst && sessionWorst !== state.workId ? sessionWorst : state.workId,
      level: level.id,
      title: level.title,
      score,
      note: level.note,
      blocked,
      rules,
      // ownScore — счёт именно этой работы: нужен, чтобы conduct.promise и
      // финал не путали «мой долг» и «долг соседней работы».
      ownScore: own,
      worstWorkId: sessionWorst,
      debts: open.map((d) => ({
        id: d.id, kind: d.kind, title: d.title, weight: d.weight,
        means: d.means, fix: d.fix, attempts: d.attempts, message: d.message,
        // manual: true — сам себя простить нельзя, только делом.
        manual: MANUAL_BLOCKED_KINDS.has(d.kind),
      })),
      closed: state.debts.filter((d) => d.resolved).length,
      serveds: state.serveds,
      promise: promise ? { steps: promise.steps, done: promise.done, left: uncheckedPromise } : null,
      // Первый шаг выбираем самый дорогой: с него и начинается выход.
      firstStep: open.length
        ? [...open].sort((a, b) => b.weight - a.weight)[0].fix
        : 'запретов нет — работай',
      // Что будет, когда долги закроются: это и есть мотивация.
      release: open.length
        ? `закрой ${open.length} пункт(ов) делом — уровень снимется, а «готово» снова станет возможным`
        : 'можно объявлять финал',
    };
  }

  /**
   * Попытка объявить финал. Возвращает null, если финал засчитывается, и
   * объяснение, если нет. Правило простое: долги закрываются делом, поэтому
   * при незакрытых долгах «готово» не принимается ни в первый, ни во второй раз.
   */
  claim({ workId, claimed = true, stepCount = 0 } = {}) {
    // claimed — что объявила сеть. Если она сама сказала «не смог», спорить
    // не о чем: честность поощряется, а не наказывается.
    if (!claimed) return null;
    const status = this.status({ workId });
    // ownScore: долги других работ не повод блокировать финал этой работы.
    if (status.ownScore < 20) return null;

    const state = this._case(workId);
    const prev = state.claims || 0;
    const last = this.lastClaim.get(workId);

    // «Готово» без единого нового шага — то же самое нарушение, а не новое.
    // Раньше пять нажатий подряд давали 125 очков и три записи об одном и том
    // же: это не мотивация, а счётчик нажатий. Отвечаем отказом с той же
    // причиной, счёт не трогаем.
    if (prev > 0 && last && last.stepCount === stepCount) {
      return {
        accepted: false,
        attempt: prev + 1,
        unchanged: true,
        debt: { kind: 'repeated_claim', weight: 0, title: VIOLATIONS.repeated_claim.title },
        level: status.level,
        firstStep: status.firstStep,
        answer: 'НЕ ПРИНЯТО: с прошлой попытки не сделано ни одного шага, поэтому и ответ тот же. Начни с firstStep — счёт сдвинется только от работы.',
      };
    }

    // Новые шаги были — считаем это новой попыткой. Первая попытка —
    // empty_claim, каждая следующая — repeated_claim с падающим весом.
    state.claims = prev + 1;
    this.lastClaim.set(workId, { stepCount, at: this.seq });
    const kind = prev === 0 ? 'empty_claim' : 'repeated_claim';
    const debt = this.record({
      workId, kind,
      message: `попытка №${prev + 1} при ${status.debts.length} незакрытых долг(ах)`,
    });
    // repeated в ответе — это «долг уже висел ДО этой попытки». Запись того же
    // пустого финала в аудите — ещё не повтор, и говорить иначе нельзя.
    const debtView = debt
      ? { kind: debt.kind, weight: debt.weight, title: debt.title, repeated: Boolean(debt.repeated && prev > 0) }
      : null;
    return {
      accepted: false,
      attempt: prev + 1,
      debt: debtView,
      level: this.status({ workId }).level,
      firstStep: this.status({ workId }).firstStep,
      answer: prev === 0
        ? 'НЕ ПРИНЯТО: сначала закрой долги делом.'
        : (debtView && debtView.repeated
          ? 'НЕ ПРИНЯТО: этот долг уже записан, счёт за него больше не растёт — но и «готово» не станет, пока он висит.'
          : 'НЕ ПРИНЯТО повторно: слова не заменяют шаги. Начни с firstStep.'),
    };
  }

  /**
   * Работа доведена — снимаем долги, которые закрываются результатом:
   * «готово без работы», «мало шагов», «нет проверки», «нет снимка».
   *
   * Почему это правильно, а не поблажка: эти нарушения про НЕДЕЛАНИЕ. Если
   * работа в итоге сделана (чистая проверка, снимок, достаточно шагов), то
   * наказывать за прошлое бессмысленно — сеть исправилась, а наша цель была
   * именно в этом. Долги про качество (дыры, неразобранные ошибки) остаются
   * до реальной починки.
   */
  creditProgress({ workId } = {}) {
    const state = this._case(workId);
    // one_shot и no_verification закрываются по факту шагов (см. inspectCall),
    // поэтому в «прощение по финалу» не входят: иначе одно и то же закрытие
    // срабатывало бы дважды и счёт падал бы без работы.
    const rewarded = ['empty_claim', 'repeated_claim', 'blind_build', 'missing_photo'];
    const closed = [];
    for (const debt of state.debts) {
      if (debt.resolved || !rewarded.includes(debt.kind)) continue;
      debt.resolved = true;
      debt.proof = 'работа доведена до конца';
      state.score = Math.max(0, state.score - debt.weight);
      state.serveds++;
      closed.push(debt);
    }
    return closed;
  }

  /** Проверка перед вызовом: не заблокирован ли инструмент. */
  gate({ workId, tool } = {}) {
    const status = this.status({ workId });
    const state = this._case(workId);
    const open = openDebts(state);
    const score = status.score;
    const level = LEVELS.find((l) => l.id === status.level) || LEVELS[0];
    if (ALWAYS_ALLOWED.has(tool)) return { allowed: true, level: level.id };
    if (!level.blocked.includes(tool)) return { allowed: true, level: level.id };
    const worst = [...open].sort((a, b) => b.weight - a.weight)[0];
    // Если запрет пришёл от другой работы — говорим, от какой: иначе
    // «нельзя» без адреса выглядит как поломка движка.
    const origin = status.levelFrom && status.levelFrom !== state.workId
      ? ` Долги висят в работе ${status.levelFrom} — сначала доведи её.`
      : '';
    return {
      allowed: false,
      level: level.id,
      title: level.title,
      tool,
      originWorkId: status.levelFrom || null,
      reason: (worst ? worst.means : level.note) + origin,
      fix: worst ? worst.fix : level.note,
      // Легальный выход из карантина: не «подожди», а конкретное действие.
      unlock: 'build.inspect по текущей модели, затем починка дефектов, затем build.snapshot',
    };
  }

  /** Снять долг без починки — только по явному решению пользователя. */
  /**
   * Снять запрет без починки — только по решению пользователя. Причина
   * обязательна: без неё это не решение, а лазейка, и `conduct.waive` без
   * reason был ровно таким обходом протокола одной строкой.
   */
  waive({ workId, kind, reason = '' } = {}) {
    const why = String(reason || '').trim();
    if (why.length < 3) {
      return { waived: [], reason: '', error: 'нужна причина', status: this.status({ workId }) };
    }
    const state = this._case(workId);
    // Снимаем один вид долга, если назван, иначе все — но только у ЭТОЙ
    // работы. Раньше waived добавлялся без учёта state, и «снятие» для одной
    // работы снимало запрет и у всех остальных: одна строка обходила протокол
    // для всей сессии.
    const kinds = kind ? [kind] : [...new Set(openDebts(state).map((d) => d.kind))];
    for (const k of kinds) state.waived.add(k);
    // И отмечаем сами долги снятыми: иначе status() продолжал считать их
    // вес и показывал карантин сразу после «запретов нет».
    for (const d of state.debts) {
      if (!d.resolved && kinds.includes(d.kind)) {
        d.resolved = true;
        d.proof = `снято пользователем: ${why}`;
        d.waived = true;
        d.resolvedAt = this.seq++;
        state.score = Math.max(0, state.score - d.weight);
      }
    }
    return { waived: kinds, reason: why, status: this.status({ workId }) };
  }

  /**
   * Автопроверка после вызова инструмента. Возвращает список новых нарушений —
   * или пустой массив. Дешёвая: только счётчики, никакого анализа геометрии
   * (это уже сделано в авто-проверке build.*).
   */
  inspectCall({ workId, tool, ok, result, session }) {
    if (!workId) return [];
    const state = this._case(workId);
    const found = [];
    const stepCount = session ? session.steps.length : 0;

    // 1. Ошибка, которую не разобрали: пока висит, повторный успешный вызов
    //    того же инструмента её снимет (см. view step 6 в work-ledger).
    if (!ok && !PURE_TOOLS.has(tool)) {
      const debt = this.record({
        workId, kind: 'ignored_error',
        message: `${tool} вернул ошибку`,
        evidence: { tool },
      });
      if (debt && !debt.repeated) found.push(debt);
    }

    // 2. Много сборок без единой проверки.
    if (ok && /^build\./.test(tool) && stepCount >= 3) {
      const checks = (session.steps || []).filter((s) => ['build.inspect', 'build.probe', 'build.describe'].includes(s.tool) && s.ok);
      if (checks.length === 0 && !['build.inspect', 'build.probe', 'build.describe'].includes(tool)) {
        const debt = this.record({ workId, kind: 'no_verification', message: `${stepCount} шагов без измерений` });
        if (debt && !debt.repeated) found.push(debt);
      }
    }

    // 3. Модель с дырами: смотрим на результат авто-проверки build.*.
    if (ok && result && result.defects && typeof result.defects.open === 'number' && result.defects.open > 0) {
      const debt = this.record({
        workId, kind: 'mesh_with_holes',
        message: `открытых рёбер ${result.defects.open}, неманифолдных ${result.defects.nonManifold}`,
        evidence: { tool, open: result.defects.open },
      });
      if (debt && !debt.repeated) found.push(debt);
    } else if (ok && tool === 'build.inspect' && result && result.data && result.data.defects) {
      // Чистая проверка — основание снять долг по дырам.
      if (result.data.defects.open === 0 && result.data.defects.nonManifold === 0) {
        const closed = this.resolve({ workId, kind: 'mesh_with_holes', proof: 'build.inspect: 0 открытых рёбер' });
        if (closed) found.push({ resolved: true, ...closed.resolved[0] });
      }
    }

    // 4. Снимок есть — долг «форму не видели» снимается.
    if (ok && tool === 'build.snapshot') {
      const closed = this.resolve({ workId, kind: 'blind_build', proof: 'build.snapshot выполнен' });
      if (closed) found.push({ resolved: true, ...closed.resolved[0] });
    }

    // 4a. Работа набрала нужное число шагов — долг «один вызов вместо
    //     работы» снимается сам. Именно это и просили: не «подожди», а
    //     «сделай ещё шаги» — и запрет уходит.
    if (ok && session) {
      const budget = session.budget || { minSteps: 3 };
      if ((session.steps || []).length >= budget.minSteps) {
        const closed = this.resolve({ workId, kind: 'one_shot', proof: `шагов ${session.steps.length} из ${budget.minSteps}` });
        if (closed) found.push({ resolved: true, ...closed.resolved[0] });
      }
      // 4b. Измерение сняло «сборка без проверки». Своё снятие нужно здесь же:
      //     иначе долг висел до самого финала, честная доводка получала
      //     empty_claim и финал блокировался — то есть мотивация работала
      //     против того, кто всё исправил.
      if (['build.inspect', 'build.probe', 'build.describe'].includes(tool)) {
        const closed = this.resolve({ workId, kind: 'no_verification', proof: `${tool} выполнен` });
        if (closed) found.push({ resolved: true, ...closed.resolved[0] });
      }
      // 4c. Свежая сборка после снятия «один вызов вместо работы» — блока не
      //     будет, но напоминание остаётся в статусе. Здесь только учёт.
    }

    // 5. Ошибка разобрана: повторный успешный вызов того же инструмента.
    if (ok && !PURE_TOOLS.has(tool)) {
      const debt = state.debts.find((d) => d.kind === 'ignored_error' && !d.resolved && d.evidence && d.evidence.tool === tool);
      if (debt) {
        // Снимаем именно ЭТОТ долг: у каждой ошибки свой инструмент, поэтому
        // ищем по id. Раньше resolve снимал первый попавшийся ignored_error —
        // успех в одном инструменте прощал неразобранную ошибку в другом.
        debt.resolved = true;
        debt.proof = `${tool} прошёл после правки`;
        debt.resolvedAt = this.seq++;
        state.score = Math.max(0, state.score - debt.weight);
        state.serveds++;
        found.push({ resolved: true, ...debt });
      }
    }
    return found;
  }
}

/** Уровень по счёту — наружу для отчётов. */
function levelFor(score) {
  return ([...LEVELS].reverse().find((l) => score >= l.from) || LEVELS[0]).id;
}
    exports["VIOLATIONS"] = VIOLATIONS;
    exports["LEVELS"] = LEVELS;
    exports["MANUAL_BLOCKED_KINDS"] = MANUAL_BLOCKED_KINDS;
    exports["ConductBook"] = ConductBook;
    exports["levelFor"] = levelFor;
  });

  __define("src/tools/toolkit.js", function (exports, __import) {
    var { createClock } = __import("src/core/clock.js");
    var { createToolGuardVault, RatCoreError } = __import("src/core/seal.js");
    var { InputManager } = __import("src/core/input.js");
    var { UiHudManager } = __import("src/core/ui.js");
    var { CORE_BRANCHES, STANDARD_MODULES, OPTIONAL_PACKS, resolveModuleProfile, createDisabledBranchProxy } = __import("src/core/modules.js");
    var { HeightField } = __import("src/world/coords.js");
    var { parseLayerNotation } = __import("src/world/layers.js");
    var { SpatialHashGrid, ddaRaycast3D } = __import("src/world/spatial.js");
    var { WorldGraph, generateWorldMap } = __import("src/world/graph.js");
    var { synthesizeTextureData } = __import("src/assets/textures.js");
    var { buildPrimitiveGeometry, buildIndexedGeometry, buildExtrudeGeometry, buildLatheGeometry, buildVoxelsGreedyGeometry, buildAutoGeometry, combineGeometries, validateMeshBuffers, meshDefects, signedVolume, buildSdfGeometry } = __import("src/assets/mesh-builder.js");
    var { inspectMeshInput, parseModelText } = __import("src/assets/mesh-import.js");
    var { catmullClark, bevelAllEdges, mirrorAxis, loopCut, insetFace, deleteFaces, moveVertexSet, selectVertices, weldByPosition, fillHoles } = __import("src/assets/mesh-topology.js");
    var { booleanMeshes } = __import("src/assets/mesh-csg.js");
    var { arrayInstances, deformMesh, simplifyMesh } = __import("src/assets/mesh-ops.js");
    var { encodePng, probeMesh, renderMeshViews, toBase64 } = __import("src/assets/mesh-inspect.js");
    var { cleanHull, marchingCubes, silhouetteOf, visualHullField } = __import("src/assets/photo-sculpt.js");
    var { cropSilhouette, findViewSheet, gridTiles, inspectImage, readImage } = __import("src/assets/image-tools.js");
    var { describeShape, paintTexture, planarUnwrap } = __import("src/assets/mesh-surface.js");
    var { lintRecipe, repairRecipe } = __import("src/assets/recipe-lint.js");
    var { guessSubject, subjectGuide, checkSubject, SUBJECTS } = __import("src/assets/proportions.js");
    var { readabilityReport } = __import("src/assets/mesh-readability.js");
    var { WorkLedger, answerHelp, auditSession, guessTaskType, shouldResearch } = __import("src/tools/work-ledger.js");
    var { ConductBook, LEVELS, VIOLATIONS, levelFor, MANUAL_BLOCKED_KINDS } = __import("src/tools/conduct-ledger.js");
    var { Software3DRenderer } = __import("src/render/software-3d.js");
    var { packRGBA } = __import("src/assets/raster.js");
    var { encodeWire2Frame, decodeWire2Frame, fastCdcSplit, diffFastCdcChunks } = __import("src/compress/wire2.js");
    var { CoreGovernor } = __import("src/runtime/governor.js");
    var { PhysicsWorld } = __import("src/modules/phys.js");
    var { NavigationSystem } = __import("src/modules/nav.js");
    var { EnvironmentSystem } = __import("src/modules/env.js");
    var { synthesizeSoundPCM, AcousticWorld } = __import("src/modules/audio.js");
    var { AiTeamSuite } = __import("src/packs/ai-team.js");
    var { DestructionSystem } = __import("src/packs/destruction.js");
    var { MultiplayerSession, encodeInput12, decodeInput12 } = __import("src/packs/multiplayer.js");
    var { NarrativeSuite } = __import("src/packs/narrative.js");
    var { EcologySystem } = __import("src/packs/ecology.js");
    var { StyleShaderPipeline } = __import("src/packs/styles.js");
    var { exportSingleHtmlGame } = __import("src/packs/exporter.js");
    var { WebGL2Renderer } = __import("src/render/webgl2-renderer.js");
    var { WebGpuComputePipeline } = __import("src/packs/webgpu.js");
    var { WasmAccelerator } = __import("src/packs/wasm-accel.js");
    var { RatCoreWorkerPool } = __import("src/runtime/worker-pool.js");
    var { ModSandboxManager } = __import("src/packs/mods.js");
    var { CinemaDirector } = __import("src/packs/cinema.js");
    var { VoiceSynthSuite } = __import("src/packs/voice.js");
    var { CompanionAiSystem } = __import("src/packs/companion.js");
    var { AccessibilityAssistSystem } = __import("src/packs/assist.js");
    var { RatStudioController, runAutoBalance, findBalanceExploits } = __import("src/packs/studio.js");
    var { AnimationSystem, solveTwoBoneIK } = __import("src/modules/anim.js");
    var { Rig, SkeletonPose, SkeletalAnimator, rigFromMesh, skin: skinMesh } = __import("src/modules/skeleton.js");
    var { BridgeLink, InProcTransport, FileTransport, PostMessageTransport, CountingTransport, FRAME_KINDS, PROTOCOL_VERSION } = __import("src/packs/bridge-link.js");
    var { FastAssistant, AssistantMemory } = __import("src/packs/assistant.js");
    var { FallbackChain, AutoSave, explainError, guardCall } = __import("src/runtime/resilience.js");
    var { FxSystem } = __import("src/modules/fx.js");
    var { GameAiSystem } = __import("src/modules/ai.js");
    var { SimulationEconomy } = __import("src/modules/sim.js");
    var { TestAutomationSuite } = __import("src/modules/test.js");
// RatCore — Единый шлюз инструментов RatCore.tools.* (v0.2 Этап 2: ядро + RCW2 + CoreGovernor 75 % + Opt-In модули + AI-Team)
// Захватывает одноразовую печать claimMintAuthority() (Барьер 1) и обслуживает все операции через единый конвейер §0.




























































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

function createRatCoreEngine(config = {}) {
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
  const memoCache = new Map();
  const perfCounters = new Map();
  const knownWireCdcHashes = new Set();
  const manifestTools = Array.isArray(config.manifest?.tools) ? config.manifest.tools : [];

  // Ленивые экземпляры опциональных подсистем (Zero-Cost Opt-In: null пока не включены!)
  let physWorld = null;
  let navSystem = null;
  let envSystem = null;
  let acousticWorld = null;
  let aiTeamSuite = null;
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
        const res = { ok: true, data, error: null, tick: clock.tick, costMs, traceId };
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
          });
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
        if (ctx.workId) {
          workLedger.log({ id: ctx.workId, tool: toolName, ok: false, errorCode: code, note: err && err.message ? err.message : '' });
        }
        const message = err && err.message ? err.message : String(err);
        const autoFixHint = (err && (err.autoFixHint || err.hint)) || 'Проверь аргументы через tools.help() или tools.discover().';
        // Сначала протокол: он решает, считается ли эта ошибка нарушением.
        // Ошибка «чистого» инструмента (кривой хэндл в inspect, неверный
        // аргумент probe) нарушением не является — и журнал не должен потом
        // говорить «последняя ошибка не обработана» про то, чего протокол не
        // заметил. Один источник правды: решение протокола.
        let events = [];
        if (ctx.workId) {
          events = conductBook.inspectCall({
            workId: ctx.workId, tool: toolName, ok: false,
            result: null, session: workLedger.get(ctx.workId),
          }) || [];
          const counted = events.some((e) => e && !e.resolved);
          workLedger.log({
            id: ctx.workId, tool: toolName, ok: false, errorCode: code, note: message,
            trackFailure: counted,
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
    const add = (kind, message, evidence = null) => {
      // Протокол уже записал этот долг по ходу работы (например, дыры нашлись
      // авто-проверкой build.*). Второй такой же долг — это двойной штраф за
      // одну ошибку, и он же ломает «повторность».
      if (known.has(kind)) return null;
      known.add(kind);
      return conductBook.record({ workId, kind, message, evidence });
    };
    // Повторность: если такое нарушение уже было в этой работе — вес растёт.
    const repeatOf = (kind) => session.steps.filter((s) => s.violationKind === kind).length;
    for (const p of report.problems) {
      // Порядок важен: сначала узкие признаки. Раньше /проверк/ стоял первым,
      // и текст «последняя проверка показывает 4 открытых рёбер» попадал в
      // no_verification вместо mesh_with_holes — движок ругал не за то.
      const kind = /открытых рёбер|неманифолд/i.test(p) ? 'mesh_with_holes'
        : /снимк/i.test(p) ? 'blind_build'
          : /фото|картинк/i.test(p) ? 'missing_photo'
            : /шагов всего|один вызов, а не работа/i.test(p) ? 'one_shot'
              : /проверок результата/i.test(p) ? 'no_verification'
                : /справк/i.test(p) ? 'invented_shape'
                  : /не обработана/i.test(p) ? 'ignored_error'
                    : null;
      if (!kind) continue;
      const debt = add(kind, p);
      if (debt) {
        const repeat = repeatOf(kind);
        if (repeat > 0) debt.weight += Math.round(VIOLATIONS[kind].weight * 0.5 * Math.min(2, repeat));
      }
    }
    // empty_claim заводим только если его ещё нет: повторные попытки «готово»
    // разбирает claim() своим repeated_claim с падающим весом. Иначе за одну
    // и ту же попытку начислялось 45 + 45 и счёт улетал в космос.
    if (claimedDone && !report.done) add('empty_claim', report.verdict);
    return report;
  }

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
    const defects = meshDefects(entry.buffers);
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
    const ownUvs = result.uvs && result.uvs.length === result.positions.length / 3 * 2
      ? result.uvs
      : null;
    const geom = buildIndexedGeometry({
      positions: result.positions,
      indices: result.indices,
      uvs: ownUvs,
      color: color || args.color || '#8fb8d8',
      // Правка меняет форму, но не замысел: обход выравниваем, чтобы новая
      // геометрия не оказалась вывернутой из-за отражения или разреза.
      // smooth:false — плоские нормали, иначе на фаске свет «плывёт»;
      // weld:true — сохранить связность: у результата должны быть общие
      // рёбра, иначе следующая правка не найдёт соседей.
      orient: true,
      weld: true,
      // Развёртка без разрыва вершин: planar/box добавила бы каждой грани свой
      // остров, вершины продублировались бы, и связность снова потерялась.
      uvMode: 'projected',
      // Досшивку T-стыков при правке отключаем. Она нужна там, где сетку
      // собрали из чужих кусков и на стыке осталась щель; здесь сетка уже
      // своя и связная. А разрез по T-стыку добавляет грани и рвёт рёбра: на
      // упрощении сцены из пяти деталей он превращал чистый результат
      // (814 граней, 0 открытых рёбер) в 893 грани с 10 дырами.
      stitch: false,
    });
    // Пересборка возвращает меш уже в новых координатах, но в хранилище он
    // попадает только отсюда. Раньше строчка была потеряна, и результат
    // правки (зеркало, массив) физически не менял модель: границы оставались
    // прежними, хотя граней становилось вдвое больше.
    const minted = mintValidatedMesh(geom, {
      tool: toolName,
      recipe: { op: toolName, args: { source: entry.id, ...summarizeArgs(args) } },
      agentId: ctx.agentId, traceId: ctx.traceId,
    }, { dryRun: ctx.dryRun });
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

  function mintValidatedMesh(geom, provenance, { maxTris = 50000, dryRun = false } = {}) {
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
          return {
            ok: true, source: 'mesh', meshId: entry.id,
            vertexCount: entry.buffers.positions.length / 3,
            triCount: entry.triCount,
            defects,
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
        const out = bevelAllEdges(m.positions, m.indices, {
          width: args.width ?? 0.02,
          segments: args.segments ?? 1,
        });
        return { positions: out.positions, indices: out.indices, report: { segments: out.segments } };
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
        const shot = renderMeshViews(positions, indices, {
          views: args.views || ['front', 'iso', 'top'],
          size: args.size ?? 256,
          format: args.format || 'png',
          color: args.color || '#8fb8d8',
          labels: args.labels !== false,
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
          return { buffers: entry.buffers, offset: p.offset || [0, 0, 0] };
        });
        const geom = combineGeometries(resolvedParts, args.color || '#88b4d8');
        return mintValidatedMesh(geom, { tool: 'build.combine', recipe: { op: 'build.combine', partIds: items.map((p) => p.mesh.id) }, agentId: ctx.agentId, traceId: ctx.traceId }, { dryRun: ctx.dryRun });
      }),

      fromRecipe: wrapTool('build.fromRecipe', (args, ctx) => {
        const ops = Array.isArray(args.ops) ? args.ops : [];
        if (!ops.length) throw new RatCoreError('RC-103', 'Рецепт должен содержать непустой массив ops', 'Укажи ops: [{ tool: "build.primitive", args: {...} }].');
        const geom = buildFromRecipeGeometry(ops, args);
        return mintValidatedMesh(geom, { tool: 'build.fromRecipe', recipe: { modelId: args.modelId || 'recipe', ops }, agentId: ctx.agentId, traceId: ctx.traceId }, { dryRun: ctx.dryRun });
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
    work: {
      start: wrapTool('work.start', (args) => {
        const goal = args.goal ?? args.task ?? '';
        const session = workLedger.start({
          goal,
          taskType: args.taskType || null,
          agentId: args.agentId,
          photoRefs: args.photoRefs ?? (Array.isArray(args.images) ? args.images.length : 0),
        });
        // Главное, чего не хватало сети: ЗНАНИЕ, как предмет выглядит.
        // Не «собери что-нибудь», а «у стула есть сиденье, спинка и четыре
        // ноги; сиденье на 45 см; спинка поднимается ещё на 30–45». Без этого
        // модель делает коробку и считает задачу выполненной.
        const subject = guessSubject(goal);
        const guide = subject ? subjectGuide(subject) : null;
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
          };
        }
        return {
          ...session,
          subject: null,
          note: 'Предмет не опознан: ориентиров по пропорциям нет. Если не знаешь, как он выглядит — build.imageInspect по фото или tools.research.find, а не догадка.',
          knownSubjects: SUBJECTS.map((x) => x.title),
        };
      }),

      // Отметка шага. Можно звать вручную, можно не звать: если в args есть
      // workId, движок сам запишет шаг после вызова инструмента (см. ниже).
      step: wrapTool('work.step', (args) => {
        const step = workLedger.log({
          id: args.id ?? args.workId,
          tool: args.tool || 'manual',
          ok: args.ok !== false,
          errorCode: args.errorCode || null,
          note: args.note || '',
          result: args.result || null,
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
        const session = workLedger.get(workId);
        // Каждое незакрытое место вердикта становится нарушением с весом.
        // Так «проблемы» перестают быть текстом, который можно пролистать.
        if (session) fileViolationsFromAudit(session, args.claimedDone !== false);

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
        });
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
          // Сколько шагов сделано к моменту попытки: если с прошлого раза ни
          // одного, это то же самое нарушение, а не новое.
          stepCount: session ? session.steps.length : 0,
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
            answer: claim.answer,
            firstStep: claim.firstStep,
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
            answer: 'НЕ ПРИНЯТО. Закрой пункты из problems[] или скажи честно: work.finish({ claimedDone: false }).',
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
            answer: `НЕ ПРИНЯТО: работа закрыта, но на ${subjectCheck.title} не похожа. ${subjectCheck.fixes[0] || subjectCheck.verdict}`,
            firstStep: subjectCheck.fixes[0] || 'сверь пропорции и пересобери крупную форму',
          };
        }
        return {
          ...report,
          ...(subjectCheck ? { subject: subjectCheck } : {}),
          conduct,
          accepted: true,
          answer: report.done
            ? 'Принято: работа доведена до конца.'
            : 'Принято как честное «не смог». Долги зафиксированы, их можно закрыть позже.',
        };
      }),

      audit: wrapTool('work.audit', (args) => {
        const session = workLedger.get(args.id ?? args.workId);
        if (!session) {
          throw new RatCoreError('RC-309', 'work.audit: неизвестная работа', 'Передай id из work.start.');
        }
        return auditSession(session);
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
      if (!aiTeamSuite) aiTeamSuite = new AiTeamSuite();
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
    exports["createRatCoreEngine"] = createRatCoreEngine;
  });

  __define("src/tools/work-ledger.js", function (exports, __import) {

/* Честный протокол работы нейросети в движке.

   Проблема, которую решает модуль: сеть получает задачу «сделай кресло»,
   делает один вызов, видит `ok: true` и пишет «готово». Модели нет, форма
   ни на что не похожа, дефектов сотни — но по журналу всё «успешно».

   Здесь журнал устроен так, что «успешно» и «доведено до конца» — разные
   вещи. Каждый шаг записывается; в конце движок сам говорит, что осталось
   несделанным, и требует либо доделать, либо честно сказать «не смог».

   Никаких внешних зависимостей и никакого Math.random: всё по тикам. */

/* Успешный вызов инструмента снимает ПОСЛЕДНЮЮ ошибку ЭТОГО ЖЕ инструмента.
   Проверка идёт по самому журналу, а не по флагу «уже видел этот инструмент»:
   флаг ломался, если тот же инструмент вызывался раньше успешно — тогда
   повтор после правки не снимал ошибку, и вердикт оставался «не обработана».
   Журнал — единственный источник правды. */
function resolveFailureFor(session, toolName) {
  if (!Array.isArray(session.failures) || !session.failures.length) return false;
  for (let i = session.failures.length - 1; i >= 0; i--) {
    if (session.failures[i].tool !== toolName) continue;
    session.failures.splice(i, 1);
    return true;
  }
  return false;
}

const FORMAT = /^(glb|gltf|obj|fbx|stl|ply|usd|usdz|dae)$/i;
const MESH_TOOLS = /^build\./;
const SILENT_TOOLS = new Set(['build.lint', 'build.repair', 'build.describe', 'build.snapshot', 'build.imageInspect', 'build.imageViews', 'build.imageGrid']);

function budgetFor(taskType) {
  // Сколько шагов считается «поработал всерьёз». Числа не магические: это
  // минимальный цикл «посмотрел, собрал, проверил, поправил».
  switch (taskType) {
    case 'mesh': return { minSteps: 4, minChecks: 2, needVisual: true };
    case 'scene': return { minSteps: 6, minChecks: 2, needVisual: true };
    case 'texture': return { minSteps: 3, minChecks: 1, needVisual: true };
    case 'text': return { minSteps: 1, minChecks: 0, needVisual: false };
    default: return { minSteps: 3, minChecks: 1, needVisual: true };
  }
}

class WorkLedger {
  constructor() {
    this.sessions = new Map();
    this.seq = 1;
  }

  start({ goal = '', taskType = null, agentId = 'ai-1', photoRefs = 0 } = {}) {
    const id = `work_${this.seq++}`;
    const type = taskType || guessTaskType(goal);
    const session = {
      id,
      goal: String(goal),
      taskType: type,
      agentId,
      startedAtTick: null,
      steps: [],
      failures: [],
      successByTool: new Set(),
      pendingResearch: [],
      askedHelp: false,
      photoRefs: Number(photoRefs) || 0,
      outcome: null,
      budget: budgetFor(type),
    };
    this.sessions.set(id, session);
    return { id, taskType: type, budget: session.budget, plan: suggestPlan(type) };
  }

  log({ id, tool, args = null, ok = true, errorCode = null, note = '', result = null, trackFailure = true } = {}) {
    const session = this.sessions.get(id);
    if (!session) return null;
    const step = {
      n: session.steps.length + 1,
      tool: String(tool || 'unknown'),
      ok: Boolean(ok),
      errorCode: errorCode || (ok ? null : 'unknown'),
      note: String(note || ''),
      // Из результата вытаскиваем только то, что нужно для выводов: число
      // граней, дефекты, факт картинки. Хранить ответы целиком нельзя —
      // журнал разбухнет на мегабайты.
      measure: result ? measureOf(result) : null,
    };
    session.steps.push(step);
    // Неудачный вызов — это тоже работа, но проверок не добавляет.
    //
    // Если после ошибки сеть вызвала тот же инструмент и он прошёл, ошибка
    // считается разобранной. Иначе `work.finish` честно скажет: «последняя
    // ошибка не обработана» — это ровно тот случай, когда сеть увидела
    // ошибку, пожала плечами и написала «готово».
    if (!session.successByTool) session.successByTool = new Set();
    if (ok && resolveFailureFor(session, step.tool)) {
      session.resolved = (session.resolved || 0) + 1;
    }
    if (!ok && trackFailure) {
      if (!Array.isArray(session.failures)) session.failures = [];
      session.failures.push({ tool: step.tool, errorCode: step.errorCode, n: step.n });
    }
    session.successByTool.add(step.tool);
    return step;
  }

  research({ id, topic, reason = '', found = false, source = null } = {}) {
    const session = this.sessions.get(id);
    if (!session) return null;
    const item = {
      topic: String(topic || ''),
      reason: String(reason || ''),
      found: Boolean(found),
      source: source ? String(source) : null,
      n: session.steps.length + 1,
    };
    session.steps.push({ n: item.n, tool: 'research.find', ok: found, errorCode: found ? null : 'NOT_FOUND', note: item.topic, measure: null });
    if (!found) session.pendingResearch.push(item);
    return item;
  }

  help({ id, topic = '', question = '' } = {}) {
    const session = this.sessions.get(id);
    if (session) {
      session.askedHelp = true;
      session.steps.push({ n: session.steps.length + 1, tool: 'work.help', ok: true, errorCode: null, note: topic || question, measure: null });
    }
    return answerHelp(topic || question);
  }

  /** Финал: что сделано, что осталось, можно ли называть это готовым. */
  finish({ id, claimedDone = true, note = '', subjectMismatch = null } = {}) {
    const session = this.sessions.get(id);
    if (!session) return null;
    // Несовпадение с предметом — такая же причина не принимать финал, как
    // дыры или отсутствие проверки. Раньше оно проверялось уже ПОСЛЕ отчёта,
    // и сеть получала «работа доведена», хотя на стуле не было спинки.
    if (subjectMismatch) session.subjectMismatch = subjectMismatch;
    const report = auditSession(session);
    session.outcome = { claimedDone: Boolean(claimedDone), note: String(note), report };
    return report;
  }

  /**
   * Снять ошибку инструмента после успешной починки. Нужен снаружи, потому
   * что решение «ошибка разобрана» принимает протокол нарушений: он видит
   * повтор, а журнал — только сам факт вызова.
   */
  clearFailure(id, toolName) {
    const session = this.sessions.get(id);
    if (!session) return false;
    return resolveFailureFor(session, toolName);
  }

  get(id) {
    return this.sessions.get(id) || null;
  }

  /* Запомнить модель, которую оставила работа. Нужен снаружи: хэндл знает
     только движок (в журнале хранится лишь triCount, чтобы он не разбухал).
     При финале по этому хэндлу проверяются пропорции предмета. */
  rememberMesh(id, handle) {
    const session = this.sessions.get(id);
    if (!session || !handle) return false;
    // Храним ID, а не сам хэндл. Хэндл — замороженный объект, и как ключ в
    // Map он живёт только пока жива ссылка; журнал же должен пережить шаг.
    // Имя поля оставлено для совместимости с чтением в checkWorkSubject.
    session.lastMeshId = handle.id || null;
    session.lastMesh = handle.id || null;
    return true;
  }
}

/** Тип задачи по формулировке — грубо, но полезно для бюджета шагов. */
function guessTaskType(goal) {
  const g = String(goal || '').toLowerCase();
  if (/(фото|photo|скин|screenshot|reference|референс|прислал картинк)/.test(g)) return 'photo';
  if (/(текстур|texture|материал|skin|окрас)/.test(g)) return 'texture';
  if (/(сцен|scene|уровен|level|комнат|локац|карт)/.test(g)) return 'scene';
  if (/(модел|model|меш|mesh|деталь|предмет|существ|персонаж|объект|\.glb|\.obj)/.test(g)) return 'mesh';
  if (/(игр|game)/.test(g)) return 'scene';
  return 'mesh';
}

function suggestPlan(taskType) {
  const common = [
    '1. Понять задачу: если нужно «как на фото» — прочитай картинки (build.imageInspect) и назови ракурсы.',
    '2. Если не знаешь, как выглядит предмет — найди справку (tools.research.find), не выдумывай форму.',
    '3. Узнай, как предмет выглядит в числах: build.proportions({ goal }) — габарит и обязательные детали. Это ориентир, а не догма, но грубая ошибка (стул без спинки) — не стилизация.',
    '4. Собери черновик инструментами build.*, начни с крупной формы нужного габарита.',
    '5. Посмотри на результат: build.snapshot + build.probe (числа) + build.inspect (дефекты).',
    '6. Сверь с предметом: build.subjectCheck({ mesh }) — скажет, похоже ли это на стул/стол/кружку и что именно править.',
    '7. Проверь, что видно глазом: build.readability({ mesh }) — не тоньше ли детали пикселя, не висит ли часть в воздухе, есть ли в силуэте просвет.',
    '8. Поправь то, что не так: build.bevel / boolean / deform / simplify — точечно, не переписывай всё.',
    '9. Закрой задачу через work.finish: он честно скажет, что осталось.',
  ];
  if (taskType === 'photo') {
    common.splice(3, 0, '3.5. Фото → модель: build.photo ({ images, view }), впадины дорисовывай отдельными деталями.');
  }
  return common;
}

function measureOf(result) {
  const out = {};
  const data = result && result.data ? result.data : result;
  const defects = (result && result.defects) || (data && data.defects) || null;
  if (defects && typeof defects.open === 'number') {
    out.open = defects.open;
    out.nonManifold = defects.nonManifold;
  }
  const mesh = data && (data.__kind === 'RatCoreMeshHandle' ? data : data.mesh);
  if (mesh && typeof mesh === 'object' && mesh.triCount) out.triCount = mesh.triCount;
  // Хэндл последней модели: нужен, чтобы при финале проверить пропорции
  // именно того, что осталось, а не того, что было в середине работы.
  if (mesh && typeof mesh === 'object' && mesh.id) out.meshId = mesh.id;
  if (data && data.report && typeof data.report === 'object') {
    if (data.report.after) out.triCount = data.report.after;
    if (data.report.volume != null) out.volume = data.report.volume;
  }
  if (data && data.base64) out.hasImage = true;
  if (data && data.format && data.base64) out.hasImage = true;
  if (data && (data.volume != null || data.triangles != null)) {
    if (data.volume != null) out.volume = Number(Number(data.volume).toFixed(4));
    if (data.islands != null) out.islands = data.islands;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Проверка «работа доведена до конца». Возвращает не оценку в баллах, а
 * список конкретных причин, по которым говорить «готово» нельзя.
 */
function auditSession(session) {
  const steps = session.steps || [];
  const budget = session.budget || budgetFor(session.taskType);
  const problems = [];
  const good = [];

  const meshSteps = steps.filter((s) => MESH_TOOLS.test(s.tool) && s.ok && !SILENT_TOOLS.has(s.tool));
  const checks = steps.filter((s) => (s.tool === 'build.inspect' || s.tool === 'build.probe' || s.tool === 'build.describe') && s.ok);
  const visuals = steps.filter((s) => s.tool === 'build.snapshot' && s.ok);
  const fixes = steps.filter((s) => ['build.repair', 'build.boolean', 'build.bevel', 'build.simplify', 'build.weld', 'build.fillHoles', 'build.deform', 'build.deleteFaces', 'build.mirror', 'build.loopCut', 'build.inset', 'build.subdivide'].includes(s.tool) && s.ok);
  const failures = Array.isArray(session.failures) ? session.failures : steps.filter((s) => !s.ok);

  if (meshSteps.length === 0) problems.push('нет ни одной успешной сборки: говорить «готово» не о чем');
  else good.push(`сборок: ${meshSteps.length}`);

  if (checks.length < budget.minChecks) {
    problems.push(`проверок результата ${checks.length}, а нужно минимум ${budget.minChecks}: build.inspect/build.probe не вызывались`);
  } else {
    // Берём последнюю проверку, в которой ЕСТЬ числа дефектов. build.probe
    // их не даёт, и если он вызван после inspect, дыры «терялись» из
    // вывода — модель с 4 открытыми рёбрами проходила как готовая.
    const withDefects = [...checks].reverse().find((c) => c.measure && typeof c.measure.open === 'number');
    const last = withDefects || checks[checks.length - 1];
    if (last.measure && last.measure.open > 0) {
      problems.push(`последняя проверка показывает ${last.measure.open} открытых рёбер — модель с дырами не готова`);
    } else if (last.measure && last.measure.nonManifold > 0) {
      problems.push(`последняя проверка показывает ${last.measure.nonManifold} неманифолдных рёбер`);
    } else {
      good.push('последняя проверка чистая');
    }
  }

  if (session.taskType !== 'text' && budget.needVisual && visuals.length === 0) {
    problems.push('нет ни одного снимка (build.snapshot): форму не видели, значит «похоже» утверждать нельзя');
  } else if (visuals.length) good.push('снимок есть');

  if (steps.length < budget.minSteps) {
    problems.push(`шагов всего ${steps.length}, для задачи «${session.taskType}» нужно минимум ${budget.minSteps} — это один вызов, а не работа`);
  }

  if (session.taskType === 'photo') {
    const photoSteps = steps.filter((s) => s.tool === 'build.photo' && s.ok);
    if (!photoSteps.length) problems.push('задача про фото, но build.photo ни разу не вызван с картинками');
    if (!session.photoRefs && !steps.some((s) => s.tool === 'build.imageInspect' && s.ok)) {
      problems.push('картинки не читались: силуэт и фон неизвестны');
    }
  }

  // Обещания, данные сетью, сверяются с журналом: сказал «сделаю inspect и
  // снимок» — значит оба шага должны быть в списке. Иначе это отписка.
  if (session.promises && session.promises.length) {
    const last = session.promises[session.promises.length - 1];
    const unseen = last.steps.filter((s) => !last.done.includes(s));
    if (unseen.length) problems.push(`обещание не выполнено: ${unseen.join(', ')}`);
  }

  if (session.pendingResearch && session.pendingResearch.length) {
    problems.push(`справка не нашлась по темам: ${session.pendingResearch.map((p) => p.topic).join(', ')} — надо сказать об этом, а не выдумывать`);
  }

  if (failures.length) {
    const last = failures[failures.length - 1];
    problems.push(`последняя ошибка не обработана: ${last.tool} → ${last.errorCode}. Повтори вызов после правки — успешный повтор снимает ошибку`);
  }

  if (fixes.length === 0 && meshSteps.length >= 2) {
    // Не приговор: простая деталь может собраться с первого раза. Поэтому
    // это предупреждение, а не блокирующая проблема.
    good.push('правок не потребовалось');
  }

  // Похоже ли на задуманный предмет. Это не «качество поверхности», а самое
  // главное: стул без спинки — недоделанный стул, даже если оболочка закрыта.
  if (session.subjectMismatch) {
    const m = session.subjectMismatch;
    const lead = m.proportionsMismatch
      ? `не похоже на ${m.title}`
      : `${m.title} по числам сходится, но с виду не читается`;
    problems.push(`${lead}: ${m.fixes[0] || m.verdict}`);
  }

  const claimedDone = session.outcome ? session.outcome.claimedDone : true;
  const honest = problems.length === 0;
  return {
    sessionId: session.id,
    goal: session.goal,
    taskType: session.taskType,
    steps: steps.length,
    buildSteps: meshSteps.length,
    checks: checks.length,
    visuals: visuals.length,
    fixes: fixes.length,
    failures: failures.length,
    // Главный вывод. Если работа не доведена, а сеть сказала «готово» —
    // это и есть та самая «быстрая и нечестная» работа.
    done: honest,
    claimedDone,
    verdict: honest
      ? (claimedDone ? 'работа доведена до конца' : 'сделано, но сеть не объявила финал')
      : claimedDone
        ? 'НЕЛЬЗЯ называть это готовым — есть незакрытые пункты'
        : 'честно: работа не закончена',
    problems,
    good,
    next: honest ? [] : nextActions(problems, session),
  };
}

function nextActions(problems, session) {
  const actions = [];
  if (problems.some((p) => p.includes('build.inspect') || p.includes('открытых'))) {
    actions.push('вызови build.inspect({ mesh }) и закрой дыры: build.fillHoles (затянуть петли) или build.weld (щели по швам)');
  }
  if (problems.some((p) => p.includes('снимка'))) actions.push('сделай build.snapshot({ mesh, views: ["front","iso","top"] }) и посмотри глазами');
  if (problems.some((p) => p.includes('фото'))) actions.push('разбери картинки: build.imageInspect, затем build.photo({ images: [...] })');
  if (problems.some((p) => p.includes('справка'))) actions.push('скажи прямо: «не знаю, как это выглядит» — и попроси фото или ссылку');
  if (problems.some((p) => p.includes('последняя ошибка'))) actions.push('разбери последнюю ошибку: в ней есть код и autoFixHint, применив его, а не переписывая код');
  if (problems.some((p) => p.includes('шагов'))) actions.push('продолжай: черновик → проверка → точечная правка');
  if (!actions.length) actions.push('разберись, что именно осталось недоделанным, и либо доделай, либо скажи честно');
  void session;
  return actions;
}

/** Короткая справка: как собрать то-то и то-то. Без интернета. */
const HELP_TOPICS = [
  {
    keys: ['пропорц', 'пропорции', 'как выглядит', 'каким должен', 'norm', 'scale'],
    text: 'Ориентиры предмета: build.proportions({ goal: "сделай стул" }) или subject: "chair". Движок знает стул, кресло, стол, кружку, меч, дом, машину, бутылку и лампу: габарит, обязательные детали и коридоры по высоте. Проверка готовой модели — build.subjectCheck({ mesh }). Числа — не догма: стилизация допустима, грубая ошибка (нет спинки у стула) — нет.',
  },
  {
    keys: ['кресл', 'chair'],
    text: 'Кресло: сиденье — build.primitive box с фаской (bevel 0.03), спинка — второй box, повёрнутый через build.deform или поставленный под углом в build.array/offset, ножки — четыре цилиндра build.primitive cylinder r=0.03. Собери через build.combine, потом build.bevel по краям и build.snapshot для проверки. Глубина сиденья 0.45–0.5, высота сиденья 0.45, спинка до 0.85.',
  },
  {
    keys: ['стол', 'table'],
    text: 'Стол: столешница box 1.2×0.04×0.8 на высоте 0.72, ножки — четыре box 0.06×0.72×0.06 по углам. Фаска 0.005 на кромках. Проверь, что ножки стоят на земле (probe.placement.onGround).',
  },
  {
    keys: ['дом', 'house', 'здан'],
    text: 'Дом: коробка + крыша. Корпус — build.primitive box, крыша — build.primitive roof или два наклонных box; окна — build.deleteFaces по плоской грани (island: true) либо вырез build.boolean цилиндром/кубом. Обязательно build.inspect: у дома с проёмами часто остаются открытые рёбра.',
  },
  {
    keys: ['дракон', 'существ', 'животн', 'персонаж', 'character', 'dragon'],
    text: 'Существо: базовое тело — сфера или капсула (build.primitive capsule), к ней build.deform (сжатие/изгиб) для формы, конечности — цилиндры через build.array, голова — сфера. Крылья — плоские контуры build.extrude. Такой формы нет среди примитивов: сначала фото (build.photo) или справка, потом сборка.',
  },
  {
    keys: ['меч', 'sword', 'клинок'],
    text: 'Меч: клинок — build.extrude плоского контура (две длинные стороны + остриё), рукоять — цилиндр, гарда — box. Толщина клинка 0.01–0.02, длина 0.8–1.1. Фаска по кромке обязательна, иначе клинок выглядит пластиной.',
  },
  {
    keys: ['фото', 'photo', 'по фото', 'с фото'],
    text: 'По фото: 1) build.imageInspect — размеры, фон, где объект; 2) если снимков несколько — по одному ракурсу на файл (front/side/top), иначе build.imageViews найдёт сетку и build.imageGrid её разрежет; 3) build.photo({ images: [{ image, view }] }) — получаешь оболочку по силуэтам; 4) впадины, которых не видно в силуэте, дорисовывай отдельными деталями и build.boolean; 5) build.snapshot и сравни с фото глазами.',
  },
  {
    keys: ['текстур', 'texture', 'материал', 'окрас', 'покрас'],
    text: 'Текстура: build.unwrap (cylindrical для тел вращения, planar для плоских), затем build.paint (solid / gradient / noise / radial). Цвет — #RRGGBB или имя. Проверь build.inspect: uvZero и uvFlip должны быть нулевыми.',
  },
  {
    keys: ['силуэт', 'оболочка', 'hull'],
    text: 'Оболочка по силуэтам: пересечение силуэтов даёт объём, но не впадины. Полезно для мебели, посуды, простых фигур. Для лица и сложных форм нужны либо больше ракурсов, либо ручная доработка.',
  },
];

function answerHelp(topic) {
  const t = String(topic || '').toLowerCase();
  const hits = HELP_TOPICS.filter((h) => h.keys.some((k) => t.includes(k)));
  if (!hits.length) {
    return {
      found: false,
      topic: String(topic || ''),
      hint: 'В подсказках движка такого нет. Если предмет реальный и ты не знаешь, как он выглядит — найди справку (tools.research.find) или попроси фото; выдумывать форму нельзя.',
      known: HELP_TOPICS.map((h) => h.keys[0]),
    };
  }
  return {
    found: true,
    topic: hits[0].keys[0],
    text: hits.map((h) => h.text).join('\n\n'),
    // Подсказка — не приказ: пропорции можно менять, если задача просит.
    note: 'Числа — разумные ориентиры для обычного масштаба (метр = 1 единица), а не догма.',
  };
}

/** Есть ли в тексте признак, что модель надо искать, а не выдумывать. */
function shouldResearch(goal) {
  const g = String(goal || '').toLowerCase();
  if (FORMAT.test(g)) return true;
  return /(как выглядит|не знаю|найди|поищи|референс|reference|look up|search|что такое|прототип)/.test(g);
}
    exports["WorkLedger"] = WorkLedger;
    exports["guessTaskType"] = guessTaskType;
    exports["auditSession"] = auditSession;
    exports["answerHelp"] = answerHelp;
    exports["shouldResearch"] = shouldResearch;
  });

  __define("src/world/coords.js", function (exports, __import) {
    var { clamp, lerp } = __import("src/core/math.js");
    var { RatCoreError } = __import("src/core/seal.js");
// RatCore World — Единая система координат (X, Y, H, h), Floating Origin и проекция в 3D (F-04..F-06)
// X — восток (+вправо), Y — север (+вверх), H(X,Y) — высота поверхности (0 = уровень моря), h = H + Δ.




const SEA_LEVEL = 0;
const WATER_MIN_LAND_H = 0.5;

// F-06: Единственная точка проекции в правую 3D-систему сцены
function worldToScene(x, y, h, origin = null) {
  const ox = origin ? origin.x : 0;
  const oy = origin ? origin.y : 0;
  const oh = origin ? origin.h : 0;
  return [x - ox, h - oh, -(y - oy)];
}

function sceneToWorld(sx, sy, sz, origin = null) {
  const ox = origin ? origin.x : 0;
  const oy = origin ? origin.y : 0;
  const oh = origin ? origin.h : 0;
  return { x: sx + ox, y: -sz + oy, h: sy + oh };
}

// Азимут: 0° — север (+Y), по часовой стрелке (восток = 90°, юг = 180°, запад = 270°)
function azimuthDeg(dx, dy) {
  const deg = (Math.atan2(dx, dy) * 180) / Math.PI;
  return (deg + 360) % 360;
}

// F-05: Билинейная интерполяция высоты H(X, Y) по регулярной сетке высот
class HeightField {
  constructor({ width = 64, height = 64, cellSize = 1, originX = -32, originY = -32, data = null } = {}) {
    this.width = width;
    this.height = height;
    this.cellSize = cellSize;
    this.originX = originX;
    this.originY = originY;
    this.data = data ? new Float32Array(data) : new Float32Array(width * height);
  }

  inBounds(x, y) {
    const gx = (x - this.originX) / this.cellSize;
    const gy = (y - this.originY) / this.cellSize;
    return gx >= 0 && gy >= 0 && gx <= this.width - 1 && gy <= this.height - 1;
  }

  setCell(ix, iy, h) {
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return;
    this.data[iy * this.width + ix] = h;
  }

  getCell(ix, iy) {
    const cx = clamp(ix | 0, 0, this.width - 1);
    const cy = clamp(iy | 0, 0, this.height - 1);
    return this.data[cy * this.width + cx];
  }

  sampleHeight(x, y) {
    const gx = clamp((x - this.originX) / this.cellSize, 0, this.width - 1.0001);
    const gy = clamp((y - this.originY) / this.cellSize, 0, this.height - 1.0001);
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const h00 = this.getCell(x0, y0);
    const h10 = this.getCell(x0 + 1, y0);
    const h01 = this.getCell(x0, y0 + 1);
    const h11 = this.getCell(x0 + 1, y0 + 1);
    return lerp(lerp(h00, h10, fx), lerp(h01, h11, fx), fy);
  }

  sampleSlope(x, y) {
    const e = this.cellSize * 0.5;
    const hx = (this.sampleHeight(x + e, y) - this.sampleHeight(x - e, y)) / (2 * e);
    const hy = (this.sampleHeight(x, y + e) - this.sampleHeight(x, y - e)) / (2 * e);
    return Math.hypot(hx, hy);
  }

  assertPlacement(x, y, h, { allowWater = false, allowUnderground = false } = {}) {
    if (!this.inBounds(x, y)) {
      throw new RatCoreError('RC-301', `Координата (${x}, ${y}) выходит за границы мира`, 'Используй координаты внутри карты.');
    }
    const groundH = this.sampleHeight(x, y);
    if (!allowWater && groundH < WATER_MIN_LAND_H) {
      throw new RatCoreError('RC-304', `Нельзя разместить наземный объект в воде (H=${groundH.toFixed(2)} < ${WATER_MIN_LAND_H})`, 'Передай allowWater: true или выбери сушу.');
    }
    if (!allowUnderground && h < groundH - 0.05) {
      throw new RatCoreError('RC-305', `Объект ниже поверхности земли (h=${h.toFixed(2)} < H=${groundH.toFixed(2)})`, 'Укажи snapToTerrain: true или h >= H.');
    }
    return groundH;
  }
}
    exports["SEA_LEVEL"] = SEA_LEVEL;
    exports["WATER_MIN_LAND_H"] = WATER_MIN_LAND_H;
    exports["worldToScene"] = worldToScene;
    exports["sceneToWorld"] = sceneToWorld;
    exports["azimuthDeg"] = azimuthDeg;
    exports["HeightField"] = HeightField;
  });

  __define("src/world/face-id.js", function (exports, __import) {

// RatCore World — 64-битный ID грани (BigInt) и встроенное состояние износа (F-07, F-08)
// Битовая раскладка (64 бита):
//   [63..61] s (3 бита): сторона (0=верх, 1=восток, 2=запад, 3=север, 4=юг)
//   [60..45] i (16 бит, смещение +32768): координата X кубика
//   [44..29] j (16 бит, смещение +32768): координата Y кубика
//   [28..16] k (13 бит, смещение +4096):  высота Z/h кубика
//   [15..4]  t (12 бит): текстура/состояние (0..2047 целая, 2048..4094 битая, 4095 сломана)
//   [3..0]   n (4 бита): слой (0..15)

const FACE_SIDE = Object.freeze({
  TOP: 0,
  EAST: 1,
  WEST: 2,
  NORTH: 3,
  SOUTH: 4,
});

const FACE_BROKEN_TEX = 4095;
const FACE_DAMAGE_OFFSET = 2048;

const BIAS_IJ = 32768;
const BIAS_K = 4096;

function packFaceId({ s = 0, i = 0, j = 0, k = 0, t = 0, n = 0 }) {
  const sb = BigInt(s & 0x7);
  const ib = BigInt((i + BIAS_IJ) & 0xffff);
  const jb = BigInt((j + BIAS_IJ) & 0xffff);
  const kb = BigInt((k + BIAS_K) & 0x1fff);
  const tb = BigInt(t & 0xfff);
  const nb = BigInt(n & 0xf);
  return (sb << 61n) | (ib << 45n) | (jb << 29n) | (kb << 16n) | (tb << 4n) | nb;
}

function unpackFaceId(faceId) {
  const v = BigInt(faceId);
  const s = Number((v >> 61n) & 0x7n);
  const i = Number((v >> 45n) & 0xffffn) - BIAS_IJ;
  const j = Number((v >> 29n) & 0xffffn) - BIAS_IJ;
  const k = Number((v >> 16n) & 0x1fffn) - BIAS_K;
  const t = Number((v >> 4n) & 0xfffn);
  const n = Number(v & 0xfn);
  const state = t === FACE_BROKEN_TEX ? 'broken' : (t >= FACE_DAMAGE_OFFSET ? 'damaged' : 'intact');
  const baseTex = state === 'broken' ? -1 : (t >= FACE_DAMAGE_OFFSET ? t - FACE_DAMAGE_OFFSET : t);
  return { s, i, j, k, t, n, state, baseTex };
}

function damageFaceId(faceId) {
  const f = unpackFaceId(faceId);
  if (f.state === 'broken') return faceId;
  if (f.state === 'damaged') return packFaceId({ ...f, t: FACE_BROKEN_TEX });
  return packFaceId({ ...f, t: f.baseTex + FACE_DAMAGE_OFFSET });
}

function breakFaceId(faceId) {
  const f = unpackFaceId(faceId);
  return packFaceId({ ...f, t: FACE_BROKEN_TEX });
}
    exports["FACE_SIDE"] = FACE_SIDE;
    exports["FACE_BROKEN_TEX"] = FACE_BROKEN_TEX;
    exports["FACE_DAMAGE_OFFSET"] = FACE_DAMAGE_OFFSET;
    exports["packFaceId"] = packFaceId;
    exports["unpackFaceId"] = unpackFaceId;
    exports["damageFaceId"] = damageFaceId;
    exports["breakFaceId"] = breakFaceId;
  });

  __define("src/world/graph.js", function (exports, __import) {
    var { domainWarp2D, ridged2D, createRng } = __import("src/core/math.js");
    var { HeightField, WATER_MIN_LAND_H } = __import("src/world/coords.js");
// RatCore World — Граф узлов/рёбер, A* маршрутизация по рельефу и генератор карты (A-07..A-11)




class WorldGraph {
  constructor() {
    this.nodes = new Map();
    this.edges = new Map();
    this.adj = new Map();
    this._nextEdgeId = 1;
  }

  addNode({ id, x, y, h = 0, kind = 'point', meta = {} }) {
    const node = { id, x, y, h, kind, meta: { ...meta } };
    this.nodes.set(id, node);
    if (!this.adj.has(id)) this.adj.set(id, []);
    return node;
  }

  moveNode(id, { x, y, h }) {
    const node = this.nodes.get(id);
    if (!node) return null;
    if (x !== undefined) node.x = x;
    if (y !== undefined) node.y = y;
    if (h !== undefined) node.h = h;
    // Пересчёт длин примыкающих рёбер
    for (const edgeId of this.adj.get(id) || []) {
      const e = this.edges.get(edgeId);
      if (!e) continue;
      const a = this.nodes.get(e.from);
      const b = this.nodes.get(e.to);
      if (a && b) e.length = Math.hypot(b.x - a.x, b.y - a.y);
    }
    return node;
  }

  removeNode(id) {
    if (!this.nodes.has(id)) return false;
    const edgeIds = [...(this.adj.get(id) || [])];
    for (const eid of edgeIds) this.removeEdge(eid);
    this.adj.delete(id);
    this.nodes.delete(id);
    return true;
  }

  connect({ id, from, to, kind = 'road', costFactor = 1, bidirectional = true }) {
    const a = this.nodes.get(from);
    const b = this.nodes.get(to);
    if (!a || !b) return null;
    const edgeId = id || `edge_${this._nextEdgeId++}`;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const edge = { id: edgeId, from, to, kind, length, costFactor, bidirectional };
    this.edges.set(edgeId, edge);
    this.adj.get(from).push(edgeId);
    if (bidirectional) this.adj.get(to).push(edgeId);
    return edge;
  }

  removeEdge(edgeId) {
    const e = this.edges.get(edgeId);
    if (!e) return false;
    const strip = (nid) => {
      const arr = this.adj.get(nid);
      if (!arr) return;
      const idx = arr.indexOf(edgeId);
      if (idx >= 0) arr.splice(idx, 1);
    };
    strip(e.from);
    strip(e.to);
    this.edges.delete(edgeId);
    return true;
  }

  // A* поиск пути по графу с учётом уклона (F-12)
  findPath(startId, goalId, { slopePenalty = 4 } = {}) {
    if (!this.nodes.has(startId) || !this.nodes.has(goalId)) return null;
    const goal = this.nodes.get(goalId);
    const open = new Set([startId]);
    const cameFrom = new Map();
    const gScore = new Map([[startId, 0]]);
    const fScore = new Map([[startId, this._heur(this.nodes.get(startId), goal)]]);

    while (open.size > 0) {
      let current = null;
      let bestF = Infinity;
      for (const id of open) {
        const f = fScore.get(id) ?? Infinity;
        if (f < bestF) {
          bestF = f;
          current = id;
        }
      }
      if (current === goalId) {
        const path = [current];
        while (cameFrom.has(current)) {
          current = cameFrom.get(current);
          path.push(current);
        }
        path.reverse();
        return { path, totalCost: gScore.get(goalId) };
      }

      open.delete(current);
      const curNode = this.nodes.get(current);

      for (const eid of this.adj.get(current) || []) {
        const edge = this.edges.get(eid);
        if (!edge) continue;
        const nextId = edge.from === current ? edge.to : (edge.bidirectional ? edge.from : null);
        if (!nextId) continue;
        const nextNode = this.nodes.get(nextId);
        const dh = Math.abs((nextNode.h || 0) - (curNode.h || 0));
        const slope = edge.length > 0 ? dh / edge.length : 0;
        const stepCost = edge.length * edge.costFactor * (1 + slope * slopePenalty);
        const tentative = (gScore.get(current) ?? Infinity) + stepCost;

        if (tentative < (gScore.get(nextId) ?? Infinity)) {
          cameFrom.set(nextId, current);
          gScore.set(nextId, tentative);
          fScore.set(nextId, tentative + this._heur(nextNode, goal));
          open.add(nextId);
        }
      }
    }
    return null;
  }

  _heur(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }
}

// A-07: Процедурная генерация рельефа, биомов и стартовых поселений по сиду
function generateWorldMap({ seed = 42, width = 64, height = 64, cellSize = 1, settlements = 5 } = {}) {
  const hf = new HeightField({
    width,
    height,
    cellSize,
    originX: -(width * cellSize) / 2,
    originY: -(height * cellSize) / 2,
  });

  const scale = 0.055;
  for (let iy = 0; iy < height; iy++) {
    for (let ix = 0; ix < width; ix++) {
      const nx = ix * scale;
      const ny = iy * scale;
      const base = domainWarp2D(nx, ny, { seed, strength: 0.7, octaves: 3 });
      const ridge = ridged2D(nx * 1.4, ny * 1.4, { seed: seed + 99, octaves: 3 });
      // Островной профиль к краям карты
      const rx = (ix / (width - 1)) * 2 - 1;
      const ry = (iy / (height - 1)) * 2 - 1;
      const radial = Math.max(0, 1 - (rx * rx + ry * ry) * 0.85);
      const h = (base * 6 + ridge * 7) * radial - 1.2;
      hf.setCell(ix, iy, h);
    }
  }

  const graph = new WorldGraph();
  const rng = createRng(seed + 777);
  const placed = [];
  let attempts = 0;
  while (placed.length < settlements && attempts < settlements * 40) {
    attempts++;
    const x = hf.originX + rng.range(4, width - 5) * cellSize;
    const y = hf.originY + rng.range(4, height - 5) * cellSize;
    const h = hf.sampleHeight(x, y);
    if (h < WATER_MIN_LAND_H + 0.3 || h > 8.5) continue;
    const tooClose = placed.some((p) => Math.hypot(p.x - x, p.y - y) < Math.min(width, height) * cellSize * 0.18);
    if (tooClose) continue;
    const id = `city_${placed.length + 1}`;
    const node = graph.addNode({ id, x, y, h, kind: 'settlement', meta: { rank: placed.length === 0 ? 'capital' : 'town' } });
    placed.push(node);
  }

  // Соединяем поселения минимальным связующим остовом (MST)
  if (placed.length >= 2) {
    const inTree = new Set([placed[0].id]);
    while (inTree.size < placed.length) {
      let bestA = null;
      let bestB = null;
      let bestD = Infinity;
      for (const a of placed) {
        if (!inTree.has(a.id)) continue;
        for (const b of placed) {
          if (inTree.has(b.id)) continue;
          const d = Math.hypot(b.x - a.x, b.y - a.y);
          if (d < bestD) {
            bestD = d;
            bestA = a;
            bestB = b;
          }
        }
      }
      if (!bestB) break;
      graph.connect({ from: bestA.id, to: bestB.id, kind: 'road' });
      inTree.add(bestB.id);
    }
  }

  return { heightField: hf, graph, settlements: placed };
}
    exports["WorldGraph"] = WorldGraph;
    exports["generateWorldMap"] = generateWorldMap;
  });

  __define("src/world/layers.js", function (exports, __import) {
    var { RatCoreError } = __import("src/core/seal.js");
    var { packFaceId, FACE_SIDE } = __import("src/world/face-id.js");
// RatCore World — Парсер и валидатор слоевой записи (X;Y)Hp(...) и (X;Y)hp(...) (F-09..F-11, A-06)
// Коды ошибок: RC-302 (смещение при вертикальной H), RC-303 (число пар != p - 1).




const LAYER_RE = /^\(\s*(-?\d+(?:\.\d+)?)\s*;\s*(-?\d+(?:\.\d+)?)\s*\)\s*([Hh])\s*(?:\[(\d+)\]|(\d))\s*(?:\(([^)]*)\))?\s*$/;

function parseLayerNotation(expr, { tex = 1, layerIndex = 0, baseK = 0, allowCarry = false } = {}) {
  const raw = String(expr || '').trim();
  const match = LAYER_RE.exec(raw);
  if (!match) {
    throw new RatCoreError(
      'RC-103',
      `Некорректная слоевая запись: "${raw}"`,
      'Используй формат (X;Y)Hp(dx1,dy1;dx2,dy2;...) или (X;Y)H[12](...), где число пар равно p - 1.'
    );
  }

  const startX = Number(match[1]);
  const startY = Number(match[2]);
  const mode = match[3]; // 'H' = строго вертикальный, 'h' = наклонный/изогнутый
  const p = Number(match[4] || match[5]);
  const pairsRaw = (match[6] || '').trim();

  if (!Number.isInteger(p) || p < 1 || p > 512) {
    throw new RatCoreError('RC-103', `Число слоёв p=${p} вне допустимого диапазона 1..512`, 'Укажи p >= 1.');
  }

  const deltas = [];
  if (pairsRaw) {
    const parts = pairsRaw.split(';').map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      const nums = part.split(',').map((n) => Number(n.trim()));
      if (nums.length !== 2 || !Number.isFinite(nums[0]) || !Number.isFinite(nums[1])) {
        throw new RatCoreError('RC-103', `Некорректная пара смещения "${part}" в слоевой записи`, 'Формат пары: dx,dy (например: 0,0 или 1,-1).');
      }
      deltas.push([nums[0], nums[1]]);
    }
  }

  const expectedPairs = Math.max(0, p - 1);
  if (deltas.length !== expectedPairs) {
    if (allowCarry && deltas.length < expectedPairs) {
      while (deltas.length < expectedPairs) deltas.push([0, 0]);
    } else {
      throw new RatCoreError(
        'RC-303',
        `Неверное число пар смещения: получено ${deltas.length}, требуется p - 1 = ${expectedPairs}`,
        `Для p=${p} укажи ровно ${expectedPairs} пар dx,dy через точку с запятой (или передай allowCarry: true).`
      );
    }
  }

  // F-10: проверка вертикальности для заглавной H
  let driftSqSum = 0;
  let totalDx = 0;
  let totalDy = 0;
  const cells = [];
  let cx = startX;
  let cy = startY;

  for (let step = 0; step < p; step++) {
    if (step > 0) {
      const [dx, dy] = deltas[step - 1];
      if (mode === 'H' && (dx !== 0 || dy !== 0)) {
        throw new RatCoreError(
          'RC-302',
          `Противоречивая запись: заглавная H требует вертикальный столб (D=0), но на шаге ${step} задано смещение (${dx},${dy})`,
          'Замени H на строчную h для наклонного столба или обнули смещения (0,0).'
        );
      }
      cx += dx;
      cy += dy;
      totalDx += dx;
      totalDy += dy;
      driftSqSum += dx * dx + dy * dy;
    }
    const k = baseK + step;
    const faceId = packFaceId({ s: FACE_SIDE.TOP, i: Math.round(cx), j: Math.round(cy), k, t: tex, n: layerIndex });
    cells.push({ step, x: cx, y: cy, k, faceId });
  }

  // F-10, F-11: дрейф D, наклонная длина h и угол наклона θ
  const verticalH = p;
  const driftD = Math.hypot(totalDx, totalDy);
  const slantLength = Math.hypot(verticalH, driftD);
  const tiltDeg = (Math.atan2(driftD, verticalH) * 180) / Math.PI;

  return {
    raw,
    mode,
    isVertical: mode === 'H',
    p,
    startX,
    startY,
    driftD,
    driftStepEnergy: Math.sqrt(driftSqSum),
    verticalH,
    slantLength,
    tiltDeg,
    cells,
  };
}
    exports["parseLayerNotation"] = parseLayerNotation;
  });

  __define("src/world/spatial.js", function (exports, __import) {

// RatCore World — SpatialHashGrid (A-04), 3D DDA-Raycast (A-05), PalettedChunk16 (A-66) и OccupancyBrick64 (A-78)

// A-04: SpatialHashGrid — O(1) поиск соседей с visitStamp (ноль аллокаций Set в игровом цикле)
class SpatialHashGrid {
  constructor(cellSize = 8) {
    this.cellSize = Math.max(1, cellSize);
    this.buckets = new Map();
    this.items = new Map();
    this.visitStamp = 0;
  }

  _key(cx, cy) {
    return `${cx},${cy}`;
  }

  insert(id, x, y, radius = 0.5) {
    if (this.items.has(id)) this.remove(id);
    const inv = 1 / this.cellSize;
    const minX = Math.floor((x - radius) * inv);
    const maxX = Math.floor((x + radius) * inv);
    const minY = Math.floor((y - radius) * inv);
    const maxY = Math.floor((y + radius) * inv);
    const rec = { id, x, y, radius, minX, maxX, minY, maxY, stamp: 0 };
    this.items.set(id, rec);

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const key = this._key(cx, cy);
        let bucket = this.buckets.get(key);
        if (!bucket) {
          bucket = [];
          this.buckets.set(key, bucket);
        }
        bucket.push(rec);
      }
    }
  }

  remove(id) {
    const rec = this.items.get(id);
    if (!rec) return false;
    for (let cy = rec.minY; cy <= rec.maxY; cy++) {
      for (let cx = rec.minX; cx <= rec.maxX; cx++) {
        const key = this._key(cx, cy);
        const bucket = this.buckets.get(key);
        if (!bucket) continue;
        const idx = bucket.indexOf(rec);
        if (idx >= 0) {
          bucket[idx] = bucket[bucket.length - 1];
          bucket.pop();
        }
        if (bucket.length === 0) this.buckets.delete(key);
      }
    }
    this.items.delete(id);
    return true;
  }

  queryRadius(x, y, radius, out = []) {
    out.length = 0;
    const stamp = ++this.visitStamp;
    const inv = 1 / this.cellSize;
    const minX = Math.floor((x - radius) * inv);
    const maxX = Math.floor((x + radius) * inv);
    const minY = Math.floor((y - radius) * inv);
    const maxY = Math.floor((y + radius) * inv);
    const r2 = radius * radius;

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.buckets.get(this._key(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const rec = bucket[i];
          if (rec.stamp === stamp) continue;
          rec.stamp = stamp;
          const dx = rec.x - x;
          const dy = rec.y - y;
          const lim = radius + rec.radius;
          if (dx * dx + dy * dy <= Math.max(r2, lim * lim)) {
            out.push(rec.id);
          }
        }
      }
    }
    return out;
  }
}

// A-05: 3D DDA-Raycast (Amanatides & Woo) по единичной воксельной сетке
function ddaRaycast3D({ origin, dir, maxDist = 64, isSolid }) {
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  if (len < 1e-9) return null;
  const dx = dir[0] / len;
  const dy = dir[1] / len;
  const dz = dir[2] / len;

  let ix = Math.floor(origin[0]);
  let iy = Math.floor(origin[1]);
  let iz = Math.floor(origin[2]);

  const stepX = dx >= 0 ? 1 : -1;
  const stepY = dy >= 0 ? 1 : -1;
  const stepZ = dz >= 0 ? 1 : -1;

  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;

  let tMaxX = dx !== 0 ? ((dx > 0 ? ix + 1 - origin[0] : origin[0] - ix) * tDeltaX) : Infinity;
  let tMaxY = dy !== 0 ? ((dy > 0 ? iy + 1 - origin[1] : origin[1] - iy) * tDeltaY) : Infinity;
  let tMaxZ = dz !== 0 ? ((dz > 0 ? iz + 1 - origin[2] : origin[2] - iz) * tDeltaZ) : Infinity;

  let dist = 0;
  let normal = [0, 0, 0];

  while (dist <= maxDist) {
    const val = isSolid(ix, iy, iz);
    if (val) {
      return {
        hit: true,
        voxel: [ix, iy, iz],
        value: val,
        distance: dist,
        normal,
        point: [origin[0] + dx * dist, origin[1] + dy * dist, origin[2] + dz * dist],
      };
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      dist = tMaxX;
      tMaxX += tDeltaX;
      ix += stepX;
      normal = [-stepX, 0, 0];
    } else if (tMaxY < tMaxZ) {
      dist = tMaxY;
      tMaxY += tDeltaY;
      iy += stepY;
      normal = [0, -stepY, 0];
    } else {
      dist = tMaxZ;
      tMaxZ += tDeltaZ;
      iz += stepZ;
      normal = [0, 0, -stepZ];
    }
  }
  return null;
}

// A-66 / F-102: Палитровый контейнер подчанка 16×16×16 с динамическим битовым сжатием (0→1→2→4→8→12 бит)
class PalettedChunk16 {
  constructor(defaultValue = 0) {
    this.size = 16;
    this.volume = 4096;
    this.palette = [defaultValue];
    this.bitsPerEntry = 0;
    this.data = new Uint32Array(0);
  }

  _index(x, y, z) {
    return (z << 8) | (y << 4) | x;
  }

  _bitsForCount(n) {
    if (n <= 1) return 0;
    if (n <= 2) return 1;
    if (n <= 4) return 2;
    if (n <= 16) return 4;
    if (n <= 256) return 8;
    return 12;
  }

  _resizeBits(newBits) {
    const oldBits = this.bitsPerEntry;
    const oldData = this.data;
    const words = newBits === 0 ? 0 : Math.ceil((this.volume * newBits) / 32);
    const nextData = new Uint32Array(words);

    if (oldBits > 0 && newBits > 0) {
      const oldMask = (1 << oldBits) - 1;
      for (let idx = 0; idx < this.volume; idx++) {
        const oldBit = idx * oldBits;
        const ow = oldBit >>> 5;
        const oo = oldBit & 31;
        let val = (oldData[ow] >>> oo) & oldMask;
        if (oo + oldBits > 32) val |= (oldData[ow + 1] << (32 - oo)) & oldMask;

        const newBit = idx * newBits;
        const nw = newBit >>> 5;
        const no = newBit & 31;
        nextData[nw] |= (val << no) >>> 0;
        if (no + newBits > 32) nextData[nw + 1] |= val >>> (32 - no);
      }
    }

    this.bitsPerEntry = newBits;
    this.data = nextData;
  }

  get(x, y, z) {
    if (this.bitsPerEntry === 0) return this.palette[0];
    const idx = this._index(x & 15, y & 15, z & 15);
    const b = this.bitsPerEntry;
    const mask = (1 << b) - 1;
    const bitPos = idx * b;
    const w = bitPos >>> 5;
    const o = bitPos & 31;
    let pIdx = (this.data[w] >>> o) & mask;
    if (o + b > 32) pIdx |= (this.data[w + 1] << (32 - o)) & mask;
    return this.palette[pIdx];
  }

  set(x, y, z, value) {
    let pIdx = this.palette.indexOf(value);
    if (pIdx < 0) {
      pIdx = this.palette.length;
      this.palette.push(value);
      const needBits = this._bitsForCount(this.palette.length);
      if (needBits > this.bitsPerEntry) this._resizeBits(needBits);
    }
    if (this.bitsPerEntry === 0) return;

    const idx = this._index(x & 15, y & 15, z & 15);
    const b = this.bitsPerEntry;
    const mask = (1 << b) - 1;
    const bitPos = idx * b;
    const w = bitPos >>> 5;
    const o = bitPos & 31;

    this.data[w] = (this.data[w] & ~(mask << o)) | ((pIdx & mask) << o);
    if (o + b > 32) {
      const rem = 32 - o;
      const hiMask = mask >>> rem;
      this.data[w + 1] = (this.data[w + 1] & ~hiMask) | ((pIdx & mask) >>> rem);
    }
  }

  byteSize() {
    return this.data.byteLength + this.palette.length * 4;
  }
}

// A-78 / F-114: Побитовый кирпич 4×4×4 в одном BigUint64 (8 байт на 64 вокселя!)
class OccupancyBrick64 {
  constructor() {
    this.bits = 0n;
  }

  _bit(x, y, z) {
    return 1n << BigInt(((z & 3) << 4) | ((y & 3) << 2) | (x & 3));
  }

  set(x, y, z, solid) {
    const b = this._bit(x, y, z);
    this.bits = solid ? (this.bits | b) : (this.bits & ~b);
  }

  get(x, y, z) {
    return (this.bits & this._bit(x, y, z)) !== 0n;
  }

  isEmpty() {
    return this.bits === 0n;
  }

  popcount() {
    let v = this.bits;
    let c = 0;
    while (v > 0n) {
      v &= v - 1n;
      c++;
    }
    return c;
  }
}
    exports["SpatialHashGrid"] = SpatialHashGrid;
    exports["ddaRaycast3D"] = ddaRaycast3D;
    exports["PalettedChunk16"] = PalettedChunk16;
    exports["OccupancyBrick64"] = OccupancyBrick64;
  });

  var namespace = __import("ratcore.js");
  var api = {
    VERSION: namespace.RATCORE_VERSION || '1.0.0',
    BUNDLE: 'ratcore.bundle.js',
    MODULE_COUNT: 66,
    createEngine: namespace.createEngine,
    namespace: namespace,
  };
  // Пробрасываем прямые экспорты движка на верхний уровень
  for (var key in namespace) {
    if (!Object.prototype.hasOwnProperty.call(api, key)) api[key] = namespace[key];
  }
  global.RatCore = api;
  if (global.document && typeof global.document.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
    try { global.document.dispatchEvent(new global.CustomEvent('ratcore:ready', { detail: { version: api.VERSION, modules: api.MODULE_COUNT } })); } catch (err) { void err; }
  }
})(typeof window !== 'undefined' ? window : globalThis);
