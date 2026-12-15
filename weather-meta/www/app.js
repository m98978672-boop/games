"use strict";
/* ============================================================
   МЕТА·ПОГОДА — «прогноз прогнозов»
   Несколько метеомоделей (Open-Meteo) голосуют: по каждому часу
   и дню показываем медиану, диапазон мнений и голоса моделей.
   ============================================================ */

const MODELS = [
  { id: "ecmwf_ifs025",       name: "ECMWF IFS", short: "EC", color: "#7dd3fc", provider: "Европа · ECMWF",        res: "9–25 км" },
  { id: "icon_seamless",      name: "ICON",      short: "IC", color: "#ffd25e", provider: "Германия · DWD",        res: "2–13 км" },
  { id: "gfs_seamless",       name: "GFS",       short: "GF", color: "#a78bfa", provider: "США · NOAA",            res: "3–25 км" },
  { id: "gem_seamless",       name: "GEM",       short: "GE", color: "#34d399", provider: "Канада · ECCC",         res: "15 км" },
  { id: "meteofrance_seamless",name:"ARPEGE",    short: "MF", color: "#fb7185", provider: "Франция · Météo-France",res: "25 км" },
  { id: "ukmo_seamless",      name: "UKMO",      short: "UK", color: "#38bdf8", provider: "Великобритания · Met Office", res: "10 км" },
  { id: "knmi_seamless",      name: "HARMONIE",  short: "KN", color: "#fb923c", provider: "Нидерланды · KNMI",     res: "2 км" },
  { id: "jma_seamless",       name: "JMA GSM",   short: "JM", color: "#f472b6", provider: "Япония · JMA",          res: "55 км" },
  { id: "metno",              name: "MET Norway",short: "MN", color: "#2dd4bf", provider: "Норвегия · MET Norway", res: "1–9 км" , source: "metno" },
];
const OM_MODELS = MODELS.filter((m) => m.source !== "metno");
const MET_MODEL = MODELS.find((m) => m.id === "metno");
const BEST_MODEL = { id: "best_match", name: "Сводка", short: "СВ", color: "#ffffff", provider: "Open-Meteo · сводная модель", res: "микс моделей", source: "best" };
const WTTR_MODEL = { id: "wttr", name: "wttr.in", short: "WT", color: "#93c5fd", provider: "wttr.in · резервный агрегатор", res: "—", source: "wttr" };
const CUSTOM_MODELS = [BEST_MODEL, WTTR_MODEL];
const DEFAULT_LOC = { name: "Амстердам", country: "Нидерланды", admin: "", lat: 52.3676, lon: 4.9041 };
const POPULAR = [
  DEFAULT_LOC,
  { name: "Роттердам", country: "Нидерланды", admin: "", lat: 51.9225, lon: 4.4792 },
  { name: "Утрехт", country: "Нидерланды", admin: "", lat: 52.0907, lon: 5.1214 },
  { name: "Москва", country: "Россия", admin: "", lat: 55.7558, lon: 37.6173 },
  { name: "Санкт-Петербург", country: "Россия", admin: "", lat: 59.9343, lon: 30.3351 },
  { name: "Минск", country: "Беларусь", admin: "", lat: 53.9006, lon: 27.5590 },
  { name: "Берлин", country: "Германия", admin: "", lat: 52.5200, lon: 13.4050 },
  { name: "Париж", country: "Франция", admin: "", lat: 48.8566, lon: 2.3522 },
  { name: "Лондон", country: "Великобритания", admin: "", lat: 51.5074, lon: -0.1278 },
  { name: "Хельсинки", country: "Финляндия", admin: "", lat: 60.1699, lon: 24.9384 },
];
const HOURLY_VARS = "temperature_2m,apparent_temperature,precipitation,rain,snowfall,weather_code,cloud_cover,precipitation_probability,wind_speed_10m,wind_gusts_10m,relative_humidity_2m,uv_index,is_day";
const HOURLY_CORE = "temperature_2m,precipitation,rain,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,relative_humidity_2m";
const DAILY_VARS = "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,snowfall_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max";
const DAILY_CORE = "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,rain_sum,snowfall_sum";
const API = "https://api.open-meteo.com/v1/forecast";
const GEO_API = "https://geocoding-api.open-meteo.com/v1/search";
const ENSEMBLE_API = "https://ensemble-api.open-meteo.com/v1/ensemble";
const MET_API = "https://api.met.no/weatherapi/locationforecast/2.0/compact";
const HOURLY_LIST = HOURLY_VARS.split(",");
const DAILY_LIST = DAILY_VARS.split(",");

/* ---------------- utils ---------------- */
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const vals = (arr) => arr.filter((v) => typeof v === "number" && Number.isFinite(v));
function median(arr) {
  const a = vals(arr).slice().sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
const sum = (arr) => vals(arr).reduce((s, v) => s + v, 0);
const minOf = (arr) => { const a = vals(arr); return a.length ? Math.min.apply(null, a) : null; };
const maxOf = (arr) => { const a = vals(arr); return a.length ? Math.max.apply(null, a) : null; };
const mean = (arr) => { const a = vals(arr); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null; };
function fmt(v, digits) {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const d = digits === undefined ? 0 : digits;
  return v.toFixed(d).replace(".", ",");
}
function fmtAmt(v) { // снег/см и дождь/мм: 0, 0.4, 2.5, 12
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  if (Math.abs(v) < 0.05) return "0";
  if (Math.abs(v) >= 10) return String(Math.round(v));
  return v.toFixed(1).replace(/\.0$/, "").replace(".", ",");
}
function fmtTemp(v) {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const r = Math.round(v);
  return (r > 0 ? "+" : "") + r + "°";
}
function fmtTempPlain(v) {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return Math.round(v) + "°";
}
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function debounce(fn, ms) { let t; return function () { const a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); }; }
function storeGet(k, fb) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch (e) { return fb; } }
function storeSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

/* ---------------- dates (ru) ---------------- */
const WD_FULL = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
const WD_SHORT = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const MONTH_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
function dateObj(dateStr) { return new Date(dateStr + "T12:00:00Z"); }
function weekdayFull(dateStr) { return WD_FULL[dateObj(dateStr).getUTCDay()]; }
function weekdayShort(dateStr) { return WD_SHORT[dateObj(dateStr).getUTCDay()]; }
function dayMonth(dateStr) { const d = dateObj(dateStr); return d.getUTCDate() + " " + MONTH_GEN[d.getUTCMonth()]; }
function relDayLabel(dateStr) {
  const i = state.dates.indexOf(dateStr);
  const diff = i - state.dates.indexOf(state.todayDate);
  if (diff === 0) return "Сегодня";
  if (diff === 1) return "Завтра";
  if (diff === 2) return "Послезавтра";
  return weekdayFull(dateStr);
}

/* ---------------- WMO codes & icons ---------------- */
const SNOW_CODES = [71, 73, 75, 77, 85, 86];
const RAIN_CODES = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82];
function codeLabel(code, isDay) {
  if (code === 0) return isDay ? "Ясно" : "Ясная ночь";
  if (code === 1) return "Преимущественно ясно";
  if (code === 2) return "Переменная облачность";
  if (code === 3) return "Пасмурно";
  if (code === 45 || code === 48) return "Туман";
  if (code === 51 || code === 53 || code === 55) return "Морось";
  if (code === 56 || code === 57) return "Ледяная морось";
  if (code === 61) return "Небольшой дождь";
  if (code === 63) return "Дождь";
  if (code === 65) return "Сильный дождь";
  if (code === 66 || code === 67) return "Ледяной дождь";
  if (code === 71) return "Небольшой снег";
  if (code === 73) return "Снег";
  if (code === 75) return "Сильный снег";
  if (code === 77) return "Снежные зёрна";
  if (code === 80 || code === 81 || code === 82) return "Ливневые осадки";
  if (code === 85 || code === 86) return "Снежный ливень";
  if (code === 95) return "Гроза";
  if (code === 96 || code === 99) return "Гроза с градом";
  return "Облачно";
}
function cloudSVG(fill, dy) {
  const y = dy || 0;
  return '<path class="wi-cloud" d="M19 ' + (46 + y) + ' a10 10 0 0 1 .8-19.9 A13.5 13.5 0 0 1 45.6 ' + (25 + y) + ' a10.5 10.5 0 0 1 3.4 20.9 Z" fill="' + fill + '"/>';
}
function iconSVG(code, isDay, size) {
  const s = size || 48;
  let inner = "";
  const sunG = '<g class="wi-sun" stroke="#ffc94d" stroke-width="3.4" stroke-linecap="round"><line x1="24" y1="4" x2="24" y2="9"/><line x1="24" y1="39" x2="24" y2="44"/><line x1="4" y1="24" x2="9" y2="24"/><line x1="39" y1="24" x2="44" y2="24"/><line x1="10" y1="10" x2="13.5" y2="13.5"/><line x1="34.5" y1="34.5" x2="38" y2="38"/><line x1="10" y1="38" x2="13.5" y2="34.5"/><line x1="34.5" y1="13.5" x2="38" y2="10"/></g><circle cx="24" cy="24" r="9.5" fill="#ffc94d"/>';
  if (code === null || code === undefined) {
    return '<svg viewBox="0 0 64 64" width="' + s + '" height="' + s + '" aria-hidden="true">' + cloudSVG("#cbd9ea", 0) + "</svg>";
  }
  if (code === 0 && isDay) inner = sunG;
  else if (code === 0) inner = '<path d="M42 12a16 16 0 1 0 10 24A13 13 0 0 1 42 12Z" fill="#dbeafe"/><circle cx="47" cy="14" r="1.8" fill="#fff"><animate attributeName="opacity" values="1;.2;1" dur="2.4s" repeatCount="indefinite"/></circle><circle cx="54" cy="24" r="1.4" fill="#fff"><animate attributeName="opacity" values=".2;1;.2" dur="3s" repeatCount="indefinite"/></circle>';
  else if (code === 1 || code === 2) inner = '<g transform="translate(14,-6) scale(.72)">' + sunG + '</g>' + cloudSVG("#eaf3ff", 7);
  else if (code === 45 || code === 48) inner = cloudSVG("#d7e3f2", -4) + '<g stroke="#d7e3f2" stroke-width="3.4" stroke-linecap="round"><line x1="18" y1="50" x2="46" y2="50"/><line x1="23" y1="57" x2="41" y2="57"/></g>';
  else if (SNOW_CODES.includes(code)) {
    inner = cloudSVG("#eef5fd", -5);
    for (let i = 0; i < 5; i++) {
      const x = 22 + i * 6, d = (i * 0.35).toFixed(2);
      inner += '<circle class="wi-snowdot" style="animation-delay:' + d + 's" cx="' + x + '" cy="46" r="2.2" fill="#fff"/>';
    }
  } else if (code === 95 || code === 96 || code === 99) {
    inner = cloudSVG("#94a3c8", -5) + '<polygon class="wi-snowdot" style="animation-duration:1.6s" points="33,42 26,54 32,54 28,63 40,50 34,50 39,42" fill="#ffd25e"/>';
  } else if (RAIN_CODES.includes(code) || code === 3) {
    const heavy = code === 65 || code === 82;
    inner = cloudSVG(code === 3 ? "#dbe5f3" : "#e4eef9", -5);
    if (code !== 3) {
      const n = heavy ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const x = 23 + i * 7, d = (i * 0.28).toFixed(2);
        inner += '<line class="wi-raindrop" style="animation-delay:' + d + 's" x1="' + x + '" y1="45" x2="' + (x - 2.5) + '" y2="53" stroke="#7dd3fc" stroke-width="3" stroke-linecap="round"/>';
      }
    }
  } else inner = cloudSVG("#dbe5f3", 0);
  return '<svg viewBox="0 0 64 64" width="' + s + '" height="' + s + '" aria-hidden="true">' + inner + "</svg>";
}
function catOf(r) {
  if (!r) return "none";
  if (r.code === 95 || r.code === 96 || r.code === 99) return "storm";
  if ((typeof r.snowfall === "number" && r.snowfall >= 0.1) || SNOW_CODES.includes(r.code)) return "snow";
  if ((typeof r.rain === "number" && r.rain >= 0.1) || (typeof r.precipitation === "number" && r.precipitation >= 0.1 && r.snowfall < 0.1) || RAIN_CODES.includes(r.code)) return "rain";
  if (typeof r.cloud === "number" ? r.cloud < 28 : (r.code === 0 || r.code === 1)) return "sun";
  if (r.code !== null && r.code !== undefined) return "cloud";
  return "none";
}
function skyFrom(code, isDay, snowPct, rainPct) {
  if (code === 95 || code === 96 || code === 99) return "storm";
  if (SNOW_CODES.includes(code) || snowPct >= 30) return "snow";
  if (RAIN_CODES.includes(code) || rainPct >= 30) return "rain";
  if (!isDay && (code === 0 || code === 1 || code === 2)) return "night";
  if ((code === 0 || code === 1) && isDay) return "sun";
  if (code === 2 && isDay) return "sun";
  return "cloud";
}
function uvWord(v) {
  if (v === null || v === undefined) return "—";
  if (v < 3) return "низкий";
  if (v < 6) return "умеренный";
  if (v < 8) return "высокий";
  if (v < 11) return "очень высокий";
  return "экстремальный";
}
function compass(deg) {
  if (deg === null || deg === undefined || !Number.isFinite(deg)) return "";
  const names = ["северный", "северо-восточный", "восточный", "юго-восточный", "южный", "юго-западный", "западный", "северо-западный"];
  return names[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}
function snowWordHour(cm) {
  if (!(cm > 0)) return "Снега нет";
  if (cm < 0.5) return "Лёгкий снежок";
  if (cm < 2) return "Лёгкий снег";
  if (cm < 5) return "Умеренный снег";
  if (cm < 10) return "Сильный снегопад";
  return "Очень сильный снегопад";
}
function snowWordDay(cm) {
  if (!(cm > 0)) return "Без снега";
  if (cm < 1) return "Слабый снег";
  if (cm < 3) return "Лёгкий снег";
  if (cm < 10) return "Умеренный снег";
  if (cm < 20) return "Много снега";
  return "Сильный снегопад";
}
function rainWordDay(mm) {
  if (!(mm > 0)) return "Без дождя";
  if (mm < 2) return "Лёгкая морось";
  if (mm < 10) return "Умеренный дождь";
  if (mm < 25) return "Сильный дождь";
  return "Ливень";
}

/* ---------------- state ---------------- */
const state = {
  loc: null, tz: "", utcOffset: 0,
  times: [], dates: [], todayDate: null, nowIdx: 0,
  current: null, best: null, models: [], // {model, json, hourlyMap, dailyMap}
  sunByDate: {}, fetchedAt: null,
  focus: "now", selectedHourIdx: 0, selectedDate: null,
  hiddenChart: new Set(), highlightModel: null, demo: false,
  ensemble: null, _hourCache: null, _dayCache: null, dateIdxs: {},
  manualLoc: false, autoGeoTried: false, loadSeq: 0, loadingNow: false, diag: {},
};

/* ---------------- fetching ---------------- */
function forecastUrl(loc, modelId, days, core, noDaily) {
  const p = new URLSearchParams({
    latitude: loc.lat, longitude: loc.lon,
    hourly: core ? HOURLY_CORE : HOURLY_VARS,
    timezone: "auto", forecast_days: String(days),
  });
  if (!noDaily) p.set("daily", core ? DAILY_CORE : DAILY_VARS);
  if (modelId) p.set("models", modelId);
  return API + "?" + p.toString();
}
const nativeHttpPending = new Map();
let nativeHttpSeq = 0;
window.__nativeHttp = function (id, status, body) {
  const entry = nativeHttpPending.get(id);
  if (!entry) return;
  nativeHttpPending.delete(id);
  clearTimeout(entry.timer);
  if (status >= 200 && status < 300) {
    try { entry.resolve(JSON.parse(body)); } catch (e) { entry.reject(e); }
  } else if (status === -1) {
    entry.reject(new Error("native HTTP: " + body));
  } else {
    entry.reject(new Error("HTTP " + status));
  }
};
function fetchViaBridge(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const bridge = window.PogodkaBridge;
    if (!bridge || typeof bridge.httpGet !== "function") { reject(new Error("no bridge")); return; }
    const id = "n" + (++nativeHttpSeq) + "_" + Date.now().toString(36);
    const timer = setTimeout(() => { nativeHttpPending.delete(id); reject(new Error("native HTTP: таймаут")); }, (timeoutMs || 15000) + 5000);
    nativeHttpPending.set(id, { resolve, reject, timer });
    try { bridge.httpGet(url, id); }
    catch (e) { clearTimeout(timer); nativeHttpPending.delete(id); reject(e); }
  });
}
async function fetchJson(url, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs || 15000);
  let host = "";
  try { host = new URL(url).host; } catch (e) {}
  try {
    let res;
    try { res = await fetch(url, { signal: ctrl.signal }); }
    catch (e) { throw new Error(host + ": " + (e && e.name === "AbortError" ? "таймаут запроса" : "сеть/CORS не прошла")); }
    if (!res.ok) throw new Error("HTTP " + res.status + " · " + host);
    const j = await res.json();
    if (j && j.error) throw new Error((j.reason || "API error") + " · " + host);
    return j;
  } catch (err) {
    clearTimeout(t);
    if (window.PogodkaBridge && typeof window.PogodkaBridge.httpGet === "function") {
      try { return await fetchViaBridge(url, timeoutMs); }
      catch (be) { throw new Error(host + ": " + (be && be.message ? be.message : "native HTTP не прошёл")); }
    }
    throw err;
  } finally { clearTimeout(t); }
}
async function fetchBest(loc, minimal) {
  const p = new URLSearchParams({
    latitude: loc.lat, longitude: loc.lon,
    current: minimal
      ? "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m"
      : "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,snowfall,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
    hourly: minimal ? HOURLY_CORE : HOURLY_VARS + ",sunshine_duration",
    daily: (minimal ? DAILY_CORE : DAILY_VARS) + ",sunrise,sunset",
    timezone: "auto", forecast_days: minimal ? "7" : "10",
  });
  return fetchJson(API + "?" + p.toString(), minimal ? 12000 : 15000);
}
function markLoadDot(modelId, ok) {
  const el = document.querySelector('.load-dot[data-model="' + modelId + '"]');
  if (el) { el.classList.remove("done", "fail"); el.classList.add(ok ? "done" : "fail"); el.textContent = MODELS.find((m) => m.id === modelId).name + (ok ? " ✓" : " · нет данных"); }
}
async function fetchModel(model, loc) {
  const attempts = [
    { days: 10, core: false },
    { days: 10, core: true },
    { days: 7, core: true, noDaily: true },
  ];
  let lastErr = null;
  for (const a of attempts) {
    try {
      const j = await fetchJson(forecastUrl(loc, model.id, a.days, a.core, a.noDaily), 10000);
      if (!j.hourly || !Array.isArray(j.hourly.time) || !j.hourly.time.length) throw new Error("empty hourly");
      if (!vals(j.hourly.temperature_2m || []).length) throw new Error("no temp data");
      return { model, json: j, ok: true };
    } catch (e) { lastErr = e; }
  }
  return { model, json: null, ok: false, error: lastErr };
}


