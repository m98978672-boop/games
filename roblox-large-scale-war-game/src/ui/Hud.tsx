import { useEffect, useRef, useState } from 'react';
import { FACTIONS, type Team } from '../data/factions';
import { STRUCTS, structLimit } from '../data/structures';
import { W } from '../data/weapons';
import type { Engine } from '../game/engine';
import { cn } from '../utils/cn';
import { Bar, Btn, Thumb, clock, money, useSnap } from './bits';

const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** Быстрый чат: сообщение + команда стороне */
const QC = ['Атака! За мной!', 'Отступаем всей командой!', 'Нужна поддержка!', 'ПВО сюда, срочно!', 'Груз — на склад!', 'Спасибо!', 'Все в машины!', 'Танк справа!'];

function Score({ e }: { e: Engine }) {
  const s = useSnap(e);
  const half = (t: Team) => (
    <div className={cn('min-w-0 flex-1', t && 'text-right')}>
      <div className={cn('flex items-baseline gap-2', t && 'flex-row-reverse')}>
        <span className="text-[19px] font-bold leading-none sm:text-[22px]" style={{ color: FACTIONS[t].ui.deep }}>{FACTIONS[t].name}</span>
        <span className="num text-[20px] leading-none sm:text-[24px]">{Math.ceil(s.hq[t] * 100)}%</span>
      </div>
      <Bar v={s.hq[t]} color={FACTIONS[t].ui.base} className={cn('mt-1 h-4', t && 'flip')} />
      <div className={cn('mt-1 flex gap-[3px]', t && 'justify-end')} role="img" aria-label={`Цело зданий: ${s.blocks[t].filter(Boolean).length} из 5`}>
        {s.blocks[t].map((ok, i) => <span key={i} className="h-[7px] w-4" style={{ background: ok ? FACTIONS[t].ui.base : 'transparent', boxShadow: 'inset 0 0 0 2px var(--ink)' }} />)}
      </div>
    </div>
  );
  return (
    <div className="pane pointer-events-auto absolute left-1/2 top-2 w-[min(620px,calc(100vw-16px))] -translate-x-1/2 px-3 py-2 sm:top-3 sm:px-4">
      <div className="flex items-start gap-3 sm:gap-5">
        {half(0)}
        <div className="text-center leading-none"><p className="num text-[24px] sm:text-[30px]">{clock(s.t)}</p><p className="mt-1 whitespace-nowrap text-[16px] sm:text-[18px]">{s.raidIn > 0 && s.raidIn < 60 ? `Налёт ${clock(s.raidIn)}` : `Война ${s.war}`}</p></div>
        {half(1)}
      </div>
      {s.team !== null && <p className="mt-1 border-t-2 border-ink/20 pt-1 text-center text-[18px] leading-tight sm:text-[20px]"><span className="num text-[22px]">{money(s.budget[s.team])}</span> в казне, транш {money(s.fundSum)} через {clock(s.fundIn)}</p>}
    </div>
  );
}

function Feed({ e }: { e: Engine }) {
  const s = useSnap(e);
  return (
    <ul className="absolute left-2 top-[128px] hidden max-w-[380px] flex-col items-start gap-1 text-[18px] leading-tight sm:flex lg:left-4 lg:top-4" aria-live="polite">
      {s.feed.filter((f) => s.t - f.t < 9 && s.t >= f.t).map((f) => (
        <li key={f.id} className={cn('bg-ink/75 px-2 py-1 text-pale', f.me && 'shadow-[inset_4px_0_0_#d9c188]')}>
          {f.text ?? <>{f.a && <b style={{ color: f.at !== undefined ? FACTIONS[f.at].ui.soft : undefined }}>{f.a}</b>}{f.a ? ' уничтожает ' : 'Потерян '}<b style={{ color: FACTIONS[f.bt!].ui.soft }}>{f.b}</b></>}
        </li>
      ))}
    </ul>
  );
}

