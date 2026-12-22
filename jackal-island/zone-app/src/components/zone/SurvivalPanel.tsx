import { textureIcon, type TexName } from "@/zone/blockTextures";
import { ITEM_NAMES, RECIPES, type Inventory, type ItemId } from "@/zone/survival";
import { McButton } from "../ui";

const ICONS: Record<ItemId, TexName> = {
  wood: "logTop",
  planks: "planks",
  stone: "stone",
  fiber: "tallGrass",
  food: "cannedFood",
  cookedFood: "cookedFood",
  scrap: "metalRust",
  ammo: "gold",
  medkit: "metalWhite",
  campfire: "campfireFlame",
  cactus: "cactusSide",
  chest: "chestSide",
  torch: "lamp",
  artifact: "corium",
};

const icons = new Map<ItemId, string>();
function icon(item: ItemId) {
  let url = icons.get(item);
  if (!url) {
    url = textureIcon(ICONS[item]);
    icons.set(item, url);
  }
  return url;
}

interface Props {
  inventory: Inventory;
  onCraft: (id: string) => void;
  onUse: (item: ItemId) => void;
  onClose: () => void;
}

export function SurvivalPanel({ inventory, onCraft, onUse, onClose }: Props) {
  const items = Object.keys(ITEM_NAMES) as ItemId[];
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-3 pointer-events-auto" onClick={onClose}>
      <section className="mc-panel max-h-[92vh] w-full max-w-3xl overflow-y-auto p-4" onClick={(e) => e.stopPropagation()} aria-label="Рюкзак и крафт">
        <header className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-[24px] font-bold text-[#ffff55]">Рюкзак и верстак</h2>
          <McButton onClick={onClose} className="w-10 px-0" aria-label="Закрыть">✕</McButton>
        </header>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {items.map((item) => (
            <div key={item} className="flex items-center gap-2 border border-black/40 bg-black/20 p-2">
              <img src={icon(item)} alt="" className="pixelated h-8 w-8 border border-black" />
              <div className="min-w-0">
                <p className="truncate text-[13px]">{ITEM_NAMES[item]}</p>
                <p className="text-[16px] font-bold">× {inventory[item] ?? 0}</p>
              </div>
              {(["medkit", "cookedFood", "campfire", "cactus", "chest"] as ItemId[]).includes(item) && (inventory[item] ?? 0) > 0 && (
                <button type="button" className="ml-auto cursor-pointer text-[11px] text-[#8fd36a] hover:text-[#ffff55]" onClick={() => onUse(item)}>
                  использовать
                </button>
              )}
            </div>
          ))}
        </div>
        <h3 className="mb-2 mt-5 text-[19px] font-bold text-[#55ffff]">Рецепты</h3>
        <div className="grid gap-2 md:grid-cols-2">
          {RECIPES.map((recipe) => {
            const ready = Object.entries(recipe.in).every(([item, count]) => (inventory[item as ItemId] ?? 0) >= (count ?? 0));
            return (
              <div key={recipe.id} className="flex items-center gap-2 border border-black/40 bg-black/20 p-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold">{recipe.name} <span className="text-[#c9c4b4]">× {recipe.count}</span></p>
                  <p className="text-[12px] leading-4 text-[#c9c4b4]">
                    {Object.entries(recipe.in).map(([item, count]) => `${ITEM_NAMES[item as ItemId]} × ${count}`).join(" · ")}
                  </p>
                </div>
                <McButton onClick={() => onCraft(recipe.id)} className={ready ? "mc-btn-on shrink-0" : "shrink-0 opacity-45"} disabled={!ready}>
                  Сделать
                </McButton>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-[13px] leading-5 text-[#c9c4b4]">F — открыть ящик, приготовить еду или добыть блок. I — закрыть рюкзак.</p>
      </section>
    </div>
  );
}