/* ---------------- multi-model fetch (1 запрос вместо 7) ---------------- */
function hasTempData(json) {
  return !!json && !!json.hourly && vals(json.hourly.temperature_2m || []).length > 0;
}
function extractMultiModel(j, modelId, claimed) {
  if (!j.hourly || !j.hourly.time) return null;
  const suffix = "_" + modelId;
  const hasSuf = Array.isArray(j.hourly["temperature_2m" + suffix]);
  const useUnsuffixed = !hasSuf && Array.isArray(j.hourly.temperature_2m) && !claimed.hourly;
  if (!hasSuf && !useUnsuffixed) return null;
  if (useUnsuffixed) claimed.hourly = true;
  const hourly = { time: j.hourly.time };
  HOURLY_LIST.forEach((v) => {
    const key = v + suffix;
    hourly[v] = Array.isArray(j.hourly[key]) ? j.hourly[key] : (useUnsuffixed ? (j.hourly[v] || null) : null);
  });
  const daily = { time: [] };
  if (j.daily && j.daily.time) {
    daily.time = j.daily.time;
    const hasDSuf = Array.isArray(j.daily["temperature_2m_max" + suffix]);
    const useDU = !hasDSuf && Array.isArray(j.daily.temperature_2m_max) && !claimed.daily;
    if (useDU) claimed.daily = true;
    DAILY_LIST.forEach((v) => {
      const key = v + suffix;
      daily[v] = Array.isArray(j.daily[key]) ? j.daily[key] : (useDU ? (j.daily[v] || null) : null);
    });
  }
  return { hourly, daily, timezone: j.timezone, utc_offset_seconds: j.utc_offset_seconds };
}
async function tryMulti(loc, core, days, onOne) {
  const ids = OM_MODELS.map((m) => m.id).join(",");
  const p = new URLSearchParams({
    latitude: loc.lat, longitude: loc.lon,
    hourly: core ? HOURLY_CORE : HOURLY_VARS,
    daily: core ? DAILY_CORE : DAILY_VARS,
    timezone: "auto", forecast_days: String(days), models: ids,
  });
  const j = await fetchJson(API + "?" + p.toString(), 15000);
  if (!j.hourly || !j.hourly.time) throw new Error("empty multi");
  const claimed = {};
  const results = [];
  const missing = [];
  OM_MODELS.forEach((m) => {
    const pseudo = extractMultiModel(j, m.id, claimed);
    if (pseudo && hasTempData(pseudo)) { results.push({ model: m, json: pseudo, ok: true }); if (onOne) onOne(m, true); }
    else missing.push(m);
  });
  if (missing.length) {
    const indiv = await Promise.all(missing.map((m) => fetchModel(m, loc).then((r) => { if (onOne) onOne(m, r.ok); return r; })));
    indiv.forEach((r) => results.push(r));
  }
  return results;
}
async function fetchModelsOm(loc, onOne) {
  try { return await tryMulti(loc, false, 10, onOne); }
  catch (e) {
    try { return await tryMulti(loc, true, 7, onOne); }
    catch (e2) {
      return Promise.all(OM_MODELS.map((m) => fetchModel(m, loc).then((r) => { if (onOne) onOne(m, r.ok); return r; })));
    }
  }
}

/* ---------------- ECMWF ensemble: честная вероятность в % ---------------- */
async function fetchEnsemble(loc) {
  const p = new URLSearchParams({ latitude: loc.lat, longitude: loc.lon, hourly: "snowfall,rain", models: "ecmwf_ifs025_ensemble", timezone: "auto", forecast_days: "3" });
  const j = await fetchJson(ENSEMBLE_API + "?" + p.toString(), 12000);
  const H = j && j.hourly;
  if (!H || !H.time) return null;
  const snowKeys = Object.keys(H).filter((k) => k === "snowfall" || /^snowfall_member\d+$/.test(k));
  const rainKeys = Object.keys(H).filter((k) => k === "rain" || /^rain_member\d+$/.test(k));
  if (!snowKeys.length) return null;
  const byTime = {};
  H.time.forEach((t, i) => {
    const sv = vals(snowKeys.map((k) => H[k][i]));
    const rv = vals(rainKeys.map((k) => H[k][i]));
    byTime[t] = {
      snowProb: sv.length ? Math.round(100 * sv.filter((v) => v >= 0.1).length / sv.length) : 0,
      rainProb: rv.length ? Math.round(100 * rv.filter((v) => v >= 0.1).length / rv.length) : 0,
      snowMed: median(sv), rainMed: median(rv),
    };
  });
  const byDate = {};
  const dateOrder = [];
  H.time.forEach((t) => { const d = t.slice(0, 10); if (!byDate[d]) { byDate[d] = { snow: [], rain: [] }; dateOrder.push(d); } });
  snowKeys.forEach((k) => {
    const sums = {};
    H.time.forEach((t, i) => { const v = H[k][i]; if (typeof v === "number") { const d = t.slice(0, 10); sums[d] = (sums[d] || 0) + v; } });
    dateOrder.forEach((d) => { if (sums[d] !== undefined) byDate[d].snow.push(sums[d]); });
  });
  rainKeys.forEach((k) => {
    const sums = {};
    H.time.forEach((t, i) => { const v = H[k][i]; if (typeof v === "number") { const d = t.slice(0, 10); sums[d] = (sums[d] || 0) + v; } });
    dateOrder.forEach((d) => { if (sums[d] !== undefined) byDate[d].rain.push(sums[d]); });
  });
  dateOrder.forEach((d) => {
    const sv = byDate[d].snow, rv = byDate[d].rain;
    byDate[d] = {
      snowProb: sv.length ? Math.round(100 * sv.filter((v) => v >= 0.1).length / sv.length) : null,
      rainProb: rv.length ? Math.round(100 * rv.filter((v) => v >= 0.5).length / rv.length) : null,
      snowMed: median(sv), rainMed: median(rv),
    };
  });
  return { byTime, byDate, members: snowKeys.length };
}

/* ---------------- MET Norway: независимый источник ---------------- */
function metSymbolInfo(sym) {
  let isDay = null;
  let base = sym || "";
  if (base.endsWith("_day")) { isDay = 1; base = base.slice(0, -4); }
  else if (base.endsWith("_night")) { isDay = 0; base = base.slice(0, -6); }
  const CODE = { clear: 0, fair: 1, partlycloudy: 2, cloudy: 3, fog: 45, lightsnowshowers: 85, snowshowers: 86, heavysnowshowers: 86, lightsnow: 71, snow: 73, heavysnow: 75, lightrainshowers: 80, rainshowers: 81, heavyrainshowers: 82, lightrain: 51, rain: 61, heavyrain: 65, lightsleetshowers: 85, sleetshowers: 85, heavysleetshowers: 86, lightsleet: 66, sleet: 66, heavysleet: 67 };
  let code = CODE[base];
  let kind = "none";
  if (base.includes("thunder")) { code = 95; kind = base.includes("snow") ? "snow" : (base.includes("rain") ? "rain" : "none"); }
  else {
    if (code === undefined) code = 3;
    if (base.includes("sleet")) kind = "mix";
    else if (base.includes("snow")) kind = "snow";
    else if (base.includes("rain")) kind = "rain";
  }
  return { code, kind, isDay };
}
function normalizeMetJson(raw, utcOffset) {
  const entries = raw.entries || [];
  const H = { time: [], temperature_2m: [], apparent_temperature: [], precipitation: [], rain: [], snowfall: [], weather_code: [], cloud_cover: [], precipitation_probability: [], wind_speed_10m: [], wind_gusts_10m: [], relative_humidity_2m: [], uv_index: [], is_day: [] };
  const pad = (n) => String(n).padStart(2, "0");
  entries.forEach((en) => {
    const ms = Date.parse(en.time);
    if (isNaN(ms)) return;
    const local = new Date(ms + (utcOffset || 0) * 1000);
    const t = local.getUTCFullYear() + "-" + pad(local.getUTCMonth() + 1) + "-" + pad(local.getUTCDate()) + "T" + pad(local.getUTCHours()) + ":00";
    const det = (en.data && en.data.instant && en.data.instant.details) || {};
    const block = (en.data && en.data.next_1_hours) || (en.data && en.data.next_6_hours) || {};
    const block12 = (en.data && en.data.next_12_hours) || {};
    const sym = (block.summary && block.summary.symbol_code) || (block12.summary && block12.summary.symbol_code) || "cloudy";
    const amt = block.details && typeof block.details.precipitation_amount === "number" ? block.details.precipitation_amount : null;
    const info = metSymbolInfo(sym);
    let snowfall = null, rain = null;
    if (amt !== null) {
      if (info.kind === "snow") { snowfall = amt; rain = 0; }
      else if (info.kind === "rain") { rain = amt; snowfall = 0; }
      else if (info.kind === "mix") { snowfall = amt / 2; rain = amt / 2; }
      else { rain = amt > 0 ? amt : 0; snowfall = 0; }
    }
    H.time.push(t);
    H.temperature_2m.push(typeof det.air_temperature === "number" ? det.air_temperature : null);
    H.apparent_temperature.push(null);
    H.precipitation.push(amt);
    H.rain.push(rain);
    H.snowfall.push(snowfall);
    H.weather_code.push(info.code);
    H.cloud_cover.push(typeof det.cloud_area_fraction === "number" ? Math.round(det.cloud_area_fraction) : null);
    H.precipitation_probability.push(null);
    H.wind_speed_10m.push(typeof det.wind_speed === "number" ? Math.round(det.wind_speed * 3.6) : null);
    H.wind_gusts_10m.push(null);
    H.relative_humidity_2m.push(typeof det.relative_humidity === "number" ? Math.round(det.relative_humidity) : null);
    H.uv_index.push(null);
    H.is_day.push(info.isDay !== null ? info.isDay : (local.getUTCHours() >= 8 && local.getUTCHours() <= 17 ? 1 : 0));
  });
  return { hourly: H, daily: { time: [] } };
}
async function fetchMetNo(loc) {
  const j = await fetchJson(MET_API + "?lat=" + loc.lat + "&lon=" + loc.lon, 12000);
  const series = j && j.properties && j.properties.timeseries;
  if (!series || !series.length) throw new Error("metno empty");
  return { model: MET_MODEL, json: { _met: true, entries: series }, ok: true };
}


