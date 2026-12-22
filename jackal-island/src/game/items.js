// Реестр предметов: блоки, инструменты, оружие, патроны, еда, квестовые вещи.
import { B, BLOCKS } from '../world/blocks.js';
import { GUNS, isAutomatic } from './weapons.js';

export const ITEMS = {};

function item(key, name, props = {}) {
  ITEMS[key] = { key, name, stack: 64, type: 'material', ...props };
  return ITEMS[key];
}

const PLACEABLE = [
  'dirt', 'cobblestone', 'planks', 'log', 'sand', 'gravel', 'glass', 'bricks', 'stone_bricks', 'snow', 'torch',
  'crafting_table', 'furnace', 'dynamite', 'bed', 'campfire', 'red_sand', 'thatch', 'dark_planks', 'wool_red',
  'wool_white', 'wool_green', 'iron_block', 'ladder', 'flower_red', 'flower_yellow', 'mushroom', 'cactus', 'sandbag',
  'metal_sheet', 'lantern', 'mossy_cobblestone', 'hay', 'barrel', 'wool_black', 'pole', 'fuel_barrel', 'wire',
];
for (const key of PLACEABLE) item(key, BLOCKS[B[key]].name, { type: 'block', block: B[key] });

item('stick', 'Палка');
item('coal', 'Уголь');
item('iron_ore', 'Железная руда');
item('iron_ingot', 'Железный слиток');
item('sulfur', 'Сера');
item('gunpowder', 'Порох');
item('gold', 'Золото');
item('leather', 'Шкура');

item('meat_raw', 'Сырое мясо', { type: 'food', food: 3, heal: 0, sick: 0.25 });
item('meat_cooked', 'Жареное мясо', { type: 'food', food: 8, heal: 3 });
item('bread', 'Хлеб', { type: 'food', food: 6, heal: 1 });
item('apple', 'Яблоко', { type: 'food', food: 4, heal: 1 });
item('berries', 'Ягоды', { type: 'food', food: 2, heal: 0 });
item('canned', 'Тушёнка', { type: 'food', food: 10, heal: 3 });
item('bandage', 'Бинт', { type: 'medical', heal: 7, time: 1.1, stack: 16 });
item('medkit', 'Аптечка', { type: 'medical', heal: 20, time: 1.8, stack: 8 });

item('knife', 'Нож', { type: 'melee', damage: 8, cooldown: 0.42, reach: 2.8, stack: 1 });
item('machete', 'Мачете', { type: 'melee', damage: 13, cooldown: 0.55, reach: 3.1, stack: 1 });
item('wood_pickaxe', 'Деревянная кирка', { type: 'tool', tool: 'pick', speed: 2.6, tier: 1, damage: 4, stack: 1 });
item('stone_pickaxe', 'Каменная кирка', { type: 'tool', tool: 'pick', speed: 4.5, tier: 2, damage: 5, stack: 1 });
item('iron_pickaxe', 'Железная кирка', { type: 'tool', tool: 'pick', speed: 7, tier: 3, damage: 6, stack: 1 });
item('axe', 'Топор', { type: 'tool', tool: 'axe', speed: 5, tier: 1, damage: 9, stack: 1 });
item('shovel', 'Лопата', { type: 'tool', tool: 'shovel', speed: 5, tier: 1, damage: 3, stack: 1 });

for (const [key, { name, ...stats }] of Object.entries(GUNS)) {
  item(key, name, { type: 'gun', stack: 1, ...stats, auto: isAutomatic(stats.mode) });
}
item('grenade', 'Граната', { type: 'throwable', stack: 8 });

item('ammo_9mm', 'Патроны 9 мм', { type: 'ammo', stack: 250 });
item('ammo_magnum', 'Патроны магнум', { type: 'ammo', stack: 60 });
item('ammo_shell', 'Дробь 12 калибра', { type: 'ammo', stack: 64 });
item('ammo_rifle', 'Патроны автоматные', { type: 'ammo', stack: 300 });
item('ammo_heavy', 'Патроны винтовочные', { type: 'ammo', stack: 60 });
item('ammo_rocket', 'Выстрел ПГ-7В', { type: 'ammo', stack: 6 });

item('key', 'Ключ от клетки', { type: 'quest', stack: 1 });
item('crystal', 'Кристалл передатчика', { type: 'quest', stack: 1 });
item('vest', 'Бронежилет', { type: 'armor', armor: 0.35, stack: 1 });
item('steel_armor', 'Стальной нагрудник', { type: 'armor', armor: 0.5, stack: 1 });

export const getItem = (key) => ITEMS[key] || null;
export const isGun = (key) => ITEMS[key]?.type === 'gun';
