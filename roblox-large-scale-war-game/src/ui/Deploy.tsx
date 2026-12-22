import { useMemo, useState } from 'react';
import { GROUPS, GROUP_IDS, RULES, type GroupId, type Team } from '../data/factions';
import { CLASSES, VEH, vehiclesOf } from '../data/vehicles';
import { CAT_NAME, W, infantryOf } from '../data/weapons';
import type { Engine } from '../game/engine';
import type { Wish } from '../game/sim';
import { cn } from '../utils/cn';
import { Bar, Btn, Icon, Thumb, clock, money, useSnap } from './bits';

type Tab = 'inf' | GroupId;
const PLACES: { id: Wish['at']; name: string }[] = [{ id: 'front', name: 'Передовая' }, { id: 'base', name: 'База' }, { id: 'post', name: 'Точка высадки' }];

function Row({ a, b }: { a: string; b: string | number }) {
  return <div className="flex items-baseline justify-between gap-3 border-b-2 border-ink/15 py-[3px]"><dt>{a}</dt><dd className="num text-right">{b}</dd></div>;
}

export function Deploy({ e, onClose }: { e: Engine; onClose: () => void }) {
  const s = useSnap(e), team = s.team as Team;
  const [tab, setTab] = useState<Tab>('inf');
  const [pick, setPick] = useState<string>(infantryOf(team).find((w) => w.id.includes('-ar'))!.id);
  const [at, setAt] = useState<Wish['at']>('front');
  const items = useMemo(() => (tab === 'inf' ? infantryOf(team).filter((w) => w.cat !== 'pistol' && w.cat !== 'grenade').map((w) => ({ id: w.id, key: `inf:${w.id}`, name: w.name.replace(/^.*«|».*$/g, ''), cost: w.cost + RULES.soldierBase })) : vehiclesOf(team).filter((v) => v.group === tab).map((v) => ({ id: v.id, key: v.id, name: v.name, cost: v.cost }))), [tab, team]);
  const inf = tab === 'inf', cur = items.find((i) => i.id === pick) ?? items[0], budget = s.budget[team], me = s.me!, wait = me.state;
  const v = inf ? undefined : VEH[cur.id], w = inf ? W[cur.id] : undefined, full = !inf && s.used[tab as GroupId] >= s.lim[tab as GroupId], poor = cur.cost > budget;
  const busy = wait === 'order' || wait === 'money' || wait === 'dead';
  const wishName = me.wish ? (me.wish.kind === 'veh' ? VEH[me.wish.id].name : W[me.wish.id].name) : '';

  return (
    <section className="pane pointer-events-auto absolute inset-x-2 bottom-2 top-[112px] flex flex-col overflow-hidden sm:inset-x-auto sm:bottom-6 sm:left-6 sm:top-[124px] sm:w-[min(880px,calc(100vw-48px))]" aria-label="Заказ техники и бойцов">
      <header className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
        <h2 className="title text-[30px] leading-none">Заказ</h2>
        <p className="ml-auto text-right text-[19px] leading-tight"><span className="num text-[24px]">{money(budget)}</span><span className="hidden sm:inline">, ещё {money(s.fundSum)} через {clock(s.fundIn)}</span></p>
        <Btn icon="close" className="btn-sm" aria-label="Закрыть и смотреть бой" onClick={onClose} />
      </header>

      <div className="flex gap-1 overflow-x-auto px-4 pb-2" role="tablist" aria-label="Род войск">
        {(['inf', ...GROUP_IDS] as Tab[]).map((g) => (
          <button key={g} role="tab" type="button" aria-selected={tab === g} className="tab" onClick={() => setTab(g)}>
            {g === 'inf' ? 'Пехота' : GROUPS[g].name}
            {g !== 'inf' && <span className={cn('num', s.used[g] >= s.lim[g] && 'text-rust')}>{s.used[g]}/{s.lim[g]}</span>}
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] gap-3 px-4 pb-4 sm:grid-cols-[minmax(0,1fr)_292px] sm:grid-rows-1">
        <ul className="slots min-h-0 content-start overflow-y-auto pr-1">
          {items.map((i) => (
            <li key={i.id}>
              <button type="button" aria-pressed={cur.id === i.id} className="cell" onClick={() => setPick(i.id)}>
                <span className="h-[62px] w-full"><Thumb e={e} k={i.key} t={team} /></span>
                <span className="block w-full truncate text-[18px] leading-none">{i.name}</span>
                <span className={cn('num text-[17px] leading-none', i.cost > budget && 'text-rust')}>{money(i.cost)}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="flex min-h-0 flex-col gap-2 overflow-y-auto border-t-[3px] border-ink/25 pt-3 sm:border-l-[3px] sm:border-t-0 sm:pl-4 sm:pt-0">
          {busy ? (
            <div className="flex flex-1 flex-col justify-center gap-3 text-[21px] leading-tight" role="status">
              {wait === 'order' && <><p>{me.wish?.kind === 'veh' ? 'Завод собирает' : 'Боец получает оружие'}: <b>{wishName}</b></p><Bar v={1 - me.wait / me.total} color="var(--moss)" className="h-5" /><Btn onClick={() => e.cancel()}>Отменить, деньги вернутся</Btn></>}
              {wait === 'money' && <><p>На <b>{wishName}</b> не хватает {money(Math.max(0, (me.wish?.cost ?? 0) - budget))}.</p><p>Заказ оплатится сам, когда придёт транш: {clock(s.fundIn)}.</p><Btn onClick={() => e.cancel()}>Выбрать дешевле</Btn></>}
              {wait === 'dead' && <p>Вы погибли. Новый заказ через {Math.ceil(Math.max(0, me.wait))} с.</p>}
            </div>
          ) : (
            <>
              <div className="flex gap-3 sm:block">
                <div className="slot h-[84px] w-[110px] shrink-0 sm:h-[150px] sm:w-full"><Thumb e={e} k={cur.key} t={team} size={inf ? 96 : 128} /></div>
                <div className="min-w-0 sm:mt-2">
                  <h3 className="text-[25px] font-bold leading-none">{v ? `«${v.name}»` : w!.name}</h3>
                  <p className="text-[19px]">{v ? CLASSES[v.cls].name : CAT_NAME[w!.cat]}</p>
                </div>
              </div>
              <dl className="hidden text-[19px] leading-tight sm:block">
                {v && <><Row a="Прочность" b={v.hp} /><Row a="Броня" b={`${v.armor} мм`} /><Row a="Скорость" b={`${Math.round(v.speed * 3.6)} км/ч`} /><Row a="Сборка" b={`${v.build} с`} />{v.heal > 0 && <Row a="Ремонт рядом" b={`${v.heal} в секунду`} />}</>}
                {w && <><Row a="Урон" b={w.pellets > 1 ? `${w.dmg} × ${w.pellets}` : w.dmg} /><Row a="Дальность" b={`${w.range} м`} /><Row a="Магазин" b={w.mag} /><Row a="Перезарядка" b={`${w.reload} с`} /></>}
              </dl>
              {v && <ul className="hidden text-[19px] leading-tight sm:block">{v.w.map((x) => <li key={x}>{W[x].name}</li>)}</ul>}
              {inf && (
                <fieldset className="flex flex-wrap gap-1">
                  <legend className="mb-1 text-[19px]">Где высадиться</legend>
                  {PLACES.filter((p) => p.id !== 'post' || s.structs.post).map((p) => <button key={p.id} type="button" className="tab" aria-pressed={at === p.id} onClick={() => setAt(p.id)}>{p.name}</button>)}
                </fieldset>
              )}
              <div className="mt-auto pt-1">
                {full && <p className="mb-1 text-[19px] leading-tight text-rust">Лимит занят: {s.lim[tab as GroupId]} на сторону при {s.people} людях на сервере.</p>}
                <Btn tone={team ? 'team1' : 'team0'} className="w-full" disabled={full} onClick={() => e.deploy({ kind: inf ? 'inf' : 'veh', id: cur.id, at: inf ? at : 'base' })}>
                  {full ? <><Icon n="lock" />Нет места</> : poor ? `Ждать денег: ${money(cur.cost)}` : `${inf ? 'В бой' : 'Собрать'} за ${money(cur.cost)}`}
                </Btn>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
