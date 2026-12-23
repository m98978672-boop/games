import type { Inventory, ItemId } from "./items";

// Реестр предметов живёт в items.ts (общий с хотбаром и панелью рюкзака);
// здесь — выживание, рецепты и лут ящиков. Типы ре-экспортируются для старых
// импортов, значения (ITEM_NAMES, ITEM_IDS) — только из items.ts.
export type { Inventory, ItemId } from "./items";

export interface Recipe {
  id: string;
  name: string;
  out: ItemId;
  count: number;
  in: Partial<Record<ItemId, number>>;
  /** null — крафтится из рюкзака; 'table' — нужен верстак рядом; 'furnace' — печь или костёр. */
  station?: "table" | "furnace" | null;
  /** Сюжетный флаг, открывающий рецепт (классическая версия). */
  need?: string;
}

/**
 * Полный набор рецептов: шесть рецептов выживания «Полыни» (их идентификаторы
 * держит тест выживания) плюс все рецепты классической версии из
 * jackal-island/src/game/recipes.js. Классические входы приведены к предметам
 * зоны: log → wood, cobblestone → stone, red_sand → sand, meat_cooked → cookedFood.
 * Три совпавших по идентификатору рецепта (planks, torch, campfire) оставлены
 * в зональной редакции — на них держится экономика выживания.
 */
export const RECIPES: Recipe[] = [
  // — выживание «Полыни» —
  { id: "planks", name: "Доски", out: "planks", count: 2, in: { wood: 1 } },
  { id: "campfire", name: "Костёр", out: "campfire", count: 1, in: { planks: 2, stone: 2 } },
  { id: "chest", name: "Ящик", out: "chest", count: 1, in: { planks: 4 } },
  { id: "medkit", name: "Аптечка", out: "medkit", count: 1, in: { fiber: 2, food: 1 } },
  { id: "ammo", name: "Патроны", out: "ammo", count: 12, in: { stone: 2, scrap: 1 } },
  { id: "torch", name: "Факелы", out: "torch", count: 4, in: { wood: 1, fiber: 1 } },
  // — классическая версия: верстак не нужен —
  { id: "stick", name: "Палки", out: "stick", count: 4, in: { planks: 2 } },
  { id: "crafting_table", name: "Верстак", out: "crafting_table", count: 1, in: { planks: 4 } },
  { id: "sandbag", name: "Мешки с песком", out: "sandbag", count: 2, in: { sand: 2 } },
  { id: "bandage", name: "Бинт", out: "bandage", count: 1, in: { leather: 1, berries: 2 } },
  // — классическая версия: верстак рядом —
  { id: "wood_pickaxe", name: "Деревянная кирка", out: "wood_pickaxe", count: 1, in: { planks: 3, stick: 2 }, station: "table" },
  { id: "axe", name: "Топор", out: "axe", count: 1, in: { stone: 3, stick: 2 }, station: "table" },
  { id: "shovel", name: "Лопата", out: "shovel", count: 1, in: { stone: 1, stick: 2 }, station: "table" },
  { id: "stone_pickaxe", name: "Каменная кирка", out: "stone_pickaxe", count: 1, in: { stone: 3, stick: 2 }, station: "table" },
  { id: "iron_pickaxe", name: "Железная кирка", out: "iron_pickaxe", count: 1, in: { iron_ingot: 3, stick: 2 }, station: "table" },
  { id: "machete", name: "Мачете", out: "machete", count: 1, in: { iron_ingot: 2, stick: 1 }, station: "table" },
  { id: "steel_armor", name: "Стальной нагрудник", out: "steel_armor", count: 1, in: { iron_ingot: 8, leather: 3 }, station: "table" },
  { id: "furnace", name: "Печь", out: "furnace", count: 1, in: { stone: 8 }, station: "table" },
  { id: "campfire_table", name: "Костёр для верстака", out: "campfire", count: 1, in: { wood: 2, stick: 3 }, station: "table" },
  { id: "ladder", name: "Лестница", out: "ladder", count: 3, in: { stick: 7 }, station: "table" },
  { id: "bed", name: "Кровать", out: "bed", count: 1, in: { planks: 3, leather: 2 }, station: "table" },
  { id: "stone_bricks", name: "Каменные блоки", out: "stone_bricks", count: 4, in: { stone: 4 }, station: "table" },
  { id: "iron_block", name: "Железный блок", out: "iron_block", count: 1, in: { iron_ingot: 9 }, station: "table" },
  { id: "gunpowder", name: "Порох", out: "gunpowder", count: 2, in: { sulfur: 1, coal: 1 }, station: "table" },
  { id: "ammo_9mm", name: "Патроны 9 мм", out: "ammo_9mm", count: 12, in: { iron_ingot: 1, gunpowder: 1 }, station: "table", need: "ammoCraft" },
  { id: "ammo_shell", name: "Дробь 12 калибра", out: "ammo_shell", count: 8, in: { iron_ingot: 1, gunpowder: 1 }, station: "table", need: "ammoCraft" },
  { id: "ammo_rifle", name: "Патроны автоматные", out: "ammo_rifle", count: 20, in: { iron_ingot: 1, gunpowder: 2 }, station: "table", need: "ammoCraft" },
  { id: "ammo_magnum", name: "Патроны магнум", out: "ammo_magnum", count: 6, in: { iron_ingot: 1, gunpowder: 2 }, station: "table", need: "ammoCraft" },
  { id: "ammo_heavy", name: "Патроны винтовочные", out: "ammo_heavy", count: 5, in: { iron_ingot: 1, gunpowder: 2 }, station: "table", need: "ammoCraft" },
  { id: "ammo_rocket", name: "Выстрел ПГ-7В", out: "ammo_rocket", count: 1, in: { iron_ingot: 2, gunpowder: 4 }, station: "table", need: "ammoCraft" },
  { id: "grenade", name: "Граната", out: "grenade", count: 1, in: { iron_ingot: 1, gunpowder: 3 }, station: "table", need: "ammoCraft" },
  { id: "dynamite", name: "Динамит", out: "dynamite", count: 1, in: { gunpowder: 4, stick: 1 }, station: "table", need: "ammoCraft" },
  // — классическая версия: печь или костёр —
  { id: "meat_cooked", name: "Жареное мясо", out: "cookedFood", count: 1, in: { meat_raw: 1 }, station: "furnace" },
  { id: "iron_ingot", name: "Железный слиток", out: "iron_ingot", count: 1, in: { iron_ore: 1, coal: 1 }, station: "furnace" },
  { id: "glass", name: "Стекло", out: "glass", count: 2, in: { sand: 2, coal: 1 }, station: "furnace" },
  { id: "bricks", name: "Кирпичи", out: "bricks", count: 2, in: { sand: 2, coal: 1 }, station: "furnace" },
];

