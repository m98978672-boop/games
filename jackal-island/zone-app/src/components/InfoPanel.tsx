import type { StationHud } from "@/game/station";
import type { WeaponDef } from "@/game/weapons";
import { RARITY_COLORS } from "@/game/world";
import { cn } from "@/utils/cn";
import { Hearts, Segments } from "./ui";

export function InfoPanel({ def, index, total, hud }: { def: WeaponDef; index: number; total: number; hud: StationHud | null }) {
  const steps = hud?.steps ?? [];
  const active = hud?.demoStep ?? -1;
  const rows: [string, string][] = [
    ["Калибр", def.caliber],
    ["Магазин", `${def.capacity} ${def.reload === "rocket" ? "граната" : "патр."}`],
    ["Темп", def.rate],
    ["Масса", def.weight],
    ["Нач. скорость", `${def.velocity} м/с`],
    ["Создан", `${def.year}, ${def.country}`],
  ];

  return (
    <aside className="mc-tooltip pointer-events-auto px-3 py-2.5 text-[#b8b8b8] min-[1100px]:max-h-[calc(100vh-206px)] min-[1100px]:w-[312px] min-[1100px]:overflow-y-auto no-scrollbar">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-title text-[16px] leading-5 font-bold min-[1100px]:text-[17px]" style={{ color: RARITY_COLORS[def.rarity] }}>
          {def.name}
        </h2>
        <span className="shrink-0 text-[13px] text-[#777]">
          {index + 1}/{total}
        </span>
      </div>
      <p className="text-[15px] text-[#6f7bff]">{def.category}</p>

      {/* compact current step for narrow screens */}
      <p className="mt-1 text-[14px] text-[#ffff55] min-[1100px]:hidden">
        {active >= 0 ? `▶ ${steps[active]}` : "Перезарядка: пауза перед повтором"}
      </p>

      <div className="hidden min-[1100px]:block">
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-[14px] leading-[18px]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-[#8c8c8c]">{k}</dt>
              <dd className="text-right text-[#eee]">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-2 space-y-1 text-[13px]">
          <div className="flex items-center justify-between">
            <span>Урон</span>
            <Hearts value={def.stats.damage} size={13} />
          </div>
          <div className="flex items-center justify-between">
            <span>Темп огня</span>
            <Segments value={def.stats.rate} color="#ffb02e" />
          </div>
          <div className="flex items-center justify-between">
            <span>Точность</span>
            <Segments value={def.stats.accuracy} color="#55ff55" />
          </div>
          <div className="flex items-center justify-between">
            <span>Дальность</span>
            <Segments value={def.stats.range} color="#55ffff" />
          </div>
        </div>

        <p className="mt-2 text-[14px] leading-[17px] text-[#b77bff] italic">{def.blurb}</p>

        <div className="mt-2 border-t-2 border-[#3a1a7a] pt-1.5">
          <p className="font-title text-[12px] leading-4 font-bold text-[#ffaa00]">КАК ПЕРЕЗАРЯЖАЮТ</p>
          <ol className="mt-1 space-y-0.5">
            {steps.map((s, i) => (
              <li
                key={s}
                className={cn(
                  "flex gap-2 px-1 text-[14px] leading-[18px]",
                  i === active ? "bg-[#ffff55]/15 text-[#ffff55]" : active > i ? "text-[#55ff55]" : "text-[#8c8c8c]",
                )}
              >
                <span className="w-3 shrink-0">{active > i ? "✔" : i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <div className="mt-1.5 h-1.5 bg-black/60">
            <div className="h-full bg-[#ffaa00]" style={{ width: `${(hud?.demoProgress ?? 0) * 100}%` }} />
          </div>
        </div>
      </div>
    </aside>
  );
}
