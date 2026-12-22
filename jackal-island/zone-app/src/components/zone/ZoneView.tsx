import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadGameFonts } from "@/game/arsenal";
import { cn } from "@/utils/cn";
import type { Weather } from "@/zone/atmosphere";
import { textureIcon } from "@/zone/blockTextures";
import { POIS, START } from "@/zone/pois";
import { W, D } from "@/zone/voxels";
import { SPAWN_RULES } from "@/zone/creatures";
import { Zone, type Mode, type ZoneHud } from "@/zone/zone";
import { McButton } from "../ui";
import { MiniMap } from "./MiniMap";
import { TouchControls } from "./TouchControls";
import { WalkHud } from "./WalkHud";
import { SurvivalPanel } from "./SurvivalPanel";
import type { Inventory, ItemId } from "@/zone/survival";
import { hotbarLayout } from "@/zone/items";
import { ItemHotbar } from "./ItemHotbar";
import { INITIAL_STORY, type QuestDialogue, type StorySnapshot } from "@/zone/story";
import { StoryTracker } from "./StoryTracker";

const WEATHERS: [Weather, string][] = [
  ["clear", "Ясно"],
  ["fog", "Туман"],
  ["sunset", "Закат"],
  ["night", "Ночь"],
  ["rain", "Дождь"],
  ["storm", "Гроза"],
];

const WALK_KEYS: [string, string][] = [
  ["W A S D", "идти"],
  ["Shift", "бежать"],
  ["Пробел", "прыгнуть, всплыть"],
  ["ЛКМ / ПКМ", "выстрел / прицел"],
  ["Колесо, Q E", "сменить оружие"],
  ["1–9", "слот хотбара"],
  ["R", "перезарядить"],
  ["F", "ящик, костёр, добыча"],
  ["I", "рюкзак и крафт"],
  ["Esc", "пауза и выход к карте"],
];