/* ---------------- wttr.in: резервный источник, если все API недоступны ---------------- */
async function fetchWttr(loc) {
  const j = await fetchJson("https://wttr.in/" + loc.lat + "," + loc.lon + "?format=j1", 10000);
  const H = { time: [], temperature_2m: [], apparent_temperature: [], precipitation: [], rain: [], snowfall: [], weather_code: [], cloud_cover: [], precipitation_probability: [], wind_speed_10m: [], wind_gusts_10m: [], relative_humidity_2m: [], uv_index: [], is_day: [] };
  const pad = (n) => String(n).padStart(2, "0");
  (j.weather || []).forEach((day) => {
    (day.hourly || []).forEach((h) => {
      const hourNum = Math.floor(parseInt(h.time || "0", 10) / 100);
      const temp = parseFloat(h.tempC);
      const precip = parseFloat(h.PrecipMM || "0") || 0;
      const isSnow = precip > 0 && Number.isFinite(temp) && temp <= 1;
      const cloud = parseInt(h.cloudcover || "0", 10);
      H.time.push(day.date + "T" + pad(hourNum) + ":00");
      H.temperature_2m.push(Number.isFinite(temp) ? temp : null);
      const feels = parseFloat(h.FeelsLikeC); H.apparent_temperature.push(Number.isFinite(feels) ? feels : null);
      H.precipitation.push(precip);
      H.rain.push(isSnow ? 0 : precip);
      H.snowfall.push(isSnow ? precip : 0);
      H.weather_code.push(precip > 0 ? (isSnow ? 73 : (precip >= 2 ? 63 : 61)) : (cloud > 80 ? 3 : cloud > 40 ? 2 : 0));
      H.cloud_cover.push(Number.isFinite(cloud) ? cloud : null);
      H.precipitation_probability.push(null);
      const ws = parseFloat(h.windspeedKmph); H.wind_speed_10m.push(Number.isFinite(ws) ? ws : null);
      const wg = parseFloat(h.WindGustKmph); H.wind_gusts_10m.push(Number.isFinite(wg) ? wg : null);
      const hum = parseInt(h.humidity || "", 10); H.relative_humidity_2m.push(Number.isFinite(hum) ? hum : null);
      const uv = parseFloat(h.uvIndex); H.uv_index.push(Number.isFinite(uv) ? uv : null);
      H.is_day.push(hourNum >= 8 && hourNum <= 17 ? 1 : 0);
    });
  });
  if (!H.time.length || !vals(H.temperature_2m).length) throw new Error("wttr.in: пустой ответ");
  return { model: WTTR_MODEL, json: { hourly: H, daily: { time: [] } }, ok: true };
}
function diagText() {
  const d = state.diag || {};
  const parts = [];
  parts.push("моделей: " + (d.modelsOk || 0) + "/" + MODELS.length);
  parts.push("сводка Open-Meteo: " + (d.bestOk ? "есть" : "нет"));
  parts.push("MET Norway: " + (d.metOk ? "есть" : "нет"));
  parts.push("ансамбль: " + (d.ensOk ? "есть" : "нет"));
  if (d.fallback) parts.push("резерв: " + d.fallback);
  if (d.wttrErr) parts.push(d.wttrErr);
  if (d.renderErr) parts.push("обработка данных: " + d.renderErr);
  if (d.error) parts.push(d.error);
  return parts.join(" · ");
}

/* ---------------- cache ---------------- */
const CACHE_KEY = "metapogoda-cache-v3";
function readCache(loc) {
  const c = storeGet(CACHE_KEY, null);
  if (!c || !c.best || !c.results || !c.loc) return null;
  if (Math.abs(c.loc.lat - loc.lat) > 0.01 || Math.abs(c.loc.lon - loc.lon) > 0.01) return null;
  return c;
}
function writeCache(loc, best, results, ensemble) {
  storeSet(CACHE_KEY, {
    loc, fetchedAt: Date.now(), best, ensemble: ensemble || null,
    results: results.filter((r) => r.ok).map((r) => ({ modelId: r.model.id, json: r.json })),
  });
}
function reviveResults(raw) {
  return raw.map((r) => {
    const model = MODELS.concat(CUSTOM_MODELS).find((m) => m.id === r.modelId);
    return model ? { model, json: r.json, ok: true } : null;
  }).filter(Boolean);
}

/* ---------------- demo data (fallback / ?demo=1) ---------------- */
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeDemo(loc) {
  const rnd = mulberry32(20261215);
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const times = [], dates = [];
  for (let d = 0; d < 10; d++) {
    const day = new Date(start.getTime() + d * 86400000);
    const ds = day.getFullYear() + "-" + String(day.getMonth() + 1).padStart(2, "0") + "-" + String(day.getDate()).padStart(2, "0");
    dates.push(ds);
    for (let h = 0; h < 24; h++) times.push(ds + "T" + String(h).padStart(2, "0") + ":00");
  }
  function modelJson(seedOff, tempBias, snowFactor, rainDay) {
    const r = mulberry32(1000 + seedOff);
    const H = { time: times, temperature_2m: [], apparent_temperature: [], precipitation: [], rain: [], snowfall: [], weather_code: [], cloud_cover: [], precipitation_probability: [], wind_speed_10m: [], wind_gusts_10m: [], relative_humidity_2m: [], uv_index: [], is_day: [] };
    const daySnow = [], dayRain = [], dayPrecip = [], dayCode = [], dayTmax = [], dayTmin = [], dayProb = [], dayWind = [], dayUv = [];
    dates.forEach((ds, di) => {
      let sSnow = 0, sRain = 0, tMax = -99, tMin = 99, probMax = 0, code = 3;
      for (let h = 0; h < 24; h++) {
        const diurnal = Math.sin((h - 6) / 24 * Math.PI * 2) * 3.2;
        const base = -1 - di * 0.4 + (di === 3 ? 3.5 : 0);
        const temp = base + diurnal + tempBias + r() * 1.4 - 0.7;
        let snow = 0, rain = 0, cloud = 55 + r() * 45, prob = 0, wc = 3;
        // снег: ночь и утро завтра (день 1), модели спорят
        if (di === 1 && h >= 1 && h <= 13 && snowFactor > 0) {
          snow = Math.max(0, (0.55 - Math.abs(h - 6) * 0.075)) * snowFactor * (0.6 + r() * 0.8);
          prob = 55 + snowFactor * 8; wc = snow > 0.5 ? 73 : 71; cloud = 92;
        }
        if (di === 1 && h >= 14 && h <= 18 && snowFactor > 0) { rain = 0.2 * snowFactor; prob = 40; wc = 61; }
        if (di === rainDay && h >= 8 && h <= 20) { rain = 0.35 + r() * 0.7; prob = 62; wc = 61; cloud = 84; }
        if (di === 0 && h >= 15) { cloud = 28; wc = 1; prob = 4; }
        if (di >= 4 && di <= 6) { cloud = 18 + r() * 20; wc = r() > 0.5 ? 0 : 2; prob = 3; }
        if (di === 7) { snow = h > 10 && h < 16 ? 0.25 * snowFactor : 0; prob = snow > 0 ? 48 : 10; wc = snow > 0 ? 71 : 3; cloud = 88; }
        const precip = snow > 0 || rain > 0 ? +((snow * 1.4) + rain).toFixed(2) : 0;
        H.temperature_2m.push(+temp.toFixed(1));
        H.apparent_temperature.push(+(temp - 2).toFixed(1));
        H.precipitation.push(precip); H.rain.push(+rain.toFixed(2)); H.snowfall.push(+snow.toFixed(2));
        H.weather_code.push(wc); H.cloud_cover.push(Math.round(cloud));
        H.precipitation_probability.push(Math.round(clamp(prob + r() * 10 - 5, 0, 98)));
        H.wind_speed_10m.push(Math.round(9 + r() * 12)); H.wind_gusts_10m.push(Math.round(18 + r() * 20));
        H.relative_humidity_2m.push(Math.round(clamp(88 - temp, 35, 97)));
        H.uv_index.push(h >= 9 && h <= 15 ? +(r() * 0.8).toFixed(1) : 0);
        H.is_day.push(h >= 8 && h <= 16 ? 1 : 0);
        sSnow += snow; sRain += rain; tMax = Math.max(tMax, temp); tMin = Math.min(tMin, temp);
        probMax = Math.max(probMax, H.precipitation_probability[H.precipitation_probability.length - 1]);
        if (snow >= 0.1) code = snow > 0.5 ? 73 : 71; else if (rain >= 0.1) code = 61;
        dayWind.push(H.wind_speed_10m[H.wind_speed_10m.length - 1]);
      }
      daySnow.push(+sSnow.toFixed(1)); dayRain.push(+sRain.toFixed(1)); dayPrecip.push(+(sSnow * 1.4 + sRain).toFixed(1));
      dayCode.push(code); dayTmax.push(+tMax.toFixed(1)); dayTmin.push(+tMin.toFixed(1)); dayProb.push(Math.round(probMax));
      dayUv.push(0.6);
    });
    return {
      timezone: "Europe/Amsterdam", utc_offset_seconds: 3600,
      hourly: H,
      daily: { time: dates, weather_code: dayCode, temperature_2m_max: dayTmax, temperature_2m_min: dayTmin, precipitation_sum: dayPrecip, rain_sum: dayRain, snowfall_sum: daySnow, precipitation_probability_max: dayProb, wind_speed_10m_max: dayWind, uv_index_max: dayUv },
    };
  }
  const specs = [
    ["ecmwf_ifs025", 0.4, 1.0, 3], ["icon_seamless", 0.9, 0.85, 3], ["gfs_seamless", -0.8, 1.15, 4],
    ["gem_seamless", 1.6, 0, 3], ["meteofrance_seamless", -1.4, 0.55, 4], ["ukmo_seamless", 0.1, 0.95, 3], ["knmi_seamless", 0.6, 1.05, 3],
    ["jma_seamless", -0.5, 0.7, 3], ["metno", 0.3, 0.9, 4],
  ];
  const results = specs.map((sp, i) => {
    const model = MODELS.find((m) => m.id === sp[0]);
    return { model, json: modelJson(i * 17 + 3, sp[1], sp[2], sp[3]), ok: true };
  });
  const first = results[0].json;
  const nowH = Math.min(23, new Date().getHours());
  const ni = nowH;
  const best = Object.assign({}, first, {
    current: {
      time: times[ni], temperature_2m: first.hourly.temperature_2m[ni], relative_humidity_2m: first.hourly.relative_humidity_2m[ni],
      apparent_temperature: first.hourly.apparent_temperature[ni], is_day: first.hourly.is_day[ni],
      precipitation: first.hourly.precipitation[ni], rain: first.hourly.rain[ni], snowfall: first.hourly.snowfall[ni],
      weather_code: first.hourly.weather_code[ni], cloud_cover: first.hourly.cloud_cover[ni], pressure_msl: 1009,
      wind_speed_10m: first.hourly.wind_speed_10m[ni], wind_direction_10m: 315, wind_gusts_10m: first.hourly.wind_gusts_10m[ni],
    },
    daily: Object.assign({}, first.daily, {
      sunrise: dates.map((d) => d + "T08:42"), sunset: dates.map((d) => d + "T16:28"),
    }),
  });
  const ensByTime = {};
  times.forEach((t, i) => {
    const dIdx = Math.floor(i / 24), h = i % 24;
    let sp = 0, rp = 0;
    if (dIdx === 1 && h >= 1 && h <= 13) sp = Math.round(clamp(80 - Math.abs(h - 6) * 6, 18, 88));
    if (dIdx === 1 && h >= 14 && h <= 18) rp = 42;
    if (dIdx === 3 && h >= 8 && h <= 20) rp = 68;
    if (dIdx === 7 && h > 10 && h < 16) sp = 48;
    ensByTime[t] = { snowProb: sp, rainProb: rp, snowMed: sp ? +(sp / 24).toFixed(1) : 0, rainMed: rp ? 0.4 : 0 };
  });
  const ensByDate = {};
  dates.forEach((ds, di) => {
    ensByDate[ds] = di === 1 ? { snowProb: 86, rainProb: 38, snowMed: 3.8, rainMed: 0.4 }
      : di === 3 ? { snowProb: 0, rainProb: 72, snowMed: 0, rainMed: 5.2 }
      : di === 7 ? { snowProb: 52, rainProb: 0, snowMed: 0.9, rainMed: 0 }
      : { snowProb: 0, rainProb: di === 4 ? 30 : 0, snowMed: 0, rainMed: di === 4 ? 1.2 : 0 };
  });
  const ensemble = { byTime: ensByTime, byDate: ensByDate, members: 51 };
  return { best, results, ensemble };
}

