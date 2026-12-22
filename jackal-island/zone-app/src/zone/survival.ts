export const ITEM_NAMES = {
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
} as const;

export type ItemId = keyof typeof ITEM_NAMES;
export type Inventory = Partial<Record<ItemId, number>>;

export interface Recipe {
  id: string;
  name: string;
  out: ItemId;
  count: number;
  in: Partial<Record<ItemId, number>>;
}

/** Small, data-driven recipe list: adding a recipe does not require UI changes. */
export const RECIPES: Recipe[] = [
  { id: "planks", name: "Доски", out: "planks", count: 2, in: { wood: 1 } },
  { id: "campfire", name: "Костёр", out: "campfire", count: 1, in: { planks: 2, stone: 2 } },
  { id: "chest", name: "Ящик", out: "chest", count: 1, in: { planks: 4 } },
  { id: "medkit", name: "Аптечка", out: "medkit", count: 1, in: { fiber: 2, food: 1 } },
  { id: "ammo", name: "Патроны", out: "ammo", count: 12, in: { stone: 2, scrap: 1 } },
  { id: "torch", name: "Факелы", out: "torch", count: 4, in: { wood: 1, fiber: 1 } },
];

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

  canCraft(recipe: Recipe) {
    return Object.entries(recipe.in).every(([item, count]) => this.count(item as ItemId) >= (count ?? 0));
  }

  craft(id: string) {
    const recipe = RECIPES.find((r) => r.id === id);
    if (!recipe || !this.canCraft(recipe)) return false;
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
