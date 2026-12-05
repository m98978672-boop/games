#!/usr/bin/env node
/* «Дыра в лицензии» — это условие, которое ты ВЫПОЛНИЛ, а не нарушение.
   Этот инструмент читает лицензию как юрист читает договор: дано SPDX и
   контекст использования — печатает «можно / нельзя / неясно» и обязанности.

   Ключевые вещи, которые он делает честно (и не выдумывает):
   · NC + бесплатный проект            → МОЖНО, но attribution и проект обязан быть некоммерческим;
   · NC + витрина с рекламой           → НЕЛЬЗЯ;
   · SA + ты менял ассет               → МОЖНО, производное обязано распространяться под той же SA;
   · ND + любое изменение              → НЕЛЬЗЯ; дословная копия исходного файла — можно с атрибуцией;
   · BY + нет атрибуции                → НЕЛЬЗЯ, пока не добавишь;
   · «в лицензии не написано про X»    → НЕ «можно»: прав нет, по умолчанию запрещено.
     Частное нераспространение может не затрагивать исключительные права
     правообладателя в ряде юрисдикций — но это не разрешение, это спор;
     полагаться на это в витрине нельзя.

   Использование:
     node assets-vault/tools/license-decision.mjs --license CC-BY-NC-4.0 \
       --commercial false --distributed true --modified true --attribution true
   Коды: 0 — можно (возможно, с обязанностями), 1 — нельзя/неясно, 2 — вызов. */

import { pathToFileURL } from 'node:url';

export function decide({ license, commercial, distributed, modified, attribution }) {
  const L = String(license || '').trim().toUpperCase();
  const nc = /(^|-)NC(-|$)/.test(L);
  const nd = /(^|-)ND(-|$)/.test(L);
  const sa = /(^|-)SA(-|$)/.test(L);
  const by = /(^|-)BY(-|$)/.test(L);
  const cc0 = L === 'CC0-1.0' || L === 'CC0' || L === 'PUBLICDOMAIN';
  const permissiveCode = L === 'MIT' || L === 'APACHE-2.0';
  const none = !L || /ALL.?RIGHTS|NONE|PROPRIETARY|UNLICENSED/.test(L);

  const obligations = [];
  const deny = (reason) => ({ verdict: 'denied', reason, obligations });

  if (none) {
    if (!distributed) {
      return {
        verdict: 'uncertain',
        reason: 'в лицензии ничего не сказано и проект никуда не распространяется. Это не разрешение, а спор: в большинстве юрисдикций исключительные права правообладателя остаются, а частное использование — отдельная тема закона. Для витрины — нельзя; для строго личного эксперимента — зависит от страны, спроси юриста или владельца.',
        obligations: ['не распространять, не публиковать, не показывать публично', 'лучше: запросить разрешение письменно (см. README.md)'],
      };
    }
    return deny('лицензии нет / все права защищены — использовать нельзя ни в каком виде распространения. Путь один: письменное разрешение владельца (assets-vault/README.md).');
  }

  if (cc0) {
    obligations.push('атрибуция не обязательна (пожелание, не обязанность)');
    return { verdict: 'allowed', reason: 'CC0: правообладатель отказался от имущественных прав; делай что угодно, включая коммерцию и изменения.', obligations };
  }

  if (permissiveCode) {
    const attrReq = true;
    if (attribution) obligations.push('сохранить копию лицензии и Copyright-уведомление в NOTICE.md');
    if (!attribution) return deny('MIT/Apache-2.0 требуют сохранения уведомления об авторских правах и копии лицензии; без атрибуции — нельзя.');
    if (L === 'APACHE-2.0') obligations.push('если менял файлы — отметь изменения (Apache-2.0 §4(b))');
    return { verdict: 'allowed', reason: `${L}: можно всё, кроме снятия уведомлений.`, obligations };
  }

  if (!/^CC-/.test(L)) return deny(`незнакомая лицензия «${L}» — по умолчанию запрещено; добавь её в таблицу после чтения текста.`);

  // --- CC с компонентами ---
  if (nd && modified) return deny('ND (NoDerivatives): любое изменение запрещено. Дословная копия исходного файла — можно с атрибуцией, но «аналог с правками» — нет.');
  if (nc && commercial) return deny('NC (NonCommercial): коммерческое использование запрещено. «Витрина без монетизации, но с рекламой/сборами» — спорно и почти наверняка коммерция; для коммерции нужен другой ассет или разрешение владельца.');
  if (by && !attribution) return deny('BY (Attribution): обязательна атрибуция — автор, работа, лицензия, ссылка. Без неё использование незаконно даже в личном проекте, который потом станет публичным.');

  if (by) obligations.push('атрибуция: автор + название работы + лицензия + ссылка (NOTICE.md)');
  if (sa) obligations.push(modified
    ? 'SA (ShareAlike): производные обязаны распространяться под той же лицензией CC-BY-SA (и с изменениями, отмеченными «изменено»)'
    : 'SA: файл используешь дословно — триггер ShareAlike включается при модификации, не при копировании');
  if (nc) obligations.push('NC: проект обязан оставаться некоммерческим; коммерциализация → сначала смени ассет или получи разрешение');
  if (nd) obligations.push('ND: файл только дословно, без правок');

  return {
    verdict: 'allowed',
    reason: [
      nc && 'NC выполнено: проект некоммерческий — условие лицензии соблюдено (это законно, а не «дыра»).',
      nd && 'ND: изменения не вносятся — условие соблюдено.',
      sa && 'SA: обязательства по производным перечислены ниже.',
      !nc && !nd && 'условия лицензии выполнимы — см. обязанности ниже.',
    ].filter(Boolean).join(' '),
    obligations,
  };
}

function main() {
  const args = process.argv.slice(2);
  const get = (name) => { const i = args.indexOf('--' + name); return i !== -1 ? args[i + 1] : undefined; };
  const flag = (name, def) => { const v = get(name); return v === undefined ? def : /^(true|1|yes|да)$/i.test(v); };
  const license = get('license');
  if (!license) { console.error('укажи --license SPDX (например CC-BY-NC-4.0)'); process.exit(2); }
  const r = decide({
    license,
    commercial: flag('commercial', true),
    distributed: flag('distributed', true),
    modified: flag('modified', false),
    attribution: flag('attribution', false),
  });
  const tag = { allowed: 'МОЖНО', denied: 'НЕЛЬЗЯ', uncertain: 'НЕЯСНО → по умолчанию НЕЛЬЗЯ' }[r.verdict];
  console.log(`лицензия   ${license}`);
  console.log(`вердикт    ${tag}`);
  console.log(`почему     ${r.reason}`);
  for (const o of r.obligations) console.log('  · обязанность: ' + o);
  process.exit(r.verdict === 'allowed' ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
