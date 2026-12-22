import { useEffect, useRef } from 'react';
import { FACTIONS, RULES, serverLimit, type Team } from '../data/factions';
import { VEHICLES } from '../data/vehicles';
import { WEAPONS } from '../data/weapons';
import type { Engine } from '../game/engine';
import { SIZE } from '../game/world';
import { Btn, Icon, Thumb, useSnap } from './bits';

const PORTRAIT = ['inf:g-ar2', 'inf:s-ar2'];

function Side({ e, t }: { e: Engine; t: Team }) {
  const s = useSnap(e), f = FACTIONS[t], open = s.canJoin[t], n = s.count[t];
  return (
    <article className="pane flex flex-1 gap-3 p-3 sm:gap-4 sm:p-4" style={{ background: open ? undefined : 'var(--field-dim)' }}>
      <div className="slot h-[104px] w-[84px] shrink-0 sm:h-[148px] sm:w-[118px]">
        <Thumb e={e} k={PORTRAIT[t]} t={t} size={96} className="object-cover" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="title text-[34px] leading-none sm:text-[44px]" style={{ color: f.ui.deep }}>{f.name}</h2>
          <p className="num text-[22px] sm:text-[26px]">{n} <span className="text-[18px] sm:text-[20px]">чел.</span></p>
        </div>
        <p className="mt-1 text-[18px] leading-[1.15] sm:text-[20px]">{f.look}</p>
        <div className="mt-auto pt-3">
          <Btn tone={open ? (t ? 'team1' : 'team0') : 'plain'} disabled={!open} className="w-full" onClick={() => e.join(t)}>
            {open ? `Вступить в ${f.acc}` : <><Icon n="lock" /> Закрыто: здесь больше людей</>}
          </Btn>
        </div>
      </div>
    </article>
  );
}

export function Menu({ e, onArsenal, onFile }: { e: Engine; onArsenal: () => void; onFile: () => void }) {
  const s = useSnap(e), foot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = foot.current!;
    const fit = () => e.setMenuShift(Math.round(el.offsetHeight * 0.42));
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => { ro.disconnect(); e.setMenuShift(0); };
  }, [e]);
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
      <header className="mist flex flex-wrap items-start justify-between gap-x-8 gap-y-3 p-4 sm:p-7">
        <div>
          <h1 className="title text-[clamp(52px,10vw,132px)] leading-[0.8] text-ink">Два штаба</h1>
          <p className="mt-3 max-w-[34ch] text-[21px] leading-[1.15] sm:text-[25px]">Война идёт, пока один из штабов не взорван. Выберите сторону: бой уже начался.</p>
        </div>
        <nav className="pointer-events-auto flex flex-wrap gap-2" aria-label="Разделы">
          <Btn icon="tank" onClick={onArsenal}>Арсенал</Btn>
          <Btn icon="crate" onClick={onFile}>Файл для Roblox</Btn>
          <Btn icon={s.muted ? 'mute' : 'sound'} aria-label={s.muted ? 'Включить звук' : 'Выключить звук'} onClick={() => { e.audio.start(); e.setMuted(!s.muted); }} />
        </nav>
      </header>

      <div ref={foot} className="pointer-events-auto flex flex-col gap-3 p-3 sm:p-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 self-start bg-ink/80 px-3 py-2 text-pale">
          <div className="flex items-center gap-2">
            <span id="ppl" className="text-[20px]">Людей на сервере</span>
            <Btn className="btn-sm" aria-label="Меньше людей" disabled={s.people <= RULES.minPeople} onClick={() => e.setPeople(s.people - 10)}>−</Btn>
            <output aria-labelledby="ppl" className="num w-9 text-center text-[26px]">{s.people}</output>
            <Btn className="btn-sm" aria-label="Больше людей" disabled={s.people >= RULES.maxPeople} onClick={() => e.setPeople(s.people + 10)}>+</Btn>
          </div>
          <p className="text-[20px]">Танков на войну: <b className="num">{serverLimit('tank', s.people)}</b>, один на пятерых</p>
          <p className="hidden text-[20px] lg:block">{VEHICLES.length} машин, {WEAPONS.length} видов оружия, карта {SIZE} × {SIZE} м</p>
        </div>
        <div className="flex flex-col gap-3 md:flex-row md:gap-4">
          <Side e={e} t={0} />
          <Side e={e} t={1} />
        </div>
      </div>
    </div>
  );
}