export function ZoneView() {
  const stage = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const [zone, setZone] = useState<Zone | null>(null);
  const [load, setLoad] = useState({ share: 0, label: "Открываем карту" });
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>("orbit");
  const [locked, setLocked] = useState(false);
  const [hud, setHud] = useState<ZoneHud | null>(null);
  const [weather, setWeather] = useState<Weather>("clear");
  const [sound, setSound] = useState(true);
  const [help, setHelp] = useState(false);
  const [hurt, setHurt] = useState(0);
  const [died, setDied] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [inventory, setInventory] = useState<Inventory>({});
  const [message, setMessage] = useState("");
  const [story, setStory] = useState<StorySnapshot>(INITIAL_STORY);
  const [dialogue, setDialogue] = useState<QuestDialogue | null>(null);

  const touch = useMemo(() => window.matchMedia("(pointer: coarse)").matches, []);
  const hotbar = useMemo(() => hotbarLayout(inventory), [inventory]);
  const icons = useMemo(() => POIS.map((p) => textureIcon(p.icon)), []);
  const signIcon = useMemo(() => textureIcon("signRad"), []);

  useEffect(() => {
    let cancelled = false;
    let instance: Zone | null = null;
    let deathTimer = 0;
    let messageTimer = 0;
    const open = async () => {
      await loadGameFonts();
      if (cancelled) return;
      instance = await Zone.create(
        stage.current!,
        labels.current!,
        {
          onHud: setHud,
          onSelect: setSelected,
          onMode: setMode,
          onLock: setLocked,
          onHurt: () => setHurt((n) => n + 1),
          onDeath: () => {
            setDied(true);
            window.clearTimeout(deathTimer);
            deathTimer = window.setTimeout(() => setDied(false), 2800);
          },
          onInventory: setInventory,
          onStory: setStory,
          onDialogue: setDialogue,
          onMessage: (text) => {
            setMessage(text);
            window.clearTimeout(messageTimer);
            messageTimer = window.setTimeout(() => setMessage(""), 2600);
          },
        },
        (share, label) => {
          if (!cancelled) setLoad({ share, label });
        },
        () => cancelled,
      );
      if (cancelled) instance?.dispose();
      else {
        setZone(instance);
        setInventory(instance!.getInventory());
        setStory(instance!.getStory());
      }
    };
    open().catch((e) => {
      console.error(e);
      if (!cancelled) setError(true);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(deathTimer);
      window.clearTimeout(messageTimer);
      instance?.dispose();
    };
  }, []);

  useEffect(() => zone?.setWeather(weather), [zone, weather]);
  useEffect(() => zone?.setSound(sound), [zone, sound]);

  const nextWeather = useCallback(() => setWeather((w) => WEATHERS[(WEATHERS.findIndex(([id]) => id === w) + 1) % WEATHERS.length][0]), []);
  const openInventory = useCallback(() => {
    if (!zone || mode !== "walk") return;
    setInventoryOpen(true);
    zone.touchMove(0, 0);
    zone.touchPress("fire", false);
    zone.touchPress("jump", false);
    if (document.pointerLockElement) document.exitPointerLock();
  }, [zone, mode]);
  /** Закрыть рюкзак и сразу вернуть курсор в игру — без оверлея «Идти». */
  const closeInventory = useCallback(() => {
    setInventoryOpen(false);
    zone?.lock();
  }, [zone]);

  useEffect(() => {
    if (!zone) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (inventoryOpen) {
        if (e.code === "KeyI" || e.code === "Escape") closeInventory();
        return;
      }
      if (dialogue) {
        if (e.code === "KeyF" || e.code === "Escape") {
          zone.closeDialogue();
          zone.lock();
        }
        return;
      }
      if (e.code === "KeyI" && mode === "walk") {
        openInventory();
        e.preventDefault();
        return;
      }
      if (e.code === "KeyN") nextWeather();
      else if (e.code === "KeyM") setSound((s) => !s);
      else if (mode === "orbit") {
        if ((e.code === "Enter" || e.code === "Space") && (e.target as HTMLElement).closest?.("button")) return;
        if (e.code === "Enter") zone.walk();
        else if (e.code === "ArrowRight") zone.select(selected === null ? 0 : (selected + 1) % POIS.length);
        else if (e.code === "ArrowLeft") zone.select(((selected ?? 0) + POIS.length - 1) % POIS.length);
        else if (e.code === "Escape") {
          if (help) setHelp(false);
          else zone.select(null);
        } else if (e.code === "KeyH") setHelp((h) => !h);
        else return;
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zone, mode, selected, help, nextWeather, inventoryOpen, dialogue, openInventory, closeInventory]);

  const poi = selected === null ? null : POIS[selected];
  const walking = mode === "walk";
  const weatherName = WEATHERS.find(([id]) => id === weather)![1];

  return (
    <main className="relative h-full w-full overflow-hidden text-white">
      <div ref={stage} className="absolute inset-0 bg-black" />
      <div ref={labels} className="pointer-events-none absolute inset-0 isolate overflow-hidden" />

      {zone && !walking && (
        <div className="pointer-events-none absolute inset-0">
          <header className="absolute top-2 left-3 md:top-3 md:left-4">
            <h1 className="mc-title font-title text-[26px] leading-[1.05] font-bold sm:text-[34px]">
              ЗОНА
              <br className="hidden min-[1000px]:block" /> «ПОЛЫНЬ»
            </h1>
          </header>

          <nav className="pointer-events-auto absolute top-2 right-2 flex gap-1 max-[999px]:top-11 md:right-3 min-[1000px]:top-3">
            <McButton onClick={nextWeather} title="Погода и время суток (N)" className="min-w-[78px]">
              {weatherName}
            </McButton>
            <McButton onClick={() => setSound((s) => !s)} title="Звук (M)" className={cn(sound && "mc-btn-on")}>
              {sound ? "♪" : "✕♪"}
            </McButton>
            <McButton onClick={() => setHelp(true)} title="Управление (H)" className="w-9 px-0">
              ?
            </McButton>
          </nav>

          {/* places */}
          <aside className="mc-panel no-scrollbar pointer-events-auto absolute top-[92px] bottom-3 left-3 hidden w-[264px] overflow-y-auto p-1.5 min-[1000px]:block">
            <button
              type="button"
              onClick={() => zone.select(null)}
              className={cn("w-full cursor-pointer px-2 py-1 text-left text-[15px] hover:bg-white/15", selected === null && "bg-white/20 text-[#ffff55]")}
            >
              Вся карта
            </button>
            {POIS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => zone.select(i)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2 px-1.5 py-1 text-left text-[15px] leading-5 hover:bg-white/15",
                  selected === i && "bg-white/20 text-[#ffff55]",
                )}
              >
                <img src={icons[i]} alt="" className="pixelated h-6 w-6 shrink-0 border border-black" />
                {p.name}
              </button>
            ))}
          </aside>

          {/* description and the walk button */}
          <section className="absolute inset-x-2 bottom-2 flex flex-col gap-1.5 min-[1000px]:inset-x-auto min-[1000px]:bottom-3 min-[1000px]:left-[290px] min-[1000px]:w-[min(560px,calc(100vw-560px))]">
            <div className="mc-panel pointer-events-auto px-3 py-2">
              <h2 className="text-[18px] leading-6 font-bold text-[#ffff55]">{poi ? poi.name : "Карта Зоны отчуждения"}</h2>
              <p className="text-[14px] leading-[18px]">
                {poi ? poi.text : `Вымышленная Зона «Полынь»: ${W} × ${D} блока, поля, леса и следы прошлой катастрофы. Выбери место или иди пешком от КПП.`}
              </p>
              <StoryTracker story={story} compact className="mt-2 border-black/40 bg-black/20" />
              {poi && (
                <div className="mt-1 text-[13px] leading-[17px] text-[#c9c4b4]">
                  <p>
                    <span className="text-[#8fd36a]">Прообраз: </span>
                    {poi.base}
                  </p>
                  <p>
                    <span className="text-[#ffb347]">У нас: </span>
                    {poi.twist}
                  </p>
                </div>
              )}
              <McButton onClick={() => zone.walk()} className="mc-btn-on mt-2 h-10 w-full text-[16px] sm:w-auto sm:px-5" title="Enter">
                ▶ {poi ? "Гулять здесь" : `Гулять от: ${POIS[START].name}`}
              </McButton>
            </div>
            <div className="no-scrollbar pointer-events-auto flex gap-1 overflow-x-auto min-[1000px]:hidden">
              <McButton onClick={() => zone.select(null)} className={cn("h-9 shrink-0 text-[13px]", selected === null && "mc-btn-on")}>
                Вся карта
              </McButton>
              {POIS.map((p, i) => (
                <McButton key={p.id} onClick={() => zone.select(i)} className={cn("h-9 shrink-0 px-2 text-[13px]", selected === i && "mc-btn-on")}>
                  <img src={icons[i]} alt="" className="pixelated h-5 w-5" />
                  {p.name}
                </McButton>
              ))}
            </div>
          </section>

          <div className="absolute right-3 bottom-3 hidden min-[1000px]:block">
            <MiniMap map={zone.map} hud={hud} size={208} selected={selected} onPick={(i) => zone.select(i)} />
          </div>
        </div>
      )}

      {zone && walking && (
        <div className="pointer-events-none absolute inset-0">
          {touch && !inventoryOpen && !dialogue && <TouchControls zone={zone} />}
          {hud?.mode === "walk" && <WalkHud hud={hud} map={zone.map} signIcon={signIcon} touch={touch} />}
          <StoryTracker
            story={story}
            className={cn("absolute max-w-[330px]", touch ? "top-[116px] left-2 max-w-[190px]" : "top-3 left-3")}
          />
          <McButton
            onClick={openInventory}
            aria-label="Открыть рюкзак"
            title="Рюкзак и крафт (I)"
            className={cn("pointer-events-auto absolute z-20", touch ? "right-2 top-[250px]" : "bottom-[104px] left-3")}
          >
            Рюкзак <span className="ml-1 text-[12px] text-[#55ffff]">I</span>
          </McButton>
          <div className="absolute inset-x-0 bottom-1.5 flex justify-center">
            <ItemHotbar
              slots={hotbar}
              counts={inventory}
              selected={hud?.hotbar ?? 0}
              onSelect={(i) => zone.selectHotbar(i)}
            />
          </div>
          {hurt > 0 && <div key={hurt} className="hurt-flash absolute inset-0" />}
          {died && (
            <div className="absolute inset-x-0 top-[34%] text-center [text-shadow:3px_3px_0_#000]">
              <p className="text-[34px] font-bold text-[#ff5a4a]">Вы погибли!</p>
              <p className="text-[16px]">Прогулка начинается заново</p>
            </div>
          )}
          {touch && (
            <McButton onClick={() => zone.leave()} className="pointer-events-auto absolute top-[72px] left-2">
              ◀ Карта
            </McButton>
          )}
          {!locked && !inventoryOpen && !dialogue && (
            <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/55 p-4">
              <div className="mc-panel w-full max-w-md p-5">
                <h2 className="mb-3 text-center text-[24px] font-bold">Прогулка по Зоне</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
                  {WALK_KEYS.map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-[#55ffff]">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                <McButton onClick={() => zone.lock()} className="mc-btn-on mt-4 h-11 w-full text-[17px]">
                  ▶ Идти
                </McButton>
                <McButton onClick={openInventory} className="mt-2 h-10 w-full">
                  Рюкзак и крафт (I)
                </McButton>
                <McButton onClick={() => zone.leave()} className="mt-2 h-10 w-full">
                  Вернуться к карте
                </McButton>
              </div>
            </div>
          )}
        </div>
      )}

      {zone && walking && inventoryOpen && (
        <SurvivalPanel
          inventory={inventory}
          station={hud?.station ?? "none"}
          onCraft={(id) => zone.craft(id)}
          onUse={(item: ItemId) => zone.useItem(item)}
          onClose={closeInventory}
        />
      )}
      {zone && walking && dialogue && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
          <section className="mc-panel w-full max-w-lg p-5" aria-label="Диалог с квестодавателем">
            <p className="text-[11px] font-bold tracking-[0.12em] text-[#ffb347]">КВЕСТОДАТЕЛЬ</p>
            <h2 className="mt-1 text-[24px] font-bold text-[#ffff55]">{dialogue.name}</h2>
            <p className="mt-3 text-[16px] leading-6 text-[#e2ddc9]">{dialogue.text}</p>
            <McButton
              onClick={() => {
                zone.closeDialogue();
                zone.lock();
              }}
              className="mc-btn-on mt-5 h-11 w-full text-[17px]"
            >
              Продолжить
            </McButton>
            <p className="mt-2 text-center text-[12px] text-[#c9c4b4]">F или Esc — закрыть диалог</p>
          </section>
        </div>
      )}
      {message && (
        <div className="pointer-events-none absolute inset-x-0 top-[18%] z-40 flex justify-center">
          <p className="mc-panel px-3 py-2 text-center text-[15px] text-[#ffff55]">{message}</p>
        </div>
      )}

      {help && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-4" onClick={() => setHelp(false)}>
          <div className="mc-panel w-full max-w-md p-5 text-[15px]" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-2 text-[20px] font-bold text-[#ffff55]">Управление</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              {[
                ["ЛКМ / ПКМ", "вращать / двигать карту"],
                ["Колесо, щипок", "приблизить"],
                ["Клик по метке", "подлететь к месту"],
                ["← →", "соседнее место"],
                ["Enter", "гулять пешком"],
                ["F / I", "ящик и добыча · рюкзак"],
                ["N · M", "погода · звук"],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-[#55ffff]">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[13px] leading-[17px] text-[#c9c4b4]">
              Названия, планировка и уровни радиации вымышлены. Это игровая карта, а не путеводитель.
            </p>
            <p className="mt-2 text-[13px] leading-[17px] text-[#c9c4b4]">
              Мобы: {SPAWN_RULES.initialPopulation} фиксированных точек появления; погибшие возвращаются через {SPAWN_RULES.respawnDelay} с.
              Стража после обстрела открывает ответный огонь — держись укрытий.
            </p>
            <McButton className="mt-3 w-full" onClick={() => setHelp(false)}>
              Понятно
            </McButton>
          </div>
        </div>
      )}

      {!zone && (
        <div className="dirt-bg absolute inset-0 z-20 flex flex-col items-center justify-center gap-5 p-6 text-center">
          {error ? (
            <>
              <p className="text-[18px] leading-6 font-bold [text-shadow:3px_3px_0_#000]">
                Не удалось запустить WebGL 2. Попробуйте другой браузер или включите аппаратное ускорение.
              </p>
              <McButton onClick={() => window.location.reload()}>Попробовать снова</McButton>
            </>
          ) : (
            <>
              <h1 className="mc-title text-[30px] font-bold sm:text-[44px]">ЗОНА «ПОЛЫНЬ»</h1>
              <div className="h-4 w-72 max-w-full border-2 border-black bg-[#333]">
                <div className="h-full bg-[#6fce3a]" style={{ width: `${load.share * 100}%` }} />
              </div>
              <p className="text-[16px] [text-shadow:2px_2px_0_#000]">{load.label}…</p>
            </>
          )}
        </div>
      )}
    </main>
  );
}
