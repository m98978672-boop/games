#!/usr/bin/env node
/* «Аналог игры» — ВТОРАЯ линия честности: дифф исходника против аналога.
   Первая линия — ANALOG.json (декларация, tools/analog-check.mjs).
   Эта утилита проверяет само сотворённое: копипаст ассетов и кода виден
   механически, а не на слово.

   Что ловит:
   · байт-в-байт одинаковые файлы (sha256) — ассеты (.png/.wav/…) НИКОГДА
     не разрешены; кодовые файлы — только под reusedWithLicense с лицензией
     и атрибуцией (передаётся через ANALOG.json);
   · перенесённую прозу (.md/.txt): шинглы по 7 слов, containment > порога;
   · перенесённый код (.js/.mjs/.css/.html/.svg/.json): containment > порога,
     пофайлово для одноимённых и в целом по корпусу.

   Чего НЕ ловит (честно): механическую переформулировку (передрал смысл, своя
   запись — не видно), минифицированные сборки с другими идентификаторами
   (пофайлово только по одноимённым), игры без исходника (sourcePath не указан).
   Это цифровые датчики, не приговор: красным помечается, решает человек/ИИ.

   Использование:
     node tools/analog-diff.mjs <sourceDir> <analogDir> [ANALOG.json]
   Коды: 0 — чисто (или только допустимые повторы), 1 — найден копипаст,
         2 — не могу прочитать папки. */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname, relative, normalize } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const CODE_EXT = new Set(['.js', '.mjs', '.css', '.html', '.svg', '.json']);
const PROSE_EXT = new Set(['.md', '.txt', '.rtf']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'out', '.idea', 'coverage']);
const MAX_FILE = 4 * 1024 * 1024;

