import type { ViewName } from "@/game/arsenal";
import type { StationHud } from "@/game/station";
import { cn } from "@/utils/cn";
import { Hearts, McButton } from "./ui";

const VIEWS: [ViewName, string][] = [
  ["all", "Стенд"],
  ["gun", "Оружие"],
  ["reload", "Перезарядка"],
  ["fire", "Стрельба"],
];

interface Props {
  hud: StationHud | null;
  view: ViewName;
  onFire: () => void;
  onReload: () => void;
  onStep: (d: number) => void;
  onView: (v: ViewName) => void;
  onReplay: () => void;
}

export function ActionBar({ hud, view, onFire, onReload, onStep, onView, onReplay }: Props) {
  const reloading = hud?.state === "reload";
  const fill = hud ? (reloading ? hud.reloadProgress : hud.ammo / hud.capacity) : 0;

  return (
    <div className="flex flex-col items-center gap-1.5">
      {hud && (
        <div className="flex items-center gap-2 text-[14px] text-white [text-shadow:2px_2px_0_#000]">
          <span>{hud.mobName}</span>
          <Hearts value={Math.ceil((hud.mobHp / hud.mobMax) * 20) / 2} size={14} />
          <span className="text-[#ff7a6b]">✖ {hud.kills}</span>
        </div>
      )}

      <div className="pointer-events-auto flex items-end gap-1.5">
        <McButton onClick={() => onStep(-1)} aria-label="Предыдущее оружие" title="Предыдущее (←)" className="w-9 px-0">
          ◀
        </McButton>
        <McButton onClick={onFire} className="mc-btn-fire" title="Пробел или F">
          Огонь
        </McButton>

        <div className="flex w-[104px] flex-col items-center sm:w-[210px]">
          <span
            className={cn("font-title text-[14px] leading-4 font-bold sm:text-[17px]", reloading ? "text-[#ffd23a]" : "text-[#80ff20]")}
            style={{ textShadow: "2px 0 #000, -2px 0 #000, 0 2px #000, 0 -2px #000" }}
          >
            {hud ? (reloading ? "ЗАРЯЖАЮ" : `${hud.ammo}/${hud.capacity}`) : ""}
          </span>
          <div className="relative mt-0.5 h-3 w-full border-2 border-black bg-[#2a2f1f]">
            <div className="h-full" style={{ width: `${fill * 100}%`, background: reloading ? "#ffc41e" : "#7ee81c" }} />
            <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0,transparent_calc(10%-2px),rgba(0,0,0,.7)_calc(10%-2px),rgba(0,0,0,.7)_10%)]" />
          </div>
        </div>

        <McButton onClick={onReload} disabled={reloading} title="Клавиша R">
          <span className="sm:hidden">⟳</span>
          <span className="hidden sm:inline">Перезарядка</span>
        </McButton>
        <McButton onClick={() => onStep(1)} aria-label="Следующее оружие" title="Следующее (→)" className="w-9 px-0">
          ▶
        </McButton>
      </div>

      <div className="pointer-events-auto flex flex-wrap justify-center gap-0.5 sm:gap-1">
        {VIEWS.map(([v, label], i) => (
          <McButton
            key={v}
            onClick={() => onView(v)}
            title={`Камера (${i + 1})`}
            className={cn("h-7 px-1.5 text-[12px] sm:px-2.5 sm:text-[13px]", view === v && "mc-btn-on")}
          >
            {label}
          </McButton>
        ))}
        <McButton onClick={onReplay} className="h-7 px-1.5 text-[12px] sm:px-2 sm:text-[13px]" title="Повторить демонстрацию перезарядки">
          ↻<span className="hidden sm:inline">Повтор</span>
        </McButton>
      </div>
    </div>
  );
}