/** Какие станки доступны игроку рядом (определяет зона по блокам мира). */
export interface Stations {
  table: boolean;
  furnace: boolean;
}

export class Survival {
  readonly inventory: Inventory = {
    wood: 0,
    planks: 0,
    stone: 0,
    fiber: 0,
    food: 1,
    cookedFood: 0,
    scrap: 0,
    ammo: 0,
    medkit: 0,
    campfire: 0,
    cactus: 0,
    chest: 0,
    torch: 0,
    artifact: 0,
  };

  add(item: ItemId, count = 1) {
    if (count <= 0) return;
    this.inventory[item] = (this.inventory[item] ?? 0) + count;
  }

  count(item: ItemId) {
    return this.inventory[item] ?? 0;
  }

  canCraft(recipe: Recipe, stations?: Stations) {
    if (recipe.station === "table" && !stations?.table) return false;
    if (recipe.station === "furnace" && !stations?.furnace) return false;
    return Object.entries(recipe.in).every(([item, count]) => this.count(item as ItemId) >= (count ?? 0));
  }

  /** Почему рецепт недоступен: «станка нет» или «не хватает ресурсов». */
  craftBlock(recipe: Recipe, stations?: Stations): "station" | "materials" | null {
    if (recipe.station === "table" && !stations?.table) return "station";
    if (recipe.station === "furnace" && !stations?.furnace) return "station";
    return Object.entries(recipe.in).every(([item, count]) => this.count(item as ItemId) >= (count ?? 0))
      ? null
      : "materials";
  }

  craft(id: string, stations?: Stations) {
    const recipe = RECIPES.find((r) => r.id === id);
    if (!recipe || !this.canCraft(recipe, stations)) return false;
    for (const [item, count] of Object.entries(recipe.in)) this.inventory[item as ItemId] = this.count(item as ItemId) - (count ?? 0);
    this.add(recipe.out, recipe.count);
    return true;
  }

  /** Campfire cooking is a separate mechanic, not just another recipe. */
  cook() {
    if (this.count("food") < 1) return false;
    this.inventory.food = this.count("food") - 1;
    this.add("cookedFood");
    return true;
  }

  snapshot(): Inventory {
    return { ...this.inventory };
  }
}

/** Deterministic loot: the same chest cannot be farmed by reloading. */
export function chestLoot(x: number, z: number): Inventory {
  const n = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
  return {
    planks: 2 + Math.floor(n * 3),
    stone: 1 + Math.floor(n * 4),
    food: 1,
    ammo: 6 + Math.floor(n * 7),
    scrap: 1 + Math.floor(n * 3),
    fiber: Math.floor(n * 3),
  };
}
