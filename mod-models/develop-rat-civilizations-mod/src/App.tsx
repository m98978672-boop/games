import { useCallback, useState, type ReactNode } from "react";
import { Stage } from "@/components/Stage";
import { RealmView } from "@/components/RealmView";
import {
  BagIcon,
  BrandMark,
  MapIcon,
  MouseHintIcon,
  PawIcon,
  PauseIcon,
  PlayIcon,
  ReplayIcon,
  ResetCameraIcon,
} from "@/components/icons";
import {
  ANIMS,
  ANIM_MAP,
  COATS,
  ITEMS,
  ITEM_MAP,
  ITEM_SECTION_NAMES,
  MODEL_PARTS,
  ROLES,
  ROLE_MAP,
  SPECIES,
  SPECIES_ORDER,
  motionNote,
  motionTitle,
  type AnimId,
  type CoatId,
  type ItemId,
  type ItemSection,
  type RoleId,
  type SpeciesId,
} from "@/data";
import type { StageMode } from "@/three/engine";
import { cn } from "@/utils/cn";

type ViewMode = "bestiary" | "pantry" | "realm";

const NAV = [
  { id: "bestiary", label: "Бестиарий", short: "Звери", icon: PawIcon },
  { id: "pantry", label: "Кладовая", short: "Еда", icon: BagIcon },
  { id: "realm", label: "Карта мира", short: "Карта", icon: MapIcon },
] as const;

const ITEM_SECTIONS: ItemSection[] = ["cheese", "feed", "treats"];

function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("eyebrow", className)}>{children}</p>;
}

function Header({ mode, onMode }: { mode: ViewMode; onMode: (m: ViewMode) => void }) {
  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-line bg-paper/90 backdrop-blur-md lg:static">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3 sm:px-6 lg:h-[4.65rem] lg:flex-nowrap lg:gap-6 lg:py-0">
        <div className="order-1 flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-ink shadow-[0_12px_24px_-14px_rgba(42,36,30,.85)]">
            <BrandMark className="h-[34px] w-[34px]" />
          </span>
          <span className="leading-tight">
            <span className="block font-display text-[20px] leading-none tracking-[-0.01em] sm:text-[22px]">
              Rat Civilizations
            </span>
            <span className="mt-1 hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-soft sm:block">
              Полевой атлас воксельного мира
            </span>
          </span>
        </div>

        <nav
          aria-label="Разделы атласа"
          className="order-3 flex w-full items-center gap-1 rounded-full border border-ink/10 bg-cream/60 p-1 sm:w-auto lg:order-2 lg:mx-auto"
        >
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onMode(item.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-[12.5px] font-semibold leading-none transition-all duration-200 sm:flex-none sm:px-4 sm:text-[13px]",
                  active
                    ? "bg-ink text-cream shadow-[0_12px_22px_-14px_rgba(42,36,30,.95)]"
                    : "text-ink-soft hover:bg-ink/5 hover:text-ink",
                )}
              >
                <Icon className="h-[17px] w-[17px]" />
                <span className="sm:hidden">{item.short}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="order-2 ml-auto hidden items-center gap-2 lg:order-3 lg:flex">
          <span className="chip">
            <span className="soft-pulse h-1.5 w-1.5 rounded-full bg-moss" />
            3D-витрина
          </span>
          <span className="chip">Fabric 1.20.1</span>
        </div>
      </div>
    </header>
  );
}