/* ---------------- data processing ---------------- */
function processData(loc, best, results, ensemble) {
  if (!best || !best.hourly || !best.hourly.time) {
    const alt = results.find((r) => r.ok && r.json && r.json.hourly && r.json.hourly.time);
    if (alt) best = alt.json;
    else {
      const metAlt = results.find((r) => r.ok && r.json && r.json._met);
      if (metAlt) { try { metAlt.json = normalizeMetJson(metAlt.json, 0); best = metAlt.json; } catch (e) {} }
    }
  }
  if (!best || !best.hourly || !best.hourly.time || !best.hourly.time.length) throw new Error("нет пригодных данных прогноза");
  state.loc = loc; state.best = best;
  state.tz = best.timezone || ""; state.utcOffset = best.utc_offset_seconds || 0;
  state.times = best.hourly.time.slice();
  state.dates = [];
  state.times.forEach((t) => { const d = t.slice(0, 10); if (!state.dates.includes(d)) state.dates.push(d); });
  state.models = results.filter((r) => r.ok && r.json).map((r) => ({
    model: r.model, json: r.json,
    hMap: new Map(((r.json.hourly && r.json.hourly.time) || []).map((t, i) => [t, i])),
    dMap: r.json.daily ? new Map((r.json.daily.time || []).map((t, i) => [t, i])) : new Map(),
  }));
  // --- предрасчёт для скорости: индексы по датам, кеши, выровненные массивы моделей ---
  state.dateIdxs = {};
  state.times.forEach((t, i) => { const d = t.slice(0, 10); (state.dateIdxs[d] = state.dateIdxs[d] || []).push(i); });
  state._hourCache = new Array(state.times.length);
  state._dayCache = new Map();
  state.ensemble = ensemble || null;
  const timeIdx = new Map(state.times.map((t, i) => [t, i]));
  const FIELD_MAP = { temp: "temperature_2m", feels: "apparent_temperature", snowfall: "snowfall", rain: "rain", precipitation: "precipitation", code: "weather_code", cloud: "cloud_cover", prob: "precipitation_probability", wind: "wind_speed_10m", gusts: "wind_gusts_10m", hum: "relative_humidity_2m", uv: "uv_index", isDay: "is_day" };
  state.models.forEach((md) => {
    md.dayCache = new Map();
    if (md.json && md.json._met) {
      try {
        md.json = normalizeMetJson(md.json, state.utcOffset || 0);
        md.hMap = new Map(((md.json.hourly && md.json.hourly.time) || []).map((t, i) => [t, i]));
        md.dMap = md.json.daily ? new Map((md.json.daily.time || []).map((t, i) => [t, i])) : new Map();
      } catch (e) { md.hMap = new Map(); md.dMap = new Map(); }
    }
    const A = {};
    Object.keys(FIELD_MAP).forEach((k) => { A[k] = new Array(state.times.length).fill(null); });
    const h = md.json.hourly || {};
    md.hMap.forEach((mi, t) => {
      const ci = timeIdx.get(t);
      if (ci === undefined) return;
      Object.keys(FIELD_MAP).forEach((k) => { const arr = h[FIELD_MAP[k]]; A[k][ci] = arr != null && arr[mi] !== undefined ? arr[mi] : null; });
    });
    md.aligned = A;
  });
  state.current = best.current || null;
  // now index
  let nowIdx = 0;
  const curTime = state.current && state.current.time;
  if (curTime) {
    nowIdx = state.times.findIndex((t) => t === curTime);
    if (nowIdx < 0) {
      let bestI = 0;
      state.times.forEach((t, i) => { if (t <= curTime) bestI = i; });
      nowIdx = bestI;
    }
  } else {
    const now = new Date();
    const target = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0") + "T" + String(now.getHours()).padStart(2, "0") + ":00";
    nowIdx = Math.max(0, state.times.findIndex((t) => t >= target) - 1);
    if (nowIdx < 0) nowIdx = 0;
  }
  state.nowIdx = nowIdx;
  state.selectedHourIdx = nowIdx;
  state.todayDate = state.times[nowIdx].slice(0, 10);
  state.selectedDate = state.todayDate;
  if (!state.current && best.hourly) {
    const H = best.hourly;
    const hv = (k) => (Array.isArray(H[k]) && typeof H[k][nowIdx] === "number" ? H[k][nowIdx] : null);
    state.current = {
      time: state.times[nowIdx],
      temperature_2m: hv("temperature_2m"), apparent_temperature: hv("apparent_temperature"),
      relative_humidity_2m: hv("relative_humidity_2m"), is_day: hv("is_day"),
      weather_code: hv("weather_code"), cloud_cover: hv("cloud_cover"),
      precipitation: hv("precipitation"), rain: hv("rain"), snowfall: hv("snowfall"),
      wind_speed_10m: hv("wind_speed_10m"), wind_gusts_10m: hv("wind_gusts_10m"),
      wind_direction_10m: hv("wind_direction_10m"), pressure_msl: hv("pressure_msl"),
    };
  }
  // sunrise/sunset from best daily
  state.sunByDate = {};
  if (best.daily && best.daily.time) {
    best.daily.time.forEach((d, i) => {
      state.sunByDate[d] = {
        sunrise: best.daily.sunrise ? best.daily.sunrise[i] : null,
        sunset: best.daily.sunset ? best.daily.sunset[i] : null,
      };
    });
  }
  state.fetchedAt = new Date();
}
function hourVal(md, idx) {
  if (md.aligned) {
    const A = md.aligned;
    return { temp: A.temp[idx], feels: A.feels[idx], snowfall: A.snowfall[idx], rain: A.rain[idx], precipitation: A.precipitation[idx], code: A.code[idx], cloud: A.cloud[idx], prob: A.prob[idx], wind: A.wind[idx], gusts: A.gusts[idx], hum: A.hum[idx], uv: A.uv[idx], isDay: A.isDay[idx] };
  }
  const t = state.times[idx];
  const mi = md.hMap.get(t);
  const empty = { temp: null, feels: null, snowfall: null, rain: null, precipitation: null, code: null, cloud: null, prob: null, wind: null, gusts: null, hum: null, uv: null, isDay: null };
  if (mi === undefined) return empty;
  const h = md.json.hourly;
  const g = (k) => (h[k] != null ? h[k][mi] : null);
  return {
    temp: g("temperature_2m"), feels: g("apparent_temperature"), snowfall: g("snowfall"), rain: g("rain"),
    precipitation: g("precipitation"), code: g("weather_code"), cloud: g("cloud_cover"),
    prob: g("precipitation_probability"), wind: g("wind_speed_10m"), gusts: g("wind_gusts_10m"),
    hum: g("relative_humidity_2m"), uv: g("uv_index"), isDay: g("is_day"),
  };
}
function computeHourConsensus(idx) {
  const rows = state.models.map((md) => Object.assign({ model: md.model }, hourVal(md, idx)));
  const valid = rows.filter((r) => r.temp !== null && r.temp !== undefined);
  const snowRows = rows.filter((r) => typeof r.snowfall === "number");
  const rainRows = rows.filter((r) => typeof r.rain === "number" || typeof r.precipitation === "number");
  const cloudRows = rows.filter((r) => typeof r.cloud === "number");
  const snowVotes = snowRows.filter((r) => r.snowfall >= 0.1).length;
  const rainVotes = rows.filter((r) => (typeof r.rain === "number" && r.rain >= 0.1 && !(r.snowfall >= 0.1)) || (typeof r.precipitation === "number" && r.precipitation >= 0.1 && !(r.snowfall >= 0.1) && !(typeof r.rain === "number" && r.rain >= 0.1) && catOf(r) === "rain")).length;
  const sunVotes = rows.filter((r) => catOf(r) === "sun").length;
  const cats = { snow: 0, rain: 0, sun: 0, cloud: 0, storm: 0 };
  rows.forEach((r) => { const c = catOf(r); if (cats[c] !== undefined) cats[c]++; });
  const classified = Object.values(cats).reduce((s, v) => s + v, 0);
  const majority = Object.keys(cats).sort((a, b) => cats[b] - cats[a])[0];
  // majority weather code (mode)
  const codeCounts = {};
  rows.forEach((r) => { if (r.code !== null && r.code !== undefined) codeCounts[r.code] = (codeCounts[r.code] || 0) + 1; });
  let majorityCode = null, mc = -1;
  Object.keys(codeCounts).forEach((c) => { if (codeCounts[c] > mc) { mc = codeCounts[c]; majorityCode = +c; } });
  const isDay = (() => {
    const cur = state.current;
    if (idx === state.nowIdx && cur && typeof cur.is_day === "number") return !!cur.is_day;
    const isD = median(rows.map((r) => r.isDay));
    if (isD !== null) return isD > 0.4;
    const h = +state.times[idx].slice(11, 13);
    return h >= 8 && h <= 17;
  })();
  return {
    idx, rows, validCount: valid.length, total: state.models.length,
    tempMedian: median(rows.map((r) => r.temp)), tempMin: minOf(rows.map((r) => r.temp)), tempMax: maxOf(rows.map((r) => r.temp)),
    feelsMedian: median(rows.map((r) => r.feels)),
    snowVotes, snowDenom: snowRows.length, snowPct: snowRows.length ? Math.round(100 * snowVotes / snowRows.length) : 0,
    snowMedian: median(snowRows.map((r) => r.snowfall)), snowMin: minOf(snowRows.map((r) => r.snowfall)), snowMax: maxOf(snowRows.map((r) => r.snowfall)),
    rainVotes, rainDenom: rainRows.length, rainPct: rainRows.length ? Math.round(100 * rainVotes / rainRows.length) : 0,
    rainMedian: median(rows.map((r) => (typeof r.rain === "number" ? r.rain : r.precipitation))), rainMin: minOf(rows.map((r) => r.rain)), rainMax: maxOf(rows.map((r) => r.rain)),
    sunVotes, sunPct: rows.length ? Math.round(100 * sunVotes / rows.length) : 0,
    cloudMedian: median(rows.map((r) => r.cloud)),
    probMedian: median(rows.map((r) => r.prob)), probMax: maxOf(rows.map((r) => r.prob)), probMin: minOf(rows.map((r) => r.prob)),
    windMedian: median(rows.map((r) => r.wind)), gustMax: maxOf(rows.map((r) => r.gusts)),
    humMedian: median(rows.map((r) => r.hum)), uvMedian: median(rows.map((r) => r.uv)),
    precipMedian: median(rows.map((r) => r.precipitation)),
    cats, majority, agreement: classified ? Math.round(100 * cats[majority] / classified) : 0,
    majorityCode, isDay,
  };
}
function hourConsensus(idx) {
  if (state._hourCache && state._hourCache[idx]) return state._hourCache[idx];
  const r = computeHourConsensus(idx);
  if (state._hourCache) state._hourCache[idx] = r;
  return r;
}
function computeDayModelValues(md, date) {
  const di = md.dMap.get(date);
  const d = md.json.daily || {};
  const dg = (k) => (di !== undefined && d[k] != null ? d[k][di] : null);
  // hourly aggregates as fallback / for cloud & sums check
  const idxs = (state.dateIdxs && state.dateIdxs[date]) || [];
  const hv = idxs.map((i) => hourVal(md, i));
  const snowH = sum(hv.map((r) => r.snowfall)), rainH = sum(hv.map((r) => r.rain));
  const hasH = hv.some((r) => typeof r.snowfall === "number");
  return {
    code: dg("weather_code"),
    tmax: dg("temperature_2m_max") !== null ? dg("temperature_2m_max") : maxOf(hv.map((r) => r.temp)),
    tmin: dg("temperature_2m_min") !== null ? dg("temperature_2m_min") : minOf(hv.map((r) => r.temp)),
    snow: dg("snowfall_sum") !== null ? dg("snowfall_sum") : (hasH ? snowH : null),
    rain: dg("rain_sum") !== null ? dg("rain_sum") : (hasH ? rainH : null),
    precip: dg("precipitation_sum") !== null ? dg("precipitation_sum") : (hasH ? sum(hv.map((r) => r.precipitation)) : null),
    prob: dg("precipitation_probability_max") !== null ? dg("precipitation_probability_max") : maxOf(hv.map((r) => r.prob)),
    windMax: dg("wind_speed_10m_max"),
    uvMax: dg("uv_index_max") !== null ? dg("uv_index_max") : maxOf(hv.map((r) => r.uv)),
    cloudAvg: mean(hv.map((r) => r.cloud)),
    hasData: di !== undefined || hasH,
  };
}
function dayModelValues(md, date) {
  if (!md.dayCache) md.dayCache = new Map();
  const hit = md.dayCache.get(date);
  if (hit) return hit;
  const r = computeDayModelValues(md, date);
  md.dayCache.set(date, r);
  return r;
}
function computeDayConsensus(date) {
  const rows = state.models.map((md) => Object.assign({ model: md.model }, dayModelValues(md, date)));
  const snowRows = rows.filter((r) => typeof r.snow === "number");
  const snowVotes = snowRows.filter((r) => r.snow >= 0.1).length;
  const rainVotes = rows.filter((r) => typeof r.rain === "number" && r.rain >= 0.5 && !(r.snow >= 0.1)).length;
  const sunVotes = rows.filter((r) => !(r.snow >= 0.1) && !(r.rain >= 0.5) && ((typeof r.cloudAvg === "number" && r.cloudAvg < 32) || r.code === 0 || r.code === 1)).length;
  const cats = { snow: 0, rain: 0, sun: 0, cloud: 0, storm: 0 };
  rows.forEach((r) => {
    if (!r.hasData) return;
    if (r.code === 95 || r.code === 96 || r.code === 99) cats.storm++;
    else if (r.snow >= 0.1 || SNOW_CODES.includes(r.code)) cats.snow++;
    else if (r.rain >= 0.5 || RAIN_CODES.includes(r.code)) cats.rain++;
    else if ((typeof r.cloudAvg === "number" && r.cloudAvg < 32) || r.code === 0 || r.code === 1) cats.sun++;
    else cats.cloud++;
  });
  const majority = Object.keys(cats).sort((a, b) => cats[b] - cats[a])[0];
  const classified = Object.values(cats).reduce((s, v) => s + v, 0);
  const codeCounts = {};
  rows.forEach((r) => { if (r.code !== null && r.code !== undefined) codeCounts[r.code] = (codeCounts[r.code] || 0) + 1; });
  let majorityCode = null, mc = -1;
  Object.keys(codeCounts).forEach((c) => { if (codeCounts[c] > mc) { mc = codeCounts[c]; majorityCode = +c; } });
  return {
    date, rows, total: state.models.length,
    snowVotes, snowDenom: snowRows.length, snowPct: snowRows.length ? Math.round(100 * snowVotes / snowRows.length) : 0,
    snowMedian: median(snowRows.map((r) => r.snow)), snowMin: minOf(snowRows.map((r) => r.snow)), snowMax: maxOf(snowRows.map((r) => r.snow)),
    rainMedian: median(rows.map((r) => r.rain)), rainMin: minOf(rows.map((r) => r.rain)), rainMax: maxOf(rows.map((r) => r.rain)),
    rainVotes, rainPct: snowRows.length ? Math.round(100 * rainVotes / Math.max(1, rows.filter((r) => typeof r.rain === "number").length)) : 0,
    sunVotes, sunPct: rows.length ? Math.round(100 * sunVotes / rows.length) : 0,
    tmaxMedian: median(rows.map((r) => r.tmax)), tminMedian: median(rows.map((r) => r.tmin)),
    probMedian: median(rows.map((r) => r.prob)), probMax: maxOf(rows.map((r) => r.prob)),
    windMedian: median(rows.map((r) => r.windMax)), uvMedian: median(rows.map((r) => r.uvMax)),
    cats, majority, agreement: classified ? Math.round(100 * cats[majority] / classified) : 0,
    majorityCode,
  };
}

function dayConsensus(date) {
  if (state._dayCache && state._dayCache.has(date)) return state._dayCache.get(date);
  const r = computeDayConsensus(date);
  if (state._dayCache) state._dayCache.set(date, r);
  return r;
}

/* ---------------- toast ---------------- */
let toastTimer = null;
function toast(msg) {
  const el = $("#toast"); el.textContent = msg; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

/* --------------show"), 2600);
}

/* ---------------- background particles ---------------- */
const bg = { mode: "", parts: [], flash: 0, cv: null, ctx: null, raf: 0 };
function bgResize() {
  const cv = bg.cv; if (!cv || !bg.ctx) return;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  bg.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function bgInit(mode) {
  bg.mode = mode; bg.parts = [];
  const W = innerWidth, H = innerHeight;
  const areaScale = clamp((innerWidth * innerHeight) / (420 * 900), 0.55, 1);
  const baseN = mode === "snow" ? 85 : mode === "rain" || mode === "storm" ? 95 : mode === "night" ? 95 : mode === "sun" ? 30 : 9;
  const n = Math.round(baseN * areaScale);
  for (let i = 0; i < n; i++) {
    bg.parts.push({
      x: Math.random() * W, y: Math.random() * H,
      r: mode === "night" ? 0.7 + Math.random() * 1.5 : mode === "cloud" ? 60 + Math.random() * 120 : 0.8 + Math.random() * 2.6,
      s: 0.4 + Math.random() * (mode === "rain" || mode === "storm" ? 9 : 1.6),
      ph: Math.random() * Math.PI * 2, sway: 0.4 + Math.random() * 1.4,
      len: 12 + Math.random() * 16,
    });
  }
}
function bgTick(ts) {
  const ctx = bg.ctx; if (!ctx) return;
  if (bg.paused) {
    if (!bg._pausedCleared) { bg._pausedCleared = true; try { ctx.clearRect(0, 0, innerWidth, innerHeight); } catch (e) {} }
    bg.raf = requestAnimationFrame(bgTick);
    return;
  }
  bg._pausedCleared = false;
  if (bg._lastTs && ts - bg._lastTs < 33) { bg.raf = requestAnimationFrame(bgTick); return; }
  bg._lastTs = ts;
  const W = innerWidth, H = innerHeight, mode = bg.mode;
  ctx.clearRect(0, 0, W, H);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sp = reduced ? 0 : 1;
  bg.parts.forEach((p) => {
    if (mode === "snow") {
      p.y += p.s * sp; p.x += Math.sin(ts / 1600 + p.ph) * 0.35 * sp;
      if (p.y > H + 6) { p.y = -6; p.x = Math.random() * W; }
      ctx.globalAlpha = 0.35 + (p.r / 3.4) * 0.55;
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
    } else if (mode === "rain" || mode === "storm") {
      p.y += p.s * 1.15 * sp; p.x -= p.s * 0.22 * sp;
      if (p.y > H + 20) { p.y = -20; p.x = Math.random() * (W + 100); }
      ctx.globalAlpha = 0.5; ctx.strokeStyle = "#bfe2ff"; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.len * 0.22, p.y + p.len); ctx.stroke();
    } else if (mode === "night") {
      const a = 0.35 + 0.6 * Math.abs(Math.sin(ts / 1400 + p.ph));
      ctx.globalAlpha = a; ctx.fillStyle = "#e6efff";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
    } else if (mode === "sun") {
      p.y -= p.s * 0.35 * sp; p.x += Math.sin(ts / 2200 + p.ph) * 0.25 * sp;
      if (p.y < -8) { p.y = H + 8; p.x = Math.random() * W; }
      ctx.globalAlpha = 0.16; ctx.fillStyle = "#ffe9a8";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3.2, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
    } else { // cloud
      p.x += p.s * 0.55 * sp;
      if (p.x - p.r > W) p.x = -p.r;
      ctx.globalAlpha = 0.1; ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.34, 0, 0, 6.29); ctx.fill();
    }
  });
  ctx.globalAlpha = 1;
  if (mode === "storm") {
    if (Math.random() < 0.0035) bg.flash = 1;
    if (bg.flash > 0.02) { ctx.fillStyle = "rgba(220,230,255," + (bg.flash * 0.16).toFixed(3) + ")"; ctx.fillRect(0, 0, W, H); bg.flash *= 0.88; }
  }
  bg.raf = requestAnimationFrame(bgTick);
}
function setSky(mode) {
  if (document.body.dataset.sky !== mode) document.body.dataset.sky = mode;
  if (bg.mode !== mode) bgInit(mode);
}
function initBg() {
  bg.cv = $("#bg");
  try { bg.ctx = bg.cv.getContext("2d"); } catch (e) { bg.ctx = null; }
  if (!bg.ctx) return;
  bgResize(); bgInit("cloud");
  addEventListener("resize", () => { bgResize(); bgInit(bg.mode || "cloud"); });
  requestAnimationFrame(bgTick);
}

