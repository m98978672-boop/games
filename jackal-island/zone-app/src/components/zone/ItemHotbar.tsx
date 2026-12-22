import { useState } from "react";
import { textureIcon } from "@/zone/blockTextures";
import { ITEM_ICONS, ITEM_NAMES, type Inventory, type ItemId } from "@/zone/items";
import { cn } from "@/utils/cn";

const cache = new Map<ItemId, string>();
function icon(id: ItemId) {
  let url = cache.get(id);
  if (!url) {
    url = textureIcon(ITEM_ICONS[id] ?? "stone");
    cache.set(id, url);
  }
  return url;
}

interface Props {
  slots: (ItemId | null)[];
  counts: Inventory;
  selected: number;
  onSelect: (i: number) => void;
}

/**
 * Хотбар классической версии: девять слотов 1–9, предметы слева направо
 * в порядке реестра, счётчик стака и подсветка выбранного слота.
 */
export function ItemHotbar({ slots, counts, selected, onSelect }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const held = slots[selected] ?? null;

  return (
    <div className="pointer-events-auto relative max-w-[calc(100vw-12px)]">
      {hover !== null && slots[hover] && (
        <div className="mc-tooltip pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 px-2.5 py-1 text-[14px] whitespace-nowrap text-[#ffff55]">
          {hover + 1}. {ITEM_NAMES[slots[hover]!]}
        </div>
      )}
      {held && (
        <p className="mb-1 text-center text-[13px] font-bold [text-shadow:2px_2px_0_#000]">{ITEM_NAMES[held]}</p>
      )}
      <div className="mc-bar no-scrollbar relative flex gap-[2px] overflow-x-auto p-[6px]">
        {slots.map((id, i) => (
          <button
            key={`${i}-${id ?? "empty"}`}
            type="button"
            aria-label={id ? ITEM_NAMES[id] : `Слот ${i + 1}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onSelect(i)}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
            className={cn("mc-slot relative h-11 w-11 p-0", selected === i && "mc-slot-active")}
          >
            {id && (
              <>
                <img src={icon(id)} alt="" draggable={false} className="pixelated h-full w-full" />
                <span className="absolute right-[1px] -bottom-[1px] text-[11px] leading-none font-bold text-white [text-shadow:1px_1px_0_#222]">
                  {counts[id] ?? 0}
                </span>
              </>
            )}
            <span className="absolute top-[1px] left-[2px] text-[10px] leading-none font-bold text-[#9a9a9a] [text-shadow:1px_1px_0_#000]">
              {i + 1}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