export default function App() {
  const [mode, setMode] = useState<ViewMode>("bestiary");
  const [species, setSpecies] = useState<SpeciesId>("rat");
  const [role, setRole] = useState<RoleId>("king");
  const [coat, setCoat] = useState<CoatId>("ash");
  const [anim, setAnim] = useState<AnimId>("IDLE");
  const [playing, setPlaying] = useState(true);
  const [runId, setRunId] = useState(0);
  const [itemId, setItemId] = useState<ItemId>("cheese_wedge");
  const [itemVariants, setItemVariants] = useState<Partial<Record<ItemId, number>>>({});
  const [resetKey, setResetKey] = useState(0);

  const defaultVariantFor = (id: ItemId) => (id === "feed_bowl" ? 2 : 0);
  const itemVariant = itemVariants[itemId] ?? defaultVariantFor(itemId);
  const stageMode: StageMode = mode === "pantry" ? "pantry" : "bestiary";

  const sp = SPECIES[species];
  const animDef = ANIM_MAP[anim];
  const item = ITEM_MAP[itemId];
  const itemVariantDef = item.variant;
  const mTitle = motionTitle(anim, role);
  const mNote = motionNote(anim, role, species);
  const roleName = ROLE_MAP[role].name;

  const stopOneShot = useCallback(() => {
    if (!ANIM_MAP[anim].loop) {
      setAnim("IDLE");
      setRunId((r) => r + 1);
    }
  }, [anim]);

  const onShotEnd = useCallback(() => {
    setAnim("IDLE");
  }, []);

  const pickSpecies = (id: SpeciesId) => {
    if (id === species) return;
    setSpecies(id);
    setCoat(SPECIES[id].defaultCoat);
    setPlaying(true);
    setRunId((r) => r + 1);
    stopOneShot();
  };

  const pickRole = (id: RoleId) => {
    if (id === role) return;
    setRole(id);
    stopOneShot();
  };

  const pickCoat = (id: CoatId) => {
    if (id === coat) return;
    setCoat(id);
    setRunId((r) => r + 1);
    stopOneShot();
  };

  const selectAnim = (id: AnimId) => {
    setAnim(id);
    setPlaying(true);
    setRunId((r) => r + 1);
  };

  const togglePlay = () => setPlaying((p) => !p);

  const replay = () => {
    setPlaying(true);
    setRunId((r) => r + 1);
  };

  const switchMode = (next: ViewMode) => {
    if (next === mode) return;
    if (mode === "bestiary" && !ANIM_MAP[anim].loop) {
      setAnim("IDLE");
      setRunId((r) => r + 1);
    }
    setMode(next);
  };

  const selectItem = (id: ItemId) => setItemId(id);

  const chooseVariant = (value: number) => {
    setItemVariants((prev) => ({ ...prev, [itemId]: value }));
  };

  const leftCls = cn(
    "scroll-thin flex flex-col gap-5 px-4 py-6 sm:px-6 lg:order-1 lg:min-h-0 lg:overflow-y-auto lg:border-r lg:border-t-0 lg:border-line lg:bg-paper-2/40 lg:px-5 lg:py-6",
    "order-3 border-t border-line",
  );
  const rightCls = cn(
    "scroll-thin flex flex-col gap-5 px-4 py-6 sm:px-6 lg:order-3 lg:min-h-0 lg:overflow-y-auto lg:border-l lg:border-line lg:px-6 lg:py-6",
    "order-2 border-t border-line",
  );
  const stageCls =
    "stage-shell relative order-1 h-[56svh] min-h-[21rem] overflow-hidden border-b border-line lg:order-2 lg:h-full lg:min-h-0 lg:border-b-0";

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink lg:h-screen lg:overflow-hidden">
      <Header mode={mode} onMode={switchMode} />

      <main className="flex min-h-0 flex-1 flex-col lg:overflow-hidden">
        {mode === "realm" ? (
          <RealmView />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[18rem_minmax(0,1fr)_23rem] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
            {/* ───────────────────────── LEFT PANEL ───────────────────────── */}
            <aside className={leftCls} aria-label="Выбор экспоната">
              {stageMode === "bestiary" ? (
                <>
                  <div>
                    <Eyebrow>Обитатели</Eyebrow>
                    <h2 className="mt-2 font-display text-[27px] leading-[1.05] tracking-[-0.01em]">
                      Кто живёт <span className="italic">в норе</span>
                    </h2>
                    <p className="mt-2.5 text-[12.5px] leading-relaxed text-ink-soft">
                      Три вида, три роли и два окраса. Каждая модель собрана из воксельных частей и
                      двигается сама — от нюха до сна.
                    </p>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {SPECIES_ORDER.map((id) => {
                      const s = SPECIES[id];
                      const isActive = id === species;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => pickSpecies(id)}
                          aria-pressed={isActive}
                          className={cn(
                            "group w-full rounded-2xl border px-3.5 py-3 text-left transition-all duration-200",
                            isActive
                              ? "border-ink/15 bg-cream shadow-[0_16px_34px_-24px_rgba(60,42,22,.55)]"
                              : "border-transparent hover:border-ink/10 hover:bg-cream/55",
                          )}
                        >
                          <span className="flex items-baseline gap-2">
                            <span className="font-display text-[13px] italic leading-none text-ink-soft/75">
                              {s.index}
                            </span>
                            <span className="font-display text-[18px] leading-none">{s.name}</span>
                            <span className="ml-auto flex items-center gap-1">
                              {s.coats.map((c) => (
                                <span
                                  key={c}
                                  className="h-2.5 w-2.5 rounded-full ring-1 ring-ink/10"
                                  style={{ backgroundColor: COATS[c].swatch[0] }}
                                />
                              ))}
                            </span>
                          </span>
                          <span className="mt-1.5 block text-[12px] leading-snug text-ink-soft">
                            {s.tagline}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <Eyebrow>Роль</Eyebrow>
                    <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-2xl border border-ink/10 bg-cream/50 p-1">
                      {ROLES.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => pickRole(r.id)}
                          aria-pressed={role === r.id}
                          className={cn(
                            "rounded-xl px-2 py-2 text-[12px] font-semibold leading-none transition-colors",
                            role === r.id
                              ? "bg-ink text-cream shadow-[0_10px_18px_-14px_rgba(42,36,30,.9)]"
                              : "text-ink-soft hover:bg-cream/70 hover:text-ink",
                          )}
                        >
                          {r.name}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
                      {ROLE_MAP[role].description}
                    </p>
                  </div>

                  <div>
                    <Eyebrow>Окрас</Eyebrow>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {sp.coats.map((c) => {
                        const cd = COATS[c];
                        const isActive = coat === c;
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => pickCoat(c)}
                            aria-pressed={isActive}
                            className={cn(
                              "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors",
                              isActive
                                ? "border-ink/25 bg-cream text-ink shadow-[0_10px_20px_-18px_rgba(60,42,22,.7)]"
                                : "border-ink/10 bg-cream/40 text-ink-soft hover:bg-cream/70",
                            )}
                          >
                            <span
                              className="h-3.5 w-3.5 rounded-full ring-1 ring-ink/10"
                              style={{
                                background: `linear-gradient(135deg, ${cd.swatch[0]} 0 48%, ${cd.swatch[1]} 48% 74%, ${cd.swatch[2]} 74% 100%)`,
                              }}
                            />
                            {cd.name}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
                      Плоские палитры окраса. У солдата — перевязь через грудь и красная повязка на
                      правой передней лапе, у короля — корона, воротник-медальон и золотые кольца на
                      хвосте.
                    </p>
                  </div>

                  <div>
                    <Eyebrow>Устройство модели</Eyebrow>
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {MODEL_PARTS.map((p) => (
                        <span
                          key={p}
                          className="rounded-md bg-ink/5 px-1.5 py-1 font-mono text-[10px] leading-none text-ink-soft"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                    <p className="mt-2.5 text-[11.5px] leading-relaxed text-ink-soft">
                      Голова — родитель морды, носа, ушей и короны. Лапы вращаются от плеча и бедра,
                      хвост — от корня тела. 12 именованных частей, один шаг — один воксель, 16 px =
                      один блок.
                    </p>
                  </div>

                  <p className="mt-auto pt-1 text-[11px] leading-relaxed text-ink-soft/80">
                    Состояние движения хранится в сущности и синхронизируется через DataTracker:
                    IDLE, WALK, RUN, DIG, BUILD, ATTACK, HURT, EAT, SLEEP, DEATH.
                  </p>
                </>
              ) : (
                <>
                  <div>
                    <Eyebrow>Кладовая</Eyebrow>
                    <h2 className="mt-2 font-display text-[27px] leading-[1.05] tracking-[-0.01em]">
                      Что лежит <span className="italic">в норе</span>
                    </h2>
                    <p className="mt-2.5 text-[12.5px] leading-relaxed text-ink-soft">
                      Девять объёмных моделей: каждый предмет собран из элементов, а не нарисован
                      плоско. Выберите — и он повернётся на подиуме.
                    </p>
                  </div>

                  {ITEM_SECTIONS.map((section) => (
                    <div key={section}>
                      <Eyebrow>{ITEM_SECTION_NAMES[section]}</Eyebrow>
                      <div className="mt-2.5 flex flex-col gap-1">
                        {ITEMS.filter((it) => it.section === section).map((it) => {
                          const isActive = it.id === itemId;
                          return (
                            <button
                              key={it.id}
                              type="button"
                              onClick={() => selectItem(it.id)}
                              aria-pressed={isActive}
                              className={cn(
                                "flex w-full items-start gap-3 rounded-2xl border px-3 py-2.5 text-left transition-all duration-200",
                                isActive
                                  ? "border-ink/15 bg-cream shadow-[0_16px_34px_-24px_rgba(60,42,22,.55)]"
                                  : "border-transparent hover:border-ink/10 hover:bg-cream/55",
                              )}
                            >
                              <span className="mt-[3px] w-4 shrink-0 font-display text-[12px] italic leading-none text-ink-soft/75">
                                {it.index}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2">
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-[4px]"
                                    style={{ backgroundColor: it.color }}
                                  />
                                  <span className="font-display text-[16px] leading-none">
                                    {it.name}
                                  </span>
                                </span>
                                <span className="mt-1 block text-[11.5px] leading-snug text-ink-soft">
                                  {it.blurb}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  <p className="mt-auto pt-1 text-[11px] leading-relaxed text-ink-soft/80">
                    Поедание — ванильная анимация еды. Display-трансформы в модели разворачивают
                    предмет к камере в руке, на стойке и в рамке.
                  </p>
                </>
              )}
            </aside>

            {/* ─────────────────────────── STAGE ─────────────────────────── */}
            <section className={stageCls} aria-label="Интерактивная 3D-сцена">
              <div className="stage-surface" aria-hidden="true">
                <div className="stage-halo" />
                <div className="stage-halo stage-halo--dash" />
              </div>

              <Stage
                mode={stageMode}
                species={species}
                role={role}
                coat={coat}
                anim={anim}
                runId={runId}
                playing={playing}
                itemId={itemId}
                itemVariant={itemVariant}
                resetKey={resetKey}
                onShotEnd={onShotEnd}
              >
                <div className="pointer-events-none absolute inset-0">
                  <div className="absolute left-4 top-4 max-w-[68%] sm:left-5 sm:top-5">
                    <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-ink/10 bg-cream/80 px-3 py-1.5 shadow-[0_14px_30px_-22px_rgba(60,42,22,.6)] backdrop-blur-md">
                      <span className="shrink-0 font-display text-[12px] italic leading-none text-ink-soft">
                        {stageMode === "bestiary" ? `лист ${sp.index}` : `предмет ${item.index} / 09`}
                      </span>
                      <span className="h-3 w-px shrink-0 bg-ink/15" />
                      <span className="truncate text-[12px] font-semibold">
                        {stageMode === "bestiary" ? `${sp.name} · ${roleName}` : item.name}
                      </span>
                    </span>
                  </div>

                  <div className="pointer-events-auto absolute right-4 top-4 flex items-center gap-2 sm:right-5 sm:top-5">
                    <span className="chip hidden sm:inline-flex">
                      <span className="soft-pulse h-1.5 w-1.5 rounded-full bg-moss" />
                      Live 3D
                    </span>
                    <button
                      type="button"
                      onClick={() => setResetKey((k) => k + 1)}
                      aria-label="Сбросить ракурс камеры"
                      title="Сбросить ракурс"
                      className="icon-btn"
                    >
                      <ResetCameraIcon className="h-[18px] w-[18px]" />
                    </button>
                  </div>

                  <div className="absolute bottom-[6.2rem] left-5 hidden max-w-[15rem] items-start gap-2 text-[10.5px] leading-snug text-ink-soft/90 xl:flex">
                    <MouseHintIcon className="mt-[1px] h-4 w-4 shrink-0" />
                    <span>
                      <span className="font-semibold text-ink/70">Тяните</span> — орбита ·{" "}
                      <span className="font-semibold text-ink/70">колесо</span> — масштаб ·{" "}
                      <span className="font-semibold text-ink/70">ПКМ</span> — сдвиг
                    </span>
                  </div>

                  {stageMode === "bestiary" ? (
                    <div className="pointer-events-auto absolute bottom-4 left-1/2 w-[min(92%,25rem)] -translate-x-1/2 lg:bottom-5">
                      <div className="rounded-2xl border border-ink/10 bg-cream/90 px-3 py-2.5 shadow-[0_24px_50px_-24px_rgba(60,42,22,.55)] backdrop-blur-md">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={playing ? "Пауза" : "Запустить движение"}
                            title={playing ? "Пауза" : "Запустить"}
                            className="play-btn"
                          >
                            {playing ? (
                              <PauseIcon className="h-[18px] w-[18px]" />
                            ) : (
                              <PlayIcon className="ml-0.5 h-[18px] w-[18px]" />
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="truncate font-display text-[16px] leading-none">
                                {mTitle}
                              </span>
                              <span className="shrink-0 font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-soft">
                                {anim} · {animDef.ticks}t
                                <span className="hidden sm:inline">
                                  {" "}
                                  · {animDef.loop ? "цикл" : animDef.hold ? "удержание" : "один раз"}
                                </span>
                              </span>
                            </div>
                            <div className="mt-2.5 h-[3px] w-full overflow-hidden rounded-full bg-ink/10">
                              <div
                                key={`${anim}-${runId}`}
                                className={cn(
                                  "anim-progress h-full rounded-full bg-terra",
                                  !playing && "paused",
                                )}
                                style={{
                                  animationDuration: `${animDef.ticks / 20}s`,
                                  animationIterationCount: animDef.loop ? "infinite" : "1",
                                  animationFillMode: animDef.loop ? "none" : "forwards",
                                }}
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={replay}
                            aria-label="Повторить движение"
                            title="Повторить"
                            className="icon-btn icon-btn--sm"
                          >
                            <ReplayIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pointer-events-auto absolute bottom-4 left-1/2 w-[min(92%,24rem)] -translate-x-1/2 lg:bottom-5">
                      <div className="rounded-2xl border border-ink/10 bg-cream/90 px-3 py-2.5 shadow-[0_24px_50px_-24px_rgba(60,42,22,.55)] backdrop-blur-md">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={playing ? "Остановить вращение" : "Запустить вращение"}
                            title={playing ? "Пауза" : "Запустить"}
                            className="play-btn"
                          >
                            {playing ? (
                              <PauseIcon className="h-[18px] w-[18px]" />
                            ) : (
                              <PlayIcon className="ml-0.5 h-[18px] w-[18px]" />
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="truncate font-display text-[16px] leading-none">
                                {item.name}
                              </span>
                              <span className="shrink-0 font-mono text-[9.5px] uppercase tracking-[0.1em] text-ink-soft">
                                осмотр · 360°
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11px] leading-snug text-ink-soft">
                              {playing
                                ? "Медленный автоповорот · тяните сцену, чтобы осмотреть со всех сторон"
                                : "Вращение на паузе · камеру можно вращать вручную"}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </Stage>
            </section>

            {/* ───────────────────────── RIGHT PANEL ──────────────────────── */}
            <aside className={rightCls} aria-label="Сведения об экспонате">
              {stageMode === "bestiary" ? (
                <>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Eyebrow>{sp.eyebrow}</Eyebrow>
                      <span className="chip ml-auto">{roleName}</span>
                    </div>
                    <h2 className="mt-2.5 font-display text-[2.2rem] leading-[1.02] tracking-[-0.015em]">
                      {sp.name}
                      {role === "king" ? <span className="text-gold">.</span> : null}
                    </h2>
                    <p className="mt-1 font-display text-[14px] italic leading-snug text-ink-soft">
                      {sp.latin}
                    </p>
                    <p className="mt-3.5 font-display text-[17.5px] italic leading-snug text-ink/85">
                      {sp.tagline}
                    </p>
                    <p className="mt-2.5 text-[13px] leading-relaxed text-ink-soft">
                      {sp.description}
                    </p>
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {sp.traits.map((t) => (
                        <span
                          key={t}
                          className="rounded-full border border-ink/10 bg-cream/55 px-2.5 py-1 text-[11px] font-medium text-ink-soft"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-ink/10 pt-4">
                    <div className="flex items-center gap-2">
                      <Eyebrow>Движения</Eyebrow>
                      <span className="ml-auto font-mono text-[10px] text-ink-soft">
                        {ANIMS.length} состояний · 20t = 1 с
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                      {ANIMS.map((a) => {
                        const isActive = anim === a.id;
                        const title = motionTitle(a.id, role);
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => selectAnim(a.id)}
                            aria-pressed={isActive}
                            className={cn(
                              "flex flex-col gap-0.5 rounded-xl border px-2.5 py-2 text-left transition-all duration-200",
                              isActive
                                ? "border-ink/25 bg-ink text-cream shadow-[0_14px_24px_-18px_rgba(42,36,30,.85)]"
                                : "border-ink/10 bg-cream/45 hover:-translate-y-px hover:border-ink/20 hover:bg-cream",
                            )}
                          >
                            <span
                              className={cn(
                                "flex items-center justify-between gap-1 font-mono text-[9.5px] uppercase tracking-[0.1em]",
                                isActive ? "text-cream/65" : "text-ink-soft/80",
                              )}
                            >
                              <span>{a.id}</span>
                              <span>{a.ticks}t</span>
                            </span>
                            <span className="text-[12px] font-semibold leading-tight">
                              {a.id === "IDLE" ? title : a.ru}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3 rounded-2xl border border-ink/10 bg-cream/45 px-3 py-2.5">
                      <p className="text-[12px] leading-relaxed text-ink-soft">
                        <span className="font-semibold text-ink">{mTitle}</span>
                        {mTitle !== animDef.ru ? ` · ${animDef.ru}` : ""}. {mNote}
                      </p>
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-ink-soft/80">
                      ATTACK и HURT — одиночные: доигрывают и возвращаются в IDLE. DEATH (24 тика)
                      удерживает позу, пока вы не выберете другое движение.
                    </p>
                  </div>

                  <p className="border-t border-ink/10 pt-3 text-[11px] leading-relaxed text-ink-soft/80">
                    Движения синхронизируются с сервером через DataTracker сущности; DigGoal,
                    BuildGoal, HuntGoal, FleeGoal и кормушка сами выставляют нужное состояние.
                  </p>
                </>
              ) : (
                <>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Eyebrow>Предмет {item.index} / 09</Eyebrow>
                      <span className="chip ml-auto">{item.piece}</span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-end gap-x-3 gap-y-1">
                      <h2 className="font-display text-[2.1rem] leading-[1.02] tracking-[-0.015em]">
                        {item.name}
                      </h2>
                      <span className="mb-1 font-mono text-[11px] text-ink-soft">{item.code}</span>
                    </div>
                    <p className="mt-2.5 font-display text-[16.5px] italic leading-snug text-ink/85">
                      {item.blurb}
                    </p>
                    <p className="mt-2.5 text-[13px] leading-relaxed text-ink-soft">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {item.stats.map((s) => (
                      <div
                        key={s.label}
                        className="flex items-baseline justify-between gap-3 rounded-xl border border-ink/10 bg-cream/50 px-3 py-2"
                      >
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-soft">
                          {s.label}
                        </span>
                        <span className="text-right text-[12.5px] font-semibold text-ink">
                          {s.value}
                        </span>
                      </div>
                    ))}
                  </div>

                  {itemVariantDef ? (
                    <div className="rounded-2xl border border-ink/10 bg-cream/45 p-3">
                      <Eyebrow>{itemVariantDef.label}</Eyebrow>
                      <div
                        className={cn(
                          "mt-2.5 grid gap-1.5",
                          itemVariantDef.options.length === 4 ? "grid-cols-2" : "grid-cols-3",
                        )}
                      >
                        {itemVariantDef.options.map((opt, i) => {
                          const isActive = itemVariant === i;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => chooseVariant(i)}
                              aria-pressed={isActive}
                              className={cn(
                                "rounded-xl border px-2 py-2 text-[12px] font-semibold leading-tight transition-colors",
                                isActive
                                  ? "border-ink/25 bg-ink text-cream shadow-[0_12px_22px_-16px_rgba(42,36,30,.85)]"
                                  : "border-ink/10 bg-cream/50 text-ink-soft hover:bg-cream/80 hover:text-ink",
                              )}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-2.5 text-[11.5px] leading-relaxed text-ink-soft">
                        {itemVariantDef.kind === "stage"
                          ? "Каждый ПКМ отрезает один клин: 4 пласта → 3 → 2 → 1. Отрезанные клинья ложатся перед оставшимся блоком."
                          : "Три стадии наполнения. Полную кормушку звери находят сами и едят анимацией EAT."}
                      </p>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-1.5">
                    <span className="chip">16 px = 1 блок</span>
                    <span className="chip">объёмная модель из элементов</span>
                    <span className="chip">ванильная еда</span>
                  </div>

                  <p className="border-t border-ink/10 pt-3 text-[11.5px] leading-relaxed text-ink-soft/85">
                    Крафт: сыр из молока, блок собирается из 9 клиньев и разбирается обратно, корма —
                    из семян, пшеницы, моркови и рыбы. В руке предмет разворачивают display-трансформы,
                    поэтому он не переворачивается.
                  </p>
                </>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
