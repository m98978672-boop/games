#!/usr/bin/env node
/* «Аналог игры» — честная декларация и её проверка (см. ANALOG.md).

   Масштаб копирования — ответ на вопрос «ко скольки копировать»:
   · "1:1" — ПОЛНЫЙ аналог: каждая механика исходной игры перенесена.
            omitted обязано быть пустым — иначе это не 1:1.
   · "1:2" — ЯДЕРНЫЙ аналог: перенесена каждая вторая механика (≈50 %,
            честная вилка 1/3..2/3). Отрезанное обязано быть названо
            в omitted с причинами — молчание о пропусках нечестно.

   Использование:
     node tools/analog-check.mjs путь/к/ANALOG.json
     node tools/analog-check.mjs --example > ANALOG.json
   Выход: 0 — декларация честна, 1 — нет, 2 — не могу прочитать. */

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function checkAnalog(decl) {
  const problems = [];
  const say = (m) => problems.push(m);

  if (!decl || typeof decl !== 'object' || Array.isArray(decl)) {
    return { ok: false, problems: ['ANALOG.json должен быть объектом'], stats: null };
  }

  // --- источник ---
  const source = decl.source;
  if (!source || typeof source !== 'object') say('нет блока source { name, license }');
  else {
    if (!source.name || typeof source.name !== 'string') say('source.name пуст — из какой игры делается аналог?');
    const license = source.license;
    if (!['MIT', 'Apache-2.0', 'other-open', 'proprietary-genre'].includes(license)) {
      say(`source.license «${license}» не из списка: MIT | Apache-2.0 | other-open | proprietary-genre`);
    }
  }

  // --- масштаб: 1:1 или 1:2 ---
  const scale = decl.scale;
  if (!['1:1', '1:2'].includes(scale)) say(`scale «${scale}» — только "1:1" (всё) или "1:2" (ядро)`);

  // --- охват ---
  const covered = Array.isArray(decl.covered) ? decl.covered : null;
  const omitted = Array.isArray(decl.omitted) ? decl.omitted : null;
  if (!covered) say('covered должен быть массивом строк — что перенесено');
  if (!omitted) say('omitted должен быть массивом { name, why } — что отрезано и почему');
  const covN = covered ? covered.length : 0;
  const omitN = omitted ? omitted.length : 0;
  if (covered && covered.some((m) => typeof m !== 'string' || !m.trim())) say('covered: пустая строка — каждая механика должна быть названа');
  if (omitted) {
    for (const o of omitted) {
      if (!o || typeof o !== 'object' || !o.name) { say('omitted: у каждого пропуска — name'); continue; }
      const why = String(o.why || '').trim();
      if (why.split(/\s+/).filter(Boolean).length < 4) say(`omitted «${o.name}»: why минимум четыре слова — отписка не раскрытие`);
    }
  }
  const total = covN + omitN;
  const coverage = total > 0 ? covN / total : 0;

  if (scale === '1:1' && omitN > 0) {
    say(`scale 1:1, но отрезано ${omitN}: это не 1:1. Либо верни механики, либо честно объяви 1:2`);
  }
  if (scale === '1:2') {
    if (omitN < 1) say('scale 1:2 без единого отрезанного — это 1:1; не притворяйся скромнее');
    if (total > 0 && (coverage < 1 / 3 || coverage > 2 / 3)) {
      say(`scale 1:2, но охват ${(coverage * 100).toFixed(0)}% — вне честной вилки 33–67%; поправь состав или масштаб`);
    }
  }
  if (scale === '1:2' && covN < 1) say('scale 1:2, но covered пуст — аналог из ничего не бывает');

  // --- имя: аналог ≠ клон бренда ---
  const ownName = String(decl.name || '').trim();
  if (!ownName) say('name — название самой игры-аналога (обязательно)');
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-zа-я0-9]/gi, '');
  const a = norm(ownName), b = norm(source && source.name);
  if (a && b && (a === b || (a.length >= 5 && (b.startsWith(a) || a.startsWith(b))))) {
    say('название аналога неотличимо от исходного — это клон бренда, а не аналог');
  }

  // --- активы: не копируются никогда ---
  const assetsCopied = Array.isArray(decl.assetsCopied) ? decl.assetsCopied : [];
  if (assetsCopied.length) {
    say(`assetsCopied не пуст (${assetsCopied.length}): арт, звук, тексты и бренд исходника не копируются — ни лицензиями, ни «на время»`);
  }
  if (decl.ownArt !== true) say('ownArt обязан быть true: весь арт аналога — свой');

  // --- лицензия и атрибуция ---
  const license = source && source.license;
  const attribution = String(decl.attribution || '').trim();
  if (['MIT', 'Apache-2.0', 'other-open'].includes(license)) {
    if (attribution.length < 10) say(`source.license=${license}: нужна attribution (кто автор, что взято, где лицензия) — иначе распространять нельзя`);
  }
  // повторно используемый чужой код: каждая запись под свою лицензию и с атрибуцией
  const reused = Array.isArray(decl.reusedWithLicense) ? decl.reusedWithLicense : [];
  for (const r of reused) {
    if (!r || typeof r !== 'object' || !r.path) { say('reusedWithLicense: у каждой записи нужен path'); continue; }
    if (!r.license) say(`reusedWithLicense ${r.path}: без license — брать нельзя`);
    if (String(r.attribution || '').trim().length < 10) say(`reusedWithLicense ${r.path}: без attribution — брать нельзя`);
  }

  const ok = problems.length === 0;
  return {
    ok,
    problems,
    stats: {
      scale: scale || null,
      covered: covN,
      omitted: omitN,
      coveragePct: total > 0 ? Math.round(coverage * 100) : null,
      license: license || null,
      reused: reused.length,
    },
  };
}

