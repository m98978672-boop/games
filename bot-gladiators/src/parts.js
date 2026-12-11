/* Инженерный каталог узлов робота, расчёт физики/энергии реактора и генератор честных 3D-рецептов RatCore */
(function (global) {
  'use strict';

  var MAX_REACTOR_POWER = 100;

  var SLOTS_ORDER = ['chassis', 'melee', 'ranged', 'armor', 'utility', 'sensor'];

  var SLOT_META = {
    chassis: { ru: '1. Ходовая', en: '1. Chassis', icon: '⚙️' },
    melee:   { ru: '2. Носовое орудие', en: '2. Front Melee', icon: '🪚' },
    ranged:  { ru: '3. Верхняя турель', en: '3. Top Turret', icon: '🔫' },
    armor:   { ru: '4. Броня / Обвес', en: '4. Armor & Plating', icon: '🛡️' },
    utility: { ru: '5. Спецмодуль', en: '5. Tactical Module', icon: '⚡' },
    sensor:  { ru: '6. Сенсоры ИИ', en: '6. AI Sensors', icon: '📡' }
  };

  var PARTS = {
    chassis: {
      wheels: {
        id: 'wheels', slot: 'chassis', icon: '🛞', cost: 0,
        ru: 'Турбо-колёса 4×4', en: 'Turbo 4x4 Wheels',
        descRu: 'Высокая скорость и резкий заход в корму',
        descEn: 'High top speed & fast flanking turns',
        hp: 115, mass: 1.0, speed: 9.6, turnRate: 4.3, strafe: 0.15, grip: 1.0, recoilDamp: 0.35, power: 16
      },
      tracks: {
        id: 'tracks', slot: 'chassis', icon: '🚜', cost: 0,
        ru: 'Танковые гусеницы', en: 'Heavy Tank Tracks',
        descRu: '+55 брони, разворот на месте, не столкнуть в яму',
        descEn: '+55 HP, pivot turn & anti-push traction',
        hp: 170, mass: 1.65, speed: 6.8, turnRate: 3.6, strafe: 0.0, grip: 1.75, recoilDamp: 0.65, power: 20
      },
      spider: {
        id: 'spider', slot: 'chassis', icon: '🕷️', cost: 25,
        ru: 'Паучьи мех-лапы', en: 'Spider Mech Legs',
        descRu: 'Гасит отдачу на 75%, шаг вбок и цепкий упор',
        descEn: '75% recoil damping, partial strafe & stability',
        hp: 142, mass: 1.32, speed: 7.9, turnRate: 4.8, strafe: 0.55, grip: 1.45, recoilDamp: 0.80, power: 22
      },
      hover: {
        id: 'hover', slot: 'chassis', icon: '🛸', cost: 35,
        ru: 'Магнитный ховер', en: 'Mag-Lev Hover',
        descRu: 'Полный стрейф боком 360° и сверхскорость',
        descEn: 'Full 360° sideways strafe & supreme speed',
        hp: 102, mass: 0.82, speed: 10.9, turnRate: 5.2, strafe: 0.95, grip: 0.72, recoilDamp: 0.20, power: 24
      }
    },

    melee: {
      saw: {
        id: 'saw', slot: 'melee', icon: '🪚', cost: 0,
        ru: 'Плазмо-пила', en: 'Plasma Buzzsaw',
        descRu: 'Непрерывно режет броню в упор (сноп искр)',
        descEn: 'Continuous contact shredder against armor',
        damage: 9.5, cooldown: 0.25, range: 2.75, knockback: 1.8, heat: 3.2, stun: 0, pull: 0, mass: 0.22, power: 20
      },
      flipper: {
        id: 'flipper', slot: 'melee', icon: '📐', cost: 0,
        ru: 'Пневмо-клин (Бросок)', en: 'Pneumatic Flipper',
        descRu: 'Поддевает и мощно швыряет врага в ямы и пилы!',
        descEn: 'Launches enemies backward into pits & saws!',
        damage: 25, cooldown: 0.95, range: 3.15, knockback: 21.0, heat: 8, stun: 0.40, pull: 0, mass: 0.26, power: 18
      },
      hammer: {
        id: 'hammer', slot: 'melee', icon: '🔨', cost: 30,
        ru: 'Сейсмо-молот', en: 'Seismic Hammer',
        descRu: 'Тяжёлый удар сверху: пробивает щит + оглушает (0.55с)',
        descEn: 'Crushes shields & stuns enemy motors for 0.55s',
        damage: 44, cooldown: 1.45, range: 3.25, knockback: 9.0, heat: 14, stun: 0.55, pull: 0, mass: 0.38, power: 24
      },
      harpoon: {
        id: 'harpoon', slot: 'melee', icon: '🪝', cost: 40,
        ru: 'Магнитный гарпун', en: 'Mag-Harpoon',
        descRu: 'Ловит беглецов с 9.8 м, оглушает и тянет в упор!',
        descEn: 'Hooks targets at 9.8m, stuns & reels them in!',
        damage: 34, cooldown: 1.15, range: 9.8, knockback: -15.0, heat: 10, stun: 0.65, pull: 16.5, mass: 0.25, power: 22
      }
    },

    ranged: {
      shotgun: {
        id: 'shotgun', slot: 'ranged', icon: '💥', cost: 0,
        ru: 'Сдвоенный картечемёт', en: 'Twin Scattergun',
        descRu: 'Мощный залп вблизи + отталкивающий импульс',
        descEn: 'Heavy close-mid blast with strong knockback',
        damage: 30, cooldown: 0.92, range: 8.5, projSpeed: 25, knockback: 6.5, heat: 11, empSec: 0, hitscan: false, mass: 0.24, power: 20
      },
      plasma: {
        id: 'plasma', slot: 'ranged', icon: '☄️', cost: 0,
        ru: 'Скорострел «Плазма»', en: 'Rapid Plasma Repeater',
        descRu: 'Плотный огонь сгустками на средней дистанции',
        descEn: 'Fast mid-range plasma bolts, steady DPS',
        damage: 13.5, cooldown: 0.40, range: 14.0, projSpeed: 29, knockback: 1.6, heat: 6.5, empSec: 0, hitscan: false, mass: 0.20, power: 21
      },
      railgun: {
        id: 'railgun', slot: 'ranged', icon: '⚡', cost: 35,
        ru: 'Рельсотрон «Игла»', en: 'Needle Railgun',
        descRu: 'Мгновенный луч через всю арену сквозь щиты',
        descEn: 'Instant hitscan beam across arena, pierces shields',
        damage: 48, cooldown: 1.42, range: 19.5, projSpeed: 80, knockback: 5.5, heat: 19, empSec: 0, hitscan: true, mass: 0.34, power: 28
      },
      emp: {
        id: 'emp', slot: 'ranged', icon: '🌩️', cost: 45,
        ru: 'Дуговой ЭМИ-излучатель', en: 'Arc EMP Emitter',
        descRu: 'Сжигает щит, бьёт молнией и глушит ИИ врага (0.65с)',
        descEn: 'Strips shields, zaps hull & stuns enemy AI (0.65s)',
        damage: 32, cooldown: 1.45, range: 12.2, projSpeed: 36, knockback: 2.5, heat: 14, empSec: 0.65, hitscan: true, mass: 0.26, power: 25
      }
    },

    armor: {
      front_wedge: {
        id: 'front_wedge', slot: 'armor', icon: '🛡️', cost: 0,
        ru: 'Лобовой отвал «Титан»', en: 'Titan Front Plow',
        descRu: '-55% урона в лоб (плита держит удар до отрыва)',
        descEn: '-55% frontal damage until armor plate breaks off',
        hpBonus: 32, frontResist: 0.55, sideResist: 0.10, shield: 0, speedBonus: -0.04, cooling: 1.0, mass: 0.28, power: 8
      },
      side_skirts: {
        id: 'side_skirts', slot: 'armor', icon: '🧱', cost: 0,
        ru: 'Бортовые экраны', en: 'Reactive Side Skirts',
        descRu: '-45% урона по бокам + защита ходовой от пил',
        descEn: '-45% flank damage & wheel/leg protection',
        hpBonus: 38, frontResist: 0.20, sideResist: 0.45, shield: 0, speedBonus: -0.03, cooling: 1.05, mass: 0.25, power: 8
      },
      dome_shield: {
        id: 'dome_shield', slot: 'armor', icon: '🔮', cost: 30,
        ru: 'Купольный энергощит', en: 'Regen Dome Shield',
        descRu: '+58 силового щита (сам восстанавливается без боя)',
        descEn: '+58 energy barrier that regenerates out of combat',
        hpBonus: 8, frontResist: 0.12, sideResist: 0.12, shield: 58, speedBonus: 0.0, cooling: 0.95, mass: 0.14, power: 18
      },
      carbon_frame: {
        id: 'carbon_frame', slot: 'armor', icon: '🪶', cost: 25,
        ru: 'Карбоновый каркас', en: 'Ultralight Carbon Frame',
        descRu: '+22% к скорости и +35% охлаждения реактора',
        descEn: '+22% top speed & +35% faster reactor cooling',
        hpBonus: -10, frontResist: 0.08, sideResist: 0.08, shield: 0, speedBonus: 0.22, cooling: 1.35, mass: -0.18, power: 4
      }
    },

    utility: {
      dash: {
        id: 'dash', slot: 'utility', icon: '🚀', cost: 0,
        ru: 'Реактивный рывок', en: 'Jet-Dash Thruster',
        descRu: 'Резкий уход с линии огня или таран с разгона',
        descEn: 'Instant burst dodge or high-impact ram',
        cooldown: 2.6, power: 12, mass: 0.10
      },
      mine: {
        id: 'mine', slot: 'utility', icon: '💣', cost: 20,
        ru: 'Магнитная мина', en: 'Proximity Mag-Mine',
        descRu: 'Сброс мины позади (38 урона + подброс преследователя)',
        descEn: 'Drops explosive trap behind you (38 dmg + blast)',
        cooldown: 4.2, power: 13, mass: 0.14
      },
      repair: {
        id: 'repair', slot: 'utility', icon: '🔧', cost: 25,
        ru: 'Нано-сварка + Азот', en: 'Nano-Repair & Vent',
        descRu: 'Чинит +38 ХП и мгновенно обнуляет перегрев (до 2 раз)',
        descEn: 'Heals +38 HP & vents all heat instantly (2 charges)',
        cooldown: 6.5, power: 14, mass: 0.12
      },
      overdrive: {
        id: 'overdrive', slot: 'utility', icon: '🔥', cost: 35,
        ru: 'Форсаж реактора', en: 'Reactor Overdrive',
        descRu: 'На 3.5с: +50% скорострельности и +35% скорости хода',
        descEn: '3.5s burst: +50% fire rate & +35% movement speed',
        cooldown: 6.0, power: 16, mass: 0.12
      }
    },

    sensor: {
      lidar360: {
        id: 'lidar360', slot: 'sensor', icon: '📡', cost: 0,
        ru: 'Круговой Лидар 360°', en: '360° Combat Lidar',
        descRu: 'Точный обзор врага, снарядов и краёв арены вокруг',
        descEn: 'Full 360° awareness of enemy, edges & projectiles',
        aimLead: 0.55, hazardSense: 0.75, critBonus: 0.05, power: 8
      },
      ballistic: {
        id: 'ballistic', slot: 'sensor', icon: '🎯', cost: 20,
        ru: 'Баллистический визор', en: 'Ballistic Lead Visor',
        descRu: 'Автоупреждение по бегущей цели +18% урона турели',
        descEn: 'Predictive target leading +18% turret damage',
        aimLead: 1.0, hazardSense: 0.55, critBonus: 0.18, power: 10
      },
      hazard_ai: {
        id: 'hazard_ai', slot: 'sensor', icon: '⚠️', cost: 25,
        ru: 'Сканер ловушек и обрывов', en: 'Arena Hazard Tactician',
        descRu: 'ИИ вычисляет угол, как столкнуть врага в яму/пилы (+25% толчок)',
        descEn: 'Computes ring-out angles into pits & saws (+25% push)',
        aimLead: 0.7, hazardSense: 1.0, critBonus: 0.08, pushBonus: 0.25, power: 10
      }
    }
  };

  var PRESET_BLUEPRINTS = [
    {
      id: 'ripper',
      icon: '🪚',
      botName: 'ПОТРОШИТЕЛЬ',
      ru: '🪚 Потрошитель',
      en: '🪚 Plasma Ripper',
      roleRu: 'Быстрый налёт + циркулярная пила в упор',
      roleEn: 'Fast rush + buzzsaw shredder',
      paint: '#0ea5e9',
      ropePreset: 'brawler',
      loadout: { chassis: 'wheels', melee: 'saw', ranged: 'shotgun', armor: 'front_wedge', utility: 'dash', sensor: 'lidar360' },
      weights: { aggression: 0.85, ringOut: 0.45, kiting: 0.15, survival: 0.55 }
    },
    {
      id: 'toreador',
      icon: '🐂',
      botName: 'БУЛЬДОЗЕР',
      ru: '🐂 Бульдозер',
      en: '🐂 Pit Bulldozer',
      roleRu: 'Гусеницы + клин: поддевает и кидает в лаву!',
      roleEn: 'Tracks + flipper: throws foes into lava!',
      paint: '#f59e0b',
      ropePreset: 'brawler',
      loadout: { chassis: 'tracks', melee: 'flipper', ranged: 'plasma', armor: 'side_skirts', utility: 'dash', sensor: 'hazard_ai' },
      weights: { aggression: 0.65, ringOut: 1.0, kiting: 0.25, survival: 0.75 }
    },
    {
      id: 'harvester',
      icon: '🕷️',
      botName: 'ПАУК-ШОКЕР',
      ru: '🕷️ Паук-Шокер',
      en: '🕷️ Spider Harvester',
      roleRu: '4 шагающие лапы + гарпун + ЭМИ и силовой щит',
      roleEn: '4 spider legs + harpoon + EMP & shield',
      paint: '#a855f7',
      ropePreset: 'hybrid',
      loadout: { chassis: 'spider', melee: 'harpoon', ranged: 'emp', armor: 'dome_shield', utility: 'overdrive', sensor: 'ballistic' },
      weights: { aggression: 0.90, ringOut: 0.60, kiting: 0.30, survival: 0.65 }
    },
    {
      id: 'phantom',
      icon: '🛸',
      botName: 'ПРИЗРАК',
      ru: '🛸 Призрак',
      en: '🛸 Rail Phantom',
      roleRu: 'Парит над ареной и прошивает рельсотроном',
      roleEn: 'Hovers & snipes with heavy railgun',
      paint: '#06b6d4',
      ropePreset: 'sniper',
      loadout: { chassis: 'hover', melee: 'flipper', ranged: 'railgun', armor: 'carbon_frame', utility: 'dash', sensor: 'ballistic' },
      weights: { aggression: 0.55, ringOut: 0.35, kiting: 0.95, survival: 0.85 }
    },
    {
      id: 'crusher',
      icon: '🔨',
      botName: 'КРУШИТЕЛЬ',
      ru: '🔨 Крушитель',
      en: '🔨 Titan Crusher',
      roleRu: 'Бронетанкист с огромным молотом и картечью',
      roleEn: 'Heavy tank with overhead seismic hammer',
      paint: '#ef4444',
      ropePreset: 'brawler',
      loadout: { chassis: 'tracks', melee: 'hammer', ranged: 'shotgun', armor: 'front_wedge', utility: 'repair', sensor: 'lidar360' },
      weights: { aggression: 0.92, ringOut: 0.55, kiting: 0.10, survival: 0.75 }
    },
    {
      id: 'omega',
      icon: '👑',
      botName: 'ОМЕГА-ТИТАН',
      ru: '👑 Омега-Титан',
      en: '👑 Omega Prime',
      roleRu: 'Элитный чемпион: пила + рельсотрон + купол',
      roleEn: 'Elite champion: buzzsaw + railgun + dome',
      paint: '#10b981',
      ropePreset: 'hybrid',
      loadout: { chassis: 'spider', melee: 'saw', ranged: 'railgun', armor: 'dome_shield', utility: 'overdrive', sensor: 'ballistic' },
      weights: { aggression: 0.82, ringOut: 0.65, kiting: 0.45, survival: 0.80 }
    }
  ];

  function normalizeLoadout(raw) {
    var src = raw || {};
    return {
      chassis: PARTS.chassis[src.chassis] ? src.chassis : 'wheels',
      melee:   PARTS.melee[src.melee]     ? src.melee   : 'saw',
      ranged:  PARTS.ranged[src.ranged]   ? src.ranged  : 'plasma',
      armor:   PARTS.armor[src.armor]     ? src.armor   : 'front_wedge',
      utility: PARTS.utility[src.utility] ? src.utility : 'dash',
      sensor:  PARTS.sensor[src.sensor]   ? src.sensor  : 'lidar360'
    };
  }

  function computeRobotStats(rawLoadout) {
    var l = normalizeLoadout(rawLoadout);
    var ch = PARTS.chassis[l.chassis];
    var ml = PARTS.melee[l.melee];
    var rg = PARTS.ranged[l.ranged];
    var ar = PARTS.armor[l.armor];
    var ut = PARTS.utility[l.utility];
    var sn = PARTS.sensor[l.sensor];

    var totalMass = Math.max(0.75, ch.mass + ml.mass + rg.mass + ar.mass + ut.mass);
    var totalPower = ch.power + ml.power + rg.power + ar.power + ut.power + sn.power;
    // Если сборка превышает 100 ед. реактора — оружие перезаряжается чуть медленнее, стимулируя инженерный баланс
    var reactorEff = totalPower <= MAX_REACTOR_POWER
      ? 1.0 + (MAX_REACTOR_POWER - totalPower) * 0.003
      : Math.max(0.68, MAX_REACTOR_POWER / totalPower);

    var maxHp = Math.max(75, Math.round(ch.hp + ar.hpBonus));
    var topSpeed = ch.speed * (1 + ar.speedBonus) * (1.35 / (0.35 + totalMass * 0.65));

    return {
      loadout: l,
      maxHp: maxHp,
      maxShield: ar.shield || 0,
      mass: Number(totalMass.toFixed(2)),
      topSpeed: Number(topSpeed.toFixed(2)),
      turnRate: Number((ch.turnRate * (1.2 / (0.3 + totalMass * 0.6))).toFixed(2)),
      strafeFactor: ch.strafe,
      grip: ch.grip,
      recoilDamp: ch.recoilDamp,
      frontResist: ar.frontResist,
      sideResist: ar.sideResist,
      coolingRate: Number((18 * ar.cooling * reactorEff).toFixed(1)),
      powerUsed: totalPower,
      powerMax: MAX_REACTOR_POWER,
      reactorEff: Number(reactorEff.toFixed(2)),
      melee: ml,
      ranged: rg,
      armor: ar,
      utility: ut,
      sensor: sn,
      pushMul: 1 + (sn.pushBonus || 0),
      rangedDmgMul: 1 + (sn.critBonus || 0)
    };
  }

  // Генерирует честный 3D-рецепт робота для RatCore tools.build.fromRecipe (строго по контракту ToolGuard!)
  function buildRobotMeshRecipe(rawLoadout, team) {
    var l = normalizeLoadout(rawLoadout);
    var isPlayer = team !== 'enemy' && team !== 'boss';
    var hullColor = isPlayer ? '#0ea5e9' : (team === 'boss' ? '#a855f7' : '#ef4444');
    var trimColor = isPlayer ? '#38bdf8' : (team === 'boss' ? '#fbbf24' : '#fb923c');
    var darkMetal = '#1e293b';
    var steel     = '#cbd5e1';

    var ops = [];

    // 1. Основной бронекорпус (смотрит вдоль +Y в горизонтальной плоскости RatCore x/y, высота h)
    ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 1.32, h: 0.48, d: 1.62, color: hullColor }, offset: [0, 0.42, 0] });
    ops.push({ tool: 'build.primitive', args: { shape: 'roof', w: 1.16, h: 0.28, d: 1.22, color: trimColor }, offset: [0, 0.78, -0.06] });

    // 2. Ходовая
    if (l.chassis === 'wheels') {
      var wOff = [[-0.74, 0.28, 0.54], [0.74, 0.28, 0.54], [-0.74, 0.28, -0.54], [0.74, 0.28, -0.54]];
      for (var w = 0; w < wOff.length; w++) {
        ops.push({ tool: 'build.primitive', args: { shape: 'cylinder', radius: 0.28, h: 0.26, color: darkMetal }, offset: wOff[w] });
      }
    } else if (l.chassis === 'tracks') {
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 0.36, h: 0.44, d: 1.82, color: darkMetal }, offset: [-0.78, 0.24, 0] });
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 0.36, h: 0.44, d: 1.82, color: darkMetal }, offset: [0.78, 0.24, 0] });
    } else if (l.chassis === 'spider') {
      var sOff = [[-0.88, 0.22, 0.64], [0.88, 0.22, 0.64], [-0.88, 0.22, -0.64], [0.88, 0.22, -0.64]];
      for (var s = 0; s < sOff.length; s++) {
        ops.push({ tool: 'build.primitive', args: { shape: 'cone', radius: 0.22, h: 0.62, color: trimColor }, offset: sOff[s] });
      }
    } else if (l.chassis === 'hover') {
      ops.push({ tool: 'build.primitive', args: { shape: 'torus', radius: 0.84, tube: 0.16, color: '#22d3ee' }, offset: [0, 0.18, 0] });
    }

    // 3. Носовое оружие (+Z в локальном пространстве меша)
    if (l.melee === 'saw') {
      ops.push({ tool: 'build.primitive', args: { shape: 'cylinder', radius: 0.58, h: 0.10, color: '#38bdf8' }, offset: [0, 0.38, 1.08] });
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 0.28, h: 0.18, d: 0.54, color: steel }, offset: [0, 0.40, 0.86] });
    } else if (l.melee === 'flipper') {
      ops.push({ tool: 'build.primitive', args: { shape: 'roof', w: 1.38, h: 0.32, d: 0.78, color: '#f59e0b' }, offset: [0, 0.22, 1.06] });
    } else if (l.melee === 'hammer') {
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 0.18, h: 0.56, d: 0.88, color: steel }, offset: [0, 0.80, 0.62] });
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 0.72, h: 0.38, d: 0.40, color: '#f97316' }, offset: [0, 0.70, 1.12] });
    } else if (l.melee === 'harpoon') {
      ops.push({ tool: 'build.primitive', args: { shape: 'cone', radius: 0.26, h: 0.78, color: '#fde047' }, offset: [0, 0.48, 1.10] });
    }

    // 4. Верхняя турель
    if (l.ranged === 'shotgun') {
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 0.22, h: 0.22, d: 0.82, color: steel }, offset: [-0.22, 1.02, 0.26] });
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 0.22, h: 0.22, d: 0.82, color: steel }, offset: [0.22, 1.02, 0.26] });
    } else if (l.ranged === 'plasma') {
      ops.push({ tool: 'build.primitive', args: { shape: 'sphere', radius: 0.28, color: '#2dd4bf' }, offset: [0, 1.02, -0.04] });
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 0.20, h: 0.20, d: 0.76, color: '#2dd4bf' }, offset: [0, 1.02, 0.34] });
    } else if (l.ranged === 'railgun') {
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 0.30, h: 0.26, d: 1.44, color: '#7dd3fc' }, offset: [0, 1.06, 0.28] });
    } else if (l.ranged === 'emp') {
      ops.push({ tool: 'build.primitive', args: { shape: 'torus', radius: 0.34, tube: 0.09, color: '#c084fc' }, offset: [0, 1.08, -0.04] });
      ops.push({ tool: 'build.primitive', args: { shape: 'sphere', radius: 0.20, color: '#f3e8ff' }, offset: [0, 1.14, -0.04] });
    }

    // 5. Навесная броня / Силовой купол
    if (l.armor === 'front_wedge') {
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 1.48, h: 0.40, d: 0.20, color: '#f59e0b' }, offset: [0, 0.44, 0.86] });
    } else if (l.armor === 'side_skirts') {
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 0.14, h: 0.38, d: 1.54, color: steel }, offset: [-0.76, 0.42, 0] });
      ops.push({ tool: 'build.primitive', args: { shape: 'box', w: 0.14, h: 0.38, d: 1.54, color: steel }, offset: [0.76, 0.42, 0] });
    } else if (l.armor === 'dome_shield') {
      ops.push({ tool: 'build.primitive', args: { shape: 'torus', radius: 0.96, tube: 0.06, color: '#38bdf8' }, offset: [0, 0.56, 0] });
    }

    return {
      modelId: 'gladiator_' + (team || 'player') + '_' + l.chassis + '_' + l.melee + '_' + l.ranged + '_' + l.armor,
      ops: ops
    };
  }

  var api = {
    MAX_REACTOR_POWER: MAX_REACTOR_POWER,
    SLOTS_ORDER: SLOTS_ORDER,
    SLOT_META: SLOT_META,
    PARTS: PARTS,
    PRESET_BLUEPRINTS: PRESET_BLUEPRINTS,
    normalizeLoadout: normalizeLoadout,
    computeRobotStats: computeRobotStats,
    buildRobotMeshRecipe: buildRobotMeshRecipe
  };

  global.BGParts = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