/* ---------------- rendering ---------------- */
function renderHeader() {
  $("#locName").textContent = state.loc.name || "—";
  const parts = [];
  if (state.loc.country) parts.push(state.loc.country);
  if (state.loc.admin && state.loc.admin !== state.loc.name) parts.push(state.loc.admin);
  parts.push(fmt(state.loc.lat, 2) + "°, " + fmt(state.loc.lon, 2) + "°");
  if (state.tz) parts.push(state.tz.replace(/_/g, " "));
  $("#locMeta").textContent = parts.join(" · ");
  if (state.fetchedAt) $("#updatedAt").textContent = state.fetchedAt.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}
function renderHero() {
  const cons = hourConsensus(state.nowIdx);
  const cur = state.current || {};
  const temp = typeof cur.temperature_2m === "number" ? cur.temperature_2m : cons.tempMedian;
  const feels = typeof cur.apparent_temperature === "number" ? cur.apparent_temperature : cons.feelsMedian;
  const code = typeof cur.weather_code === "number" ? cur.weather_code : cons.majorityCode;
  const isDay = typeof cur.is_day === "number" ? !!cur.is_day : cons.isDay;
  const hum = typeof cur.relative_humidity_2m === "number" ? cur.relative_humidity_2m : cons.humMedian;
  const wind = typeof cur.wind_speed_10m === "number" ? cur.wind_speed_10m : cons.windMedian;
  const gusts = typeof cur.wind_gusts_10m === "number" ? cur.wind_gusts_10m : cons.gustMax;
  const cloud = typeof cur.cloud_cover === "number" ? cur.cloud_cover : cons.cloudMedian;
  const pressure = typeof cur.pressure_msl === "number" ? cur.pressure_msl : null;
  const windTxt = wind !== null && wind !== undefined ? Math.round(wind) + " км/ч" : "—";
  const windSub = compass(cur.wind_direction_10m) ? ", " + compass(cur.wind_direction_10m) : "";
  const gustTxt = gusts ? "порывы " + Math.round(gusts) : "";
  const svgIco = (p) => '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="vertical-align:-2px;margin-right:3px">' + p + "</svg>";
  const _dcToday = dayConsensus(state.todayDate);
  const _ensToday = state.ensemble && state.ensemble.byDate[state.todayDate];
  const _snowPctToday = _ensToday && typeof _ensToday.snowProb === "number" ? _ensToday.snowProb : _dcToday.snowPct;
  const _snowPill = (_dcToday.snowMedian >= 0.1 || _snowPctToday >= 15)
    ? '<div><span class="hero-snowpill">Снег сегодня: ' + _snowPctToday + "% · медиана " + fmtAmt(_dcToday.snowMedian) + " см · " + _dcToday.snowVotes + " из " + _dcToday.snowDenom + " моделей</span></div>" : "";
  $("#heroCard").innerHTML =
    '<div class="hero-main">' +
      '<div><div style="display:flex;align-items:flex-start"><span class="hero-temp">' + fmtTempPlain(temp) + '</span></div>' +
      '<div class="hero-desc">' + esc(codeLabel(code, isDay)) + "</div>" +
      '<div class="hero-feels">ощущается как ' + fmtTemp(feels) + (pressure ? " · " + Math.round(pressure) + " гПа" : "") + "</div>" + _snowPill + "</div>" +
      '<div class="hero-icon">' + iconSVG(code, isDay, 104) + "</div>" +
    "</div>" +
    '<div class="hero-stats">' +
      '<div class="hstat"><b>' + windTxt + '</b><span>' + svgIco('<path d="M3 8h9a3 3 0 1 0-3-3"/><path d="M2 12h13a3 3 0 1 1-3 3"/><path d="M3 16h6"/>') + "ветер" + windSub + (gustTxt ? "<br>" + gustTxt : "") + "</span></div>" +
      '<div class="hstat"><b>' + (hum !== null && hum !== undefined ? Math.round(hum) + "%" : "—") + '</b><span>' + svgIco('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z"/>') + "влажность</span></div>" +
      '<div class="hstat"><b>' + (cloud !== null && cloud !== undefined ? Math.round(cloud) + "%" : "—") + '</b><span>' + svgIco('<path d="M7 18a4.5 4.5 0 0 1 .4-8.97A5.5 5.5 0 0 1 18 11a3.8 3.8 0 0 1-1 7.45Z"/>') + "облачность</span></div>" +
      '<div class="hstat"><b>' + (cons.uvMedian !== null ? fmt(cons.uvMedian, 1) : "—") + '</b><span>' + svgIco('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.5 4.5l1.4 1.4M18 18l1.4 1.4M19.5 4.5 18 6M6 18l-1.4 1.4"/>') + "УФ · " + uvWord(cons.uvMedian) + "</span></div>" +
    "</div>";
  setSky(skyFrom(code, isDay, cons.snowPct, cons.rainPct));
}
function consSentence(c, label, isDayPeriod) {
  const parts = [];
  if (c.snowPct >= 50) {
    parts.push("<b>" + c.snowVotes + " из " + c.snowDenom + " моделей ждут снег</b>: " +
      (isDayPeriod ? "за сутки" : "в этот период") + " медиана " + fmtAmt(c.snowMedian) + " см" +
      (c.snowMax > 0 ? ", по моделям от " + fmtAmt(c.snowMin) + " до " + fmtAmt(c.snowMax) + " см" : "") + ".");
  } else if (c.snowPct >= 15) {
    parts.push("Снег не исключён: <b>" + c.snowVotes + " из " + c.snowDenom + " моделей за снег</b> (медиана " + fmtAmt(c.snowMedian) + " см, диапазон " + fmtAmt(c.snowMin) + "–" + fmtAmt(c.snowMax) + " см) — модели спорят.");
  } else {
    parts.push("Снега модели почти не ждут (медиана " + fmtAmt(c.snowMedian) + " см).");
  }
  if (c.rainPct >= 50 && c.rainMedian > 0) {
    parts.push("Дождь: <b>" + c.rainVotes + " из " + c.rainDenom + " моделей</b>, медиана " + fmtAmt(c.rainMedian) + " мм" + (c.rainMax > 0 ? " (до " + fmtAmt(c.rainMax) + " мм)" : "") + ".");
  } else if (c.rainPct >= 20 && c.rainMedian >= 0.1) {
    parts.push("Возможен дождь (" + c.rainVotes + " из " + c.rainDenom + " моделей, медиана " + fmtAmt(c.rainMedian) + " мм).");
  }
  if (c.sunPct >= 50 && c.snowPct < 20 && c.rainPct < 20) parts.push("Преобладает ясная погода — солнце в фаворе.");
  if (c.agreement < 55) parts.push("Согласия нет: смотри диапазон по моделям ниже, а не одно число.");
  return "<b>" + esc(label) + ".</b> " + parts.join(" ");
}
function consRowHTML(kind, title, detail, pct) {
  const ico = kind === "snow"
    ? '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="#aee1ff" stroke-width="2" stroke-linecap="round"><path d="M12 2v20M4 6l16 12M20 6L4 18M12 2l-2.5 3M12 2l2.5 3M12 22l-2.5-3M12 22l2.5-3"/></svg>'
    : kind === "rain"
    ? '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"><path d="M7 15a4.5 4.5 0 0 1 .5-8.97A5.5 5.5 0 0 1 18 8a3.8 3.8 0 0 1-1 7.45Z"/><path d="M8 19l-1 2.5M13 19l-1 2.5M18 19l-1 2.5"/></svg>'
    : '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="#ffd25e" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2" fill="#ffd25e" stroke="none"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5 5l1.7 1.7M17.3 17.3 19 19M19 5l-1.7 1.7M6.7 17.3 5 19"/></svg>';
  return '<div class="cons-row"><span class="cons-icon">' + ico + '</span><div><span class="cons-label">' + title +
    '</span><span class="cons-detail">' + detail + '</span><div class="cons-bar"><div class="cons-fill ' + kind + '" data-w="' + pct + '"></div></div></div>' +
    '<div class="cons-pct">' + pct + '%<small>моделей</small></div></div>';
}
function renderConsensus() {
  let c, label;
  const tomorrowDate = state.dates[state.dates.indexOf(state.todayDate) + 1];
  if (state.focus === "today") { c = dayConsensus(state.todayDate); label = "Сегодня"; }
  else if (state.focus === "tomorrow" && tomorrowDate) { c = dayConsensus(tomorrowDate); label = "Завтра · " + weekdayShort(tomorrowDate).toLowerCase(); }
  else { c = hourConsensus(state.selectedHourIdx); label = "Сейчас · " + state.times[state.selectedHourIdx].slice(11, 16); }
  const isDayPeriod = state.focus !== "now";
  const ens = state.focus === "now"
    ? (state.ensemble ? state.ensemble.byTime[state.times[state.selectedHourIdx]] : null)
    : (state.ensemble ? state.ensemble.byDate[state.focus === "today" ? state.todayDate : tomorrowDate] : null);
  const snowPctMain = ens && typeof ens.snowProb === "number" ? ens.snowProb : c.snowPct;
  const snowMedMain = ens && typeof ens.snowMed === "number" ? ens.snowMed : c.snowMedian;
  const gauge = '<div class="snow-gauge"><div class="snow-ring-wrap">' +
    '<svg width="96" height="96" viewBox="0 0 96 96"><defs><linearGradient id="snowGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7cc7f5"/><stop offset="1" stop-color="#eaf7ff"/></linearGradient></defs>' +
    '<circle class="snow-ring-bg" cx="48" cy="48" r="34"/><circle class="snow-ring-fg" id="snowRingFg" cx="48" cy="48" r="34" stroke-dasharray="213.63" stroke-dashoffset="213.63" data-pct="' + snowPctMain + '"/></svg>' +
    '<div class="snow-ring-pct">' + snowPctMain + '%</div></div>' +
    '<div><span class="snow-gauge-title">Вероятность снега</span>' +
    '<span class="snow-gauge-sub">' + (ens ? "Ансамбль ECMWF · 51 прогон" : "Голоса моделей · " + c.snowVotes + " из " + c.snowDenom) + '</span>' +
    '<span class="snow-gauge-detail">медиана ' + fmtAmt(snowMedMain) + " см" + (c.snowMax > 0 ? " · по моделям до " + fmtAmt(c.snowMax) + " см" : "") + (ens ? " · модели ниже: " + c.snowPct + "% за снег" : "") + "</span></div></div>";
  const snowDetail = c.snowDenom ? (c.snowVotes + " из " + c.snowDenom + " · медиана " + fmtAmt(c.snowMedian) + " см" + (c.snowMax > 0 ? " · до " + fmtAmt(c.snowMax) + " см" : "")) : "нет данных по снегу";
  const rainDetail = c.rainDenom ? (c.rainVotes + " из " + c.rainDenom + " · медиана " + fmtAmt(c.rainMedian) + " мм" + (c.rainMax > 0 ? " · до " + fmtAmt(c.rainMax) + " мм" : "")) : "нет данных по дождю";
  const sunDetail = c.sunVotes + " из " + c.total + " · облачность " + (c.cloudMedian !== null && c.cloudMedian !== undefined ? Math.round(c.cloudMedian) + "%" : (c.uvMedian ? "УФ " + fmt(c.uvMedian, 1) : "—"));
  const agreeWord = c.agreement >= 80 ? "модели почти единогласны" : c.agreement >= 60 ? "модели в основном согласны" : c.agreement >= 45 ? "модели частично спорят" : "модели сильно расходятся";
  $("#consensusBody").innerHTML =
    gauge +
    consRowHTML("snow", "Снег", snowDetail, c.snowPct) +
    consRowHTML("rain", "Дождь", rainDetail, c.rainPct) +
    consRowHTML("sun", "Солнце / ясно", sunDetail, c.sunPct) +
    '<div class="agree"><div class="agree-head"><span>Согласие моделей (' + agreeWord + ')</span><b>' + c.agreement + '%</b></div>' +
    '<div class="agree-bar"><div class="agree-fill" data-w="' + c.agreement + '"></div></div></div>' +
    '<p class="cons-sentence">' + consSentence(c, label, isDayPeriod) + "</p>";
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const ring = $("#snowRingFg");
    if (ring) ring.style.strokeDashoffset = (213.63 * (1 - clamp(+ring.dataset.pct || 0, 0, 100) / 100)).toFixed(1);
    $$("#consensusBody [data-w]").forEach((el) => { el.style.width = el.dataset.w + "%"; });
  }));
  $$("#focusSeg button").forEach((b) => b.classList.toggle("active", b.dataset.focus === state.focus));
}
function smoothPath(pts) {
  if (!pts.length) return "";
  if (pts.length < 3) return "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L");
  let d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += " Q" + pts[i][0].toFixed(1) + " " + pts[i][1].toFixed(1) + " " + mx.toFixed(1) + " " + my.toFixed(1);
  }
  const last = pts[pts.length - 1];
  d += " L" + last[0].toFixed(1) + " " + last[1].toFixed(1);
  return d;
}
function renderChart() {
  const start = state.nowIdx;
  const count = Math.min(48, state.times.length - start);
  if (count < 2) { $("#chartWrap").innerHTML = ""; return; }
  const W = 640, H = 224, mL = 38, mR = 14, mT = 16, mB = 28;
  const plotW = W - mL - mR, plotH = H - mT - mB;
  const med = [], perModel = state.models.map((md) => {
    const arr = [];
    for (let k = 0; k < count; k++) arr.push(hourVal(md, start + k).temp);
    return { model: md.model, arr };
  });
  for (let k = 0; k < count; k++) med.push(hourConsensus(start + k).tempMedian);
  const all = vals(med.concat.apply([], perModel.map((p) => p.arr)));
  let lo = Math.floor(Math.min.apply(null, all)) - 1, hi = Math.ceil(Math.max.apply(null, all)) + 1;
  if (hi - lo < 6) { hi += 2; lo -= 2; }
  const X = (k) => mL + plotW * k / (count - 1);
  const Y = (v) => mT + plotH * (1 - (v - lo) / (hi - lo));
  // grid ticks (4–5)
  const ticks = [];
  const step = (hi - lo) > 14 ? 10 : (hi - lo) > 7 ? 5 : 2;
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  let svg = '<svg class="chart-svg" id="chartSvg" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="График температуры по моделям">';
  svg += '<defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient></defs>';
  ticks.forEach((v) => {
    const y = Y(v);
    if (v === 0 && lo < 0 && hi > 0) svg += '<line class="chart-zero" x1="' + mL + '" y1="' + y.toFixed(1) + '" x2="' + (W - mR) + '" y2="' + y.toFixed(1) + '"/>';
    else svg += '<line class="chart-grid" x1="' + mL + '" y1="' + y.toFixed(1) + '" x2="' + (W - mR) + '" y2="' + y.toFixed(1) + '"/>';
    svg += '<text class="chart-label" x="' + (mL - 6) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end">' + v + "°</text>";
  });
  for (let k = 0; k < count; k += 6) {
    const t = state.times[start + k];
    const midnight = t.slice(11, 13) === "00";
    const atStartOfDay = k === 0;
    const label = midnight || atStartOfDay ? dateObj(t.slice(0, 10)).getUTCDate() + " " + WD_SHORT[dateObj(t.slice(0, 10)).getUTCDay()] : t.slice(11, 13) + ":00";
    svg += '<text class="chart-label" x="' + X(k).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + label + "</text>";
  }
  // area under median
  const medPts = med.map((v, k) => [X(k), Y(v)]);
  const areaD = smoothPath(medPts) + " L" + X(count - 1).toFixed(1) + " " + (mT + plotH) + " L" + X(0).toFixed(1) + " " + (mT + plotH) + " Z";
  svg += '<path class="chart-area" d="' + areaD + '" fill="url(#areaGrad)"/>';
  // per-model lines (skip null runs)
  perModel.forEach((pm) => {
    if (state.hiddenChart.has(pm.model.id)) return;
    let run = [];
    const flush = () => { if (run.length > 1) svg += '<path class="chart-line" d="' + smoothPath(run) + '" stroke="' + pm.model.color + '"/>'; run = []; };
    pm.arr.forEach((v, k) => { if (v === null || v === undefined) flush(); else run.push([X(k), Y(v)]); });
    flush();
  });
  // median line
  svg += '<path class="chart-median" d="' + smoothPath(medPts) + '"/>';
  // selection marker
  const selK = clamp(state.selectedHourIdx - start, 0, count - 1);
  if (med[selK] !== null && med[selK] !== undefined) {
    svg += '<line x1="' + X(selK).toFixed(1) + '" y1="' + mT + '" x2="' + X(selK).toFixed(1) + '" y2="' + (mT + plotH) + '" stroke="rgba(255,255,255,.65)" stroke-width="1.6" stroke-dasharray="3 4"/>';
    svg += '<circle cx="' + X(selK).toFixed(1) + '" cy="' + Y(med[selK]).toFixed(1) + '" r="5.5" fill="#fff" stroke="#38bdf8" stroke-width="2.5"/>';
  }
  svg += "</svg>";
  svg += '<div class="chart-selected" id="chartSel"></div>';
  $("#chartWrap").innerHTML = svg;
  updateChartSel();
  const svgEl = $("#chartSvg");
  if (svgEl) {
    const pick = (ev) => {
      const r = svgEl.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width * W;
      const k = clamp(Math.round((x - mL) / plotW * (count - 1)), 0, count - 1);
      selectHour(start + k, false);
    };
    svgEl.addEventListener("pointerdown", pick);
  }
  // legend
  $("#chartLegend").innerHTML = state.models.map((md) =>
    '<button type="button" class="legend-chip' + (state.hiddenChart.has(md.model.id) ? " off" : "") + '" data-model="' + md.model.id + '"><span class="dot" style="background:' + md.model.color + '"></span>' + esc(md.model.name) + "</button>"
  ).join("");
}
function updateChartSel() {
  const el = $("#chartSel"); if (!el) return;
  const idx = state.selectedHourIdx;
  const c = hourConsensus(idx);
  const t = state.times[idx];
  el.innerHTML = "Выбрано: <b>" + esc(relDayLabel(t.slice(0, 10))) + ", " + t.slice(11, 16) + "</b> · медиана " +
    fmtTemp(c.tempMedian) + " · снег " + c.snowPct + "% моделей (" + fmtAmt(c.snowMedian) + " см) · дождь " + c.rainPct + "%";
}
function renderHours() {
  const start = state.nowIdx;
  const count = Math.min(72, state.times.length - start);
  let html = "", prevDate = null;
  for (let k = 0; k < count; k++) {
    const idx = start + k;
    const t = state.times[idx];
    const date = t.slice(0, 10);
    const c = hourConsensus(idx);
    const isDay = c.isDay;
    let dots = "";
    c.rows.forEach((r) => {
      const cat = catOf(r);
      dots += '<i class="' + (cat === "snow" ? "on-snow" : cat === "rain" ? "on-rain" : cat === "sun" ? "on-sun" : "") + '"></i>';
    });
    const amt = c.snowMedian >= 0.1
      ? '<div class="hour-amt snow">снег ' + fmtAmt(c.snowMedian) + " см</div>"
      : (c.rainMedian >= 0.1 ? '<div class="hour-amt rain">дождь ' + fmtAmt(c.rainMedian) + " мм</div>" : '<div class="hour-amt"></div>');
    const dayLbl = date !== prevDate ? '<span class="hour-day">' + weekdayShort(date) + " " + dateObj(date).getUTCDate() + "</span>" : '<span class="hour-day">&nbsp;</span>';
    prevDate = date;
    html += '<button type="button" class="hour-card' + (idx === state.selectedHourIdx ? " selected" : "") + '" data-idx="' + idx + '" aria-label="Час ' + t.slice(11, 16) + '">' +
      dayLbl + '<span class="hour-time">' + t.slice(11, 16) + "</span>" +
      '<div style="margin:4px 0 1px">' + iconSVG(c.majorityCode, isDay, 36) + "</div>" +
      '<div class="hour-temp">' + fmtTempPlain(c.tempMedian) + "</div>" + amt +
      '<div class="hour-prob">' + (c.probMedian !== null && c.probMedian >= 5 ? Math.round(c.probMedian) + "%" : "&nbsp;") + "</div>" +
      '<div class="hour-dots" title="Голоса моделей">' + dots + "</div></button>";
  }
  $("#hourStrip").innerHTML = html;
}
function renderDays() {
  const consList = state.dates.map((d) => dayConsensus(d));
  const weekMinRaw = minOf(consList.map((c) => c.tminMedian));
  const weekMaxRaw = maxOf(consList.map((c) => c.tmaxMedian));
  const weekMin = weekMinRaw === null ? 0 : weekMinRaw;
  const weekMax = weekMaxRaw === null ? 10 : weekMaxRaw;
  const span = Math.max(1, weekMax - weekMin);
  let html = "";
  consList.forEach((c) => {
    const date = c.date;
    const left = clamp(((c.tminMedian === null ? weekMin : c.tminMedian) - weekMin) / span * 100, 0, 100);
    const width = clamp(Math.max(6, ((c.tmaxMedian || weekMax) - (c.tminMedian || weekMin)) / span * 100), 6, 100);
    const metaSnow = c.snowMedian >= 0.1 ? '<span class="snow-v">снег ' + fmtAmt(c.snowMedian) + " см</span><br>" : "";
    const metaRain = !metaSnow && c.rainMedian >= 0.5 ? '<span class="rain-v">дождь ' + fmtAmt(c.rainMedian) + " мм</span><br>" : "";
    const metaProb = c.probMedian !== null ? '<span class="prob-v">осадки ' + Math.round(c.probMedian) + "%</span>" : "";
    html += '<div class="day-item" data-date="' + date + '">' +
      '<button type="button" class="day-row" data-date="' + date + '" aria-expanded="false">' +
        '<span><span class="day-name">' + esc(relDayLabel(date)) + '</span><span class="day-date">' + weekdayShort(date) + ", " + dayMonth(date) + "</span></span>" +
        "<span>" + iconSVG(c.majorityCode, true, 36) + "</span>" +
        '<span class="day-temps"><span class="tmin">' + fmtTempPlain(c.tminMedian) + '</span><span class="trange"><span class="trange-fill" style="left:' + left.toFixed(1) + "%;width:" + width.toFixed(1) + '%"></span></span><span>' + fmtTempPlain(c.tmaxMedian) + "</span></span>" +
        '<span class="day-meta">' + metaSnow + metaRain + metaProb + "</span>" +
      "</button>" +
      '<div class="day-detail"><div class="day-detail-inner"><div class="day-detail-pad" data-built="0"></div></div></div></div>';
  });
  $("#dayList").innerHTML = html;
  const todayItem = document.querySelector('.day-item[data-date="' + state.todayDate + '"]');
  if (todayItem) requestAnimationFrame(() => openDayItem(todayItem, false));
}
function buildDayDetail(item) {
  const pad = $(".day-detail-pad", item);
  if (!pad || pad.dataset.built === "1") return;
  const date = item.dataset.date;
  const c = dayConsensus(date);
  const sun = state.sunByDate[date] || {};
  const miniIdxs = (state.dateIdxs[date] || []).slice();
  let mini = "";
  miniIdxs.forEach((idx) => {
    const hc = hourConsensus(idx);
    const amtTxt = hc.snowMedian >= 0.1 ? fmtAmt(hc.snowMedian) + " см" : (hc.rainMedian >= 0.1 ? fmtAmt(hc.rainMedian) + " мм" : "");
    mini += '<button type="button" class="mini-hour" data-idx="' + idx + '"><b>' + state.times[idx].slice(11, 13) + ":00</b>" + iconSVG(hc.majorityCode, hc.isDay, 26) +
      "<span>" + fmtTempPlain(hc.tempMedian) + "</span><small>" + (amtTxt ? amtTxt : (hc.probMedian !== null ? Math.round(hc.probMedian) + "%" : "")) + "</small></button>";
  });
  const dayMaxSnow = Math.max(1, c.snowMax || 0);
  const dayMaxRain = Math.max(1, c.rainMax || 0);
  let modelRows = "";
  c.rows.forEach((r) => {
    const isSnow = typeof r.snow === "number" && r.snow >= 0.1;
    const barW = isSnow ? clamp(r.snow / dayMaxSnow * 100, 3, 100) : (typeof r.rain === "number" && r.rain >= 0.1 ? clamp(r.rain / dayMaxRain * 100, 3, 100) : 0);
    const barCls = isSnow ? "model-bar-snow" : "model-bar-rain";
    const valsTxt = (r.tmax !== null && r.tmax !== undefined ? "<b>" + fmtTempPlain(r.tmax) + "</b> / " + fmtTempPlain(r.tmin) + " · " : "") +
      (typeof r.snow === "number" && r.snow >= 0.1 ? "снег <b>" + fmtAmt(r.snow) + " см</b>" : (typeof r.rain === "number" && r.rain >= 0.1 ? "дождь <b>" + fmtAmt(r.rain) + " мм</b>" : "без осадков")) +
      (typeof r.prob === "number" ? " · " + Math.round(r.prob) + "%" : "");
    modelRows += '<div class="model-row"><span class="mname"><span class="dot" style="background:' + r.model.color + '"></span>' + esc(r.model.name) + "</span>" +
      '<span class="model-bar-track"><span class="' + barCls + '" data-w="' + barW.toFixed(1) + '" style="width:0;display:block"></span></span>' +
      '<span class="model-vals">' + valsTxt + "</span></div>";
  });
  pad.innerHTML =
    '<div class="day-sunline">' +
      (sun.sunrise ? "<span>Рассвет <b>" + sun.sunrise.slice(11, 16) + "</b></span>" : "") +
      (sun.sunset ? "<span>Закат <b>" + sun.sunset.slice(11, 16) + "</b></span>" : "") +
      "<span>Снег: <b>" + c.snowVotes + " из " + c.snowDenom + " моделей</b>, медиана " + fmtAmt(c.snowMedian) + " см (до " + fmtAmt(c.snowMax) + ")</span>" +
      "<span>Дождь: медиана " + fmtAmt(c.rainMedian) + " мм</span>" +
    "</div>" +
    '<div class="mini-hours static-icons">' + mini + "</div>" +
    "<h3>По каждой модели за день</h3>" + modelRows;
  pad.dataset.built = "1";
}
function openDayItem(item, closeOthers) {
  if (closeOthers) {
    $$(".day-item.open").forEach((el) => { if (el !== item) { el.classList.remove("open"); const b = $(".day-row", el); if (b) b.setAttribute("aria-expanded", "false"); } });
  }
  const opening = !item.classList.contains("open");
  if (opening) buildDayDetail(item);
  item.classList.toggle("open", opening);
  const btn = $(".day-row", item); if (btn) btn.setAttribute("aria-expanded", String(opening));
  if (opening) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$("[data-w]", item).forEach((el) => { el.style.width = el.dataset.w + "%"; });
    }));
  } else {
    $$("[data-w]", item).forEach((el) => { el.style.width = "0"; });
  }
}
function renderModels() {
  let html = state.models.map((md) => {
    const v = dayModelValues(md, state.todayDate);
    const vote = !v.hasData ? '<span class="vote none">нет данных</span>'
      : (v.snow >= 0.1 ? '<span class="vote snow">за снег · ' + fmtAmt(v.snow) + " см</span>"
      : (v.rain >= 0.5 ? '<span class="vote rain">за дождь · ' + fmtAmt(v.rain) + " мм</span>"
      : ((v.code === 0 || v.code === 1) ? '<span class="vote sun">за солнце</span>' : '<span class="vote cloud">облачно</span>')));
    return '<button type="button" class="model-card" data-model="' + md.model.id + '">' +
      '<span class="model-card-top"><span class="model-badge" style="background:' + md.model.color + '">' + md.model.short + "</span>" +
      "<span><h3>" + esc(md.model.name) + '</h3><div class="model-prov">' + esc(md.model.provider) + " · " + esc(md.model.res) + "</div></span></span>" +
      '<span class="model-today">' + iconSVG(v.code, true, 34) + '<span class="mt">' + fmtTempPlain(v.tmax) + '</span><span style="color:var(--muted);font-weight:700">' + fmtTempPlain(v.tmin) + "</span></span>" +
      '<span class="model-lines" style="display:block">сегодня: снег <b>' + fmtAmt(v.snow) + " см</b> · дождь <b>" + fmtAmt(v.rain) + " мм</b>" + (typeof v.prob === "number" ? " · осадки <b>" + Math.round(v.prob) + "%</b>" : "") + "</span>" +
      vote + "</button>";
  }).join("");
  const ensToday = state.ensemble && state.ensemble.byDate[state.todayDate];
  if (ensToday) {
    html += '<div class="model-card ensemble-card"><span class="model-card-top"><span class="model-badge" style="background:#dbeafe">51</span>' +
      "<span><h3>Ансамбль ECMWF</h3><div class='model-prov'>51 прогон · вероятность по прогонам</div></span></span>" +
      '<span class="model-today"><span class="mt" style="color:var(--snow)">' + (ensToday.snowProb !== null && ensToday.snowProb !== undefined ? ensToday.snowProb + "%" : "—") + '</span><span style="color:var(--muted);font-weight:700">снег сегодня</span></span>' +
      '<span class="model-lines" style="display:block">медиана снега <b>' + fmtAmt(ensToday.snowMed) + " см</b> · дождь: <b>" + (ensToday.rainProb !== null && ensToday.rainProb !== undefined ? ensToday.rainProb + "%" : "—") + '</b> прогонов</span>' +
      '<span class="vote snow">честная вероятность</span></div>';
  }
  $("#modelGrid").innerHTML = html;
}
function renderAll() {
  renderHeader(); renderHero(); renderConsensus(); renderChart(); renderHours(); renderDays(); renderModels();
  $("#updatedAt").textContent = state.fetchedAt ? state.fetchedAt.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) : "—";
}

