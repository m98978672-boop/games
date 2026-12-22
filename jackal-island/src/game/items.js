// Реестр предметов: блоки, инструменты, оружие, патроны, еда, квестовые вещи.
import { B, BLOCKS } from '../world/blocks.js';

export const ITEMS = {};

function item(key, name, props = {}) {
  ITEMS[key] = { key, name, stack: 64, type: 'material', ...props };
  return ITEMS[key];
}

const PLACEABLE = [
  'dirt', 'cobblestone', 'planks', 'log', 'sand', 'gravel', 'glass', 'bricks', 'stone_bricks', 'snow', 'torch',
  'crafting_table', 'furnace', 'dynamite', 'bed', 'campfire', 'red_sand', 'thatch', 'dark_planks', 'wool_red',
  'wool_white', 'wool_green', 'iron_block', 'ladder', 'flower_red', 'flower_yellow', 'mushroom', 'cactus', 'sandbag',
  'metal_sheet', 'lantern', 'mossy_cobblestone', 'hay', 'barrel', 'wool_black', 'pole',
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

item('pistol', 'Пистолет', {
  type: 'gun', stack: 1, damage: 8, rate: 4.5, auto: false, clip: 12, reload: 1.25, ammo: 'ammo_9mm',
  spread: 0.022, aimSpread: 0.006, range: 70, pellets: 1, recoil: 0.022, zoom: 1.25, sound: 'pistol',
});
item('shotgun', 'Дробовик', {
  type: 'gun', stack: 1, damage: 4.5, rate: 1.15, auto: false, clip: 6, reload: 2.1, ammo: 'ammo_shell',
  spread: 0.075, aimSpread: 0.052, range: 32, pellets: 9, recoil: 0.075, zoom: 1.15, sound: 'shotgun',
});
item('rifle', 'Автомат', {
  type: 'gun', stack: 1, damage: 8, rate: 9, auto: true, clip: 30, reload: 1.9, ammo: 'ammo_rifle',
  spread: 0.03, aimSpread: 0.009, range: 95, pellets: 1, recoil: 0.014, zoom: 1.5, sound: 'rifle',
});
item('sniper', 'Снайперская винтовка', {
  type: 'gun', stack: 1, damage: 55, rate: 0.8, auto: false, clip: 5, reload: 2.6, ammo: 'ammo_rifle',
  spread: 0.06, aimSpread: 0.0006, range: 170, pellets: 1, recoil: 0.06, zoom: 4, sound: 'sniper',
});
item('grenade', 'Граната', { type: 'throwable', stack: 8 });

item('ammo_9mm', 'Патроны 9 мм', { type: 'ammo', stack: 120 });
item('ammo_shell', 'Дробь', { type: 'ammo', stack: 48 });
item('ammo_rifle', 'Патроны 5,45', { type: 'ammo', stack: 180 });

item('key', 'Ключ от клетки', { type: 'quest', stack: 1 });
item('crystal', 'Кристалл передатчика', { type: 'quest', stack: 1 });
item('vest', 'Бронежилет', { type: 'armor', armor: 0.35, stack: 1 });
item('steel_armor', 'Стальной нагрудник', { type: 'armor', armor: 0.5, stack: 1 });

export const getItem = (key) => ITEMS[key] || null;
export const isGun = (key) => ITEMS[key]?.type === 'gun';
