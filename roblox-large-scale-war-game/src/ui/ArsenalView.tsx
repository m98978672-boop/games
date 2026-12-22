import { useEffect, useMemo, useState } from 'react';
import { FACTIONS, type Team } from '../data/factions';
import { STRUCTS } from '../data/structures';
import { CLASSES, CLASS_IDS, VEH, VEHICLES, type ClassId } from '../data/vehicles';
import { CAT_NAME, W, WEAPONS, type WeaponCat } from '../data/weapons';
import type { Engine } from '../game/engine';
import { Btn, Thumb, money } from './bits';

type Kind = 'veh' | 'gun' | 'str';
const KINDS: [Kind, string][] = [['veh', 'Техника'], ['gun', 'Оружие'], ['str', 'Постройки']];

function Facts({ rows }: { rows: [string, string | number][] }) {
  return <dl className="text-[20px] leading-tight">{rows.map(([a, b]) => <div key={a} className="flex justify-between gap-3 border-b-2 border-ink/15 py-1"><dt>{a}</dt><dd className="num text-right">{b}</dd></div>)}</dl>;
}

/** Все машины, стволы и постройки: крутите камерой, стреляйте, взрывайте */
export function ArsenalView({ e, onClose }: { e: Engine; onClose: () => void }) {
  const [kind, setKind] = useState<Kind>('veh');
  const [team, setTeam] = useState<Team>(0);
  const [cls, setCls] = useState<ClassId | 'all'>('all');
  const [cat, setCat] = useState<WeaponCat | 'all'>('all');
  const [key, setKey] = useState('g-mbt-6');
  const list = useMemo(() => {
    if (kind === 'veh') return VEHICLES.filter((v) => v.f === team && (cls === 'all' || v.cls === cls)).map((v) => ({ key: v.id, name: v.name }));
    if (kind === 'gun') return WEAPONS.filter((w) => (w.f === undefined || w.f === team) && (cat === 'all' || w.cat === cat)).map((w) => ({ key: `w:${w.id}`, name: w.name.replace(/^.*«|».*$/g, '') }));
    return STRUCTS.map((s) => ({ key: s.id, name: s.name }));
  }, [kind, team, cls, cat]);
  const cats = useMemo(() => [...new Set(WEAPONS.filter((w) => w.f === undefined || w.f === team).map((w) => w.cat))], [team]);

  useEffect(() => { e.openArsenal(true); return () => e.openArsenal(false); }, [e]);
  useEffect(() => { e.arsenal.show(key, team); }, [e, key, team]);
  useEffect(() => { if (!list.some((i) => i.key === key) && list.length) setKey(list[Math.min(list.length - 1, 0)].key); }, [list, key]);

  const v = VEH[key], w = key.startsWith('w:') ? W[key.slice(2)] : undefined, s = STRUCTS.find((x) => x.id === key), armed = !!(v?.w.length || w || s?.w.length);
  const fire = v ? W[v.w[0]] : w ?? (s?.w[0] ? W[s.w[0]] : undefined);

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col-reverse gap-2 p-2 sm:p-4 lg:flex-row lg:justify-between">
      <section className="pane pointer-events-auto flex max-h-[46dvh] flex-col p-3 lg:max-h-none lg:w-[372px]" aria-label="Список">
        <div className="mb-2 flex gap-1" role="tablist" aria-label="Раздел">{KINDS.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={kind === k} className="tab flex-1 justify-center" onClick={() => setKind(k)}>{n}</button>)}</div>
        <div className="mb-2 flex gap-1">{FACTIONS.map((f, i) => <button key={f.id} type="button" aria-pressed={team === i} className="tab flex-1 justify-center" onClick={() => setTeam(i as Team)}><span className="h-3 w-3" style={{ background: f.ui.base }} />{f.name}</button>)}</div>
        {kind !== 'str' && (
          <label className="mb-2 flex items-center gap-2 text-[20px]">Класс
            {kind === 'veh'
              ? <select className="field flex-1" value={cls} onChange={(x) => setCls(x.target.value as ClassId | 'all')}><option value="all">Вся техника</option>{CLASS_IDS.map((c) => <option key={c} value={c}>{CLASSES[c].pl}</option>)}</select>
              : <select className="field flex-1" value={cat} onChange={(x) => setCat(x.target.value as WeaponCat | 'all')}><option value="all">Всё оружие</option>{cats.map((c) => <option key={c} value={c}>{CAT_NAME[c]}</option>)}</select>}
          </label>
        )}
        <ul className="slots slots-3 min-h-0 flex-1 content-start overflow-y-auto pr-1">
          {list.map((i) => (
            <li key={i.key}><button type="button" className="cell" aria-pressed={key === i.key} onClick={() => setKey(i.key)}><span className="h-[58px] w-full"><Thumb e={e} k={i.key} t={team} /></span><span className="block w-full truncate text-[17px] leading-none">{i.name}</span></button></li>
          ))}
        </ul>
      </section>

      <div className="pointer-events-auto hidden self-end pb-2 lg:flex lg:gap-2">
        <Btn disabled={!armed} onClick={() => { e.audio.start(); e.arsenal.act('fire'); if (fire) e.audio.shot(fire, 6); }}>Выстрел</Btn>
        <Btn disabled={!armed} onClick={() => { e.arsenal.act('reload'); if (fire) e.audio.reload(fire.reload); }}>Перезарядка</Btn>
        <Btn onClick={() => { e.audio.start(); e.arsenal.act('boom'); e.audio.boom(2, 10); }}>Подорвать</Btn>
      </div>

      <section className="pane pointer-events-auto p-3 lg:w-[326px] lg:self-start lg:p-4" aria-label="Описание">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[26px] font-bold leading-[0.95] lg:text-[32px]">{v ? `«${v.name}»` : w?.name ?? s?.name}</h2>
            <p className="text-[20px]">{v ? `${CLASSES[v.cls].name}, ${FACTIONS[v.f].name}` : w ? CAT_NAME[w.cat] : s?.note}</p>
          </div>
          <Btn icon="close" className="btn-sm" aria-label="Закрыть арсенал" onClick={onClose} />
        </div>
        <div className="mt-2 flex gap-1 lg:hidden">
          <Btn className="btn-sm flex-1" disabled={!armed} onClick={() => e.arsenal.act('fire')}>Выстрел</Btn>
          <Btn className="btn-sm flex-1" disabled={!armed} onClick={() => e.arsenal.act('reload')}>Перезарядка</Btn>
          <Btn className="btn-sm flex-1" onClick={() => e.arsenal.act('boom')}>Подорвать</Btn>
        </div>
        <div className="mt-3 max-lg:hidden">
          {v && <><Facts rows={[['Цена', money(v.cost)], ['Прочность', v.hp], ['Броня', `${v.armor} мм`], ['Скорость', `${Math.round(v.speed * 3.6)} км/ч`], ['Сборка на заводе', `${v.build} с`]]} /><ul className="mt-3 text-[20px] leading-tight">{v.w.map((x) => <li key={x}>{W[x].name}</li>)}</ul></>}
          {w && <Facts rows={[...(w.f !== undefined ? [['Цена', money(w.cost)] as [string, string]] : []), ['Урон', w.pellets > 1 ? `${w.dmg} × ${w.pellets}` : w.dmg], ['Пробитие', `${w.pen} мм`], ...(w.splash ? [['Радиус взрыва', `${w.splash} м`] as [string, string]] : []), ['Темп', `${w.rpm} в минуту`], ['Боезапас', w.mag], ['Перезарядка', `${w.reload} с`], ['Дальность', `${w.range} м`], ['Цели', w.tgt === 'a' ? 'воздух' : w.tgt === 'g' ? 'земля' : 'земля и воздух']]} />}
          {s && <Facts rows={[['Цена', money(s.cost)], ['Прочность', s.hp], ['Броня', `${s.armor} мм`], ...(s.w[0] ? [['Оружие', W[s.w[0]].name] as [string, string]] : [])]} />}
        </div>
      </section>
    </div>
  );
}