/* ---------------- selection & sheet ---------------- */
function selectHour(idx, openSheet) {
  state.selectedHourIdx = clamp(idx, 0, state.times.length - 1);
  $$(".hour-card").forEach((el) => el.classList.toggle("selected", +el.dataset.idx === state.selectedHourIdx));
  renderChart();
  if (state.focus === "now") renderConsensus();
  const c = hourConsensus(state.selectedHourIdx);
  setSky(skyFrom(c.majorityCode, c.isDay, c.snowPct, c.rainPct));
  if (openSheet) openHourSheet(state.selectedHourIdx);
}
function scaleSection(title, medianV, minV, maxV, unit, word, scaleMax) {
  const m = medianV || 0;
  const pct = clamp(m / scaleMax * 100, 0, 100);
  return '<div class="sheet-section"><h3>' + title + '</h3><div class="scale-track"><span class="scale-marker" style="left:' + pct.toFixed(1) + '%"></span></div>' +
    '<div class="scale-labels"><span>0</span><span>' + fmtAmt(scaleMax / 2) + " " + unit + "</span><span>" + fmtAmt(scaleMax) + " " + unit + "+</span></div>" +
    '<div class="scale-word">' + esc(word) + ' <small>медиана ' + fmtAmt(m) + " " + unit + " · по моделям от " + fmtAmt(minV) + " до " + fmtAmt(maxV) + " " + unit + "</small></div></div>";
}
function openHourSheet(idx) {
  const c = hourConsensus(idx);
  const t = state.times[idx];
  const date = t.slice(0, 10);
  const time = t.slice(11, 16);
  const rowsHtml = c.rows.map((r) => {
    const parts = [];
    if (typeof r.snowfall === "number" && r.snowfall >= 0.1) parts.push("снег <b>" + fmtAmt(r.snowfall) + " см</b>");
    if (typeof r.rain === "number" && r.rain >= 0.1) parts.push("дождь <b>" + fmtAmt(r.rain) + " мм</b>");
    if (typeof r.prob === "number") parts.push("осадки <b>" + Math.round(r.prob) + "%</b>");
    if (typeof r.cloud === "number") parts.push("облачность " + Math.round(r.cloud) + "%");
    if (typeof r.wind === "number") parts.push("ветер " + Math.round(r.wind) + " км/ч");
    const hl = state.highlightModel === r.model.id ? ' style="background:rgba(255,255,255,.07);border-radius:12px;padding-left:8px;padding-right:8px"' : "";
    return '<div class="sheet-model-row"' + hl + '><span class="mname"><span class="dot" style="background:' + r.model.color + '">' + "</span>" + esc(r.model.name) + "</span>" +
      "<span>" + iconSVG(r.code, r.isDay === null || r.isDay === undefined ? c.isDay : !!r.isDay, 28) + "</span>" +
      '<span class="mvals">' + (parts.length ? parts.join(" · ") : '<span style="color:var(--muted2)">нет данных</span>') + "</span>" +
      '<span class="mtemp">' + fmtTempPlain(r.temp) + "</span></div>";
  }).join("");
  const snowScaleMax = Math.max(2, Math.ceil((c.snowMax || 0) * 1.15));
  const rainScaleMax = Math.max(5, Math.ceil((c.rainMax || 0) * 1.15));
  const ensH = state.ensemble ? state.ensemble.byTime[t] : null;
  const cells = [];
  cells.push('<div class="detail-cell"><b>' + fmtTemp(c.tempMedian) + '</b><span>медиана моделей · от ' + fmtTempPlain(c.tempMin) + " до " + fmtTempPlain(c.tempMax) + "</span></div>");
  cells.push('<div class="detail-cell"><b>' + (c.probMedian !== null ? Math.round(c.probMedian) + "%" : "—") + '</b><span>вероятность осадков (медиана) · модели: ' + (c.probMin !== null ? Math.round(c.probMin) + "–" + Math.round(c.probMax) + "%" : "—") + "</span></div>");
  if (c.windMedian !== null) cells.push('<div class="detail-cell"><b>' + Math.round(c.windMedian) + " км/ч</b><span>ветер медиана" + (c.gustMax ? " · порывы до " + Math.round(c.gustMax) + " км/ч" : "") + "</span></div>");
  if (c.humMedian !== null) cells.push('<div class="detail-cell"><b>' + Math.round(c.humMedian) + "%</b><span>влажность (медиана моделей)</span></div>");
  if (c.cloudMedian !== null) cells.push('<div class="detail-cell"><b>' + Math.round(c.cloudMedian) + "%</b><span>облачность · за солнце " + c.sunVotes + " из " + c.total + " моделей</span></div>");
  if (c.uvMedian !== null && c.uvMedian !== undefined) cells.push('<div class="detail-cell"><b>' + fmt(c.uvMedian, 1) + "</b><span>УФ-индекс · " + uvWord(c.uvMedian) + "</span></div>");
  cells.push('<div class="detail-cell"><b>' + c.agreement + "%</b><span>согласие моделей по типу погоды</span></div>");
  $("#sheetBody").innerHTML =
    '<div class="sheet-title">' + iconSVG(c.majorityCode, c.isDay, 56) +
      "<div><h2>" + esc(relDayLabel(date)) + ", " + time + '</h2><div class="ssub">' + weekdayFull(date) + ", " + dayMonth(date) + " · " + esc(codeLabel(c.majorityCode, c.isDay)) + "</div></div>" +
      '<div class="sheet-bigtemp">' + fmtTempPlain(c.tempMedian) + "<small>медиана · " + fmtTempPlain(c.tempMin) + "… " + fmtTempPlain(c.tempMax) + "</small></div></div>" +
    '<div class="sheet-section"><div class="detail-grid">' +
      '<div class="detail-cell"><b style="color:var(--snow)">' + (ensH ? ensH.snowProb : c.snowPct) + "%</b><span>" + (ensH ? "прогонов ECMWF со снегом · " : "моделей за снег · ") + c.snowVotes + " из " + c.snowDenom + " моделей · медиана " + fmtAmt(ensH ? ensH.snowMed : c.snowMedian) + " см</span></div>" +
      '<div class="detail-cell"><b style="color:var(--rain)">' + (ensH ? ensH.rainProb : c.rainPct) + "%</b><span>" + (ensH ? "прогонов ECMWF с дождём · " : "моделей за дождь · ") + c.rainVotes + " из " + c.rainDenom + " моделей · медиана " + fmtAmt(ensH ? ensH.rainMed : c.rainMedian) + " мм</span></div>" +
      '<div class="detail-cell"><b style="color:var(--sun)">' + c.sunPct + "%</b><span>моделей за солнце / ясно · " + c.sunVotes + " из " + c.total + "</span></div>" +
      '<div class="detail-cell"><b>' + c.agreement + "%</b><span>согласие моделей в этот час</span></div>" +
    "</div></div>" +
    scaleSection("Сколько снега", c.snowMedian, c.snowMin, c.snowMax, "см", snowWordHour(c.snowMedian), snowScaleMax) +
    scaleSection("Сколько дождя", c.rainMedian, c.rainMin, c.rainMax, "мм", c.rainMedian >= 0.1 ? "Дождь" : "Дождя нет", rainScaleMax) +
    '<div class="sheet-section"><h3>Остальные условия</h3><div class="detail-grid">' + cells.join("") + "</div></div>" +
    '<div class="sheet-section"><h3>Каждая модель в этот час</h3><div class="sheet-model-table">' + rowsHtml + "</div></div>";
  openSheet();
}
function openSheet() {
  bg.paused = true;
  $("#sheet").classList.add("open");
  $("#sheetBackdrop").classList.add("open");
  document.body.style.overflow = "hidden";
  $("#sheetBody").scrollTop = 0;
}
function closeSheet() {
  bg.paused = false;
  $("#sheet").classList.remove("open");
  $("#sheetBackdrop").classList.remove("open");
  document.body.style.overflow = "";
}

