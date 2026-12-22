// Весь арсенал: характеристики для игры и привязка к моделям из data/arsenal.js.
// Ключи pistol, shotgun, rifle и sniper старые — они есть в сохранениях и сюжете.
// mode: semi, auto, revolver, pump, bolt, double, minigun, rocket.
// reload — секунды полной перезарядки (анимация подгоняется под это время).

export const GUNS = {
  pistol: {
    name: 'Пистолет ПМ', model: 'pm', mode: 'semi', damage: 8, rate: 4.5, clip: 8, reload: 1.9, ammo: 'ammo_9mm',
    spread: 0.022, aimSpread: 0.006, range: 70, pellets: 1, recoil: 0.022, zoom: 1.25, sound: 'pistol',
  },
  glock: {
    name: 'Пистолет Glock 17', model: 'glock', mode: 'semi', damage: 7, rate: 6, clip: 17, reload: 1.8, ammo: 'ammo_9mm',
    spread: 0.022, aimSpread: 0.006, range: 70, pellets: 1, recoil: 0.018, zoom: 1.25, sound: 'pistol',
  },
  deagle: {
    name: 'Desert Eagle', model: 'deagle', mode: 'semi', damage: 19, rate: 2.2, clip: 7, reload: 2.1, ammo: 'ammo_magnum',
    spread: 0.028, aimSpread: 0.006, range: 80, pellets: 1, recoil: 0.055, zoom: 1.25, sound: 'magnum',
  },
  python: {
    name: 'Револьвер Colt Python', model: 'python', mode: 'revolver', damage: 22, rate: 2, clip: 6, reload: 2.7, ammo: 'ammo_magnum',
    spread: 0.018, aimSpread: 0.003, range: 90, pellets: 1, recoil: 0.05, zoom: 1.35, sound: 'magnum',
  },
  uzi: {
    name: 'Узи', model: 'uzi', mode: 'auto', damage: 5, rate: 14, clip: 32, reload: 1.9, ammo: 'ammo_9mm',
    spread: 0.055, aimSpread: 0.028, range: 40, pellets: 1, recoil: 0.011, zoom: 1.2, sound: 'smg',
  },
  mp5: {
    name: 'HK MP5', model: 'mp5', mode: 'auto', damage: 6, rate: 12, clip: 30, reload: 2.2, ammo: 'ammo_9mm',
    spread: 0.028, aimSpread: 0.01, range: 55, pellets: 1, recoil: 0.009, zoom: 1.35, sound: 'smg',
  },
  p90: {
    name: 'FN P90', model: 'p90', mode: 'auto', damage: 5.5, rate: 15, clip: 50, reload: 2.4, ammo: 'ammo_9mm',
    spread: 0.035, aimSpread: 0.014, range: 55, pellets: 1, recoil: 0.008, zoom: 1.35, sound: 'smg',
  },
  rifle: {
    name: 'Автомат АК-47', model: 'ak47', mode: 'auto', damage: 8, rate: 9, clip: 30, reload: 2.4, ammo: 'ammo_rifle',
    spread: 0.03, aimSpread: 0.009, range: 95, pellets: 1, recoil: 0.015, zoom: 1.5, sound: 'rifle',
  },
  m4a1: {
    name: 'M4A1', model: 'm4a1', mode: 'auto', damage: 8, rate: 12, clip: 30, reload: 2.2, ammo: 'ammo_rifle',
    spread: 0.026, aimSpread: 0.006, range: 100, pellets: 1, recoil: 0.011, zoom: 1.6, sound: 'rifle',
  },
  aug: {
    name: 'Steyr AUG', model: 'aug', mode: 'auto', damage: 8.5, rate: 10, clip: 30, reload: 2.3, ammo: 'ammo_rifle',
    spread: 0.024, aimSpread: 0.004, range: 115, pellets: 1, recoil: 0.012, zoom: 2.2, sound: 'rifle',
  },
  scarh: {
    name: 'FN SCAR-H', model: 'scar', mode: 'auto', damage: 12, rate: 9, clip: 20, reload: 2.3, ammo: 'ammo_heavy',
    spread: 0.028, aimSpread: 0.006, range: 110, pellets: 1, recoil: 0.022, zoom: 1.6, sound: 'heavy',
  },
  shotgun: {
    name: 'Дробовик Remington 870', model: 'r870', mode: 'pump', damage: 4.5, rate: 1.15, clip: 5, reload: 3.1, ammo: 'ammo_shell',
    spread: 0.075, aimSpread: 0.052, range: 32, pellets: 9, recoil: 0.075, zoom: 1.15, sound: 'shotgun',
  },
  izh43: {
    name: 'Двустволка ИЖ-43', model: 'izh43', mode: 'double', damage: 4.5, rate: 3.2, clip: 2, reload: 2.2, ammo: 'ammo_shell',
    spread: 0.085, aimSpread: 0.06, range: 30, pellets: 10, recoil: 0.09, zoom: 1.15, sound: 'shotgun',
  },
  aa12: {
    name: 'Дробовик AA-12', model: 'aa12', mode: 'auto', damage: 3.2, rate: 4.5, clip: 20, reload: 2.7, ammo: 'ammo_shell',
    spread: 0.09, aimSpread: 0.065, range: 28, pellets: 8, recoil: 0.045, zoom: 1.15, sound: 'shotgun',
  },
  mosin: {
    name: 'Винтовка Мосина', model: 'mosin', mode: 'bolt', damage: 38, rate: 0.85, clip: 5, reload: 2.9, ammo: 'ammo_heavy',
    spread: 0.045, aimSpread: 0.0012, range: 150, pellets: 1, recoil: 0.065, zoom: 1.8, sound: 'sniper',
  },
  svd: {
    name: 'СВД Драгунова', model: 'svd', mode: 'semi', damage: 34, rate: 2.2, clip: 10, reload: 2.5, ammo: 'ammo_heavy',
    spread: 0.05, aimSpread: 0.0009, range: 160, pellets: 1, recoil: 0.05, zoom: 3.2, sound: 'sniper', scope: true,
  },
  sniper: {
    name: 'Снайперская винтовка AWP', model: 'awp', mode: 'bolt', damage: 55, rate: 0.8, clip: 5, reload: 3, ammo: 'ammo_heavy',
    spread: 0.06, aimSpread: 0.0006, range: 170, pellets: 1, recoil: 0.07, zoom: 4, sound: 'sniper', scope: true,
  },
  m249: {
    name: 'Пулемёт M249', model: 'm249', mode: 'auto', damage: 8, rate: 13, clip: 100, reload: 4.4, ammo: 'ammo_rifle',
    spread: 0.045, aimSpread: 0.018, range: 95, pellets: 1, recoil: 0.011, zoom: 1.3, sound: 'mg', move: 0.85,
  },
  minigun: {
    name: 'Миниган M134', model: 'm134', mode: 'minigun', damage: 6, rate: 22, clip: 300, reload: 4.2, ammo: 'ammo_rifle',
    spread: 0.055, aimSpread: 0.042, range: 80, pellets: 1, recoil: 0.005, zoom: 1.1, sound: 'minigun', move: 0.7, spinUp: 0.7,
  },
  rpg: {
    name: 'РПГ-7', model: 'rpg7', mode: 'rocket', damage: 60, rate: 0.6, clip: 1, reload: 2.9, ammo: 'ammo_rocket',
    spread: 0.012, aimSpread: 0.002, range: 160, pellets: 1, recoil: 0.09, zoom: 1.4, sound: 'rocket', move: 0.85,
  },
};

export const isAutomatic = (mode) => mode === 'auto' || mode === 'minigun';
