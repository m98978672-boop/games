import { textureIcon } from "@/zone/blockTextures";
import { ITEM_ICONS, ITEM_IDS, ITEM_NAMES, type Inventory, type ItemId } from "@/zone/items";
import { RECIPES, type Recipe } from "@/zone/survival";
import { McButton } from "../ui";

const icons = new Map<ItemId, string>();
function icon(item: ItemId) {
  let url = icons.get(item);
  if (!url) {
    url = textureIcon(ITEM_ICONS[item] ?? "stone");
    icons.set(item, url);
  }
  return url;
}

const GROUPS: { title: string; hint: string; station: Recipe["station"] }[] = [
  { title: "В рюкзаке", hint: "Доступно всегда", station: null },
  { title: "Верстак", hint: "Нужен поставленный верстак рядом", station: "table" },
  { title: "Печь или костёр", hint: "Нужен горящий костёр рядом", station: "furnace" },
];

interface Props {
  inventory: Inventory;
  /** станок рядом с игроком: верстак или печь/костёр */
  station: "none" | "table" | "furnace";
  onCraft: (id: string) => void;
  onUse: (item: ItemId) => void;
  onClose: () => void;
}

export function SurvivalPanel({ inventory, station, onCraft, onUse, onClose }: Props) {
  const owned = ITEM_IDS.filter((id) => (inventory[id] ?? 0) > 0);
  const stations = { table: station === "table", furnace: station === "furnace" };
  const usable = new Set(["medkit", "cookedFood", "campfire", "cactus", "chest"]);

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-3 pointer-events-auto" onClick={onClose}>
      <section className="mc-panel max-h-[92vh] w-full max-w-3xl overflow-y-auto p-4" onClick={(e) => e.stopPropagation()} aria-label="Рюкзак и крафт">
        <header className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-[24px] font-bold text-[#ffff55]">Рюкзак и крафт</h2>
          <McButton onClick={onClose} className="w-10 px-0" aria-label="Закрыть">✕</McButton>
        </header>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {owned.length === 0 && <p className="col-span-full text-[14px] text-[#c9c4b4]">Рюкзак пуст — иди в Зону, всё ещё впереди.</p>}
          {owned.map((item) => (
            <div key={item} className="flex items-center gap-2 border border-black/40 bg-black/20 p-2">
              <img src={icon(item)} alt="" className="pixelated h-8 w-8 border border-black" />
              <div className="min-w-0">
                <p className="truncate text-[13px]">{ITEM_NAMES[item]}</p>
                <p className="text-[16px] font-bold">× {inventory[item] ?? 0}</p>
              </div>
              {usable.has(item) && (inventory[item] ?? 0) > 0 && (
                <button
                  type="button"
                  className="ml-auto cursor-pointer text-[11px] text-[#8fd36a] hover:text-[#ffff55]"
                  onClick={() => onUse(item)}
                >
                  использовать
                </button>
              )}
            </div>
          ))}
        </div>

        {GROUPS.map((group) => {
          const recipes = RECIPES.filter((r) => (r.station ?? null) === group.station);
          if (recipes.length === 0) return null;
          return (
            <div key={group.title} className="mt-5">
              <h3 className="mb-1 flex items-baseline gap-2 text-[19px] font-bold text-[#55ffff]">
                {group.title}
                <span className="text-[12px] font-normal text-[#c9c4b4]">{group.hint}</span>
              </h3>
              <div className="grid gap-2 md:grid-cols-2">
                {recipes.map((recipe) => {
                  const ready = Object.entries(recipe.in).every(([item, count]) => (inventory[item as ItemId] ?? 0) >= (count ?? 0));
                  const stationOk = group.station === null || stations[group.station as "table" | "furnace"];
                  const blocked = !stationOk ? "станок рядом" : !ready ? "нет ресурсов" : null;
                  return (
                    <div key={recipe.id} className="flex items-center gap-2 border border-black/40 bg-black/20 p-2">
                      <img src={icon(recipe.out)} alt="" className="pixelated h-8 w-8 shrink-0 border border-black" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-bold">
                          {recipe.name} <span className="text-[#c9c4b4]">× {recipe.count}</span>
                        </p>
                        <p className="text-[12px] leading-4 text-[#c9c4b4]">
                          {Object.entries(recipe.in).map(([item, count]) => `${ITEM_NAMES[item as ItemId]} × ${count}`).join(" · ")}
                        </p>
                        {blocked && <p className="text-[11px] text-[#ff9a6a]">{blocked}</p>}
                      </div>
                      <McButton
                        onClick={() => onCraft(recipe.id)}
                        className={ready && stationOk ? "mc-btn-on shrink-0" : "shrink-0 opacity-45"}
                        disabled={!ready || !stationOk}
                      >
                        Сделать
                      </McButton>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        <p className="mt-4 text-[13px] leading-5 text-[#c9c4b4]">
          1–9 — слоты хотбара · F — открыть ящик, приготовить еду или добыть блок · I — закрыть рюкзак.
        </p>
      </section>
    </div>
  );
}