function withTimeout(promise, ms, fallback) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(fallback), ms))]);
}

/* ---------------- loading flow ---------------- */
function setLoadingUI(on) {
  document.body.classList.toggle("loading", on);
  const rp = $("#refreshProgress"); if (rp) rp.classList.toggle("active", on);
  const rb = $("#refreshBtn"); if (rb) { rb.classList.toggle("spinning", on); rb.disabled = on; }
  if (!on) { const ptr = $("#ptrIndicator"); if (ptr) { ptr.classList.remove("refreshing", "show"); ptr.style.transform = ""; ptr.style.opacity = ""; } }
}
function showLoading() {
  $("#loadingState").hidden = false;
  $("#content").hidden = true;
  $("#errorState").hidden = true;
  setLoadingUI(true);
  $("#loadModels").innerHTML = MODELS.map((m) => '<span class="load-dot" data-model="' + m.id + '">' + esc(m.name) + "</span>").join("");
  $("#loadStatus").textContent = "Спрашиваем модели…";
}
function hideLoading() {
  $("#loadingState").hidden = true;
  $("#content").hidden = false;
  $("#errorState").hidden = true;
  setLoadingUI(false);
}
function showError(msg, diag) {
  $("#loadingState").hidden = true;
  $("#content").hidden = true;
  $("#errorState").hidden = false;
  setLoadingUI(false);
  if (msg) $("#errorText").textContent = msg;
  const dg = $("#errorDiag");
  if (dg) { dg.textContent = diag || ""; dg.hidden = !diag; }
}
async function loadLocation(loc, opts) {
  opts = opts || {};
  if (state.loadingNow && !opts.supersede) return;
  const seq = ++state.loadSeq;
  state.loadingNow = true;
  state.loc = loc;
  storeSet("metapogoda-loc", loc);
  $("#locName").textContent = loc.name || "…";
  if (state.demo) { state.loadingNow = false; return loadDemo(loc, opts); }
  const cache = readCache(loc);
  const cacheFresh = cache && (Date.now() - cache.fetchedAt < 20 * 60 * 1000);
  if (cache && cacheFresh && !opts.force) {
    processData(cache.loc, cache.best, reviveResults(cache.results), cache.ensemble || null);
    state.fetchedAt = new Date(cache.fetchedAt);
    state.loadingNow = false;
    hideLoading(); renderAll();
    return;
  }
  let renderedFromCache = false;
  if (cache && !opts.force) {
    processData(cache.loc, cache.best, reviveResults(cache.results), cache.ensemble || null);
    state.fetchedAt = new Date(cache.fetchedAt);
    hideLoading(); renderAll();
    renderedFromCache = true;
    setLoadingUI(true);
  } else {
    showLoading();
  }
  state.diag = { modelsOk: 0, metOk: false, bestOk: false, ensOk: false, fallback: "" };
  let done = 0;
  const onOne = (model, ok) => {
    done++;
    markLoadDot(model.id, ok);
    const ls = $("#loadStatus");
    if (ls && !renderedFromCache) ls.textContent = "Спрашиваем модели… готово " + Math.min(done, MODELS.length) + " из " + MODELS.length;
  };
  try {
    const bestPromise = fetchBest(loc, false).catch(() => fetchBest(loc, true).catch(() => null));
    const omPromise = withTimeout(fetchModelsOm(loc, onOne), 25000, []);
    const metPromise = fetchMetNo(loc).then((r) => { onOne(r.model, true); return r; }).catch(() => { onOne(MET_MODEL, false); return { model: MET_MODEL, json: null, ok: false }; });
    const ensPromise = fetchEnsemble(loc).catch(() => null);
    const settled = await Promise.all([bestPromise, omPromise, metPromise, ensPromise]);
    if (seq !== state.loadSeq) return;
    const best = settled[0];
    const omResults = settled[1] || [];
    const metRes = settled[2];
    const ens = settled[3] || null;
    const results = [].concat(omResults, [metRes]);
    let okResults = results.filter((r) => r.ok);
    state.diag.modelsOk = okResults.filter((r) => r.model.source !== "metno").length;
    state.diag.metOk = !!(metRes && metRes.ok);
    state.diag.bestOk = !!best;
    state.diag.ensOk = !!ens;
    const fallbackLabels = [];
    if (state.diag.modelsOk === 0 && best && hasTempData(best)) {
      results.push({ model: BEST_MODEL, json: best, ok: true });
      fallbackLabels.push("сводная Open-Meteo");
    }
    if (state.diag.modelsOk === 0 || (okResults.length === 1 && state.diag.metOk)) {
      try {
        const wr = await fetchWttr(loc);
        if (seq !== state.loadSeq) return;
        results.push(wr);
        fallbackLabels.push("wttr.in");
      } catch (we) {
        state.diag.wttrErr = we && we.message ? we.message : "wttr.in недоступен";
      }
    }
    okResults = results.filter((r) => r.ok);
    if (fallbackLabels.length) state.diag.fallback = fallbackLabels.join(" + ");
    if (!okResults.length) throw new Error("все источники недоступны");
    try { processData(loc, best, results, ens); }
    catch (pe) { state.diag.renderErr = pe && pe.message ? pe.message : String(pe); throw pe; }
    state.loadingNow = false;
    hideLoading();
    try { renderAll(); }
    catch (re) {
      state.diag.renderErr = re && re.message ? re.message : String(re);
      showError("Прогноз загрузился, но экран не отрисовался.", diagText());
      return;
    }
    writeCache(loc, best || okResults[0].json, results, ens);
    if (opts.announce) toast("Прогноз обновлён");
  } catch (e) {
    if (seq !== state.loadSeq) return;
    state.loadingNow = false;
    if (renderedFromCache) {
      setLoadingUI(false);
      toast("Не удалось обновить — показываю сохранённый прогноз");
    } else {
      state.diag = state.diag || {};
      if (e && e.message) state.diag.error = e.message;
      showError(state.diag.renderErr
        ? "Не удалось обработать данные прогноза."
        : "Не получилось связаться с источниками прогноза. Проверь интернет (приложению нужен доступ к сети) и попробуй ещё раз.",
        diagText());
    }
  }
}
function loadDemo(loc, opts) {
  const d = makeDemo(loc);
  processData(loc, d.best, d.results, d.ensemble || null);
  hideLoading(); renderAll();
  if (opts && opts.announce) toast("Демо-данные загружены");
  return Promise.resolve();
}

/* ---------------- search & geolocation ---------------- */
function openSearch() {
  $("#searchOverlay").classList.add("open");
  $("#searchOverlay").setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  renderPopular(); renderRecent();
  setTimeout(() => { const i = $("#searchInput"); if (i) i.focus(); }, 120);
}
function closeSearch() {
  $("#searchOverlay").classList.remove("open");
  $("#searchOverlay").setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}
