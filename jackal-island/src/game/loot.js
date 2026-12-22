// Содержимое ящиков и торговля.

export const LOOT = {
  wreck: [['knife', 1], ['pistol', 1], ['ammo_9mm', 36], ['canned', 2], ['bandage', 2]],
  house: [['bread', 2], ['torch', 6], ['apple', 3]],
  mill: [['izh43', 1], ['ammo_shell', 12], ['bandage', 3], ['ammo_9mm', 24], ['bread', 2]],
  camp: [['uzi', 1], ['ammo_9mm', 48], ['canned', 1], ['coin', 8]],
  mine: [['python', 1], ['ammo_magnum', 18], ['coal', 4], ['iron_ore', 1], ['torch', 8], ['bandage', 2]],
  quarry: [['dynamite', 4], ['grenade', 3], ['mp5', 1], ['ammo_9mm', 60], ['ammo_rifle', 40], ['medkit', 1]],
  barracks: [['glock', 1], ['ammo_9mm', 34], ['ammo_shell', 10], ['ammo_rifle', 30], ['bread', 3], ['coin', 12]],
  keep: [['crystal', 1], ['deagle', 1], ['ammo_magnum', 14], ['coin', 40], ['medkit', 2], ['ammo_rifle', 60]],
  tower: [['mosin', 1], ['ammo_heavy', 15], ['medkit', 1], ['ammo_rifle', 20], ['canned', 2]],
  // Дальние точки большой карты — лучшее оружие за самой серьёзной охраной.
  crash: [['m4a1', 1], ['p90', 1], ['rpg', 1], ['ammo_rocket', 3], ['ammo_rifle', 90], ['ammo_9mm', 100], ['medkit', 1]],
  outpost: [['scarh', 1], ['ammo_heavy', 40], ['minigun', 1], ['ammo_rifle', 250], ['grenade', 2], ['coin', 20]],
  lighthouse: [['svd', 1], ['aug', 1], ['ammo_heavy', 20], ['ammo_rifle', 60], ['medkit', 2], ['coin', 25]],
};

export const TRADE = [
  { id: 'ammo9', key: 'ammo_9mm', count: 24, price: 6 },
  { id: 'shell', key: 'ammo_shell', count: 10, price: 8 },
  { id: 'magnum', key: 'ammo_magnum', count: 12, price: 9, need: 'ammoCraft' },
  { id: 'heavy', key: 'ammo_heavy', count: 10, price: 12, need: 'ammoCraft' },
  { id: 'rocket', key: 'ammo_rocket', count: 1, price: 22, need: 'quarryLooted' },
  { id: 'rifle', key: 'ammo_rifle', count: 30, price: 10, need: 'ammoCraft' },
  { id: 'bandage', key: 'bandage', count: 3, price: 6 },
  { id: 'medkit', key: 'medkit', count: 1, price: 12 },
  { id: 'bread', key: 'bread', count: 3, price: 5 },
  { id: 'torch', key: 'torch', count: 8, price: 3 },
  { id: 'sandbag', key: 'sandbag', count: 8, price: 4 },
  { id: 'grenade', key: 'grenade', count: 2, price: 16, need: 'ammoCraft' },
  { id: 'machete', key: 'machete', count: 1, price: 18 },
  { id: 'shotgun', key: 'shotgun', count: 1, price: 45, once: true },
  { id: 'glock', key: 'glock', count: 1, price: 30, once: true },
  { id: 'izh43', key: 'izh43', count: 1, price: 25, once: true },
  { id: 'aa12', key: 'aa12', count: 1, price: 85, once: true, need: 'quarryLooted' },
  { id: 'm249', key: 'm249', count: 1, price: 110, once: true, need: 'quarryLooted' },
  { id: 'vest', key: 'vest', count: 1, price: 40, once: true },
  { id: 'dynamite', key: 'dynamite', count: 2, price: 20, need: 'quarryLooted' },
];

export const SELL = { gold: 10, leather: 3, meat_raw: 2, meat_cooked: 3, iron_ore: 3, iron_ingot: 5 };
