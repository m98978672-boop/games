import { useEffect, useMemo, useRef, useState } from 'react';
import source from '../data/builder.lua?raw';
import { scene, stats, tagSummary, remotes, animations, soundGroups, type RNode } from '../three/sceneData';
import { drawGui } from '../three/guiCanvas';
import { TAG_NOTES, DO_NOT_DELETE, REPLACE_CHECKLIST, SCRIPT_PLAN } from '../data/manifest';
import { STAGE5_MODULES } from '../luau/stage5Modules';

// ------------------------------------------------------------------ helpers
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

// ------------------------------------------------------------------ Luau code tab
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const TOKEN = /(--.*$)|("(?:[^"\\]|\\.)*")|\b(local|function|end|if|then|else|elseif|for|in|do|while|return|not|and|or|nil|true|false)\b|\b(\d+(?:\.\d+)?)\b/g;
function highlight(lines: string[]) {
  let mode: '' | 'comment' | 'string' = '';
  return lines.map((line) => {
    if (mode) {
      const endTok = mode === 'comment' ? ']]' : ']==]';
      const cls = mode === 'comment' ? 'c' : 's';
      if (line.includes(endTok)) mode = '';
      return `<span class="${cls}">${esc(line)}</span>`;
    }
    if (line.startsWith('--[[') && !line.includes(']]')) { mode = 'comment'; return `<span class="c">${esc(line)}</span>`; }
    if (line.includes('[==[') && !line.includes(']==]')) { mode = 'string'; }
    let out = '';
    let last = 0;
    for (const m of line.matchAll(TOKEN)) {
      out += esc(line.slice(last, m.index));
      const cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'k' : 'n';
      out += `<span class="${cls}">${esc(m[0])}</span>`;
      last = m.index! + m[0].length;
    }
    return out + esc(line.slice(last));
  });
}

