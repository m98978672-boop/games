import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  drawRealm,
  generateRealm,
  realmCellInfo,
  TOP_PRIORITY,
  type RealmCellInfo,
  type RealmMap,
  type RealmRect,
} from "@/lib/realm";
import { ReplayIcon } from "@/components/icons";

const newSeed = () => Math.floor(Math.random() * 9000) + 1000;
const nf = new Intl.NumberFormat("ru-RU");
const pct = (v: number) => `${(v * 100).toFixed(v < 0.01 ? 1 : 0)}%`;
const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "0");
const clockOf = (ts: number) =>
  new Date(ts).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });

function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={className ? `eyebrow ${className}` : "eyebrow"}>{children}</p>;
}

/**
 * Realm tab: regenerates the survey every time it opens, then paints and
 * re-paints on resize. Nothing here is a static bitmap.
 */
export function RealmView() {
  const [map, setMap] = useState<RealmMap>(() => generateRealm(newSeed()));
  const [hover, setHover] = useState<RealmCellInfo | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rectRef = useRef<RealmRect | null>(null);

  // paint + repaint on resize; remember the current map rect for hover hit-testing
  useEffect(() => {
    const c = canvasRef.current;
    const wrap = wrapRef.current;
    if (!c || !wrap) return;
    let raf = 0;
    const run = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        rectRef.current = drawRealm(c, map);
      });
    };
    run();
    const ro = new ResizeObserver(run);
    ro.observe(wrap);
    let alive = true;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready
        .then(() => {
          if (alive) run();
        })
        .catch(() => undefined);
    }
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [map]);

  const handleMove = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>) => {
      const c = canvasRef.current;
      const rect = rectRef.current;
      if (!c || !rect) return;
      const box = c.getBoundingClientRect();
      const px = event.clientX - box.left;
      const py = event.clientY - box.top;
      if (px < rect.x || py < rect.y || px > rect.x + rect.size || py > rect.y + rect.size) {
        setHover((prev) => (prev ? null : prev));
        return;
      }
      const cx = Math.floor((px - rect.x) / rect.cellW);
      const cy = Math.floor((py - rect.y) / rect.cellH);
      const info = realmCellInfo(map, cx, cy);
      setHover((prev) => {
        if (!info) return null;
        if (
          prev &&
          prev.cx === info.cx &&
          prev.cy === info.cy &&
          prev.biome === info.biome &&
          prev.loaded === info.loaded
        ) {
          return prev;
        }
        return info;
      });
    },
    [map],
  );

  const rescan = () => {
    setHover(null);
    rectRef.current = null;
    setMap(generateRealm(newSeed()));
  };

  const claimed = map.clans.reduce((sum, c) => sum + c.count, 0);
  const spanX = map.bounds.maxX - map.bounds.minX + map.step;
  const spanZ = map.bounds.maxZ - map.bounds.minZ + map.step;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:gap-5 lg:overflow-hidden">
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[26px] border border-ink/10 bg-cream/70 shadow-[0_28px_70px_-44px_rgba(60,42,22,.55)] backdrop-blur-sm">
        <header className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-ink/10 px-4 py-3 sm:px-5">
          <div className="mr-1 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-terra" />
            <span className="text-[12.5px] font-semibold leading-none">Свежий скан местности</span>
          </div>
          <span className="chip font-mono">SEED {String(map.seed).padStart(4, "0")}</span>
          <span className="chip hidden sm:inline-flex">точек: {nf.format(map.sampleCount)}</span>
          <span className="chip hidden md:inline-flex">шаг {map.step} блока</span>
          <span className="chip hidden xl:inline-flex">кэш 30 с</span>
          <span className="hidden text-[11px] text-ink-soft xl:inline">
            собрано в {clockOf(map.generatedAt)}
          </span>
          <button
            type="button"
            onClick={rescan}
            className="ml-auto inline-flex items-center gap-2 rounded-full bg-ink px-3.5 py-2 text-[12px] font-semibold leading-none text-cream shadow-[0_14px_26px_-16px_rgba(42,36,30,.9)] transition-all duration-200 hover:-translate-y-px hover:bg-[#3a3128]"
          >
            <ReplayIcon className="h-4 w-4" />
            Пересканировать
          </button>
        </header>

        <div ref={wrapRef} className="relative min-h-[380px] flex-1 lg:min-h-0">
          <canvas
            ref={canvasRef}
            className="absolute inset-x-0 top-0 bottom-[20px] block h-[calc(100%-20px)] w-full"
            style={{ touchAction: "pan-y" }}
            role="img"
            aria-label="Автоматическая карта мира: биомы, верхние блоки, высоты и территории кланов"
            onPointerMove={handleMove}
            onPointerLeave={() => setHover((prev) => (prev ? null : prev))}
          />
          <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-center">
            {hover ? (
              hover.loaded ? (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-2xl border border-ink/10 bg-cream/95 px-3 py-2 text-[11px] leading-none text-ink shadow-[0_18px_36px_-22px_rgba(60,42,22,.6)] backdrop-blur">
                  <span className="font-mono text-[10px] text-ink-soft">
                    X {signed(hover.x)} · Z {signed(hover.z)}
                  </span>
                  <span className="hidden h-3 w-px bg-ink/15 sm:block" />
                  <span className="font-semibold">{hover.biome}</span>
                  <span className="text-ink-soft">
                    {hover.top} · Y={hover.height}
                  </span>
                  {hover.clan ? (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: hover.clanColor ?? "#999" }}
                      />
                      {hover.clan}
                    </span>
                  ) : (
                    <span className="text-ink-soft">ничей</span>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-ink/10 bg-cream/90 px-3 py-2 text-[11px] leading-none text-ink-soft backdrop-blur">
                  Неразведанные чанки · тёмный пергамент
                </div>
              )
            ) : (
              <div className="hidden rounded-2xl border border-ink/10 bg-cream/80 px-3 py-2 text-[11px] leading-none text-ink-soft backdrop-blur sm:block">
                Наведите курсор: биом, верхний блок, высота и клан в точке
              </div>
            )}
          </div>
        </div>
      </section>

      <aside className="scroll-thin flex w-full shrink-0 flex-col gap-4 lg:min-h-0 lg:w-[21rem] lg:overflow-y-auto lg:pb-1 lg:pr-1">
        <section className="rounded-[24px] border border-ink/10 bg-cream/70 p-4 backdrop-blur-sm sm:p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-[24px] leading-none tracking-[-0.01em]">Легенда</h2>
            <span className="text-[10px] font-bold uppercase tracking-[.18em] text-ink-soft">
              по данным скана
            </span>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
            Собрана автоматически: только те биомы и кланы, что реально попали на карту, по убыванию
            площади покрытия.
          </p>

          <Eyebrow className="mt-4">Биомы</Eyebrow>
          <ul className="mt-2.5 flex flex-col gap-2">
            {map.biomes.map((b) => (
              <li key={b.id}>
                <div className="flex items-center gap-2 text-[12.5px] leading-none">
                  <span
                    className="h-3 w-3 shrink-0 rounded-[4px] ring-1 ring-ink/10"
                    style={{ backgroundColor: b.color }}
                  />
                  <span className="min-w-0 flex-1 truncate">{b.name}</span>
                  <span className="font-mono text-[10.5px] text-ink-soft">{pct(b.share)}</span>
                </div>
                <div className="ml-5 mt-1.5 h-[3px] overflow-hidden rounded-full bg-ink/[.07]">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${Math.max(3, b.share * 100)}%`, backgroundColor: b.color }}
                  />
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-5 border-t border-ink/10 pt-4">
            <Eyebrow>Кланы</Eyebrow>
            <ul className="mt-2.5 flex flex-col gap-2">
              {map.clans.map((c) => (
                <li key={c.id} className="rounded-2xl border border-ink/10 bg-cream/55 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-[4px] ring-1 ring-ink/10"
                      style={{ backgroundColor: c.color }}
                    />
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold leading-none">
                      {c.name}
                    </span>
                    <span className="font-mono text-[10.5px] text-ink-soft">{pct(c.share)}</span>
                  </div>
                  <p className="mt-1.5 pl-5 text-[11px] leading-snug text-ink-soft">{c.species}</p>
                  <div className="mt-2 flex items-center gap-1.5 pl-5 text-[11px] leading-none">
                    <span className="font-semibold text-ink/80">{c.capitalName}</span>
                    <span className="text-ink-soft">·</span>
                    <span className="font-mono text-[10px] text-ink-soft">
                      {signed(c.capital.x)} / {signed(c.capital.z)}
                    </span>
                    <span className="ml-auto text-[10px] font-semibold uppercase tracking-[.12em] text-ink-soft/80">
                      столица
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="rounded-[24px] border border-ink/10 bg-cream/70 p-4 backdrop-blur-sm sm:p-5">
          <Eyebrow>Сводка сканирования</Eyebrow>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
            <div>
              <dt className="text-[11px] leading-snug text-ink-soft">Точек с шагом {map.step} блока</dt>
              <dd className="mt-0.5 font-display text-[25px] leading-none">{nf.format(map.sampleCount)}</dd>
            </div>
            <div>
              <dt className="text-[11px] leading-snug text-ink-soft">Загружено чанков</dt>
              <dd className="mt-0.5 font-display text-[25px] leading-none">
                {Math.round((map.loadedCount / map.total) * 100)}%
              </dd>
            </div>
            <div>
              <dt className="text-[11px] leading-snug text-ink-soft">Земля под кланами</dt>
              <dd className="mt-0.5 font-display text-[25px] leading-none">
                {map.loadedCount ? pct(claimed / map.loadedCount) : "0%"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] leading-snug text-ink-soft">Высоты, Y</dt>
              <dd className="mt-0.5 font-display text-[25px] leading-none">
                {Math.round(map.minY)}–{Math.round(map.maxY)}
              </dd>
            </div>
          </dl>
          <p className="mt-3.5 text-[11.5px] leading-relaxed text-ink-soft">
            Сетка {map.cols}×{map.rows} точек · {spanX}×{spanZ} блоков · обновление данных не чаще
            раза в 30 секунд, только по загруженным чанкам.
          </p>
        </section>

        <section className="rounded-[24px] border border-ink/10 bg-cream/55 p-4 backdrop-blur-sm sm:p-5">
          <Eyebrow>Как читается карта</Eyebrow>
          <ul className="mt-2.5 flex flex-col gap-2 text-[12px] leading-relaxed text-ink-soft">
            <li>
              <b className="font-semibold text-ink">Цвет.</b> Тинт биома для травы, листвы и воды
              (BiomeColors) плюс цвет верхнего блока; модовым биомам — fallback-тинт.
            </li>
            <li>
              <b className="font-semibold text-ink">Приоритет блоков:</b> {TOP_PRIORITY.join(" > ")}.
            </li>
            <li>
              <b className="font-semibold text-ink">Рельеф.</b> Затенение склона и горизонтали каждые 16
              блоков по Y.
            </li>
            <li>
              <b className="font-semibold text-ink">Власть.</b> Диаграмма Вороного по ближайшей
              столице: заливка — цвет клана, светлая линия — граница владений.
            </li>
            <li>
              <b className="font-semibold text-ink">Метки.</b> Крест — столица,{" "}
              <span className="font-mono text-[11px]">S</span> — спавн, круг со стрелкой — игрок,
              пунктир — его радиус. Неразведанное — тёмный пергамент.
            </li>
          </ul>
          <p className="mt-3 border-t border-ink/10 pt-3 text-[11px] leading-relaxed text-ink-soft/85">
            Компас всегда сверху; север совпадает с −Z, шкала внизу слева. Сетка проведена через
            каждые 64 блока, подписи — по краям.
          </p>
        </section>
      </aside>
    </div>
  );
}
