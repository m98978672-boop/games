// station: null — в инвентаре, 'table' — нужен верстак рядом, 'furnace' — печь или костёр.
// need: сюжетный флаг, открывающий рецепт.

export const RECIPES = [
  { id: 'planks', out: 'planks', count: 4, in: { log: 1 } },
  { id: 'stick', out: 'stick', count: 4, in: { planks: 2 } },
  { id: 'crafting_table', out: 'crafting_table', count: 1, in: { planks: 4 } },
  { id: 'torch', out: 'torch', count: 4, in: { stick: 1, coal: 1 } },
  { id: 'sandbag', out: 'sandbag', count: 2, in: { sand: 2 } },
  { id: 'bandage', out: 'bandage', count: 1, in: { leather: 1, berries: 2 } },
  { id: 'wood_pickaxe', out: 'wood_pickaxe', count: 1, in: { planks: 3, stick: 2 }, station: 'table' },
  { id: 'axe', out: 'axe', count: 1, in: { cobblestone: 3, stick: 2 }, station: 'table' },
  { id: 'shovel', out: 'shovel', count: 1, in: { cobblestone: 1, stick: 2 }, station: 'table' },
  { id: 'stone_pickaxe', out: 'stone_pickaxe', count: 1, in: { cobblestone: 3, stick: 2 }, station: 'table' },
  { id: 'iron_pickaxe', out: 'iron_pickaxe', count: 1, in: { iron_ingot: 3, stick: 2 }, station: 'table' },
  { id: 'machete', out: 'machete', count: 1, in: { iron_ingot: 2, stick: 1 }, station: 'table' },
  { id: 'steel_armor', out: 'steel_armor', count: 1, in: { iron_ingot: 8, leather: 3 }, station: 'table' },
  { id: 'furnace', out: 'furnace', count: 1, in: { cobblestone: 8 }, station: 'table' },
  { id: 'campfire', out: 'campfire', count: 1, in: { log: 2, stick: 3 }, station: 'table' },
  { id: 'ladder', out: 'ladder', count: 3, in: { stick: 7 }, station: 'table' },
  { id: 'bed', out: 'bed', count: 1, in: { planks: 3, leather: 2 }, station: 'table' },
  { id: 'stone_bricks', out: 'stone_bricks', count: 4, in: { cobblestone: 4 }, station: 'table' },
  { id: 'iron_block', out: 'iron_block', count: 1, in: { iron_ingot: 9 }, station: 'table' },
  { id: 'meat_cooked', out: 'meat_cooked', count: 1, in: { meat_raw: 1 }, station: 'furnace' },
  { id: 'iron_ingot', out: 'iron_ingot', count: 1, in: { iron_ore: 1, coal: 1 }, station: 'furnace' },
  { id: 'glass', out: 'glass', count: 2, in: { sand: 2, coal: 1 }, station: 'furnace' },
  { id: 'bricks', out: 'bricks', count: 2, in: { red_sand: 2, coal: 1 }, station: 'furnace' },
  { id: 'gunpowder', out: 'gunpowder', count: 2, in: { sulfur: 1, coal: 1 }, station: 'table' },
  { id: 'ammo_9mm', out: 'ammo_9mm', count: 12, in: { iron_ingot: 1, gunpowder: 1 }, station: 'table', need: 'ammoCraft' },
  { id: 'ammo_shell', out: 'ammo_shell', count: 8, in: { iron_ingot: 1, gunpowder: 1 }, station: 'table', need: 'ammoCraft' },
  { id: 'ammo_rifle', out: 'ammo_rifle', count: 20, in: { iron_ingot: 1, gunpowder: 2 }, station: 'table', need: 'ammoCraft' },
  { id: 'ammo_magnum', out: 'ammo_magnum', count: 6, in: { iron_ingot: 1, gunpowder: 2 }, station: 'table', need: 'ammoCraft' },
  { id: 'ammo_heavy', out: 'ammo_heavy', count: 5, in: { iron_ingot: 1, gunpowder: 2 }, station: 'table', need: 'ammoCraft' },
  { id: 'ammo_rocket', out: 'ammo_rocket', count: 1, in: { iron_ingot: 2, gunpowder: 4 }, station: 'table', need: 'ammoCraft' },
  { id: 'grenade', out: 'grenade', count: 1, in: { iron_ingot: 1, gunpowder: 3 }, station: 'table', need: 'ammoCraft' },
  { id: 'dynamite', out: 'dynamite', count: 1, in: { gunpowder: 4, stick: 1 }, station: 'table', need: 'ammoCraft' },
];

export function canCraft(inventory, recipe) {
  return Object.entries(recipe.in).every(([key, n]) => inventory.has(key, n));
}
