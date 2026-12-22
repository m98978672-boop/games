import { useEffect, useRef, useState } from "react";
import { WEAPONS } from "@/game/weapons";
import { RARITY_COLORS } from "@/game/world";
import { cn } from "@/utils/cn";

export function Hotbar({ icons, selected, onSelect }: { icons: string[]; selected: number | null; onSelect: (i: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = scroller.current;
    if (!box || selected === null) return;
    const el = box.children[selected] as HTMLElement | undefined;
    if (el) box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" });
  }, [selected]);

  return (
    <div className="pointer-events-auto relative max-w-[calc(100vw-12px)]">
      {hover !== null && (
        <div
          className="mc-tooltip pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 px-2.5 py-1 text-[14px] whitespace-nowrap"
          style={{ color: RARITY_COLORS[WEAPONS[hover].rarity] }}
        >
          {hover + 1}. {WEAPONS[hover].name}
        </div>
      )}
      <div ref={scroller} className="mc-bar no-scrollbar relative flex gap-[2px] overflow-x-auto p-[6px]">
        {WEAPONS.map((w, i) => (
          <button
            key={w.id}
            type="button"
            aria-label={w.name}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onSelect(i)}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
            className={cn("mc-slot h-11 w-11 p-0", selected === i && "mc-slot-active")}
          >
            <img src={icons[i]} alt="" draggable={false} className="pixelated h-full w-full" />
            <span className="absolute right-[1px] -bottom-[1px] text-[11px] leading-none font-bold text-white [text-shadow:1px_1px_0_#222]">
              {w.capacity > 1 ? w.capacity : ""}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
