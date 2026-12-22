import { useEffect, useState } from "react";
import { WEAPONS } from "@/game/weapons";
import { cn } from "@/utils/cn";
import { POIS, RADIATION_SAFE } from "@/zone/pois";
import type { ZoneHud } from "@/zone/zone";
import { Hearts } from "../ui";
import { MiniMap } from "./MiniMap";

const doseColor = (d: number) => (d < 0.6 ? "#7ee81c" : d < 6 ? "#ffe14a" : d < 60 ? "#ff9a2a" : "#ff4a3a");

function Geiger({ dose, icon }: { dose: number; icon: string }) {
  // logarithmic scale: 0.1 … 1000 µSv/h
  const level = Math.max(0.03, Math.min(1, (Math.log10(dose) + 1) / 4));
  const digits = dose < 10 ? 2 : dose < 100 ? 1 : 0;
  return (
    <div className="mc-panel flex items-center gap-2 px-2 py-1.5">
      <img src={icon} alt="" className="pixelated h-8 w-8" />
      <div>
        <p className="text-[11px] leading-3 text-[#a9a596]">Фон (игровой)</p>
        <p className="text-[16px] leading-5 font-bold" style={{ color: doseColor(dose) }}>
          {dose.toLocaleString("ru-RU", { minimumFractionDigits: digits, maximumFractionDigits: digits })}
          <span className="ml-1 text-[11px] font-normal">мкЗв/ч</span>
        </p>
        <div className="mt-0.5 h-1.5 w-[118px] border border-black bg-[#2a2a24]">
          <div className="h-full" style={{ width: `${level * 100}%`, background: doseColor(dose) }} />
        </div>
        {dose >= RADIATION_SAFE && <p className="mt-1 max-w-[150px] text-[10px] leading-3 text-[#ff6a5a]">Опасный фон: здоровье снижается</p>}
      </div>
    </div>
  );
}

interface Props {
  hud: ZoneHud;
  map: HTMLCanvasElement;
  signIcon: string;
  touch: boolean;
}

export function WalkHud({ hud, map, signIcon, touch }: Props) {
  const weapon = WEAPONS[hud.weapon];
  const [title, setTitle] = useState<number | null>(null);

  useEffect(() => {
    if (hud.place === null) return;
    setTitle(hud.place);
    const t = window.setTimeout(() => setTitle(null), 3600);
    return () => window.clearTimeout(t);
  }, [hud.place]);

  return (
    <>
      {hud.scoped ? <div className="scope" /> : <div className="crosshair" />}

      {hud.station !== "none" && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2">
          <p className="mc-panel px-2.5 py-1 text-[13px] font-bold text-[#8fd36a] [text-shadow:1px_1px_0_#000]">
            {hud.station === "table" ? "🔨 Верстак рядом" : "🔥 Костёр или печь рядом"}
          </p>
        </div>
      )}

      {hud.nearbyGiver && (
        <div className={cn("pointer-events-none absolute inset-x-0 text-center text-[14px] font-bold text-[#ffff55] [text-shadow:2px_2px_0_#000]", touch ? "top-[310px]" : "bottom-[112px]")}>
          F — поговорить: {hud.nearbyGiver}
        </div>
      )}

      {title !== null && (
        <div key={title} className="place-title absolute inset-x-0 top-[22%] text-center [text-shadow:3px_3px_0_#000]">
          <p className="text-[24px] leading-8 font-bold sm:text-[34px]">{POIS[title].name}</p>
        </div>
      )}

      <div className="absolute top-2 right-2 flex flex-col items-end gap-1.5 md:top-3 md:right-3">
        <MiniMap map={map} hud={hud} size={touch ? 104 : 156} span={120} />
        <p className="text-[13px] [text-shadow:1px_1px_0_#000]">
          x {Math.floor(hud.x)} · z {Math.floor(hud.z)}
        </p>
      </div>

      <div className={cn("absolute left-2 md:left-3", touch ? "top-2" : "bottom-3")}>
        <Geiger dose={hud.radiation} icon={signIcon} />
      </div>

      <div className={cn("absolute flex flex-col items-end gap-0.5 [text-shadow:2px_2px_0_#000]", touch ? "top-[172px] right-2" : "right-3 bottom-3")}>
        <span className="text-[14px]">{weapon.name}</span>
        <span className={cn("text-[24px] leading-6 font-bold", hud.reloading ? "text-[#ffd23a]" : hud.ammo ? "text-white" : "text-[#ff6a5a]")}>
          {hud.reloading ? `${Math.round(hud.reloading * 100)}%` : `${hud.ammo}/${hud.capacity}`}
        </span>
        <span className="text-[12px] text-[#c9c4b4]">{hud.reloading ? "перезарядка" : touch ? "" : hud.ammo ? "R — перезарядить" : "патроны кончились"}</span>
        <span className="text-[13px] text-[#ff8a7b]">✖ {hud.kills}</span>
      </div>

      <div className={cn("absolute inset-x-0 flex justify-center", touch ? "top-2" : "bottom-[74px]")}>
        <Hearts value={Math.ceil(hud.hp) / 2} size={touch ? 13 : 17} />
      </div>
    </>
  );
}
