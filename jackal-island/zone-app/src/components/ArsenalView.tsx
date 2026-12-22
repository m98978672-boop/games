import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Arsenal, loadGameFonts, type ViewName } from "@/game/arsenal";
import { weaponIcon } from "@/game/icons";
import type { StationHud } from "@/game/station";
import { WEAPONS } from "@/game/weapons";
import type { Mood } from "@/game/world";
import { ActionBar } from "@/components/ActionBar";
import { Hotbar } from "@/components/Hotbar";
import { InfoPanel } from "@/components/InfoPanel";
import { McButton } from "@/components/ui";
import { cn } from "@/utils/cn";

const MOODS: Mood[] = ["day", "sunset", "night"];
const MOOD_LABEL: Record<Mood, [string, string]> = { day: ["☀", "День"], sunset: ["◒", "Закат"], night: ["☾", "Ночь"] };
const VIEW_KEYS: ViewName[] = ["all", "gun", "reload", "fire"];

export function ArsenalView({ onMap }: { onMap: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const game = useRef<Arsenal | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [view, setView] = useState<ViewName>("all");
  const [hud, setHud] = useState<StationHud | null>(null);
  const [sound, setSound] = useState(true);
  const [slow, setSlow] = useState(false);
  const [mood, setMood] = useState<Mood>("day");
  const [tour, setTour] = useState(false);
  const [help, setHelp] = useState(false);
  const icons = useMemo(() => WEAPONS.map((w) => weaponIcon(w)), []);

  useEffect(() => {
    let cancelled = false;
    let instance: Arsenal | null = null;
    let timeout = 0;
    loadGameFonts().then(() => {
      if (cancelled) return;
      // give the loading screen one frame before building the world
      timeout = window.setTimeout(() => {
        try {
          instance = new Arsenal(container.current!, {
            onSelect: (i, v) => {
              setSelected(i);
              setView(v);
            },
            onHud: setHud,
            onTour: setTour,
          });
          game.current = instance;
          setReady(true);
        } catch (e) {
          console.error(e);
          setError("Не удалось запустить WebGL. Попробуйте другой браузер или включите аппаратное ускорение.");
        }
      }, 30);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      instance?.dispose();
      game.current = null;
    };
  }, []);

  useEffect(() => game.current?.setSound(sound), [sound, ready]);
  useEffect(() => game.current?.setSlow(slow), [slow, ready]);
  useEffect(() => game.current?.setMood(mood), [mood, ready]);

  const nextMood = useCallback(() => setMood((m) => MOODS[(MOODS.indexOf(m) + 1) % MOODS.length]), []);
  const toggleTour = useCallback(() => game.current?.setTour(!tour), [tour]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const g = game.current;
      if (!g || e.ctrlKey || e.metaKey || e.altKey) return;
      // keyboard users can still activate a tab-focused button with space
      if (e.code === "Space" && (e.target as HTMLElement).closest?.("button")) return;
      const digit = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(e.code);
      if (digit >= 0) g.setView(VIEW_KEYS[digit]);
      else if (e.code === "Space" || e.code === "KeyF") g.fire();
      else if (e.code === "KeyR") g.reload();
      else if (e.code === "ArrowRight" || e.code === "KeyD") g.step(1);
      else if (e.code === "ArrowLeft" || e.code === "KeyA") g.step(-1);
      else if (e.code === "Escape") {
        if (help) setHelp(false);
        else g.overview();
      } else if (e.code === "KeyM") setSound((s) => !s);
      else if (e.code === "KeyS") setSlow((s) => !s);
      else if (e.code === "KeyN") nextMood();
      else if (e.code === "KeyT") toggleTour();
      else if (e.code === "KeyH") setHelp((h) => !h);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [help, nextMood, toggleTour]);

  const def = selected !== null ? WEAPONS[selected] : null;
  const activeHud = hud && hud.index === selected ? hud : null;

  return (
    <main className="relative h-full w-full overflow-hidden text-white">
      <div ref={container} className="absolute inset-0" />

      {ready && (
        <div className="pointer-events-none absolute inset-0">
          {/* title (overview only) */}
          {!def && (
            <header className="absolute top-14 left-3 md:top-4 md:left-5">
              <div className="relative inline-block">
                <h1 className="mc-title font-title text-[28px] leading-[1.05] font-bold sm:text-[40px] xl:text-[50px]">
                  ВОКСЕЛЬНЫЙ
                  <br />
                  АРСЕНАЛ
                </h1>
                <span className="mc-splash absolute -right-28 -bottom-1 inline-block text-[16px] font-bold whitespace-nowrap sm:-right-16 sm:bottom-0 sm:text-[20px]">
                  20 стволов!
                </span>
              </div>
              <p className="mt-2 max-w-[300px] text-[15px] leading-5 [text-shadow:2px_2px_0_#000] sm:text-[17px]">
                Кликни по стенду или ячейке внизу, чтобы увидеть перезарядку и стрельбу вблизи.
              </p>
            </header>
          )}

          {/* toolbar */}
          <nav className="pointer-events-auto absolute top-2 right-2 flex gap-1 md:top-3 md:right-3">
            <McButton onClick={onMap} title="Карта Зоны">
              ◀<span className="hidden sm:inline">Карта</span>
            </McButton>
            <McButton onClick={() => setSound((s) => !s)} title="Звук (M)" className={cn(sound && "mc-btn-on")}>
              {sound ? "♪" : "✕♪"}
              <span className="hidden lg:inline">Звук</span>
            </McButton>
            <McButton onClick={() => setSlow((s) => !s)} title="Замедленная съёмка (S)" className={cn(slow && "mc-btn-on")}>
              ¼×<span className="hidden lg:inline">Замедление</span>
            </McButton>
            <McButton onClick={nextMood} title="Время суток (N)">
              {MOOD_LABEL[mood][0]}
              <span className="hidden lg:inline">{MOOD_LABEL[mood][1]}</span>
            </McButton>
            <McButton onClick={toggleTour} title="Авто-тур (T)" className={cn(tour && "mc-btn-on")}>
              ▷<span className="hidden lg:inline">Тур</span>
            </McButton>
            {def && (
              <McButton onClick={() => game.current?.overview()} title="Вся арена (Esc)">
                ▦<span className="hidden lg:inline">Обзор</span>
              </McButton>
            )}
            <McButton onClick={() => setHelp(true)} title="Управление (H)" className="w-9 px-0">
              ?
            </McButton>
          </nav>

          {def && (
            <div className="absolute top-13 right-2 left-2 min-[1100px]:top-3 min-[1100px]:right-auto min-[1100px]:left-3">
              <InfoPanel def={def} index={selected!} total={WEAPONS.length} hud={activeHud} />
            </div>
          )}

          {slow && (
            <div className="font-title absolute top-16 right-3 hidden text-[13px] font-bold text-[#55ffff] [text-shadow:2px_2px_0_#000] min-[1100px]:block">
              ЗАМЕДЛЕНИЕ ×¼
            </div>
          )}

          {/* bottom HUD */}
          <div className="absolute inset-x-0 bottom-1.5 flex flex-col items-center gap-2">
            {def ? (
              <ActionBar
                hud={activeHud}
                view={view}
                onFire={() => game.current?.fire()}
                onReload={() => game.current?.reload()}
                onStep={(d) => game.current?.step(d)}
                onView={(v) => game.current?.setView(v)}
                onReplay={() => game.current?.replayDemo()}
              />
            ) : (
              <p className="hidden text-[14px] text-white/90 [text-shadow:2px_2px_0_#000] sm:block">
                ЛКМ — вращать · ПКМ — двигать · колесо — приближать · ← → — оружие
              </p>
            )}
            <Hotbar icons={icons} selected={selected} onSelect={(i) => game.current?.select(i)} />
          </div>
        </div>
      )}

      {help && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-4" onClick={() => setHelp(false)}>
          <div className="mc-tooltip w-full max-w-md p-5 text-[16px] text-[#ddd]" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-title mb-3 text-[18px] font-bold text-[#ffaa00]">УПРАВЛЕНИЕ</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              {[
                ["ЛКМ + тянуть", "вращать камеру"],
                ["ПКМ + тянуть", "двигать камеру"],
                ["Колесо / щипок", "приблизить"],
                ["Клик по стенду", "подойти; ещё клик — к части стенда"],
                ["← → или A D", "соседнее оружие"],
                ["Пробел / F", "выстрел"],
                ["R", "перезарядить"],
                ["1 – 4", "ракурсы камеры"],
                ["S · M · N · T", "замедление, звук, время суток, тур"],
                ["Esc", "обзор всей арены"],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-[#55ffff]">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <McButton className="mt-4 w-full" onClick={() => setHelp(false)}>
              Понятно
            </McButton>
          </div>
        </div>
      )}

      {!ready && (
        <div className="dirt-bg absolute inset-0 z-20 flex flex-col items-center justify-center gap-5 p-6 text-center">
          <p className="font-title text-[18px] leading-6 font-bold [text-shadow:3px_3px_0_#000]">{error ?? "Строим мир..."}</p>
          {!error && (
            <div className="h-3 w-56 border-2 border-black bg-[#333]">
              <div className="h-full w-2/3 animate-pulse bg-[#6fce3a]" />
            </div>
          )}
        </div>
      )}
    </main>
  );
}
