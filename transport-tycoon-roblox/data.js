/* ============================================================
   ТРАНСПОРТНЫЙ ТАЙКУН — единый каталог игры (data.js)
   ------------------------------------------------------------
   Один источник правды для трёх целей:
     1) браузерная 3D-игра (index.html + game.js, Three.js);
     2) Roblox-код на Luau (roblox/src/shared/Catalog.luau —
        генерируется tools/gen-roblox.mjs из этого же файла);
     3) пак моделей .rbxmx и BUILD_IN_STUDIO.lua (тот же генератор).

   Содержимое (требования ТЗ — с запасом):
     • Машины: по 28 каждого типа = 112 (грузовики, пикапы,
       «Газели»/фургоны, легковые). Минимум требовался 25 на тип.
     • Граждане под R15: 48 моделей (минимум требовался 40).
     • Грузы: 20 видов. Прицепы: 12. Колёса: 12. Аксессуары: 16.
     • Апгрейды офиса: 6 уровней. Города карты: 6.
   Все числа детерминированы (серийный ГПСЧ), каталог одинаков
   в браузере, в Node-генераторе и в Roblox.
   ============================================================ */
(function (root) {
  'use strict';

  /* --- детерминированный ГПСЧ (в браузере предпочитаем ядро RatCore) --- */
  function makeRng(seed) {
    if (root && root.GamesEngine && typeof root.GamesEngine.rng === 'function') {
      try { return root.GamesEngine.rng(seed); } catch (e) { /* fallback ниже */ }
    }
    // Тот же mulberry32, что в ядре RatCore (shared/engine.js fallback и
    // RatCore.createRng): поток одинаков в браузере, Node и генераторе.
    let s = (seed >>> 0) || 1;
    const api = {
      next() {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      range(a, b) { return a + (b - a) * api.next(); },
      int(a, b) { return a + Math.floor(api.next() * (b - a + 1)); },
      pick(arr) { return arr[Math.floor(api.next() * arr.length)]; },
    };
    return api;
  }

  const CLASSES = {
    truck:   { id: 'truck',   label: 'Грузовики',        plural: 'грузовики' },
    pickup:  { id: 'pickup',  label: 'Пикапы',           plural: 'пикапы' },
    gazelle: { id: 'gazelle', label: 'Газели и фургоны', plural: 'газели' },
    car:     { id: 'car',     label: 'Легковые',         plural: 'легковые' },
  };

  /* Базовые параметры классов (балансировка браузерной игры и Lua-части) */
  const CLASS_BASE = {
    // price — стартовая цена младшей модели; рост по индексу в списке (tier)
    truck:   { price0: 1800000, priceStep: 1.16, cap0: 8,  capStep: 1.12, tank: [180, 520], cons: [28, 44], top: [85, 115], seats: 2, trailer: true,  len: 7.6, wid: 2.5, hgt: 3.1 },
    pickup:  { price0: 1200000, priceStep: 1.09, cap0: 0.8, capStep: 1.06, tank: [70, 110], cons: [11, 17], top: [150, 190], seats: 5, trailer: true,  len: 5.2, wid: 2.0, hgt: 1.9 },
    gazelle: { price0: 900000,  priceStep: 1.10, cap0: 1.5, capStep: 1.09, tank: [70, 160], cons: [13, 22], top: [110, 145], seats: 2, trailer: true,  len: 5.8, wid: 2.0, hgt: 2.6 },
    car:     { price0: 550000,  priceStep: 1.12, cap0: 0.35, capStep: 1.07, tank: [45, 75], cons: [7, 13],  top: [160, 230], seats: 5, trailer: false, len: 4.5, wid: 1.8, hgt: 1.5 },
  };

  const VEHICLE_NAMES = {
    truck: [
      'КАМАЗ-5320', 'КАМАЗ-5410', 'КАМАЗ-5511', 'КАМАЗ-5490', 'КАМАЗ-6520', 'КАМАЗ-43118',
      'МАЗ-5440', 'МАЗ-6303', 'МАЗ-5516', 'Урал-4320', 'КрАЗ-255Б', 'ЗИЛ-4331',
      'ГАЗ-3307', 'ГАЗ-3309', 'Scania R450', 'Scania G500', 'Volvo FH16', 'Volvo FMX',
      'MAN TGX', 'MAN TGS', 'Mercedes Actros', 'Mercedes Arocs', 'DAF XF', 'DAF CF',
      'Renault T480', 'Iveco S-Way', 'Ford F-Max', 'Shacman X3000',
    ],
    pickup: [
      'Toyota Hilux', 'Volkswagen Amarok', 'Ford Ranger', 'Mitsubishi L200', 'Nissan Navara',
      'Isuzu D-Max', 'УАЗ Пикап', 'Sollers ST6', 'Sollers ST8', 'Great Wall Poer',
      'GWM King Kong', 'JAC T6', 'JAC T8', 'Dongfeng Rich', 'Foton Tunland',
      'Maxus T60', 'LDV T60', 'Tata Xenon', 'Chevrolet Colorado', 'GMC Canyon',
      'RAM 1500', 'Ford F-150', 'Toyota Tundra', 'Nissan Titan', 'Honda Ridgeline',
      'Hyundai Santa Cruz', 'Kia Tasman', 'ГАЗ Соболь 4x4',
    ],
    gazelle: [
      'ГАЗель Next', 'ГАЗель Бизнес', 'ГАЗ Соболь', 'ГАЗ Соболь NN', 'ГАЗель City',
      'ГАЗель e-City', 'УАЗ Профи', 'УАЗ Буханка', 'Sollers Atlant', 'Sollers Argo',
      'Fiat Ducato', 'Peugeot Boxer', 'Citroen Jumper', 'Mercedes Sprinter', 'VW Transporter',
      'VW Crafter', 'Ford Transit', 'Hyundai H350', 'Kia K2500', 'Iveco Daily',
      'Renault Master', 'Opel Movano', 'JAC Sunray', 'Dongfeng Captain T5',
      'Foton Toano', 'ГАЗ CityMax', 'Луидор 2250', 'Богдан 6317',
    ],
    car: [
      'Лада Гранта', 'Лада Веста', 'Лада Нива Legend', 'Лада Нива Travel', 'УАЗ Патриот',
      'УАЗ Хантер', 'Kia Rio', 'Hyundai Solaris', 'Volkswagen Polo', 'Skoda Rapid',
      'Skoda Octavia', 'Toyota Camry', 'Toyota Corolla', 'Honda Civic', 'Mazda 6',
      'Nissan Qashqai', 'Mitsubishi Outlander', 'Renault Duster', 'Renault Arkana',
      'Hyundai Creta', 'Kia Sportage', 'Volkswagen Tiguan', 'BMW 3 серии', 'Mercedes C-Класс',
      'Audi A4', 'Ford Focus', 'Geely Coolray', 'Haval Jolion',
    ],
  };

  const PAINTS = [
    0xb33a2b, 0x2b5fb3, 0xe8e8e6, 0x22252a, 0x3f7a3a, 0xe0a41c, 0x707880, 0x7a3a6b,
    0x1f7a7a, 0xc0c4c8, 0x8a2f23, 0x27435e, 0xd8d3c3, 0x4a6b2f, 0xb8860b, 0x5b2333,
  ];

  function buildVehicles() {
    const rng = makeRng(20261226);
    const out = [];
    Object.keys(CLASSES).forEach((cls) => {
      const base = CLASS_BASE[cls];
      VEHICLE_NAMES[cls].forEach((name, i) => {
        const tier = i / Math.max(1, VEHICLE_NAMES[cls].length - 1); // 0..1 по списку
        const price = Math.round((base.price0 * Math.pow(base.priceStep, i) * rng.range(0.94, 1.06)) / 1000) * 1000;
        const capacity = +(base.cap0 * Math.pow(base.capStep, i)).toFixed(2);
        const tank = Math.round(rng.range(base.tank[0], base.tank[1]));
        const cons = +rng.range(base.cons[0], base.cons[1]).toFixed(1);
        const top = Math.round(rng.range(base.top[0], base.top[1]));
        const paint = PAINTS[Math.floor(rng.next() * PAINTS.length) % PAINTS.length];
        const cargoKinds =
          cls === 'car' ? ['none'] :
          cls === 'pickup' ? ['small', 'crates'] :
          cls === 'gazelle' ? ['small', 'crates', 'furniture', 'food'] :
          ['container', 'boards', 'metal', 'logs', 'blocks', 'tanks', 'machinery', 'grain'];
        out.push({
          id: cls + '_' + (i + 1),
          cls, name,
          price, capacity, tank, cons, top,
          seats: base.seats, trailer: base.trailer,
          len: base.len, wid: base.wid, hgt: base.hgt,
          accel: +(rng.range(0.55, 1.0) * (cls === 'car' || cls === 'pickup' ? 1.35 : 1)).toFixed(2),
          grip: +rng.range(0.85, 1.15).toFixed(2),
          paint,
          cargoKinds,
          tier: +tier.toFixed(2),
        });
      });
    });
    return out;
  }

  /* ---------------- Города большой карты ---------------- */
  /* Координаты браузерной карты (юниты). В Roblox умножаются на 5 (студы). */
  const CITIES = [
    { id: 'volzhsk',   name: 'Волжск',            x: 0,     z: 700,   home: true,  color: 0xf2b544, blurb: 'Домашний город: офис, гараж и салон компании' },
    { id: 'kamensk',   name: 'Каменск',           x: -1050, z: -100,  color: 0x7fb069, blurb: 'Райцентр и зерновой терминал' },
    { id: 'zavodsk',   name: 'Заводск',           x: 1050,  z: -500,  color: 0x9aa5b1, blurb: 'Металлургический и машиностроительный заводы' },
    { id: 'lesogorsk', name: 'Лесогорск',         x: -600,  z: -1150, color: 0x3f7a3a, blurb: 'Лесопилки и пилорамы среди тайги' },
    { id: 'port',      name: 'Речной Порт',       x: 950,   z: 850,   color: 0x2b7fb3, blurb: 'Причалы, контейнеры и краны на Волге' },
    { id: 'airport',   name: 'Аэропорт «Южный»',  x: 150,   z: -1250, color: 0xd8d3c3, blurb: 'Грузовые терминалы и авиапочта' },
  ];

  const ROADS = [
    ['volzhsk', 'kamensk'], ['volzhsk', 'zavodsk'], ['volzhsk', 'port'], ['volzhsk', 'airport'],
    ['kamensk', 'lesogorsk'], ['kamensk', 'airport'], ['zavodsk', 'airport'], ['zavodsk', 'port'],
    ['lesogorsk', 'airport'], ['airport', 'port'],
  ];

  /* ---------------- Грузы (20) ---------------- */
  const CARGO_KINDS = ['container', 'crates', 'barrels', 'pipes', 'logs', 'blocks', 'boards', 'furniture', 'tanks', 'car', 'grain', 'electronics', 'food', 'metal', 'tires', 'glass', 'fuel', 'concrete', 'machinery', 'small'];
  const CARGO = [
    { id: 'cont20',     name: 'Контейнер 20 футов',        kind: 'container',  mass: 12,  payKm: 95,  color: 0xc7512c, classes: ['truck'] },
    { id: 'cont40',     name: 'Контейнер 40 футов',        kind: 'container',  mass: 24,  payKm: 170, color: 0x2b5fb3, classes: ['truck'] },
    { id: 'crates',     name: 'Ящики с оборудованием',     kind: 'crates',     mass: 2.5, payKm: 60,  color: 0xc8a165, classes: ['truck', 'gazelle', 'pickup'] },
    { id: 'barrels',    name: 'Бочки с маслом',            kind: 'barrels',    mass: 4,   payKm: 72,  color: 0x707880, classes: ['truck', 'gazelle'] },
    { id: 'pipes',      name: 'Трубы стальные',            kind: 'pipes',      mass: 9,   payKm: 88,  color: 0x9aa5b1, classes: ['truck'] },
    { id: 'logs',       name: 'Лес-кругляк',               kind: 'logs',       mass: 14,  payKm: 92,  color: 0x8a6b45, classes: ['truck'] },
    { id: 'blocks',     name: 'Бетонные блоки',            kind: 'blocks',     mass: 10,  payKm: 80,  color: 0xb8bcc0, classes: ['truck', 'gazelle'] },
    { id: 'boards',     name: 'Доски и пиломатериалы',     kind: 'boards',     mass: 6,   payKm: 70,  color: 0xd8b078, classes: ['truck', 'gazelle', 'pickup'] },
    { id: 'furniture',  name: 'Мебель для магазинов',      kind: 'furniture',  mass: 1.8, payKm: 66,  color: 0xa9744f, classes: ['gazelle', 'truck', 'pickup'] },
    { id: 'tank',       name: 'Цистерна с химикатами',     kind: 'tanks',      mass: 18,  payKm: 130, color: 0xe0a41c, classes: ['truck'] },
    { id: 'carcargo',   name: 'Автомобиль на автовозе',    kind: 'car',        mass: 1.6, payKm: 110, color: 0xb33a2b, classes: ['truck'] },
    { id: 'grain',      name: 'Зерно в бункере',           kind: 'grain',      mass: 16,  payKm: 84,  color: 0xe3c878, classes: ['truck'] },
    { id: 'electronics',name: 'Электроника и серверы',     kind: 'electronics',mass: 1.2, payKm: 140, color: 0x3a4a5a, classes: ['gazelle', 'truck'] },
    { id: 'food',       name: 'Продукты питания',          kind: 'food',       mass: 3,   payKm: 64,  color: 0x7fb069, classes: ['gazelle', 'truck'] },
    { id: 'metal',      name: 'Рулоны металла',            kind: 'metal',      mass: 15,  payKm: 98,  color: 0x8f9aa5, classes: ['truck'] },
    { id: 'tires',      name: 'Шины и диски',              kind: 'tires',      mass: 2,   payKm: 58,  color: 0x2b2b2e, classes: ['gazelle', 'pickup', 'truck'] },
    { id: 'glass',      name: 'Стекло и витражи',          kind: 'glass',      mass: 3.5, payKm: 96,  color: 0xa8d8e8, classes: ['truck', 'gazelle'] },
    { id: 'fuel',       name: 'Топливо (бензовоз)',        kind: 'fuel',       mass: 20,  payKm: 150, color: 0xd8432b, classes: ['truck'] },
    { id: 'concrete',   name: 'Бетонные плиты',            kind: 'concrete',   mass: 13,  payKm: 86,  color: 0xc4c8cc, classes: ['truck'] },
    { id: 'machine',    name: 'Станки и оборудование',     kind: 'machinery',  mass: 8,   payKm: 104, color: 0x5a6b7a, classes: ['truck'] },
  ];

  /* ---------------- Прицепы (12) ---------------- */
  const TRAILERS = [
    { id: 'tr_flat',    name: 'Бортовой прицеп',       cap: 10, price: 320000,  len: 6.5, kinds: ['container', 'boards', 'concrete', 'blocks'], color: 0x707880 },
    { id: 'tr_tent',    name: 'Тентованный',            cap: 12, price: 450000,  len: 7.0, kinds: ['crates', 'furniture', 'food', 'electronics'], color: 0x2b5fb3 },
    { id: 'tr_fridge',  name: 'Рефрижератор',           cap: 11, price: 780000,  len: 7.0, kinds: ['food', 'glass'], color: 0xe8ecee },
    { id: 'tr_tank',    name: 'Цистерна',               cap: 18, price: 690000,  len: 6.8, kinds: ['fuel', 'tanks'], color: 0xc0c4c8 },
    { id: 'tr_cont',    name: 'Контейнерная площадка',  cap: 24, price: 380000,  len: 7.4, kinds: ['container'], color: 0x8a2f23 },
    { id: 'tr_logs',    name: 'Лесовоз с роспуском',    cap: 15, price: 520000,  len: 7.2, kinds: ['logs', 'boards'], color: 0x3f7a3a },
    { id: 'tr_car',     name: 'Автовоз двухъярусный',   cap: 4,  price: 890000,  len: 8.0, kinds: ['car'], color: 0xd8d3c3 },
    { id: 'tr_lowbed',  name: 'Низкорамный трал',       cap: 30, price: 1250000, len: 8.4, kinds: ['machinery', 'metal', 'concrete'], color: 0x22252a },
    { id: 'tr_dump',    name: 'Самосвальный',           cap: 14, price: 610000,  len: 6.6, kinds: ['grain', 'blocks', 'concrete'], color: 0xe0a41c },
    { id: 'tr_grain',   name: 'Зерновоз',               cap: 17, price: 540000,  len: 7.0, kinds: ['grain'], color: 0xe3c878 },
    { id: 'tr_panel',   name: 'Панелевоз',              cap: 9,  price: 470000,  len: 7.6, kinds: ['concrete', 'glass'], color: 0x9aa5b1 },
    { id: 'tr_pipes',   name: 'Трубовоз',               cap: 12, price: 430000,  len: 7.8, kinds: ['pipes', 'logs'], color: 0x5a6b7a },
  ];

  /* ---------------- Колёса (12) ---------------- */
  const WHEELS = [
    { id: 'wh_steel15', name: 'Штампы R15 (зима)',      size: 15, grip: 0.95, speed: 0.95, price: 18000,  color: 0x8a8f96, rim: 'steel' },
    { id: 'wh_steel16', name: 'Штампы R16',             size: 16, grip: 1.00, speed: 1.00, price: 24000,  color: 0x9aa0a8, rim: 'steel' },
    { id: 'wh_alloy16', name: 'Литьё R16 «Пять спиц»',  size: 16, grip: 1.05, speed: 1.03, price: 46000,  color: 0xc8ccd2, rim: 'alloy' },
    { id: 'wh_alloy17', name: 'Литьё R17 «Звезда»',     size: 17, grip: 1.08, speed: 1.06, price: 62000,  color: 0xd8dde2, rim: 'alloy' },
    { id: 'wh_sport18', name: 'Ковка R18 Sport',        size: 18, grip: 1.12, speed: 1.10, price: 98000,  color: 0xe8b45a, rim: 'forged' },
    { id: 'wh_mud31',   name: 'Грязь 31" M/T',          size: 17, grip: 1.18, speed: 0.94, price: 72000,  color: 0x3a3f45, rim: 'steel' },
    { id: 'wh_at33',    name: 'Вездеход 33" A/T',       size: 18, grip: 1.15, speed: 0.98, price: 104000, color: 0x2b2f34, rim: 'alloy' },
    { id: 'wh_cargo17', name: 'Груз R17.5 усиленные',   size: 17, grip: 1.02, speed: 0.97, price: 54000,  color: 0x6b7178, rim: 'steel' },
    { id: 'wh_cargo19', name: 'Груз R19.5 евро',        size: 19, grip: 1.06, speed: 1.00, price: 78000,  color: 0x7d848c, rim: 'steel' },
    { id: 'wh_low19',   name: 'Низкопрофиль R19',       size: 19, grip: 1.10, speed: 1.08, price: 116000, color: 0xb8c0c8, rim: 'forged' },
    { id: 'wh_beadlock',name: 'Бедлок R17 Off-road',    size: 17, grip: 1.16, speed: 0.96, price: 132000, color: 0xd8432b, rim: 'forged' },
    { id: 'wh_chrome20',name: 'Хром R20 «Люкс»',        size: 20, grip: 1.07, speed: 1.07, price: 158000, color: 0xf2f4f6, rim: 'chrome' },
  ];

  /* ---------------- Аксессуары (16) ---------------- */
  const ACCESSORIES = [
    { id: 'ac_bullbar',  name: 'Кенгурятник',          price: 28000,  effect: '+прочность, −урон при ударах', stat: 'armor',  val: 0.25 },
    { id: 'ac_winch',    name: 'Электрическая лебёдка',price: 34000,  effect: 'Не застрять в грязи',          stat: 'grip',   val: 0.10 },
    { id: 'ac_hitch',    name: 'Фаркоп и розетка',     price: 16000,  effect: 'Буксировка прицепов',          stat: 'trailer',val: 1 },
    { id: 'ac_rack',     name: 'Дуги на кузов',        price: 22000,  effect: 'Крепление длинномеров',        stat: 'cap',    val: 0.05 },
    { id: 'ac_roofbox',  name: 'Бокс на крышу 480 л',  price: 38000,  effect: '+место для мелочей',           stat: 'cap',    val: 0.08 },
    { id: 'ac_beacon',   name: 'Мигалка-маячок',        price: 12000,  effect: 'Видно в потоке и ночью',       stat: 'vis',    val: 1 },
    { id: 'ac_mudflaps', name: 'Брызговики и подножки',price: 9000,   effect: 'Меньше грязи, чище кузов',     stat: 'armor',  val: 0.08 },
    { id: 'ac_tank',     name: 'Доп. бак 120 л',       price: 56000,  effect: '+120 л к запасу хода',         stat: 'tank',   val: 120 },
    { id: 'ac_snorkel',  name: 'Шноркель',             price: 18000,  effect: 'Броды до 0,8 м',                stat: 'grip',   val: 0.06 },
    { id: 'ac_spoiler',  name: 'Спойлер и обвес',      price: 64000,  effect: 'Прижимная сила на скорости',   stat: 'speed',  val: 0.04 },
    { id: 'ac_ladder',   name: 'Лестница на борт',     price: 14000,  effect: 'Быстрая погрузка-разгрузка',   stat: 'load',   val: 0.15 },
    { id: 'ac_fridge',   name: 'Автохолодильник',      price: 26000,  effect: 'Свежие продукты — выше оплата',stat: 'pay',    val: 0.08 },
    { id: 'ac_nav',      name: 'Навигатор с трафиком', price: 21000,  effect: 'Подсказки маршрута',           stat: 'pay',    val: 0.04 },
    { id: 'ac_soundsys', name: 'Аудиосистема 2000 Вт', price: 48000,  effect: 'Настроение водителя +',        stat: 'rep',    val: 0.03 },
    { id: 'ac_decals',   name: 'Наклейки и брендинг',  price: 15000,  effect: 'Узнаваемость компании',        stat: 'rep',    val: 0.05 },
    { id: 'ac_lights',   name: 'Доп. фары на дуге',    price: 30000,  effect: 'Свет ночью дальше',            stat: 'vis',    val: 1 },
  ];

  /* ---------------- Апгрейды офиса (6 уровней) ---------------- */
  const OFFICE = [
    { level: 0, name: 'Палатка и стол',            cost: 0,       slots: 1, payBonus: 0,    maxKm: 900,  desc: 'Старт: один грузовичок и мобильный телефон.' },
    { level: 1, name: 'Контейнер-офис',            cost: 120000,  slots: 2, payBonus: 0.05, maxKm: 1400, desc: 'Тепло, свет и второй гаражный бокс.' },
    { level: 2, name: 'Офис с диспетчерской',      cost: 450000,  slots: 4, payBonus: 0.10, maxKm: 2000, desc: 'Диспетчеры дают заказы дороже и дальше.' },
    { level: 3, name: 'Свой гараж и СТО',           cost: 1400000, slots: 7, payBonus: 0.16, maxKm: 2600, desc: 'Ремонт дешевле на 30%, стоянка на 7 машин.' },
    { level: 4, name: 'Логистический центр',       cost: 4200000, slots: 12, payBonus: 0.24, maxKm: 3400, desc: 'Склад, мойка и контракты с заводами.' },
    { level: 5, name: 'Штаб-квартира компании',    cost: 11000000,slots: 20, payBonus: 0.35, maxKm: 9999, desc: 'Вертолётная площадка и вся карта к вашим услугам.' },
  ];

  /* ---------------- Граждане R15 (48) ---------------- */
  const SKIN = [0xf2c9a0, 0xe0ac84, 0xc68863, 0x9c6644, 0x6b4423, 0xffdbac];
  const HAIR_C = [0x2b2118, 0x5a3a22, 0x8a6b45, 0xc9a86a, 0xb8b8b8, 0xd8432b, 0x22252a];
  const SHIRT = [0xb33a2b, 0x2b5fb3, 0x3f7a3a, 0xe0a41c, 0xe8e8e6, 0x22252a, 0xe07b39, 0x7a3a6b, 0x1f7a7a, 0x707880];
  const PANTS = [0x2b3a55, 0x22252a, 0x5a4a3a, 0x707880, 0x3f4a3a, 0x8a7a68];
  const ROLES = ['Житель', 'Водитель', 'Грузчик', 'Механик', 'Диспетчер', 'Продавец', 'Строитель', 'Полицейский', 'Портовый рабочий', 'Пилот'];
  const ROLE_COLOR = { 'Грузчик': 0xe07b39, 'Механик': 0x2b5fb3, 'Строитель': 0xe0a41c, 'Полицейский': 0x27435e, 'Портовый рабочий': 0xe07b39, 'Диспетчер': 0xe8e8e6, 'Водитель': 0x3f7a3a };

  const FIRST_M = ['Артём', 'Дмитрий', 'Сергей', 'Алексей', 'Михаил', 'Иван', 'Николай', 'Андрей', 'Владимир', 'Павел', 'Олег', 'Юрий', 'Григорий', 'Станислав', 'Вадим', 'Антон', 'Роман', 'Евгений', 'Тимур', 'Руслан', 'Марат', 'Вячеслав', 'Геннадий', 'Леонид'];
  const FIRST_F = ['Анна', 'Мария', 'Елена', 'Ольга', 'Татьяна', 'Наталья', 'Юлия', 'Екатерина', 'Ирина', 'Светлана', 'Дарья', 'Анастасия', 'Полина', 'Ксения', 'Виктория', 'Алина', 'Марина', 'Галина', 'Нина', 'Валентина', 'Лариса', 'Тамара', 'Вера', 'Юлия'];
  const LAST = ['Иванов', 'Смирнов', 'Кузнецов', 'Попов', 'Васильев', 'Петров', 'Соколов', 'Михайлов', 'Новиков', 'Фёдоров', 'Морозов', 'Волков', 'Алексеев', 'Лебедев', 'Семёнов', 'Егоров', 'Павлов', 'Козлов', 'Степанов', 'Николаев', 'Орлов', 'Андреев', 'Макаров', 'Захаров'];
  const HAIR_STYLES = ['hair', 'cap', 'cap', 'bald', 'bun', 'hardhat'];
  const HATS = ['none', 'cap', 'hardhat', 'cap', 'none', 'helmet'];

  function buildCitizens() {
    const rng = makeRng(777001);
    const out = [];
    for (let i = 0; i < 48; i++) {
      const female = i % 2 === 1;
      const roleByHat = (i % 8 === 3) ? 'Полицейский' : (i % 9 === 4) ? 'Строитель' : (i % 11 === 5) ? 'Портовый рабочий' : null;
      const role = roleByHat || ROLES[Math.floor(rng.next() * ROLES.length) % ROLES.length];
      let last = LAST[Math.floor(rng.next() * LAST.length) % LAST.length];
      if (female) last = last.replace(/(ов|ев|ин|ын)$/, (m) => m + 'а');
      out.push({
        id: 'cit_' + (i + 1),
        name: (female ? FIRST_F[i % FIRST_F.length] : FIRST_M[i % FIRST_M.length]) + ' ' + last,
        female,
        role,
        skin: SKIN[Math.floor(rng.next() * SKIN.length) % SKIN.length],
        hairColor: HAIR_C[Math.floor(rng.next() * HAIR_C.length) % HAIR_C.length],
        hairStyle: female ? (rng.next() < 0.5 ? 'bun' : 'hair') : HAIR_STYLES[Math.floor(rng.next() * HAIR_STYLES.length) % HAIR_STYLES.length],
        shirt: ROLE_COLOR[role] !== undefined && rng.next() < 0.75 ? ROLE_COLOR[role] : SHIRT[Math.floor(rng.next() * SHIRT.length) % SHIRT.length],
        pants: PANTS[Math.floor(rng.next() * PANTS.length) % PANTS.length],
        shoes: 0x2b2118,
        hat: role === 'Строитель' || role === 'Портовый рабочий' ? 'hardhat' : role === 'Полицейский' ? 'cap' : HATS[Math.floor(rng.next() * HATS.length) % HATS.length],
        height: +rng.range(0.94, 1.07).toFixed(3),
        homeCity: CITIES[i % CITIES.length].id,
      });
    }
    return out;
  }

  /* ---------------- Игровые константы, общие для браузера и Roblox ---------------- */
  const TUNING = {
    startMoney: 25000,
    starterVehicleId: 'gazelle_1', // ГАЗель Next — первый рабочий инструмент
    fuelPricePerLitre: 58,        // ₽ за литр (АЗС)
    repairPerDamage: 900,         // ₽ за 1% повреждения на СТО
    loadTimeSec: 2.5,             // удержание E при погрузке/разгрузке
    onlineSimDrivers: 6,          // боты-«игроки» для оживления; в Roblox — настоящие игроки
  };

  const CATALOG = {
    classes: CLASSES,
    classBase: CLASS_BASE,
    vehicles: buildVehicles(),
    citizens: buildCitizens(),
    cargo: CARGO,
    cargoKinds: CARGO_KINDS,
    trailers: TRAILERS,
    wheels: WHEELS,
    accessories: ACCESSORIES,
    office: OFFICE,
    cities: CITIES,
    roads: ROADS,
    tuning: TUNING,
  };

  root.TYC = CATALOG;
  if (typeof module !== 'undefined' && module.exports) module.exports = CATALOG;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
