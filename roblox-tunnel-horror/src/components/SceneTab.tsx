import { useEffect, useMemo, useRef, useState } from 'react';
import { Viewer, LAYERS } from '../three/viewer';
import { scene, nodeBounds, findByName, isPart, stats, type RNode } from '../three/sceneData';

const CLASS_COLOR: [RegExp, string][] = [
  [/^(Folder|Workspace|ReplicatedStorage|ServerStorage|StarterGui|Lighting|SoundService)$/, '#d9a441'],
  [/^(Model|Tool)$/, '#cfc9a4'],
  [/Part$|^SpawnLocation$|^Seat$/, '#8f9a5c'],
  [/Script$/, '#6fa8dc'],
  [/^Remote/, '#b58cf0'],
  [/^Sound|SoundEffect$/, '#5fb7a6'],
  [/Gui$|^Frame$|^Text|^Image|^UI/, '#d98fb0'],
  [/Light$|Effect$|^Atmosphere$|^Sky$/, '#e6d36a'],
];
const classColor = (c: string) => CLASS_COLOR.find(([r]) => r.test(c))?.[1] ?? '#8d8a6c';

function TreeRow({ node, depth, open, toggle, selected, onPick }: { node: RNode; depth: number; open: Set<number>; toggle: (id: number) => void; selected: RNode | null; onPick: (n: RNode) => void }) {
  const kids = node.ch ?? [];
  const isOpen = open.has(node._id!);
  return (
    <>
      <div className={'tree-row' + (selected === node ? ' sel' : '')} style={{ paddingLeft: 4 + depth * 12 }}>
        <button className="tree-tw" aria-label={isOpen ? 'Свернуть' : 'Развернуть'} disabled={!kids.length} onClick={() => toggle(node._id!)}>
          {kids.length ? (isOpen ? '−' : '+') : ''}
        </button>
        <button className="tree-name" onClick={() => onPick(node)} title={node._path}>
          <i style={{ background: classColor(node.c) }} />
          <span>{node.n}</span>
          {kids.length > 0 && <em>{node._count! - 1}</em>}
        </button>
      </div>
      {isOpen && kids.map((k) => <TreeRow key={k._id} node={k} depth={depth + 1} open={open} toggle={toggle} selected={selected} onPick={onPick} />)}
    </>
  );
}

const fmt = (v: unknown): string => {
  if (Array.isArray(v)) return '(' + v.join(', ') + ')';
  if (v && typeof v === 'object') return 'CFrame(' + ((v as { p: number[] }).p ?? []).join(', ') + ')';
  return String(v);
};

function Inspector({ node }: { node: RNode | null }) {
  if (!node) return <div className="dim p-2">Щёлкните объект в сцене, подпись или строку в Explorer — здесь появятся его теги и атрибуты.</div>;
  const prompt = node.ch?.find((c) => c.c === 'ProximityPrompt') ?? node.ch?.flatMap((c) => c.ch ?? []).find((c) => c.c === 'ProximityPrompt');
  const primary = node.p?.PrimaryPart as string | undefined;
  const propKeys = ['Size', 'Material', 'Transparency', 'Anchored', 'CanCollide', 'Shape', 'SoundId', 'AnimationId', 'Enabled', 'Text'].filter((k) => node.p && k in node.p);
  return (
    <div className="p-2 space-y-2">
      <div>
        <div className="title text-[15px] text-[var(--amber)] break-all leading-tight">{node.n}</div>
        <div className="dim break-all">{node.c} · {node._path}</div>
      </div>
      {primary && <div><span className="dim">PrimaryPart:</span> {primary.replace('@', '')}</div>}
      {prompt && <div className="inset p-1.5"><span className="dim">ProximityPrompt:</span> «{prompt.p?.ActionText}» — {prompt.p?.ObjectText} <span className="dim">({prompt.p?.HoldDuration}s)</span></div>}
      {node.t && node.t.length > 0 && (
        <div>
          <div className="dim mb-1">CollectionService tags</div>
          <div className="flex flex-wrap gap-1">{node.t.map((t) => <span key={t} className="chip">{t}</span>)}</div>
        </div>
      )}
      {node.a && (
        <div>
          <div className="dim mb-1">Attributes</div>
          <table className="kv"><tbody>{Object.entries(node.a).map(([k, v]) => <tr key={k}><td>{k}</td><td>{fmt(v)}</td></tr>)}</tbody></table>
        </div>
      )}
      {propKeys.length > 0 && (
        <div>
          <div className="dim mb-1">Properties</div>
          <table className="kv"><tbody>{propKeys.map((k) => <tr key={k}><td>{k}</td><td>{fmt(node.p![k])}</td></tr>)}</tbody></table>
        </div>
      )}
      {node.ch && <div className="dim">Потомков: {node._count! - 1} · деталей: {countParts(node)}</div>}
    </div>
  );
}
const countParts = (n: RNode): number => (isPart(n) ? 1 : 0) + (n.ch ?? []).reduce((a, c) => a + countParts(c), 0);

