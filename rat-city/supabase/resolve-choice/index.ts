// ============================================================
// RAT CITY — Supabase Edge Function «resolve-choice» (Deno)
// ------------------------------------------------------------
// Зачем: в фундаменте выборы разрешает и сервер комнат, и бот.
// Если играть по сети, награду должен считать сервер, а не клиент
// (иначе любой игрок подкрутит себе деньги в DevTools).
// Эта функция — официальный «судья»: принимает seed выбора и
// отметку времени, сама пересчитывает окно 1 секунды и исход.
//
// Деплой:
//   supabase functions deploy resolve-choice --no-verify-jwt
// Вызов из игры/бота:
//   POST /functions/v1/resolve-choice
//   { "seed": 123456, "kind": "blink", "pick": "act", "takenMs": 820 }
//
// Логика дублирует rat-city/src/core.js намеренно: это независимый
// вердикт сервера, а не доверие ответу клиента.
// ============================================================

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function hashString(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
    if (str.charCodeAt(i) > 0xff) {
      h ^= (str.charCodeAt(i) >>> 8) & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
  }
  return h >>> 0;
}

function rng(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TTL: Record<string, number> = { blink: 1000, quick: 3600, heist: 5200, moral: 7000 };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") {
    return Response.json({ ok: false, error: "method" }, { status: 405, headers: CORS });
  }

  let body: { seed?: number; kind?: string; pick?: string; takenMs?: number };
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: "json" }, { status: 400, headers: CORS });
  }

  const seed = Number(body.seed) >>> 0;
  const kind = String(body.kind || "quick");
  const pick = body.pick === "ignore" ? "ignore" : "act";
  const takenMs = Number(body.takenMs);
  const ttlMs = TTL[kind] ?? TTL.quick;

  if (!Number.isFinite(takenMs) || takenMs < 0) {
    return Response.json({ ok: false, error: "takenMs" }, { status: 400, headers: CORS });
  }
  if (pick === "act" && takenMs > ttlMs) {
    return Response.json({ ok: true, expired: true, reward: 0, heat: 0, correct: false }, { headers: CORS });
  }

  const next = rng(seed);
  const risk = pick === "ignore" ? 0 : 0.18 + ((seed >>> 8) % 30) / 100; // 18–47 %
  const success = next() >= risk;
  const reward = pick === "act" && success ? Math.round(20 + next() * 300) : 0;
  const heat = pick === "act" && !success ? Math.round(8 + next() * 20) : 0;

  return Response.json({
    ok: true,
    expired: false,
    correct: success,
    reward,
    heat,
    ttlMs,
    seed,
    kind,
    pick,
    note: pick === "ignore" ? "прошёл мимо — безопасно" : success ? "успел" : "провал и розыск",
  }, { headers: CORS });
});