export function CodeTab() {
  const [selectedId, setSelectedId] = useState('builder');
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const selectedModule = STAGE5_MODULES.find((m) => m.id === selectedId);
  const activeSource = selectedModule?.source ?? source;
  const lines = useMemo(() => activeSource.replace(/\n$/, '').split('\n'), [activeSource]);
  const html = useMemo(() => highlight(lines), [lines]);
  const sections = useMemo(() => lines.map((l, i) => ({ m: /^\t-- (\d+(?:\.\d+)?)\. (.+)$/.exec(l), i })).filter((x) => x.m && !x.m[1].includes('.')).map((x) => ({ line: x.i, title: `${x.m![1]}. ${x.m![2]}` })), [lines]);
  const jump = (line: number) => box.current?.querySelector(`#L${line}`)?.scrollIntoView({ block: 'start' });
  const fileName = selectedModule?.file ?? 'BuildTunnelHorrorTemplate.lua';
  return (
    <div className="doc-tab">
      <aside className="doc-side bevel">
        <div className="panel-h"><span className="title">{selectedModule ? 'Код этапа 5' : 'Сборщик'}</span></div>
        <div className="p-2 space-y-2">
          <label className="dim field-label">Исходник
            <select
              className="field"
              value={selectedId}
              onChange={(e) => { setSelectedId(e.target.value); setCopied(false); }}
              aria-label="Исходный Luau-файл"
            >
              <option value="builder">Карта · builder.lua</option>
              {(['Сервер', 'Клиент'] as const).map((group) => (
                <optgroup key={group} label={group}>
                  {STAGE5_MODULES.filter((m) => m.group === group).map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          {selectedModule ? (
            <div className="inset p-2 space-y-1">
              <div><b>{selectedModule.label}</b> · {selectedModule.group}</div>
              <div className="mono text-[11px]">{selectedModule.path}</div>
              <div><b>{lines.length}</b> строк · <b>{(activeSource.length / 1024).toFixed(0)}</b> КБ</div>
              <div className="dim">Это ModuleScript из папки studio/. Код показан напрямую из исходника, без копии в builder.lua.</div>
            </div>
          ) : (
            <div className="inset p-2 space-y-1">
              <div><b>{lines.length}</b> строк · <b>{(source.length / 1024).toFixed(0)}</b> КБ · один блок <code>do … end</code></div>
              <div className="ok">✔ исполнен в Luau VM на мок-API: 0 ошибок</div>
              <div className="ok">✔ {stats.classesChecked} классов и {stats.enumsChecked} Enum сверены с API-дампом Roblox</div>
              <div className="ok">✔ GameConfig и WallMarkUtil компилируются</div>
              <div className="dim">Результат: {stats.instances} инстансов, {stats.parts} деталей, {stats.welds} WeldConstraint, {stats.motors} Motor6D, {stats.tags} тегов.</div>
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            <button className="btn primary" onClick={async () => { setCopied(await copyText(activeSource)); setTimeout(() => setCopied(false), 1800); }}>{copied ? 'Скопировано ✔' : 'Копировать весь скрипт'}</button>
            <button className="btn" onClick={() => download(fileName, activeSource)}>Скачать {selectedModule ? '.luau' : '.lua'}</button>
          </div>
          {selectedModule ? (
            <div className="inset p-2 space-y-1">
              <div className="title text-[12px] text-[var(--amber)]">Как установить</div>
              <div>1. Откройте указанный путь в Studio.</div>
              <div>2. Скопируйте код в ModuleScript с таким же именем.</div>
              <div>3. Подключение уже есть в GameServer или ClientBootstrap.</div>
            </div>
          ) : (
            <div className="inset p-2 space-y-1">
              <div className="title text-[12px] text-[var(--amber)]">Как запустить</div>
              <div>1. Studio → <b>View → Command Bar</b>, вставить скрипт, Enter.</div>
              <div>2. Если Command Bar обрезает вставку: сохраните .lua и запустите через <b>Model → Run Script</b>.</div>
              <div>3. В Output появится <code>[BuildTunnelHorrorTemplate] готово…</code></div>
              <div>4. Повторный запуск безопасен (старая сборка удаляется). Ctrl+Z откатывает всё.</div>
            </div>
          )}
          {!selectedModule && (
            <>
              <div className="title text-[12px] text-[var(--amber)] pt-1">Разделы</div>
              <div className="sections">
                {sections.map((s) => <button key={s.line} className="sec" onClick={() => jump(s.line)}>{s.title}</button>)}
              </div>
            </>
          )}
        </div>
      </aside>
      <div className="code inset" ref={box} tabIndex={0} aria-label={selectedModule ? `Luau-модуль ${selectedModule.label}` : 'Luau-скрипт сборщика'}>
        <pre>
          {html.map((h, i) => (
            <div className="ln" id={`L${i}`} key={i}><span className="no">{i + 1}</span><span dangerouslySetInnerHTML={{ __html: h || ' ' }} /></div>
          ))}
        </pre>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ UI preview tab
const GUI_TOGGLES: Record<string, { key: string; label: string; names: string[] }[]> = {
  HorrorHUD: [
    { key: 'map', label: 'OldMapOverlay [M]', names: ['OldMapOverlay'] },
    { key: 'wheel', label: 'WallMarkWheel [G]', names: ['WallMarkWheel'] },
    { key: 'timer', label: 'EscapeTimerLabel', names: ['EscapeTimerLabel'] },
    { key: 'oxy', label: 'Кислород + вода', names: ['OxygenBar', 'UnderwaterOverlay'] },
    { key: 'hint', label: 'InteractHint', names: ['InteractHint'] },
    { key: 'scare', label: 'JumpscareOverlay', names: ['JumpscareOverlay', '__images'] },
  ],
  LobbyUI: [],
  EndingScreenUI: [{ key: 'badge', label: 'BadgeNotice', names: ['BadgeNotice'] }],
};

export function UiTab() {
  const guis = useMemo(() => (scene.services.StarterGui.ch ?? []).filter((c) => c.c === 'ScreenGui'), []);
  const [name, setName] = useState('HorrorHUD');
  const [on, setOn] = useState<Record<string, boolean>>({});
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = guis.find((g) => g.n === name)!;
  const toggles = GUI_TOGGLES[name] ?? [];

  useEffect(() => {
    const draw = () => {
      const c = canvas.current;
      if (!c) return;
      const ctx = c.getContext('2d')!;
      const W = c.width, H = c.height;
      // backdrop: a dim tunnel so the HUD has something to sit on
      const g = ctx.createRadialGradient(W / 2, H * 0.52, 20, W / 2, H * 0.52, W * 0.62);
      g.addColorStop(0, '#060504'); g.addColorStop(0.35, '#2a2016'); g.addColorStop(1, '#0c0907');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(120,92,60,0.22)';
      for (let i = 1; i <= 6; i++) {
        const k = i / 6;
        const w = 150 + k * (W - 150), h = 110 + k * (H - 110);
        ctx.lineWidth = 2 + k * 5;
        ctx.strokeRect((W - w) / 2, (H - h) / 2 + 14, w, h);
      }
      const cone = ctx.createRadialGradient(W / 2, H * 0.55, 10, W / 2, H * 0.55, 330);
      cone.addColorStop(0, 'rgba(255,236,190,0.20)'); cone.addColorStop(1, 'rgba(255,236,190,0)');
      ctx.fillStyle = cone;
      ctx.fillRect(0, 0, W, H);
      const show = new Set<string>();
      for (const t of toggles) if (on[t.key]) t.names.forEach((n) => show.add(n));
      drawGui(ctx, root, W, H, { show });
    };
    draw();
    document.fonts?.ready.then(draw);
  }, [root, on, toggles]);

  const rows = (root.ch ?? []).filter((c) => c.c !== 'Folder');
  return (
    <div className="doc-tab">
      <aside className="doc-side bevel">
        <div className="panel-h"><span className="title">StarterGui</span></div>
        <div className="p-2 space-y-2">
          <div className="flex flex-wrap gap-1">
            {guis.map((g) => <button key={g.n} className={'btn' + (g.n === name ? ' primary' : '')} onClick={() => { setName(g.n); setOn({}); }}>{g.n}</button>)}
          </div>
          {toggles.length > 0 && (
            <div className="inset p-2 space-y-1">
              <div className="dim">Скрытые по умолчанию элементы:</div>
              {toggles.map((t) => <label key={t.key} className="chk"><input type="checkbox" checked={!!on[t.key]} onChange={(e) => setOn((s) => ({ ...s, [t.key]: e.target.checked }))} />{t.label}</label>)}
            </div>
          )}
          <div className="dim">Макет нарисован из дерева GUI, которое создал скрипт (UDim2, AnchorPoint, UIListLayout, UIStroke, UIGradient). Шрифты Roblox заменены ближайшими веб-аналогами.</div>
          <table className="kv">
            <tbody>
              {rows.map((r: RNode) => <tr key={r.n}><td>{r.n}</td><td>{r.c}{r.p?.Visible === false ? ' · скрыт' : ''}</td></tr>)}
            </tbody>
          </table>
        </div>
      </aside>
      <div className="ui-stage inset">
        <div className="ui-frame"><canvas ref={canvas} width={1280} height={720} aria-label={`Макет ${name}`} /></div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ handoff manifest tab
function manifestMarkdown() {
  const L: string[] = ['# Манифест передачи — Tunnel Rats: Cu Chi \'67', ''];
  L.push('## 1. Нельзя удалять / переименовывать', '');
  for (const d of DO_NOT_DELETE) L.push(`- **${d.name}** — _${d.where}_. ${d.why}`);
  L.push('', '### Теги CollectionService', '', '| Тег | Кол-во | Назначение |', '|---|---|---|');
  for (const t of tagSummary) L.push(`| ${t.tag} | ${t.count} | ${TAG_NOTES[t.tag] ?? 'пример: ' + t.sample} |`);
  L.push('', '### Remotes', '', '| Имя | Класс | Направление | Назначение |', '|---|---|---|---|');
  for (const r of remotes) L.push(`| ${r.name} | ${r.cls} | ${r.dir} | ${r.desc} |`);
  L.push('', '### Звуки (SoundService)', '');
  for (const g of soundGroups) L.push(`- **${g.name}**: ${g.sounds.map((s) => s.name).join(', ')}`);
  L.push('', '### Анимации', '', animations.map((a) => `- ${a.name} — ${a.desc}`).join('\n'));
  L.push('', '## 2. Чек-лист замены примитивов', '');
  for (const g of REPLACE_CHECKLIST) { L.push(`### ${g.group}`); g.items.forEach((i) => L.push(`- [ ] ${i}`)); L.push(''); }
  L.push('## 3. План написания скриптов', '');
  for (const s of SCRIPT_PLAN) { L.push(`### ${s.stage}`, `_${s.goal}_`, '', `Скрипты: ${s.scripts.join('; ')}`, ''); s.steps.forEach((i) => L.push(`- ${i}`)); L.push(''); }
  return L.join('\n');
}

export function ManifestTab() {
  const [filter, setFilter] = useState('');
  const tags = tagSummary.filter((t) => !filter || t.tag.toLowerCase().includes(filter.toLowerCase()));
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' });
  return (
    <div className="doc-tab">
      <aside className="doc-side bevel">
        <div className="panel-h"><span className="title">Манифест</span></div>
        <div className="p-2 space-y-2">
          <div className="sections">
            <button className="sec" onClick={() => go('m1')}>1. Нельзя удалять</button>
            <button className="sec" onClick={() => go('m1t')}>   Теги CollectionService ({tagSummary.length})</button>
            <button className="sec" onClick={() => go('m1r')}>   Remotes · звуки · анимации</button>
            <button className="sec" onClick={() => go('m2')}>2. Чек-лист замены примитивов</button>
            <button className="sec" onClick={() => go('m3')}>3. План скриптов по этапам</button>
          </div>
          <button className="btn primary" onClick={() => download('HANDOFF_MANIFEST.md', manifestMarkdown())}>Скачать манифест .md</button>
          <div className="dim">Таблицы тегов, Remotes, звуков и анимаций сгенерированы из фактического результата сборки — они не могут разойтись со скриптом.</div>
        </div>
      </aside>
      <div className="doc inset" tabIndex={0}>
        <h2 id="m1" className="title">1. Что нельзя удалять и переименовывать</h2>
        <p className="dim">При замене примитивов на ассеты эти имена, теги и атрибуты — контракт для игровых скриптов.</p>
        <table className="grid-table">
          <thead><tr><th>Объект / имя</th><th>Где</th><th>Зачем</th></tr></thead>
          <tbody>{DO_NOT_DELETE.map((d) => <tr key={d.name}><td className="mono hi">{d.name}</td><td className="mono">{d.where}</td><td>{d.why}</td></tr>)}</tbody>
        </table>

        <h3 id="m1t" className="title">Теги CollectionService</h3>
        <input className="field" placeholder="Фильтр по имени тега…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Фильтр тегов" />
        <table className="grid-table">
          <thead><tr><th>Тег</th><th>Шт.</th><th>Назначение</th></tr></thead>
          <tbody>{tags.map((t) => <tr key={t.tag}><td className="mono hi">{t.tag}</td><td>{t.count}</td><td>{TAG_NOTES[t.tag] ?? <span className="dim">напр.: {t.sample}</span>}</td></tr>)}</tbody>
        </table>

        <h3 id="m1r" className="title">ReplicatedStorage / Remotes</h3>
        <table className="grid-table">
          <thead><tr><th>Имя</th><th>Класс</th><th>Направление</th><th>Назначение</th></tr></thead>
          <tbody>{remotes.map((r) => <tr key={r.name}><td className="mono hi">{r.name}</td><td>{r.cls}</td><td>{r.dir}</td><td>{r.desc}</td></tr>)}</tbody>
        </table>
        <h3 className="title">SoundService — плейсхолдеры звуков</h3>
        <div className="cols">
          {soundGroups.map((g) => (
            <div key={g.name} className="bevel p-2">
              <div className="title text-[var(--amber)]">{g.name} <span className="dim">· {g.sounds.length}</span></div>
              {g.sounds.map((s) => <div key={s.name}><span className="mono">{s.name}</span> <span className="dim">— {s.desc}</span></div>)}
            </div>
          ))}
          <div className="bevel p-2">
            <div className="title text-[var(--amber)]">Animations <span className="dim">· {animations.length}</span></div>
            {animations.map((a) => <div key={a.name}><span className="mono">{a.name}</span> <span className="dim">— {a.desc}</span></div>)}
          </div>
        </div>

        <h2 id="m2" className="title">2. Чек-лист замены примитивов на ассеты</h2>
        <div className="cols">
          {REPLACE_CHECKLIST.map((g) => (
            <div key={g.group} className="bevel p-2">
              <div className="title text-[var(--amber)]">{g.group}</div>
              {g.items.map((i) => <label key={i} className="chk todo"><input type="checkbox" /><span>{i}</span></label>)}
            </div>
          ))}
        </div>

        <h2 id="m3" className="title">3. План написания игровых скриптов</h2>
        {SCRIPT_PLAN.map((s) => (
          <div key={s.stage} className="bevel p-2 stage-card">
            <div className="title text-[var(--amber)] text-[14px]">{s.stage}</div>
            <div className="dim">{s.goal}</div>
            <div className="flex flex-wrap gap-1 my-1">{s.scripts.map((x) => <span key={x} className="chip">{x}</span>)}</div>
            <ol>{s.steps.map((x) => <li key={x}>{x}</li>)}</ol>
          </div>
        ))}
      </div>
    </div>
  );
}