function UnitPanel({ e }: { e: Engine }) {
  const s = useSnap(e), u = s.unit!, hp = u.hp / u.max, n = 20;
  return (
    <div className="pane pointer-events-auto absolute bottom-[150px] left-1/2 w-[min(430px,calc(100vw-20px))] -translate-x-1/2 px-3 py-2 sm:bottom-4">
      <div className="flex items-baseline justify-between gap-3 text-[20px] leading-none">
        <span className="truncate font-bold">{u.name}</span>
        <span className="num whitespace-nowrap">{u.fm === 'w' ? '' : `${Math.round(u.speed)} км/ч`}{u.fm === 'h' || u.fm === 'p' ? `, ${Math.round(u.alt)} м` : ''}</span>
      </div>
      <div className="mt-2 flex gap-[2px]" role="meter" aria-label="Прочность" aria-valuemin={0} aria-valuemax={u.max} aria-valuenow={Math.round(u.hp)}>
        {Array.from({ length: n }, (_, i) => <span key={i} className="h-3 flex-1" style={{ background: i / n < hp ? (hp < 0.3 ? 'var(--rust)' : 'var(--moss)') : 'rgb(31 36 32 / .22)' }} />)}
      </div>
      <div className="mt-2 flex gap-2">
        {u.ws.map((w, i) => (
          <button key={i} type="button" className="cell relative h-[62px] flex-1 flex-row! items-center gap-2 px-2 text-left" aria-pressed={u.wi === i} onClick={() => e.selectWeapon(i)}>
            <span className="h-10 w-12 shrink-0"><Thumb e={e} k={`w:${w.id}`} t={(s.team ?? 0) as Team} /></span>
            <span className="min-w-0"><span className="num block text-[24px] leading-none">{w.rl < 1 ? `${Math.round(w.rl * 100)}%` : w.ammo}</span><span className="block truncate text-[16px] leading-none">{W[w.id].name.replace(/^.*«|».*$/g, '')}</span></span>
            {w.rl < 1 && <span className="absolute inset-x-1 bottom-1 h-[5px] origin-left bg-rust" style={{ transform: `scaleX(${w.rl})` }} />}
          </button>
        ))}
      </div>
    </div>
  );
}

