// Содержимое ящиков и торговля.

export const LOOT = {
  wreck: [['knife', 1], ['pistol', 1], ['ammo_9mm', 36], ['canned', 2], ['bandage', 2]],
  house: [['bread', 2], ['torch', 6], ['apple', 3]],
  mill: [['bandage', 3], ['ammo_9mm', 24], ['ammo_shell', 8], ['bread', 2]],
  camp: [['ammo_9mm', 16], ['canned', 1], ['coin', 8]],
  mine: [['coal', 4], ['iron_ore', 1], ['torch', 8], ['bandage', 2], ['ammo_shell', 6]],
  quarry: [['dynamite', 4], ['grenade', 3], ['ammo_rifle', 40], ['medkit', 1]],
  barracks: [['ammo_9mm', 24], ['ammo_shell', 10], ['ammo_rifle', 30], ['bread', 3], ['coin', 12]],
  keep: [['crystal', 1], ['coin', 40], ['medkit', 2], ['ammo_rifle', 60]],
  tower: [['medkit', 1], ['ammo_rifle', 20], ['canned', 2]],
};

export const TRADE = [
  { id: 'ammo9', key: 'ammo_9mm', count: 24, price: 6 },
  { id: 'shell', key: 'ammo_shell', count: 10, price: 8 },
  { id: 'rifle', key: 'ammo_rifle', count: 30, price: 10, need: 'ammoCraft' },
  { id: 'bandage', key: 'bandage', count: 3, price: 6 },
  { id: 'medkit', key: 'medkit', count: 1, price: 12 },
  { id: 'bread', key: 'bread', count: 3, price: 5 },
  { id: 'torch', key: 'torch', count: 8, price: 3 },
  { id: 'sandbag', key: 'sandbag', count: 8, price: 4 },
  { id: 'grenade', key: 'grenade', count: 2, price: 16, need: 'ammoCraft' },
  { id: 'machete', key: 'machete', count: 1, price: 18 },
  { id: 'shotgun', key: 'shotgun', count: 1, price: 45, once: true },
  { id: 'vest', key: 'vest', count: 1, price: 40, once: true },
  { id: 'dynamite', key: 'dynamite', count: 2, price: 20, need: 'quarryLooted' },
];

export const SELL = { gold: 10, leather: 3, meat_raw: 2, meat_cooked: 3, iron_ore: 3, iron_ingot: 5 };