const EXAMPLE = {
  name: 'Средневековый штурм',
  source: { name: 'Stronghold (жанр)', url: '', license: 'proprietary-genre' },
  scale: '1:2',
  covered: ['строительство стены и башни', 'производство еды', 'тренажёр лука', 'осада и поджог ворот'],
  omitted: [
    { name: 'дипломатия и интриги', why: 'вне ядра: игра про осаду, а не про двор, добавило бы второй жанр' },
    { name: 'мультиплеер', why: 'нечего переносить: нет сервера и модели баланса, честнее без него' },
    { name: 'кампания на 40 миссий', why: 'ядро — 1:2, не 1:1: вторая половина без полного производства не копируется честно' },
    { name: 'торговля и рынок', why: 'вне ядра: рынок дублировал бы производство еды, решения бы не добавил' },
  ],
  ownArt: true,
  assetsCopied: [],
  reusedWithLicense: [],
  attribution: '',
};

function main() {
  const arg = process.argv[2];
  if (arg === '--example') { process.stdout.write(JSON.stringify(EXAMPLE, null, 2) + '\n'); process.exit(0); }
  if (!arg) { console.error('укажи путь к ANALOG.json (или --example)'); process.exit(2); }
  let decl;
  try { decl = JSON.parse(readFileSync(arg, 'utf8')); }
  catch (e) { console.error(`не читаю ${arg}: ${e.message}`); process.exit(2); }
  const r = checkAnalog(decl);
  const s = r.stats;
  console.log(`масштаб              ${s.scale}`);
  console.log(`охват                ${s.covered}/${s.covered + s.omitted} механик${s.coveragePct != null ? ` (${s.coveragePct}%)` : ''}`);
  console.log(`лицензия образца     ${s.license}`);
  if (s.reused) console.log(`чужой код под лицензию ${s.reused} файл(ов)`);
  if (r.ok) { console.log('ВЕРДИКТ              честный аналог: декларация сходится'); process.exit(0); }
  console.log('ВЕРДИКТ              НЕ честно:');
  for (const p of r.problems) console.log('  · ' + p);
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
