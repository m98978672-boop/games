import type { TexName } from "./blockTextures";

/**
 * Реестр предметов «Полыни»: предметы выживания зоны плюс полный набор
 * классической версии (jackal-island/src/game/items.js) — материалы,
 * инструменты, патроны, станки. Порядок ключей задаёт порядок заполнения
 * хотбара: первые девять предметов с ненулевым счётом живут в слотах 1–9.
 */
export const ITEM_NAMES = {
  // — выживание «Полыни» —
  wood: "Древесина",
  planks: "Доски",
  stone: "Камень",
  fiber: "Волокно",
  food: "Консервы",
  cookedFood: "Жареная еда",
  scrap: "Металлолом",
  ammo: "Патроны",
  medkit: "Аптечка",
  campfire: "Костёр",
  cactus: "Кактус",
  chest: "Ящик",
  torch: "Факел",
  artifact: "Артефакт",
  // — материалы классической версии —
  stick: "Палка",
  coal: "Уголь",
  sand: "Песок",
  iron_ore: "Железная руда",
  iron_ingot: "Железный слиток",
  sulfur: "Сера",
  gunpowder: "Порох",
  gold: "Золото",
  leather: "Шкура",
  berries: "Ягоды",
  meat_raw: "Сырое мясо",
  bread: "Хлеб",
  apple: "Яблоко",
  canned: "Тушёнка",
  bandage: "Бинт",
  // — клинки, инструменты и броня —
  knife: "Нож",
  machete: "Мачете",
  wood_pickaxe: "Деревянная кирка",
  stone_pickaxe: "Каменная кирка",
  iron_pickaxe: "Железная кирка",
  axe: "Топор",
  shovel: "Лопата",
  vest: "Бронежилет",
  steel_armor: "Стальной нагрудник",
  // — патроны и боеприпасы —
  ammo_9mm: "Патроны 9 мм",
  ammo_magnum: "Патроны магнум",
  ammo_shell: "Дробь 12 калибра",
  ammo_rifle: "Патроны автоматные",
  ammo_heavy: "Патроны винтовочные",
  ammo_rocket: "Выстрел ПГ-7В",
  grenade: "Граната",
  dynamite: "Динамит",
  // — станки, строительство, квест —
  crafting_table: "Верстак",
  furnace: "Печь",
  ladder: "Лестница",
  bed: "Кровать",
  stone_bricks: "Каменные блоки",
  iron_block: "Железный блок",
  glass: "Стекло",
  bricks: "Кирпичи",
  sandbag: "Мешок с песком",
  key: "Ключ от клетки",
  crystal: "Кристалл передатчика",
} as const;

export type ItemId = keyof typeof ITEM_NAMES;

/** Порядок заполнения хотбара и сетки рюкзака. */
export const ITEM_IDS = Object.keys(ITEM_NAMES) as ItemId[];

export type Inventory = Partial<Record<ItemId, number>>;

/** Предметы, которые ставятся в мире отдельной кнопкой (как в классической версии). */
const PLACEABLE = new Set<ItemId>([
  "campfire", "chest", "cactus", "torch", "crafting_table", "furnace",
  "ladder", "bed", "sandbag", "stone_bricks", "iron_block", "glass", "bricks",
]);

/** Инструменты, броня, оружие ближнего боя и квестовые вещи не стакаются. */
const STACK_ONE = new Set<ItemId>([
  "knife", "machete", "wood_pickaxe", "stone_pickaxe", "iron_pickaxe", "axe", "shovel",
  "vest", "steel_armor", "key", "crystal", "artifact", "bed", "crafting_table", "furnace",
]);

export function itemStack(id: ItemId): number {
  if (STACK_ONE.has(id)) return 1;
  if (id.startsWith("ammo_")) return id === "ammo_rocket" ? 6 : 60;
  if (id === "grenade") return 8;
  if (id === "dynamite") return 4;
  if (id === "medkit") return 8;
  if (id === "bandage") return 16;
  return 64;
}

export function isPlaceable(id: ItemId): boolean {
  return PLACEABLE.has(id);
}

/**
 * Иконки — пиксельные текстуры зоны (тот же приём, что у панели выживания).
 * Для предметов без родной текстуры берём ближайший по смыслу материал.
 */
export const ITEM_ICONS: Record<ItemId, TexName> = {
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
  stick: "pole",
  coal: "graphite",
  sand: "sand",
  iron_ore: "oreIron",
  iron_ingot: "metalWhite",
  sulfur: "metalYellow",
  gunpowder: "rubble",
  gold: "gold",
  leather: "hayTop",
  berries: "flowerRed",
  meat_raw: "rust",
  bread: "wheat",
  apple: "flowerRed",
  canned: "cannedFood",
  bandage: "whitewash",
  knife: "metalWhite",
  machete: "metalWhite",
  wood_pickaxe: "planksOld",
  stone_pickaxe: "concrete",
  iron_pickaxe: "metalWhite",
  axe: "metalWhite",
  shovel: "metalWhite",
  vest: "camo",
  steel_armor: "metalGreen",
  ammo_9mm: "gold",
  ammo_magnum: "gold",
  ammo_shell: "metalRed",
  ammo_rifle: "gold",
  ammo_heavy: "gold",
  ammo_rocket: "metalYellow",
  grenade: "metalGreen",
  dynamite: "brick",
  crafting_table: "craftingTop",
  furnace: "brickWhite",
  ladder: "pole",
  bed: "roofRed",
  stone_bricks: "rubble",
  iron_block: "metalWhite",
  glass: "glass",
  bricks: "brick",
  sandbag: "sandbag",
  key: "gold",
  crystal: "oreUran",
};

/** Хотбар классической версии: первые девять предметов из рюкзака, слева направо. */
export function hotbarLayout(inv: Inventory): (ItemId | null)[] {
  const slots: (ItemId | null)[] = new Array(9).fill(null);
  let n = 0;
  for (const id of ITEM_IDS) {
    if ((inv[id] ?? 0) > 0) {
      slots[n++] = id;
      if (n === 9) break;
    }
  }
  return slots;
}