const HELP: Record<string, [string, string][]> = {
  w: [['W A S D', 'идти'], ['Мышь', 'целиться'], ['Левая кнопка', 'огонь'], ['Правая кнопка, Q и E', 'повернуть камеру'], ['Shift, пробел', 'бег, прыжок']],
  g: [['W A S D', 'ехать'], ['Мышь', 'навести башню'], ['Левая кнопка', 'огонь'], ['1 2 3', 'сменить оружие'], ['Правая кнопка', 'повернуть камеру']],
  h: [['W A S D', 'лететь и поворачивать'], ['Пробел, Shift', 'выше, ниже'], ['Мышь', 'целиться'], ['1 2 3', 'сменить оружие'], ['Правая кнопка', 'повернуть камеру']],
  p: [['Мышь', 'самолёт летит за курсором'], ['W и S', 'тяга'], ['Левая кнопка', 'огонь'], ['1 2 3', 'сменить оружие'], ['Пробел', 'ложные цели и набор высоты']],
};
function Help({ kind }: { kind: string }) {
  return (
    <dl className="absolute bottom-4 left-4 hidden grid-cols-[auto_auto] gap-x-4 gap-y-1 bg-ink/75 px-3 py-2 text-[18px] leading-tight text-pale lg:grid">
      {(HELP[kind] ?? HELP.g).concat([['R', 'перезарядка'], ['C', 'осмотр поля боя'], ['B', 'стройка']]).map(([k, v]) => <div key={k} className="contents"><dt className="font-bold">{k}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}

function BuildBar({ e }: { e: Engine }) {
  const s = useSnap(e), team = s.team as Team, cur = STRUCTS.find((x) => x.id === s.build);
  return (
    <section className="pane pointer-events-auto absolute inset-x-2 bottom-2 px-3 py-2 sm:bottom-4 lg:inset-x-auto lg:left-1/2 lg:w-[1010px] lg:-translate-x-1/2" aria-label="Стройка">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-[20px] leading-tight">{cur ? <><b>{cur.name}</b>. {s.buildErr ? <span className="text-rust">{s.buildErr}</span> : `${cur.note}. Щёлкните по земле, R поворачивает.`}</> : 'Выберите постройку'}</p>
        <Btn className="btn-sm" icon="close" aria-label="Закончить стройку" onClick={() => e.selectBuild(null)} />
      </div>
      <ul className="flex gap-1 overflow-x-auto pb-1">
        {STRUCTS.map((x) => {
          const n = s.structs[x.id] ?? 0, m = structLimit(x, s.people);
          return (
            <li key={x.id}>
              <button type="button" className="cell w-[78px]" aria-pressed={s.build === x.id} title={x.name} aria-label={`${x.name}, ${money(x.cost)}, стоит ${n} из ${m}`} onClick={() => e.selectBuild(x.id)}>
                <span className="h-[46px] w-full"><Thumb e={e} k={x.id} t={team} /></span>
                <span className={cn('num text-[17px] leading-none', x.cost > s.budget[team] && 'text-rust')}>{Math.round(x.cost / 1000)} тыс.</span>
                <span className={cn('num text-[15px] leading-none', n >= m && 'text-rust')}>{n}/{m}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Stick({ e }: { e: Engine }) {
  const [p, setP] = useState({ x: 0, y: 0 }), id = useRef(-1), box = useRef<HTMLDivElement>(null);
  const move = (ev: React.PointerEvent) => {
    if (ev.pointerId !== id.current) return;
    const b = box.current!.getBoundingClientRect(); let x = (ev.clientX - b.left - b.width / 2) / 48, y = (ev.clientY - b.top - b.height / 2) / 48; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    e.stick = { x, y }; setP(e.stick);
  };
  const end = () => { id.current = -1; e.stick = { x: 0, y: 0 }; setP(e.stick); };
  return (
    <div ref={box} className="pointer-events-auto absolute bottom-4 left-4 h-[124px] w-[124px] touch-none bg-ink/35 shadow-[inset_0_0_0_3px_var(--ink)]" onPointerDown={(ev) => { id.current = ev.pointerId; ev.currentTarget.setPointerCapture(ev.pointerId); move(ev); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end} aria-hidden="true">
      <span className="absolute left-1/2 top-1/2 h-12 w-12 bg-field shadow-[inset_3px_3px_0_var(--hi),inset_-3px_-3px_0_var(--lo),0_0_0_3px_var(--ink)]" style={{ transform: `translate(calc(-50% + ${p.x * 40}px), calc(-50% + ${p.y * 40}px))` }} />
    </div>
  );
}
function Hold({ on, label, className }: { on: (b: boolean) => void; label: string; className?: string }) {
  return <button type="button" className={cn('btn touch-none select-none', className)} onPointerDown={() => on(true)} onPointerUp={() => on(false)} onPointerLeave={() => on(false)} onContextMenu={(e) => e.preventDefault()}>{label}</button>;
}

export function Hud({ e, onOrder, ordering, onExit }: { e: Engine; onOrder: () => void; ordering: boolean; onExit: () => void }) {
  const s = useSnap(e), mini = useRef<HTMLCanvasElement>(null), cross = useRef<HTMLDivElement>(null), lock = useRef<HTMLDivElement>(null), [help, setHelp] = useState(true), [qc, setQc] = useState(false), kind = s.unit?.fm;
  useEffect(() => { e.setMini(mini.current); e.setOverlay(cross.current, lock.current); return () => { e.setMini(null); e.setOverlay(null, null); }; }, [e]);
  useEffect(() => { setHelp(true); const t = setTimeout(() => setHelp(false), 14000); return () => clearTimeout(t); }, [kind]);
  const alive = !!s.unit, play = s.mode === 'unit' && alive, build = s.mode === 'build';
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div ref={cross} className="cross" aria-hidden="true"><i /><i /><i /><i /><b /></div>
      <div ref={lock} className="lockbox" aria-hidden="true"><i /><i /><i /><i /><b /></div>
      <Score e={e} />
      <Feed e={e} />

      <div className="absolute right-2 top-[128px] flex flex-col items-end gap-2 sm:right-4 lg:top-4">
        <canvas ref={mini} width={210} height={210} className="px h-[104px] w-[104px] border-[3px] border-ink sm:h-[190px] sm:w-[190px] lg:h-[210px] lg:w-[210px]" aria-label="Карта: линия фронта и техника" role="img" />
        {!ordering && (
          <div className="pointer-events-auto grid grid-cols-1 gap-1 sm:w-[190px] lg:w-[210px]">
            {!alive && <Btn tone={s.team ? 'team1' : 'team0'} icon="tank" onClick={onOrder}>Заказ</Btn>}
            {!build && <Btn icon="hammer" onClick={() => e.selectBuild('taa')}><span className="max-sm:sr-only">Стройка</span></Btn>}
            {alive && !build && <Btn icon="eye" onClick={() => e.toggleObserve()}><span className="max-sm:sr-only">{play ? 'Осмотр поля' : 'Вернуться в бой'}</span></Btn>}
            {alive && !build && <Btn icon="car" onClick={() => e.toggleRide()}><span className="max-sm:sr-only">Сесть/Выйти</span></Btn>}
            {alive && !build && <Btn icon="tank" onClick={() => e.quitUnit()}><span className="max-sm:sr-only">Другой заказ</span></Btn>}
            {s.team !== null && (
              <div className="relative">
                {qc && (
                  <ul className="absolute bottom-full right-0 mb-1 flex w-[230px] flex-col gap-1" aria-label="Быстрый чат">
                    {QC.map((m, i) => (
                      <li key={i}><Btn className="btn-sm w-full text-left" onClick={() => { e.quickChat(i); setQc(false); }}>{m}</Btn></li>
                    ))}
                  </ul>
                )}
                <Btn className="btn-sm" icon="chat" aria-pressed={qc} onClick={() => setQc((v) => !v)}><span className="max-sm:sr-only">Быстрый чат</span></Btn>
              </div>
            )}
            <div className="flex justify-end gap-1">
              <Btn className="btn-sm" icon="pix" aria-label="Крупные пиксели" aria-pressed={s.pixel > 1} onClick={() => e.setPixel(s.pixel > 1 ? 1 : 3)} />
              <Btn className="btn-sm max-sm:hidden" icon="help" aria-label="Управление" aria-pressed={help} onClick={() => setHelp((h) => !h)} />
              <Btn className="btn-sm" icon={s.muted ? 'mute' : 'sound'} aria-label={s.muted ? 'Включить звук' : 'Выключить звук'} onClick={() => e.setMuted(!s.muted)} />
              <Btn className="btn-sm" icon="exit" aria-label="Выйти в меню" onClick={onExit} />
            </div>
          </div>
        )}
      </div>

      {s.note && <p className="absolute left-1/2 top-[132px] -translate-x-1/2 bg-ink/85 px-4 py-2 text-center text-[21px] leading-tight text-pale sm:top-[150px]" role="status">{s.note}</p>}
      {s.lock && play && <p className="absolute left-1/2 top-[62%] -translate-x-1/2 whitespace-nowrap bg-ink/75 px-2 text-[18px] text-pale">{s.lock.name}, {s.lock.dist} м</p>}
      {play && !coarse && help && <Help kind={kind ?? 'g'} />}
      {alive && !build && <UnitPanel e={e} />}
      {build && <BuildBar e={e} />}
      {coarse && !ordering && !build && <Stick e={e} />}
      {coarse && play && (
        <div className="pointer-events-auto absolute bottom-4 right-4 flex items-end gap-2">
          {(kind === 'h' || kind === 'p' || kind === 'w') && <div className="flex flex-col gap-2"><Hold label={kind === 'w' ? 'Прыжок' : 'Выше'} on={(b) => { e.btn.up = b; }} />{kind !== 'w' && <Hold label="Ниже" on={(b) => { e.btn.down = b; }} />}</div>}
          <Hold label="Огонь" className="h-[92px] w-[92px] bg-rust! text-pale!" on={(b) => { e.btn.fire = b; }} />
        </div>
      )}

      {s.phase === 'end' && s.winner !== null && (
        <div className="absolute inset-0 grid place-items-center bg-ink/35 p-4">
          <section className="pane pointer-events-auto w-[min(560px,100%)] p-5 text-center sm:p-7" role="alert">
            <h2 className="title text-[44px] leading-[0.9] sm:text-[64px]" style={{ color: FACTIONS[s.winner].ui.deep }}>Победа {FACTIONS[s.winner].gen}</h2>
            <p className="mt-2 text-[22px]">Штаб {FACTIONS[s.winner ? 0 : 1].gen} взорван за {clock(s.t)}.</p>
            <dl className="mx-auto mt-4 grid max-w-[420px] grid-cols-[1fr_auto_1fr] items-baseline gap-x-4 gap-y-1 text-[20px]">
              {([['Уничтожено', s.kills], ['Потеряно', s.lost], ['Получено денег', s.got]] as [string, [number, number]][]).map(([n, v]) => <div key={n} className="contents"><dd className="num text-right">{n.includes('денег') ? money(v[0]) : v[0]}</dd><dt>{n}</dt><dd className="num text-left">{n.includes('денег') ? money(v[1]) : v[1]}</dd></div>)}
            </dl>
            {s.me && <p className="mt-3 text-[20px]">На вашем счету {s.me.kills}, погибли {s.me.deaths} раз.</p>}
            <p className="mt-3 text-[20px]">Новая война через {s.restart} с</p>
          </section>
        </div>
      )}
    </div>
  );
}