function walk(dir) {
  const out = [];
  const rec = (d) => {
    let entries;
    try { entries = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue;
      const full = join(d, e.name);
      if (e.isDirectory()) rec(full);
      else if (e.isFile()) {
        let size = 0;
        try { size = statSync(full).size; } catch { continue; }
        if (size <= MAX_FILE) out.push(full);
      }
    }
  };
  rec(dir);
  return out;
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const normWords = (text) => String(text).toLowerCase().match(/[a-zа-я0-9_]{2,}/g) || [];

function shingles(words, k) {
  const s = new Set();
  for (let i = 0; i + k <= words.length; i++) s.add(words.slice(i, i + k).join(' '));
  return s;
}
const containment = (a, b) => { // |A ∩ B| / |A|
  if (!a.size) return 0;
  let hit = 0;
  for (const x of a) if (b.has(x)) hit++;
  return hit / a.size;
};

export function diffGames(sourceDir, analogDir, opts = {}) {
  const maxCode = opts.maxCodeContainment ?? 0.5;
  const maxProse = opts.maxProseContainment ?? 0.35;
  const allowed = new Set((opts.allowed || []).map((p) => normalize(p).replace(/\\/g, '/')));

  const findings = [];
  const say = (kind, detail) => findings.push({ kind, detail });

  const srcFiles = walk(sourceDir);
  const anFiles = walk(analogDir);
  const rel = (dir, f) => relative(dir, f).split('\\').join('/');

  // --- 1. байт-в-байт одинаковые файлы ---
  const srcHash = new Map();
  for (const f of srcFiles) srcHash.set(sha256(readFileSync(f)), rel(sourceDir, f));
  for (const f of anFiles) {
    const r = rel(analogDir, f);
    const hit = srcHash.get(sha256(readFileSync(f)));
    if (!hit) continue;
    const ext = extname(r).toLowerCase();
    if (CODE_EXT.has(ext) && allowed.has(normalize(r).replace(/\\/g, '/'))) {
      findings.push({ kind: 'reused-with-license', detail: `${r} == ${hit} (разрешено reusedWithLicense)` });
      continue;
    }
    const kind = CODE_EXT.has(ext) ? 'identical-code' : PROSE_EXT.has(ext) ? 'identical-prose' : 'identical-asset';
    const what = kind === 'identical-code' ? ' кода' : kind === 'identical-prose' ? ' текста' : ' ассета — ассеты не копируются никогда';
    say(kind, `${r} == ${hit}: байт-в-байт копия исходника${what}`);
  }

  // --- 2. текстовая близость: корпус целиком ---
  const SHINGLE = 7;
  const corpus = (files, dir) => {
    let words = [];
    for (const f of files) {
      const ext = extname(f).toLowerCase();
      if (!CODE_EXT.has(ext) && !PROSE_EXT.has(ext)) continue;
      try { words = words.concat(normWords(readFileSync(f))); } catch { /* двоичный подпись */ }
    }
    return shingles(words, SHINGLE);
  };
  const srcAll = corpus(srcFiles, sourceDir);
  const anAll = corpus(anFiles, analogDir);
  const cCorpus = containment(srcAll, anAll);
  if (cCorpus > Math.max(maxCode, maxProse)) {
    say('corpus-copy', `корпус исходника читается в аналоге на ${(cCorpus * 100).toFixed(0)}% — переписано не своими словами?`);
  }

  // --- 3. пофайловая близость одноимённых файлов ---
  const anByName = new Map();
  for (const f of anFiles) {
    const base = rel(analogDir, f).split('/').pop();
    anByName.set(base, anByName.get(base) || []);
    anByName.get(base).push(f);
  }
  let worst = { ratio: 0, detail: '' };
  for (const f of srcFiles) {
    const ext = extname(f).toLowerCase();
    const isProse = PROSE_EXT.has(ext);
    if (!CODE_EXT.has(ext) && !isProse) continue;
    const base = rel(sourceDir, f).split('/').pop();
    const candidates = anByName.get(base) || [];
    const sWords = normWords(readFileSync(f));
    const sSet = shingles(sWords, SHINGLE);
    for (const g of candidates) {
      const aWords = normWords(readFileSync(g));
      const aSet = shingles(aWords, SHINGLE);
      // в обе стороны — смотрим и «сколько исходника в аналоге», и «сколько аналога — исходник»
      const ratio = Math.max(containment(sSet, aSet), containment(aSet, sSet));
      const cap = isProse ? maxProse : maxCode;
      if (ratio > cap && ratio > worst.ratio) {
        worst = { ratio, detail: `${rel(sourceDir, f)} ↔ ${rel(analogDir, g)}: ${(ratio * 100).toFixed(0)}% — ${isProse ? 'текст' : 'код'} перенесён, а не переписан` };
      }
    }
  }
  if (worst.ratio > 0) say('file-copy', worst.detail);

  const problems = findings.filter((f) => f.kind !== 'reused-with-license');
  return {
    ok: problems.length === 0,
    findings,
    problems: problems.map((p) => p.detail),
    stats: {
      sourceFiles: srcFiles.length,
      analogFiles: anFiles.length,
      corpusContainmentPct: Math.round(cCorpus * 100),
      identicalAssets: findings.filter((f) => f.kind === 'identical-asset').length,
      identicalCode: findings.filter((f) => f.kind === 'identical-code').length,
      identicalProse: findings.filter((f) => f.kind === 'identical-prose').length,
      reused: findings.filter((f) => f.kind === 'reused-with-license').length,
    },
  };
}

function main() {
  const [srcArg, anArg, declArg] = process.argv.slice(2);
  if (!srcArg || !anArg) { console.error('укажи папку исходника и папку аналога'); process.exit(2); }
  let opts = {};
  if (declArg) {
    try {
      const decl = JSON.parse(readFileSync(declArg, 'utf8'));
      opts = {
        allowed: (decl.reusedWithLicense || []).map((r) => r.path),
        maxCodeContainment: decl.diff && decl.diff.maxCodeContainment,
        maxProseContainment: decl.diff && decl.diff.maxProseContainment,
      };
      opts = Object.fromEntries(Object.entries(opts).filter(([, v]) => v !== undefined && (Array.isArray(v) ? true : v != null)));
    } catch (e) { console.error(`не читаю ${declArg}: ${e.message}`); process.exit(2); }
  }
  let r;
  try { r = diffGames(srcArg, anArg, opts); }
  catch (e) { console.error(`дифф не выполнен: ${e.message}`); process.exit(2); }
  const s = r.stats;
  console.log(`исходник: ${s.sourceFiles} файл(ов) · аналог: ${s.analogFiles} файл(ов)`);
  console.log(`корпус    исходник → аналог ${s.corpusContainmentPct}%`);
  console.log(`ассеты    байт-в-байт: ${s.identicalAssets} · код: ${s.identicalCode} · проза: ${s.identicalProse} · под лицензией: ${s.reused}`);
  if (r.ok) { console.log('ВЕРДИКТ   копипаста не видно (в пределах датчиков)'); process.exit(0); }
  console.log('ВЕРДИКТ   КОПИПАСТ:');
  for (const p of r.problems) console.log('  · ' + p);
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