const VIEWS: { label: string; name?: string; bounds?: [number[], number[]] }[] = [
  { label: 'Обзор' },
  { label: 'Лобби', name: 'LobbyRoom' },
  { label: 'Вход', name: 'TunnelEntrance' },
  { label: 'Штаб', name: 'Room_HQ' },
  { label: 'Склад', name: 'Room_Storage' },
  { label: 'Медпункт', name: 'Room_Medbay' },
  { label: 'Пыточная', name: 'Room_Torture' },
  { label: 'Опора / C4', name: 'Room_DeepSector' },
  { label: 'Затопленный зал', name: 'FloodedHall' },
  { label: 'Алтарь', name: 'SecretAltarRoom' },
  { label: 'Развилка', bounds: [[300, -32, 80], [392, 6, 160]] },
  { label: 'Эвакуация', name: 'Helicopter_UH1' },
  { label: 'Засада', name: 'AmbushClearing' },
  { label: 'Витрина', bounds: [[-180, 0, -66], [-124, 10, -58]] },
];

export default function SceneTab() {
  const holder = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const [selected, setSelected] = useState<RNode | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [layers, setLayers] = useState<Record<string, boolean>>(() => Object.fromEntries(LAYERS.map((l) => [l.id, l.on])));
  const [o, setO] = useState(() => ({ cutaway: true, labels: true, retro: true, night: true, rotate: !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches }));
  const [drawer, setDrawer] = useState<'none' | 'left' | 'right'>('none');
  const [error, setError] = useState<string | null>(null);
  const roots = useMemo(() => Object.values(scene.services), []);
  const [open, setOpen] = useState<Set<number>>(() => new Set([scene.services.Workspace._id!]));

  useEffect(() => {
    try {
      viewer.current = new Viewer(holder.current!, labelsRef.current!, { onSelect: setSelected, onHover: setHover });
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) viewer.current.setAutoRotate(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => { viewer.current?.dispose(); viewer.current = null; };
  }, []);

  const toggle = (id: number) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const pick = (n: RNode) => { viewer.current?.select(n, true, nodeBounds(n)); setSelected(n); setDrawer('none'); };
  const setOpt = (k: keyof typeof o, v: boolean) => {
    setO((s) => ({ ...s, [k]: v }));
    const vw = viewer.current;
    if (!vw) return;
    if (k === 'cutaway') vw.setCutaway(v);
    if (k === 'labels') vw.setLabels(v);
    if (k === 'retro') vw.setRetro(v);
    if (k === 'night') vw.setLightMode(v ? 'night' : 'editor');
    if (k === 'rotate') vw.setAutoRotate(v);
  };
  const goView = (v: (typeof VIEWS)[number]) => {
    const vw = viewer.current;
    if (!vw) return;
    if (!v.name) vw.select(null, false);
    if (v.bounds) return vw.focusBounds(v.bounds[0], v.bounds[1]);
    if (!v.name) return vw.resetView(true);
    const n = findByName(v.name);
    const b = n && nodeBounds(n);
    if (n && b) { vw.select(n, true, b); }
  };

  return (
    <div className="scene-tab">
      <aside className={'panel left bevel' + (drawer === 'left' ? ' open' : '')} aria-label="Explorer">
        <div className="panel-h"><span className="title">Explorer</span><span className="dim">{stats.instances} inst.</span></div>
        <div className="panel-body inset tree">
          {roots.map((r) => <TreeRow key={r._id} node={r} depth={0} open={open} toggle={toggle} selected={selected} onPick={pick} />)}
        </div>
      </aside>

      <section className="stage inset">
        <div ref={holder} className="stage-canvas" />
        <div ref={labelsRef} className="stage-labels" />
        {o.retro && <div className="crt" aria-hidden />}
        {error && <div className="stage-error bevel"><b>WebGL недоступен.</b> 3D-сцену показать не удалось ({error}). Скрипт, макет UI и манифест доступны на соседних вкладках.</div>}
        <div className="stage-top">
          <button className="btn only-narrow" onClick={() => setDrawer(drawer === 'left' ? 'none' : 'left')}>Explorer</button>
          <div className="views" role="toolbar" aria-label="Точки обзора">
            {VIEWS.map((v) => <button key={v.label} className="btn" onClick={() => goView(v)}>{v.label}</button>)}
          </div>
          <button className="btn only-narrow" onClick={() => setDrawer(drawer === 'right' ? 'none' : 'right')}>Слои</button>
        </div>
        <div className="stage-bottom">
          <span className="hint">{hover ? <b>{hover}</b> : 'ЛКМ — вращать · ПКМ — панорама · колесо — зум · клик по подписи — фокус'}</span>
          <span className="hint dim only-wide">сцена построена из вывода Luau-скрипта · {stats.parts} деталей</span>
        </div>
      </section>

      <aside className={'panel right bevel' + (drawer === 'right' ? ' open' : '')} aria-label="Вид и инспектор">
        <div className="panel-h"><span className="title">Вид</span></div>
        <div className="p-2 grid grid-cols-2 gap-x-2 gap-y-1">
          <label className="chk"><input type="checkbox" checked={o.cutaway} onChange={(e) => setOpt('cutaway', e.target.checked)} />Срез (без потолков)</label>
          <label className="chk"><input type="checkbox" checked={o.labels} onChange={(e) => setOpt('labels', e.target.checked)} />Подписи</label>
          <label className="chk"><input type="checkbox" checked={o.night} onChange={(e) => setOpt('night', e.target.checked)} />Ночной свет</label>
          <label className="chk"><input type="checkbox" checked={o.retro} onChange={(e) => setOpt('retro', e.target.checked)} />Фильтр 2003</label>
          <label className="chk col-span-2"><input type="checkbox" checked={o.rotate} onChange={(e) => setOpt('rotate', e.target.checked)} />Медленное авто-вращение в простое</label>
        </div>
        <div className="panel-h"><span className="title">Слои</span></div>
        <div className="p-2 grid grid-cols-2 gap-x-2 gap-y-1">
          {LAYERS.map((l) => (
            <label key={l.id} className="chk">
              <input type="checkbox" checked={layers[l.id]} onChange={(e) => { setLayers((s) => ({ ...s, [l.id]: e.target.checked })); viewer.current?.setLayer(l.id, e.target.checked); }} />
              {l.label}
            </label>
          ))}
        </div>
        <div className="panel-h"><span className="title">Инспектор</span>{selected && <button className="btn" onClick={() => viewer.current?.select(null, false)}>×</button>}</div>
        <div className="panel-body inset"><Inspector node={selected} /></div>
      </aside>
      {drawer !== 'none' && <button className="scrim" aria-label="Закрыть панель" onClick={() => setDrawer('none')} />}
    </div>
  );
}