function saveRecent(loc) {
  let rec = storeGet("metapogoda-recent", []);
  rec = rec.filter((r) => !(Math.abs(r.lat - loc.lat) < 0.01 && Math.abs(r.lon - loc.lon) < 0.01));
  rec.unshift({ name: loc.name, country: loc.country || "", admin: loc.admin || "", lat: loc.lat, lon: loc.lon });
  storeSet("metapogoda-recent", rec.slice(0, 5));
}
function renderRecent() {
  const rec = storeGet("metapogoda-recent", []);
  $("#recentWrap").hidden = !rec.length;
  $("#recentChips").innerHTML = rec.map((r, i) => '<button type="button" class="chip" data-rec="' + i + '">' + esc(r.name) + "</button>").join("");
  $$("#recentChips .chip").forEach((el) => {
    el.addEventListener("click", () => { const r = rec[+el.dataset.rec]; if (r) chooseLocation(r); });
  });
}
function renderPopular() {
  $("#popularChips").innerHTML = POPULAR.map((p, i) => '<button type="button" class="chip" data-pop="' + i + '">' + esc(p.name) + "</button>").join("");
  $$("#popularChips .chip").forEach((el) => {
    el.addEventListener("click", () => chooseLocation(POPULAR[+el.dataset.pop]));
  });
}
function chooseLocation(loc) {
  state.manualLoc = true;
  saveRecent(loc);
  closeSearch();
  state.demo = false;
  loadLocation(loc, { force: false });
}
const doSearch = debounce(async function (q) {
  const wrap = $("#searchResults");
  q = q.trim();
  if (q.length < 2) { wrap.innerHTML = '<p class="search-hint">Начни вводить название города — подскажем варианты со всего мира.</p>'; return; }
  wrap.innerHTML = '<p class="search-hint">Ищем «' + esc(q) + "»…</p>";
  try {
    const url = GEO_API + "?" + new URLSearchParams({ name: q, count: "6", language: "ru", format: "json" }).toString();
    const j = await fetchJson(url, 12000);
    const res = j.results || [];
    if (!res.length) { wrap.innerHTML = '<p class="search-hint">Ничего не нашлось. Попробуй другое название, например «Санкт-Петербург».</p>'; return; }
    wrap.innerHTML = res.map((r, i) => {
      const sub = [r.admin1, r.country].filter(Boolean).join(" · ");
      return '<button type="button" class="result-item" data-i="' + i + '"><span><span class="rname">' + esc(r.name) + '</span><span class="rsub">' + esc(sub) + "</span></span>" +
        (r.country_code ? '<span class="cc-badge">' + esc(r.country_code) + "</span>" : "") + "</button>";
    }).join("");
    $$(".result-item", wrap).forEach((el) => {
      el.addEventListener("click", () => {
        const r = res[+el.dataset.i];
        chooseLocation({ name: r.name, country: r.country || "", admin: r.admin1 || "", lat: r.latitude, lon: r.longitude });
      });
    });
  } catch (e) {
    wrap.innerHTML = '<p class="search-hint">Не получилось выполнить поиск. Проверь интернет и попробуй ещё раз.</p>';
  }
}, 320);
function locateMe() {
  if (!navigator.geolocation) { toast("Геолокация не поддерживается на этом устройстве"); return; }
  toast("Определяем твоё местоположение…");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const loc = { name: "Моё местоположение", country: "", admin: "", lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4) };
      state.manualLoc = true;
      saveRecent(loc);
      state.demo = false;
      loadLocation(loc, { force: true });
    },
    (err) => {
      toast(err && err.code === 1 ? "Доступ к геолокации запрещён — найди город через поиск" : "Не удалось определить положение — найди город через поиск");
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
  );
}


/* ---------------- auto city + refresh helper ---------------- */
async function reverseCity(lat, lon) {
  try {
    const j = await fetchJson("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" + lat + "&longitude=" + lon + "&localityLanguage=ru", 4000);
    return { name: j.city || j.locality || j.principalSubdivision || "", country: j.countryName || "", admin: j.principalSubdivision || "" };
  } catch (e) { return { name: "", country: "", admin: "" }; }
}
function refreshNow() {
  if (state.loadingNow) { toast("Уже обновляем прогноз…"); return; }
  if (state.loc) loadLocation(state.loc, { force: true, announce: true });
}
function tryAutoLocate() {
  if (state.demo || state.manualLoc || state.autoGeoTried) return;
  if (!navigator.geolocation) return;
  state.autoGeoTried = true;
  const attempt = (isRetry) => {
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const lat = +pos.coords.latitude.toFixed(4), lon = +pos.coords.longitude.toFixed(4);
      if (state.loc && Math.abs(state.loc.lat - lat) < 0.03 && Math.abs(state.loc.lon - lon) < 0.03) return;
      const rev = await reverseCity(lat, lon);
      if (state.manualLoc) return;
      const loc = { name: rev.name || "Моё местоположение", country: rev.country || "", admin: rev.admin || "", lat, lon };
      loadLocation(loc, { force: true, supersede: true });
      toast("Твой город: " + loc.name);
    }, (err) => {
      if (!isRetry && err && err.code !== 1) setTimeout(() => attempt(true), 2500);
    }, { enableHighAccuracy: false, timeout: 7000, maximumAge: 300000 });
  };
  attempt(false);
}


/* ---------------- автообновление Погодки ---------------- */
const APP_VERSION_CODE_RAW = "__APP_VERSION_CODE__";
const APP_VERSION_NAME_RAW = "__APP_VERSION_NAME__";
const APP_VERSION_CODE = parseInt(APP_VERSION_CODE_RAW, 10) || 0;
const APP_VERSION_NAME = APP_VERSION_NAME_RAW.indexOf("__") === 0 ? "dev" : APP_VERSION_NAME_RAW;
const UPDATE_RAW_BASE = "https://raw.githubusercontent.com/m98978672-boop/games/arena/9ca74945-games/weather-meta/";
function showUpdateBanner(info) {
  const b = $("#updateBanner"); if (!b) return;
  const t = $("#updateTitle"); if (t) t.textContent = "Доступна Погодка " + (info.version || "");
  const sub = $("#updateSub"); if (sub) sub.textContent = info.notes || "Приложение само скачает новую версию";
  b.hidden = false;
}
function hideUpdateBanner() { const b = $("#updateBanner"); if (b) b.hidden = true; }
function startAutoDownload(info) {
  const url = info.apkUrl || (UPDATE_RAW_BASE + (info.apk || "Pogodka.apk"));
  state._updateAction = "downloading";
  const btn = $("#updateBtn"); if (btn) { btn.disabled = true; btn.textContent = "Загружаем…"; }
  try { window.PogodkaBridge.downloadUpdate(url, info.sha256 || ""); }
  catch (e) {
    const sub = $("#updateSub"); if (sub) sub.textContent = "Не удалось начать загрузку обновления";
    if (btn) { btn.disabled = false; btn.textContent = "Повторить"; }
    state._updateAction = "download";
  }
}
window.__updateStatus = function (status, msg) {
  const sub = $("#updateSub"); const btn = $("#updateBtn"); if (!sub) return;
  if (status === "progress") { sub.textContent = "Загружаем обновление… " + msg; }
  else if (status === "ready") {
    sub.textContent = "Загружено — открылся установщик Android, нажми «Установить»";
    if (btn) { btn.disabled = false; btn.textContent = "Установить"; }
    state._updateAction = "download";
  } else if (status === "need-permission") {
    sub.textContent = "Android не даёт ставить без разрешения: разреши Погодке установку, затем нажми кнопку";
    if (btn) { btn.disabled = false; btn.textContent = "Разрешить установку"; }
    state._updateAction = "settings";
  } else if (status === "error") {
    sub.textContent = "Не удалось загрузить обновление: " + msg;
    if (btn) { btn.disabled = false; btn.textContent = "Повторить"; }
    state._updateAction = "download";
  }
};
async function checkForUpdate(force) {
  const now = Date.now();
  const last = +storeGet("pogodka-update-check", 0) || 0;
  if (state._updateChecking) return null;
  const seenApp = +storeGet("pogodka-app-version", 0) || 0;
  if (seenApp !== APP_VERSION_CODE) { force = true; storeSet("pogodka-app-version", String(APP_VERSION_CODE)); }
  if (!force && now - last < 10 * 60 * 1000) return null;
  state._updateChecking = true;
  let info = null;
  try {
    info = await fetchJson(UPDATE_RAW_BASE + "version.json?t=" + now, 8000);
    storeSet("pogodka-update-check", now);
    const code = parseInt(info && info.versionCode, 10) || 0;
    const dismissed = +storeGet("pogodka-dismissed-version", 0) || 0;
    if (code > APP_VERSION_CODE && code !== dismissed) {
      state._updateInfo = info;
      showUpdateBanner(info);
      const already = +storeGet("pogodka-auto-downloaded", 0) || 0;
      if (window.PogodkaBridge && typeof window.PogodkaBridge.downloadUpdate === "function" && already !== code) {
        storeSet("pogodka-auto-downloaded", String(code));
        startAutoDownload(info);
      } else {
        state._updateAction = "open-link";
        const btn = $("#updateBtn"); if (btn) { btn.disabled = false; btn.textContent = "Обновить"; }
      }
    } else if (force) {
      toast("У тебя последняя версия Погодки");
    }
  } catch (e) {
    if (force) toast("Не удалось проверить обновление");
  } finally { state._updateChecking = false; }
  return info;
}

/* ---------------- events ---------------- */
function bindEvents() {
  $("#refreshBtn").addEventListener("click", refreshNow);
  $("#retryBtn").addEventListener("click", refreshNow);
  $("#demoBtn").addEventListener("click", () => { state.demo = true; loadDemo(state.loc || DEFAULT_LOC, { announce: true }); toast("Демо: завтра снег видят не все модели"); });
  const updBtn = $("#updateBtn");
  if (updBtn) updBtn.addEventListener("click", () => {
    const info = state._updateInfo; if (!info) return;
    if (state._updateAction === "settings" && window.PogodkaBridge) { try { window.PogodkaBridge.openInstallPermissionSettings(); } catch (e) {} return; }
    if (state._updateAction === "open-link") { window.open(info.apkUrl || (UPDATE_RAW_BASE + (info.apk || "Pogodka.apk")), "_blank"); return; }
    if (window.PogodkaBridge && typeof window.PogodkaBridge.downloadUpdate === "function") startAutoDownload(info);
  });
  const updLater = $("#updateLater");
  if (updLater) updLater.addEventListener("click", () => {
    const code = parseInt(state._updateInfo && state._updateInfo.versionCode, 10) || 0;
    if (code) storeSet("pogodka-dismissed-version", String(code));
    hideUpdateBanner();
  });
  const chkBtn = $("#checkUpdateBtn");
  if (chkBtn) chkBtn.addEventListener("click", () => checkForUpdate(true));
  $("#geoBtn").addEventListener("click", locateMe);
  $("#locBtn").addEventListener("click", openSearch);
  $("#searchBtn").addEventListener("click", openSearch);
  $("#searchClose").addEventListener("click", closeSearch);
  $("#searchInput").addEventListener("input", (e) => doSearch(e.target.value));
  $("#searchInput").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const first = $(".result-item"); if (first) first.click(); } });

  $("#focusSeg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-focus]"); if (!b) return;
    state.focus = b.dataset.focus;
    renderConsensus();
  });
  $("#chartLegend").addEventListener("click", (e) => {
    const b = e.target.closest("[data-model]"); if (!b) return;
    const id = b.dataset.model;
    if (state.hiddenChart.has(id)) state.hiddenChart.delete(id); else state.hiddenChart.add(id);
    renderChart();
  });
  $("#hourStrip").addEventListener("click", (e) => {
    const el = e.target.closest("[data-idx]"); if (!el) return;
    selectHour(+el.dataset.idx, true);
  });
  $("#dayList").addEventListener("click", (e) => {
    const mini = e.target.closest(".mini-hour");
    if (mini) { selectHour(+mini.dataset.idx, true); return; }
    const row = e.target.closest(".day-row");
    if (row) {
      const item = row.closest(".day-item");
      if (item) openDayItem(item, true);
    }
  });
  $("#modelGrid").addEventListener("click", (e) => {
    const card = e.target.closest("[data-model]"); if (!card) return;
    state.highlightModel = card.dataset.model;
    if (state.hiddenChart.has(state.highlightModel)) state.hiddenChart.delete(state.highlightModel);
    selectHour(state.nowIdx, true);
  });
  $("#sheetClose").addEventListener("click", closeSheet);
  $("#sheetBackdrop").addEventListener("click", closeSheet);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeSheet(); closeSearch(); }
  });
  // simple swipe-down-to-close on sheet handle area
  let touchY = null;
  const sheetEl = $("#sheet");
  sheetEl.addEventListener("touchstart", (e) => { touchY = e.touches[0].clientY; }, { passive: true });
  sheetEl.addEventListener("touchmove", (e) => {
    if (touchY === null) return;
    const dy = e.touches[0].clientY - touchY;
    if (dy > 24 && $("#sheetBody").scrollTop <= 0) { closeSheet(); touchY = null; }
  }, { passive: true });

  // pull-to-refresh: потяни вниз на самом верху страницы
  const ptrEl = $("#ptrIndicator");
  let ptrStartY = null, ptrPull = 0;
  document.addEventListener("touchstart", (e) => {
    if (!ptrEl || e.touches.length !== 1) return;
    if ($("#sheet").classList.contains("open") || $("#searchOverlay").classList.contains("open")) return;
    const tg = e.target;
    if (tg && tg.closest && tg.closest("input,textarea,select")) return;
    if (window.scrollY > 0 || document.documentElement.scrollTop > 0) return;
    ptrStartY = e.touches[0].clientY; ptrPull = 0;
  }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (ptrStartY === null || !ptrEl || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - ptrStartY;
    if (dy <= 0) { ptrPull = 0; return; }
    ptrPull = dy;
    ptrEl.classList.add("show", "dragging");
    ptrEl.style.opacity = String(clamp(dy / 70, 0, 1));
    ptrEl.style.transform = "translate(-50%, " + (-64 + Math.min(dy * 0.55, 72)).toFixed(1) + "px) rotate(" + Math.min(dy * 1.6, 220).toFixed(0) + "deg)";
  }, { passive: true });
  const ptrEnd = () => {
    if (ptrStartY === null || !ptrEl) return;
    const pull = ptrPull; ptrStartY = null; ptrPull = 0;
    ptrEl.classList.remove("dragging");
    if (pull > 72) {
      ptrEl.classList.add("show", "refreshing");
      ptrEl.style.opacity = "1";
      ptrEl.style.transform = "translate(-50%, 8px)";
      refreshNow();
      setTimeout(() => { ptrEl.classList.remove("refreshing", "show"); ptrEl.style.transform = ""; ptrEl.style.opacity = ""; }, 5000);
    } else {
      ptrEl.classList.remove("show");
      ptrEl.style.transform = ""; ptrEl.style.opacity = "";
    }
  };
  document.addEventListener("touchend", ptrEnd, { passive: true });
  document.addEventListener("touchcancel", ptrEnd, { passive: true });
}

/* ---------------- init ---------------- */
(function init() {
  const params = new URLSearchParams(location.search);
  let loc = storeGet("metapogoda-loc", null) || DEFAULT_LOC;
  if (params.has("lat") && params.has("lon")) {
    state.manualLoc = true;
    loc = { name: params.get("name") || "Точка на карте", country: params.get("country") || "", admin: "", lat: parseFloat(params.get("lat")), lon: parseFloat(params.get("lon")) };
  }
  const demo = params.get("demo") === "1";
  state.demo = demo;
  loc.name = loc.name || DEFAULT_LOC.name;
  $("#locName").textContent = loc.name;
  const chkLbl = $("#checkUpdateBtn");
  if (chkLbl) chkLbl.textContent = "Погодка " + APP_VERSION_NAME + " · проверить обновление";
  initBg();
  bindEvents();
  if (demo) { loadDemo(loc, {}); }
  else {
    loadLocation(loc, { force: false });
    if (!state.manualLoc) setTimeout(tryAutoLocate, 900);
    setTimeout(() => checkForUpdate(false), 4000);
  }
})();
