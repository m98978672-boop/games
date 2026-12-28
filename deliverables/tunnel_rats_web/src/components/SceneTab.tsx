import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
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
  if (!node) return <div className="dim p-2">Выберите объект в сцене или в Explorer — здесь появятся его теги и атрибуты.</div>;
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
  const rootRef = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const chromeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewer = useRef<Viewer | null>(null);
  const [selected, setSelected] = useState<RNode | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [layers, setLayers] = useState<Record<string, boolean>>(() => Object.fromEntries(LAYERS.map((l) => [l.id, l.on])));
  const [o, setO] = useState(() => ({ cutaway: true, labels: true, retro: true, night: true, rotate: !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches }));
  const [drawer, setDrawer] = useState<'none' | 'left' | 'right'>('none');
  const [error, setError] = useState<string | null>(null);
  const [chrome, setChrome] = useState(true);
  const [locationOpen, setLocationOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenFallback, setFullscreenFallback] = useState(false);
  const [finePointer, setFinePointer] = useState(() => window.matchMedia?.('(pointer: fine)').matches ?? false);
  const roots = useMemo(() => Object.values(scene.services), []);
  const [open, setOpen] = useState<Set<number>>(() => new Set([scene.services.Workspace._id!]));

  const clearChromeTimer = useCallback(() => {
    if (chromeTimer.current !== null) clearTimeout(chromeTimer.current);
    chromeTimer.current = null;
  }, []);
  const revealChrome = useCallback((duration = 2600) => {
    clearChromeTimer();
    setChrome(true);
    chromeTimer.current = setTimeout(() => setChrome(false), duration);
  }, [clearChromeTimer]);
  const hideChrome = useCallback(() => {
    clearChromeTimer();
    setChrome(false);
  }, [clearChromeTimer]);

  const toggleFullscreen = useCallback(async () => {
    const el = rootRef.current;
    if (!el) return;
    // Some embedded previews disallow the Fullscreen API. The fixed-position
    // fallback still gives the scene the whole available preview viewport.
    if (fullscreenFallback) {
      setFullscreenFallback(false);
      setIsFullscreen(false);
      revealChrome();
      return;
    }
    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch { /* keep the current view */ }
      return;
    }
    try {
      if (!el.requestFullscreen) throw new Error('Fullscreen API is unavailable');
      await el.requestFullscreen();
      setFullscreenFallback(false);
      setIsFullscreen(true);
    } catch {
      setFullscreenFallback(true);
      setIsFullscreen(true);
    }
    revealChrome();
  }, [revealChrome, fullscreenFallback]);

  useEffect(() => {
    revealChrome(6000);
    return () => clearChromeTimer();
  }, [revealChrome, clearChromeTimer]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const active = document.fullscreenElement === rootRef.current;
      setIsFullscreen(active);
      if (!active) {
        rootRef.current?.classList.remove('fullscreen-fallback');
        setFullscreenFallback(false);
      }
      revealChrome();
    };
    const onPointerCapability = () => setFinePointer(window.matchMedia?.('(pointer: fine)').matches ?? false);
    const onKeyDown = (event: KeyboardEvent) => {
      // SceneTab stays mounted while another tab is selected. Do not let its
      // shortcuts interfere with typing in the source or manifest tabs.
      if (!rootRef.current || rootRef.current.closest('[hidden]')) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      const key = event.key.toLowerCase();
      if (key === 'f') {
        event.preventDefault();
        void toggleFullscreen();
      } else if (key === 'h') {
        event.preventDefault();
        if (chrome) hideChrome(); else revealChrome();
      } else if (key === 'e') {
        event.preventDefault();
        setLocationOpen(false);
        setDrawer((current) => current === 'left' ? 'none' : 'left');
        hideChrome();
      } else if (key === 'v') {
        event.preventDefault();
        setLocationOpen(false);
        setDrawer((current) => current === 'right' ? 'none' : 'right');
        hideChrome();
      } else if (key === 'escape') {
        const hadContext = locationOpen || drawer !== 'none';
        setLocationOpen(false);
        setDrawer('none');
        if (!hadContext && fullscreenFallback) void toggleFullscreen();
        else hideChrome();
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    window.matchMedia?.('(pointer: fine)')?.addEventListener('change', onPointerCapability);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
      window.matchMedia?.('(pointer: fine)')?.removeEventListener('change', onPointerCapability);
    };
  }, [chrome, drawer, locationOpen, fullscreenFallback, toggleFullscreen, revealChrome, hideChrome]);

  useEffect(() => {
    if (locationOpen) {
      clearChromeTimer();
      setChrome(true);
    }
  }, [locationOpen, clearChromeTimer]);

  useEffect(() => {
    try {
      viewer.current = new Viewer(holder.current!, labelsRef.current!, {
        onSelect: (node) => {
          setLocationOpen(false);
          setSelected(node);
          setDrawer((current) => node ? 'right' : current === 'right' ? 'none' : current);
          if (node) hideChrome();
        },
        onHover: setHover,
      });
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) viewer.current.setAutoRotate(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => { viewer.current?.dispose(); viewer.current = null; };
  }, [hideChrome]);

  const toggle = (id: number) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const pick = (n: RNode) => {
    viewer.current?.select(n, true, nodeBounds(n));
    setSelected(n);
    setDrawer('none');
    setLocationOpen(false);
    hideChrome();
  };
  const toggleDrawer = (next: 'left' | 'right') => {
    setLocationOpen(false);
    setDrawer((current) => current === next ? 'none' : next);
    hideChrome();
  };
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
    if (v.bounds) vw.focusBounds(v.bounds[0], v.bounds[1]);
    else if (!v.name) vw.resetView(true);
    else {
      const n = findByName(v.name);
      const b = n && nodeBounds(n);
      if (n && b) vw.select(n, true, b);
    }
    setLocationOpen(false);
    hideChrome();
  };

  const moveCursor = (ev: ReactPointerEvent<HTMLDivElement>) => {
    const cursor = cursorRef.current;
    const root = rootRef.current;
    if (cursor && root) {
      const r = root.getBoundingClientRect();
      cursor.style.transform = `translate3d(${ev.clientX - r.left}px, ${ev.clientY - r.top}px, 0)`;
      cursor.classList.add('is-visible');
      const target = ev.target;
      const interactive = target instanceof Element && !!target.closest('button, input, label, .lbl');
      cursor.classList.toggle('is-pointer', interactive);
    }
    if (root && drawer === 'none' && !locationOpen && ev.clientY - root.getBoundingClientRect().top < 72) revealChrome();
  };
  const clearCursor = () => {
    cursorRef.current?.classList.remove('is-visible', 'is-grabbing');
  };
  const pointerDown = (ev: ReactPointerEvent<HTMLDivElement>) => {
    if (ev.target instanceof Element && ev.target.closest('canvas')) cursorRef.current?.classList.add('is-grabbing');
  };
  const pointerUp = () => cursorRef.current?.classList.remove('is-grabbing');

  return (
    <div
      ref={rootRef}
      className={'scene-tab' + (finePointer ? ' fine-pointer' : '') + (isFullscreen ? ' is-fullscreen' : '') + (fullscreenFallback ? ' fullscreen-fallback' : '')}
      onPointerMove={moveCursor}
      onPointerEnter={moveCursor}
      onPointerLeave={clearCursor}
      onPointerDown={pointerDown}
      onPointerUp={pointerUp}
      onPointerCancel={pointerUp}
    >
      <section className="stage inset" aria-label="3D-сцена Tunnel Rats">
        <div ref={holder} className="stage-canvas" />
        <div ref={labelsRef} className="stage-labels" />
        {o.retro && <div className="crt" aria-hidden />}
        {error && <div className="stage-error bevel"><b>WebGL недоступен.</b> 3D-сцену показать не удалось ({error}). Скрипт, макет UI и манифест доступны на соседних вкладках.</div>}
        {chrome && (
          <div className="stage-top scene-toolbar" onFocus={() => { clearChromeTimer(); setChrome(true); }} onBlur={() => revealChrome()}>
            <button className="btn" title="Explorer (E)" onClick={() => toggleDrawer('left')}>Explorer</button>
            <div className="location-wrap">
              <button className="btn" aria-expanded={locationOpen} title="Точки обзора" onClick={() => { setLocationOpen((value) => !value); revealChrome(10000); }}>Локации</button>
              {locationOpen && (
                <div className="location-menu bevel" role="menu" aria-label="Точки обзора">
                  {VIEWS.map((v) => <button key={v.label} className="btn" role="menuitem" onClick={() => goView(v)}>{v.label}</button>)}
                </div>
              )}
            </div>
            <button className="btn" title="Вид, слои и инспектор (V)" onClick={() => toggleDrawer('right')}>Вид и слои</button>
            <button className="btn primary" title="Полный экран (F)" aria-pressed={isFullscreen} onClick={() => { void toggleFullscreen(); revealChrome(); }}>{isFullscreen ? 'Свернуть' : 'Полный экран'}</button>
          </div>
        )}
        {(chrome || hover) && drawer === 'none' && (
          <div className="stage-bottom">
            <span className="hint">{hover ? <b>{hover}</b> : chrome ? 'ЛКМ — вращать · ПКМ — панорама · колесо — зум · меню — у верхнего края' : null}</span>
            {chrome && <span className="hint dim only-wide">F — полный экран · E — Explorer · V — вид · H — скрыть меню</span>}
          </div>
        )}
      </section>

      {drawer === 'left' && (
        <aside className="panel left bevel open" aria-label="Explorer">
          <div className="panel-h"><span className="title">Explorer</span><span className="dim">{stats.instances} inst.</span><button className="btn panel-close" aria-label="Закрыть Explorer" onClick={() => setDrawer('none')}>×</button></div>
          <div className="panel-body inset tree">
            {roots.map((r) => <TreeRow key={r._id} node={r} depth={0} open={open} toggle={toggle} selected={selected} onPick={pick} />)}
          </div>
        </aside>
      )}

      {drawer === 'right' && (
        <aside className="panel right bevel open" aria-label="Вид и инспектор">
          <div className="panel-h"><span className="title">Вид</span><button className="btn panel-close" aria-label="Закрыть панель вида" onClick={() => setDrawer('none')}>×</button></div>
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
          <div className="panel-h"><span className="title">Инспектор</span>{selected && <button className="btn" aria-label="Очистить выбор" onClick={() => { viewer.current?.select(null, false); setSelected(null); }}>×</button>}</div>
          <div className="panel-body inset"><Inspector node={selected} /></div>
        </aside>
      )}
      {drawer !== 'none' && <button className="scrim" aria-label="Закрыть панель" onClick={() => setDrawer('none')} />}
      <div ref={cursorRef} className="scene-cursor" aria-hidden="true"><span className="scene-cursor-ring" /><span className="scene-cursor-dot" /></div>
    </div>
  );
}
