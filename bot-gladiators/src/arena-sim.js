/* Физическое и 3D-ядро «ГЛАДИАТОРЫ: ЖЕЛЕЗО И РАЗУМ 3D» на движке RatCore v1.0.0:
   - Единая детерминированная физика боя (используется и в 3D-арене, и в турбо-тренажёре нейросети ×200)
   - 5 арен с обрывами в лаву, циркулярными пилами и ЭМИ-пилонами
   - 5 Лиг Карьеры (15 схваток + финальный двухфазный Босс «АРХИТЕКТОР ОМЕГА») + Бесконечный Колизей и Дуэли по коду ДНК */
(function (global) {
  'use strict';

  var PartsMod = global.BGParts || (typeof require === 'function' ? require('./parts.js') : null);
  var BrainMod = global.BGBrain || (typeof require === 'function' ? require('./brain.js') : null);

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // ==================== 5 АРЕН И 5 ЛИГ ЧЕМПИОНАТА ====================
  var ARENAS = [
    {
      id: 1,
      ru: 'Лига 1 · Ржавый Полигон',
      en: 'League 1 · Rust Proving Pit',
      radius: 12.4,
      openCliff: false,
      saws: [],
      empCenter: false,
      skyPreset: 'cloudy',
      floorColor: [0.16, 0.19, 0.24],
      rimColor: [0.92, 0.58, 0.14]
    },
    {
      id: 2,
      ru: 'Лига 2 · Цех Циркулярок',
      en: 'League 2 · Sawblade Foundry',
      radius: 12.2,
      openCliff: false,
      saws: [{ x: -5.6, z: 0, r: 1.55 }, { x: 5.6, z: 0, r: 1.55 }],
      empCenter: false,
      skyPreset: 'clear',
      floorColor: [0.18, 0.16, 0.22],
      rimColor: [0.96, 0.36, 0.18]
    },
    {
      id: 3,
      ru: 'Лига 3 · Мост Над Шлаком (Обрыв!)',
      en: 'League 3 · Molten Drop Platform',
      radius: 11.4,
      openCliff: true, // Падение за край = мгновенный НОКАУТ!
      saws: [{ x: -4.8, z: 0, r: 1.35 }],
      empCenter: false,
      skyPreset: 'sunset',
      floorColor: [0.20, 0.14, 0.14],
      rimColor: [1.0, 0.42, 0.10]
    },
    {
      id: 4,
      ru: 'Лига 4 · Грозовой Реактор',
      en: 'League 4 · Storm Reactor Core',
      radius: 11.8,
      openCliff: true,
      saws: [{ x: -5.2, z: -3.2, r: 1.45 }, { x: 5.2, z: 3.2, r: 1.45 }],
      empCenter: true,
      skyPreset: 'night',
      floorColor: [0.11, 0.16, 0.26],
      rimColor: [0.28, 0.78, 1.0]
    },
    {
      id: 5,
      ru: 'Лига 5 · Гранд-Колизей Омега',
      en: 'League 5 · Grand Omega Colosseum',
      radius: 12.6,
      openCliff: true,
      saws: [{ x: -5.8, z: -2.4, r: 1.45 }, { x: 5.8, z: 2.4, r: 1.45 }],
      empCenter: false,
      skyPreset: 'sunset',
      floorColor: [0.19, 0.14, 0.25],
      rimColor: [1.0, 0.78, 0.18]
    }
  ];

  // 15 турнирных противников (по 3 в каждой из 5 Лиг, 15-й — Финальный Босс «АРХИТЕКТОР ОМЕГА»)
  var TOURNAMENT_ROSTER = [
    // Лига 1
    { league: 1, bout: 1, ru: 'Ломовоз-01',       en: 'Scrapper-01',    skill: 0.58, reward: 30, style: 'berserk', loadout: { chassis: 'wheels', melee: 'saw',     ranged: 'shotgun', armor: 'front_wedge',  utility: 'dash',      sensor: 'lidar360' } },
    { league: 1, bout: 2, ru: 'Искромёт',         en: 'Sparkplug',      skill: 0.64, reward: 35, style: 'sniper',  loadout: { chassis: 'wheels', melee: 'flipper', ranged: 'plasma',  armor: 'carbon_frame', utility: 'dash',      sensor: 'lidar360' } },
    { league: 1, bout: 3, ru: 'Бульдозер Ржави',  en: 'Rust Bulldozer', skill: 0.70, reward: 45, style: 'berserk', loadout: { chassis: 'tracks', melee: 'hammer',  ranged: 'shotgun', armor: 'front_wedge',  utility: 'repair',    sensor: 'lidar360' } },
    // Лига 2
    { league: 2, bout: 1, ru: 'Циркулярный Пёс',  en: 'Buzzsaw Hound',  skill: 0.74, reward: 40, style: 'berserk', loadout: { chassis: 'wheels', melee: 'saw',     ranged: 'plasma',  armor: 'side_skirts',  utility: 'overdrive', sensor: 'lidar360' } },
    { league: 2, bout: 2, ru: 'Овод-Стрелок',     en: 'Hornet Strafe',  skill: 0.78, reward: 45, style: 'sniper',  loadout: { chassis: 'hover',  melee: 'flipper', ranged: 'plasma',  armor: 'carbon_frame', utility: 'mine',      sensor: 'ballistic' } },
    { league: 2, bout: 3, ru: 'Мастер Клина',     en: 'Wedge Warden',   skill: 0.82, reward: 55, style: 'hybrid',  loadout: { chassis: 'tracks', melee: 'flipper', ranged: 'shotgun', armor: 'side_skirts',  utility: 'dash',      sensor: 'hazard_ai' } },
    // Лига 3
    { league: 3, bout: 1, ru: 'Сбрасыватель',     en: 'Cliff Shover',   skill: 0.84, reward: 50, style: 'hybrid',  loadout: { chassis: 'wheels', melee: 'flipper', ranged: 'shotgun', armor: 'front_wedge',  utility: 'dash',      sensor: 'hazard_ai' } },
    { league: 3, bout: 2, ru: 'Паук-Гарпунщик',   en: 'Widow Hook',     skill: 0.87, reward: 55, style: 'berserk', loadout: { chassis: 'spider', melee: 'harpoon', ranged: 'shotgun', armor: 'dome_shield',  utility: 'mine',      sensor: 'ballistic' } },
    { league: 3, bout: 3, ru: 'Багровый Молот',   en: 'Crimson Anvil',  skill: 0.90, reward: 65, style: 'hybrid',  loadout: { chassis: 'tracks', melee: 'hammer',  ranged: 'emp',     armor: 'front_wedge',  utility: 'repair',    sensor: 'hazard_ai' } },
    // Лига 4
    { league: 4, bout: 1, ru: 'Призрак Иглы',     en: 'Needle Wraith',  skill: 0.92, reward: 60, style: 'sniper',  loadout: { chassis: 'hover',  melee: 'flipper', ranged: 'railgun', armor: 'carbon_frame', utility: 'dash',      sensor: 'ballistic' } },
    { league: 4, bout: 2, ru: 'Штормовой Паук',   en: 'Volt Arachnid',  skill: 0.95, reward: 65, style: 'hybrid',  loadout: { chassis: 'spider', melee: 'saw',     ranged: 'emp',     armor: 'dome_shield',  utility: 'overdrive', sensor: 'lidar360' } },
    { league: 4, bout: 3, ru: 'Центурион Титана', en: 'Titan Centurion',skill: 0.98, reward: 75, style: 'hybrid',  loadout: { chassis: 'tracks', melee: 'harpoon', ranged: 'railgun', armor: 'side_skirts',  utility: 'repair',    sensor: 'ballistic' } },
    // Лига 5 (Финальная тройка + БОСС)
    { league: 5, bout: 1, ru: 'Немезида Ховер',   en: 'Hover Nemesis',  skill: 1.00, reward: 70, style: 'sniper',  loadout: { chassis: 'hover',  melee: 'harpoon', ranged: 'railgun', armor: 'dome_shield',  utility: 'dash',      sensor: 'ballistic' } },
    { league: 5, bout: 2, ru: 'Палач Колизея',    en: 'Colosseum Exec', skill: 1.04, reward: 80, style: 'hybrid',  loadout: { chassis: 'spider', melee: 'hammer',  ranged: 'emp',     armor: 'front_wedge',  utility: 'overdrive', sensor: 'hazard_ai' } },
    { league: 5, bout: 3, ru: '👑 АРХИТЕКТОР ОМЕГА (БОСС)', en: '👑 ARCHITECT OMEGA (BOSS)', isBoss: true, skill: 1.12, reward: 150, style: 'hybrid', loadout: { chassis: 'spider', melee: 'harpoon', ranged: 'railgun', armor: 'dome_shield', utility: 'overdrive', sensor: 'hazard_ai' } }
  ];

  // ==================== СОСТОЯНИЕ БОЙЦА И РАСЧЁТ ДАТЧИКОВ 16D ====================
  function seedFighterCritRng(id, loadout, x, z) {
    var key = String(id) + '|' + Math.round(x * 100) + '|' + Math.round(z * 100) + '|' + (loadout.melee || '');
    var hash = 2166136261;
    for (var i = 0; i < key.length; i++) {
      hash = Math.imul(hash ^ key.charCodeAt(i), 16777619) >>> 0;
    }
    return hash || 1;
  }

  function createFighterState(id, loadout, x, z, yaw, isBoss) {
    var st = PartsMod.computeRobotStats(loadout);
    var bossHpMul = isBoss ? 1.22 : 1.0;
    var maxHp = Math.round(st.maxHp * bossHpMul);
    return {
      id: id,
      isBoss: Boolean(isBoss),
      bossPhase2: false,
      stats: st,
      x: x,
      z: z,
      vx: 0,
      vz: 0,
      airY: 0,
      airVy: 0,
      visualSwingCd: 0,
      yaw: yaw, // 0 = смотрит вдоль +Z; вектор носа = [sin(yaw), cos(yaw)]
      hp: maxHp,
      maxHp: maxHp,
      shield: st.maxShield,
      maxShield: st.maxShield,
      outOfCombatSec: 4,
      heat: 0,
      overheatedSec: 0,
      stunSec: 0,
      overdriveSec: 0,
      meleeCd: 0,
      rangedCd: 0,
      utilCd: 0,
      repairsLeft: 2,
      armorIntact: true,
      damageTaken: 0,
      damageDealt: 0,
      ringOutWin: false,
      fellOut: false,
      dodgesCount: 0,
      activeNodeIds: [],
      activeRopeIds: [],
      winningRule: '',
      // ===== КОМБО-СИСТЕМА И СТАТИСТИКА БОЯ =====
      combo: 0,
      comboTimer: 0,
      maxCombo: 0,
      crits: 0,
      hitsLanded: 0,
      critRngState: seedFighterCritRng(id, loadout, x, z)
    };
  }

  function buildObservation(me, foe, arena, outObs) {
    var obs = outObs || new Float32Array(16);
    var dx = foe.x - me.x;
    var dz = foe.z - me.z;
    var dist = Math.hypot(dx, dz) || 0.001;

    var fx = Math.sin(me.yaw);
    var fz = Math.cos(me.yaw);
    var rx = Math.cos(me.yaw);
    var rz = -Math.sin(me.yaw);

    // Угол от носа робота до врага (с баллистическим упреждением, если стоит визор)
    var leadT = (dist / 26.0) * (me.stats.sensor.aimLead || 0.5);
    var ldx = (foe.x + foe.vx * leadT) - me.x;
    var ldz = (foe.z + foe.vz * leadT) - me.z;
    var ldist = Math.hypot(ldx, ldz) || 0.001;
    var ux = ldx / ldist;
    var uz = ldz / ldist;

    var cosRelEnemy = clamp(fx * ux + fz * uz, -1, 1);
    var sinRelEnemy = clamp(rx * ux + rz * uz, -1, 1);

    // Относительная скорость врага
    var rvx = foe.vx - me.vx;
    var rvz = foe.vz - me.vz;
    var approachSpeed = clamp(-((rvx * dx + rvz * dz) / dist) / 14.0, -1, 1);
    var lateralSpeed = clamp((rvx * (-dz / dist) + rvz * (dx / dist)) / 14.0, -1, 1);

    // Опасность края арены
    var myRad = Math.hypot(me.x, me.z);
    var margin = arena.radius - myRad;
    var edgeDanger = clamp(1 - margin / 4.2, 0, 1);

    var toCx = -me.x / (myRad || 1);
    var toCz = -me.z / (myRad || 1);
    var cosCenter = clamp(fx * toCx + fz * toCz, -1, 1);
    var sinCenter = clamp(rx * toCx + rz * toCz, -1, 1);

    // Близость к пилам арены
    var hazardDanger = 0;
    for (var s = 0; s < arena.saws.length; s++) {
      var sw = arena.saws[s];
      var dSaw = Math.hypot(me.x - sw.x, me.z - sw.z) - sw.r;
      var hz = clamp(1 - dSaw / 2.8, 0, 1);
      if (hz > hazardDanger) hazardDanger = hz;
    }

    // Вектор для выталкивания врага за край: сначала занимаем внутренний радиус (центр арены), а оттуда бьём наружу!
    var foeRad = Math.hypot(foe.x, foe.z) || 0.001;
    var pushTargetX = myRad > foeRad + 0.5 ? foe.x * 0.35 : foe.x + (foe.x / foeRad) * 0.8;
    var pushTargetZ = myRad > foeRad + 0.5 ? foe.z * 0.35 : foe.z + (foe.z / foeRad) * 0.8;
    var pdx = pushTargetX - me.x;
    var pdz = pushTargetZ - me.z;
    var pdist = Math.hypot(pdx, pdz) || 0.001;
    var cosPush = clamp(fx * (pdx / pdist) + fz * (pdz / pdist), -1, 1);
    var sinPush = clamp(rx * (pdx / pdist) + rz * (pdz / pdist), -1, 1);
    var enemyNearCliff = clamp(1 - (arena.radius - foeRad) / 4.2, 0, 1);

    obs[0] = clamp(dist / 22.0, 0, 1.2);
    obs[1] = sinRelEnemy;
    obs[2] = cosRelEnemy;
    obs[3] = approachSpeed;
    obs[4] = lateralSpeed;
    obs[5] = edgeDanger;
    obs[6] = sinCenter;
    obs[7] = cosCenter;
    obs[8] = hazardDanger;
    obs[9] = sinPush;
    obs[10] = cosPush;
    obs[11] = enemyNearCliff;
    obs[12] = clamp(me.hp / me.maxHp, 0, 1);
    obs[13] = clamp(foe.hp / foe.maxHp, 0, 1);
    obs[14] = clamp(me.heat / 100.0, 0, 1);
    obs[15] = ((me.meleeCd <= 0 ? 1 : 0) + (me.rangedCd <= 0 ? 1 : 0) + (me.utilCd <= 0 ? 1 : 0)) / 3;
    return obs;
  }

  // Детерминированный ГПСЧ для критов: отдельный поток на бойца, повторяемый и без Math.random.
  function nextCritRoll(attacker) {
    var state = (attacker.critRngState >>> 0) || 1;
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    attacker.critRngState = state || 1;
    return state / 4294967296;
  }

  function inflictDamage(attacker, victim, rawDmg, hitDirX, hitDirZ, pierceShield, events) {
    var dmg = rawDmg;
    // Учитываем угол попадания (в лоб или в борт) и целостность навесной брони!
    var vfx = Math.sin(victim.yaw);
    var vfz = Math.cos(victim.yaw);
    // hitDir летит от атакующего к жертве; лобовое попадание => скалярное произведение с носом жертвы < -0.45
    var dot = vfx * hitDirX + vfz * hitDirZ;
    if (victim.armorIntact) {
      if (dot < -0.42) {
        dmg *= (1 - victim.stats.frontResist);
      } else if (Math.abs(dot) <= 0.65) {
        dmg *= (1 - victim.stats.sideResist);
      }
    }

    if (!pierceShield && victim.shield > 0) {
      var absorbed = Math.min(victim.shield, dmg);
      victim.shield -= absorbed;
      dmg -= absorbed;
    }

    // ===== КРИТ: 12% шанс на ×1.6 урона (с бонусом от сенсора!) =====
    var isCrit = false;
    if (attacker && dmg > 4) {
      var critChance = 0.12 + (attacker.stats.sensor.critBonus || 0) * 0.5;
      if (nextCritRoll(attacker) < critChance) {
        dmg *= 1.6;
        isCrit = true;
        attacker.crits = (attacker.crits || 0) + 1;
      }
    }

    // ===== КОМБО: серия попаданий в окне 2.2с растит множитель до ×1.5 =====
    var comboMul = 1.0;
    if (attacker && dmg > 3) {
      if ((attacker.comboTimer || 0) > 0) {
        attacker.combo = (attacker.combo || 0) + 1;
      } else {
        attacker.combo = 1;
      }
      attacker.comboTimer = 2.2;
      attacker.maxCombo = Math.max(attacker.maxCombo || 0, attacker.combo);
      attacker.hitsLanded = (attacker.hitsLanded || 0) + 1;
      comboMul = 1 + Math.min(0.5, (attacker.combo - 1) * 0.07);
      dmg *= comboMul;
    }

    victim.hp = Math.max(0, victim.hp - dmg);
    victim.outOfCombatSec = 0;
    victim.damageTaken += dmg;
    if (attacker) attacker.damageDealt += dmg;
    if (events && dmg >= 8) {
      var combo = attacker ? (attacker.combo || 0) : 0;
      var popText = '-' + Math.round(dmg);
      var popColor = dmg >= 28 ? '#fb7185' : '#fde047';
      if (isCrit) {
        popText = 'КРИТ ' + popText + '!';
        popColor = '#fde047';
      } else if (combo >= 4) {
        popText = popText + ' ×' + combo;
        popColor = '#fb923c';
      } else if (combo >= 2) {
        popText = popText + ' ×' + combo;
        popColor = '#fbbf24';
      }
      events.pops.push({
        x: victim.x,
        z: victim.z,
        text: popText,
        color: popColor,
        crit: isCrit,
        combo: combo,
        attackerId: attacker ? attacker.id : null,
        victimId: victim ? victim.id : null
      });
      // Хит-стоп на тяжёлых попаданиях (молот, клин, крит) — главный клиент заморозит кадр на 40мс!
      if (isCrit || rawDmg >= 34) {
        events.sfx.push('hitstop');
      }
    }

    // Срыв навесной бронеплиты при накоплении 45% урона!
    if (victim.armorIntact && victim.damageTaken > victim.maxHp * 0.45) {
      victim.armorIntact = false;
      if (events) {
        events.debris.push({ x: victim.x, z: victim.z, vx: -hitDirX * 6, vz: -hitDirZ * 6 });
        events.pops.push({ x: victim.x, z: victim.z, text: 'БРОНЯ СБИТА!', color: '#fbbf24' });
      }
    }

    // Вторая фаза финального Босса при 50% ХП
    if (victim.isBoss && !victim.bossPhase2 && victim.hp > 0 && victim.hp < victim.maxHp * 0.52) {
      victim.bossPhase2 = true;
      victim.overdriveSec = 5.0;
      victim.shield = Math.max(victim.shield, 35);
      if (events) {
        events.pops.push({ x: victim.x, z: victim.z, text: '⚡ ОМЕГА-ФОРСАЖ!', color: '#e879f9' });
      }
    }
    return dmg;
  }

  // ==================== ЕДИНЫЙ ШАГ ФИЗИКИ БОЯ (ДЛЯ 3D-АРЕНЫ И ТУРБО-ОБУЧЕНИЯ ИИ) ====================
  function stepBoutWorld(world, cmdA, cmdB, dt, collectEvents) {
    var arena = world.arena;
    var A = world.botA;
    var B = world.botB;
    var events = collectEvents ? { beams: [], sparks: [], pops: [], debris: [], sfx: [] } : null;

    world.timeSec += dt;

    var pairs = [[A, B, cmdA], [B, A, cmdB]];
    for (var p = 0; p < 2; p++) {
      var me = pairs[p][0];
      var foe = pairs[p][1];
      var cmd = pairs[p][2] || { throttle: 0, turn: 0, strafe: 0, fireMelee: 0, fireRanged: 0, useUtility: 0 };

      me.outOfCombatSec += dt;
      if (me.maxShield > 0 && me.outOfCombatSec > 2.8 && me.shield < me.maxShield) {
        me.shield = Math.min(me.maxShield, me.shield + 14 * dt);
      }

      var rateMul = (me.overdriveSec > 0 ? 1.50 : 1.0) * me.stats.reactorEff;
      me.meleeCd = Math.max(0, me.meleeCd - dt * rateMul);
      me.visualSwingCd = Math.max(0, (me.visualSwingCd || 0) - dt);
      me.rangedCd = Math.max(0, me.rangedCd - dt * rateMul);
      me.utilCd = Math.max(0, me.utilCd - dt);
      me.overdriveSec = Math.max(0, me.overdriveSec - dt);
      me.stunSec = Math.max(0, me.stunSec - dt);
      // Комбо гаснет, если 2.2с без попаданий
      if ((me.comboTimer || 0) > 0) {
        me.comboTimer -= dt;
        if (me.comboTimer <= 0) me.combo = 0;
      }

      // Честная вертикальная 3D-физика полёта в воздухе от пневмо-подброса, взрыва мины и удара молота!
      if (me.airY > 0 || me.airVy > 0) {
        me.airVy -= 22.0 * dt;
        me.airY += me.airVy * dt;
        if (me.airY <= 0) {
          if (me.airVy < -4.2 && events) {
            events.sparks.push({ x: me.x, z: me.z, color: '#fde047', count: 10 });
            events.sfx.push('clash');
          }
          me.airY = 0;
          me.airVy = Math.abs(me.airVy) * 0.24 < 1.3 ? 0 : Math.abs(me.airVy) * 0.24;
        }
      }

      // Охлаждение реактора
      me.heat = Math.max(0, me.heat - me.stats.coolingRate * dt);
      if (me.overheatedSec > 0) {
        me.overheatedSec = Math.max(0, me.overheatedSec - dt);
      } else if (me.heat >= 100) {
        me.overheatedSec = 1.35;
        me.heat = 92;
        if (events) events.pops.push({ x: me.x, z: me.z, text: 'ПЕРЕГРЕВ!', color: '#f97316' });
      }

      var canAct = me.stunSec <= 0;
      var moveBoost = me.overdriveSec > 0 ? 1.35 : 1.0;

      if (canAct) {
        var turnInput = clamp(Number(cmd.turn) || 0, -1, 1);
        me.yaw = wrapAngle(me.yaw + turnInput * me.stats.turnRate * dt);

        var fx = Math.sin(me.yaw);
        var fz = Math.cos(me.yaw);
        var rx = Math.cos(me.yaw);
        var rz = -Math.sin(me.yaw);

        var th = clamp(Number(cmd.throttle) || 0, -1, 1) * (cmd.throttle < 0 ? 0.78 : 1.0);
        var st = clamp(Number(cmd.strafe) || 0, -1, 1) * me.stats.strafeFactor;

        var targetVx = (fx * th + rx * st) * me.stats.topSpeed * moveBoost;
        var targetVz = (fz * th + rz * st) * me.stats.topSpeed * moveBoost;
        var accel = clamp(8.5 * me.stats.grip * dt, 0, 1);
        me.vx += (targetVx - me.vx) * accel;
        me.vz += (targetVz - me.vz) * accel;

        // 1. Спецмодуль
        if (cmd.useUtility && me.utilCd <= 0) {
          var utId = me.stats.loadout.utility;
          me.utilCd = me.stats.utility.cooldown;
          if (utId === 'dash') {
            var dashDirX = Math.abs(st) > 0.55 ? rx * Math.sign(st) : fx * (th < -0.3 ? -1 : 1);
            var dashDirZ = Math.abs(st) > 0.55 ? rz * Math.sign(st) : fz * (th < -0.3 ? -1 : 1);
            me.vx += dashDirX * 16.5;
            me.vz += dashDirZ * 16.5;
            me.dodgesCount += 1;
            if (events) {
              events.sparks.push({ x: me.x, z: me.z, color: '#38bdf8', count: 8 });
              events.sfx.push('dash');
            }
          } else if (utId === 'mine') {
            world.mines.push({
              ownerId: me.id,
              x: me.x - fx * 1.3,
              z: me.z - fz * 1.3,
              ttl: 9.0
            });
            if (events) events.sfx.push('mine');
          } else if (utId === 'repair' && me.repairsLeft > 0) {
            me.repairsLeft -= 1;
            me.hp = Math.min(me.maxHp, me.hp + 38);
            me.heat = 0;
            me.overheatedSec = 0;
            if (events) {
              events.pops.push({ x: me.x, z: me.z, text: '+38 РЕМОНТ', color: '#34d399' });
              events.sfx.push('repair');
            }
          } else if (utId === 'overdrive') {
            me.overdriveSec = 3.5;
            if (events) {
              events.pops.push({ x: me.x, z: me.z, text: '🔥 ФОРСАЖ!', color: '#fbbf24' });
              events.sfx.push('overdrive');
            }
          }
        }

        // 2. Носовое оружие (Ближний бой / Гарпун)
        if (cmd.fireMelee && me.meleeCd <= 0 && me.overheatedSec <= 0) {
          var ml = me.stats.melee;
          var dxF = foe.x - me.x;
          var dzF = foe.z - me.z;
          var distF = Math.hypot(dxF, dzF) || 0.001;
          var cosAim = (fx * dxF + fz * dzF) / distF;

          if (distF <= ml.range && cosAim > (ml.id === 'harpoon' ? 0.80 : 0.45)) {
            me.meleeCd = ml.cooldown;
            me.heat += ml.heat;
            var nx = dxF / distF;
            var nz = dzF / distF;

            inflictDamage(me, foe, ml.damage, nx, nz, ml.id === 'hammer', events);

            if (ml.pull > 0) {
              // Гарпун резко притягивает врага к нашему носу!
              foe.vx -= nx * (ml.pull / foe.stats.mass);
              foe.vz -= nz * (ml.pull / foe.stats.mass);
              if (events) {
                events.beams.push({ x1: me.x + fx * 0.9, z1: me.z + fz * 0.9, x2: foe.x, z2: foe.z, color: '#fde047', ttl: 0.22 });
                events.pops.push({ x: foe.x, z: foe.z, text: '🪝 ЗАХВАТ!', color: '#fde047' });
                events.sfx.push('harpoon');
              }
            } else {
              var kb = (ml.knockback * me.stats.pushMul) / Math.max(0.7, foe.stats.grip * 0.85);
              foe.vx += nx * kb;
              foe.vz += nz * kb;
              if (ml.id === 'flipper') {
                foe.airVy = Math.max(foe.airVy || 0, 8.6 / Math.sqrt(Math.max(0.7, foe.stats.mass)));
                if (events) events.pops.push({ x: foe.x, z: foe.z, text: '🚀 ПОДБРОС!', color: '#38bdf8' });
              } else if (ml.id === 'hammer') {
                foe.airVy = Math.max(foe.airVy || 0, 3.5);
              }
              if (events) {
                events.sparks.push({ x: (me.x + foe.x) * 0.5, z: (me.z + foe.z) * 0.5, color: ml.id === 'saw' ? '#38bdf8' : '#fb923c', count: ml.id === 'saw' ? 6 : 14 });
                events.sfx.push(ml.id);
              }
            }

            if (ml.stun > 0) {
              foe.stunSec = Math.max(foe.stunSec, ml.stun);
              if (events && ml.stun >= 0.7) events.pops.push({ x: foe.x, z: foe.z, text: 'ОГЛУШЁН!', color: '#f97316' });
            }
          } else if (collectEvents && me.id === 'player' && me.visualSwingCd <= 0) {
            // Холостой взмах в ручном бою (чтобы 3D-оружие и звук сразу откликались на нажатие клавиши УДАР!)
            me.visualSwingCd = 0.45;
            if (events) events.sfx.push(ml.id);
          }
        }

        // 3. Верхняя турель (Дальний бой)
        if (cmd.fireRanged && me.rangedCd <= 0 && me.overheatedSec <= 0) {
          var rg = me.stats.ranged;
          me.rangedCd = rg.cooldown;
          me.heat += rg.heat;

          // Автодоводка турели в конусе 22° при наличии баллистического визора
          var aimDx = (foe.x + foe.vx * 0.16 * me.stats.sensor.aimLead) - me.x;
          var aimDz = (foe.z + foe.vz * 0.16 * me.stats.sensor.aimLead) - me.z;
          var aimAng = Math.atan2(aimDx, aimDz);
          var angDiff = wrapAngle(aimAng - me.yaw);
          var maxCone = 0.22 + me.stats.sensor.aimLead * 0.20;
          var shotYaw = wrapAngle(me.yaw + clamp(angDiff, -maxCone, maxCone));
          var sx = Math.sin(shotYaw);
          var sz = Math.cos(shotYaw);

          // Физическая отдача по стрелку
          var recoil = (rg.knockback * 0.35 * (1 - me.stats.recoilDamp)) / me.stats.mass;
          me.vx -= sx * recoil;
          me.vz -= sz * recoil;

          var dmgOut = rg.damage * me.stats.rangedDmgMul;

          if (rg.hitscan) {
            // Проверка попадания луча рельсотрона / ЭМИ
            var toFoeX = foe.x - me.x;
            var toFoeZ = foe.z - me.z;
            var projAlong = toFoeX * sx + toFoeZ * sz;
            var perpDist = Math.abs(toFoeX * sz - toFoeZ * sx);
            var hitEndX = me.x + sx * rg.range;
            var hitEndZ = me.z + sz * rg.range;

            if (projAlong > 0 && projAlong <= rg.range && perpDist < 1.28) {
              hitEndX = foe.x;
              hitEndZ = foe.z;
              if (rg.empSec > 0) {
                foe.shield = 0;
                foe.heat = Math.min(100, foe.heat + 28);
                foe.stunSec = Math.max(foe.stunSec, rg.empSec);
                if (events) events.pops.push({ x: foe.x, z: foe.z, text: '🌩️ ЭМИ-СБОЙ!', color: '#c084fc' });
              }
              inflictDamage(me, foe, dmgOut, sx, sz, rg.id === 'railgun', events);
              foe.vx += sx * (rg.knockback / foe.stats.mass);
              foe.vz += sz * (rg.knockback / foe.stats.mass);
              if (events) events.sparks.push({ x: foe.x, z: foe.z, color: rg.id === 'emp' ? '#c084fc' : '#38bdf8', count: 10 });
            }
            if (events) {
              events.beams.push({ x1: me.x, z1: me.z, x2: hitEndX, z2: hitEndZ, color: rg.id === 'emp' ? '#c084fc' : '#38bdf8', ttl: 0.18 });
              events.sfx.push(rg.id);
            }
          } else {
            // Снаряды (картечь — 3 дробины веером; плазма — одиночный быстрый сгусток)
            var pellets = rg.id === 'shotgun' ? [-0.13, 0, 0.13] : [0];
            for (var pl = 0; pl < pellets.length; pl++) {
              var pyaw = shotYaw + pellets[pl];
              world.projectiles.push({
                ownerId: me.id,
                x: me.x + Math.sin(pyaw) * 1.1,
                z: me.z + Math.cos(pyaw) * 1.1,
                vx: Math.sin(pyaw) * rg.projSpeed,
                vz: Math.cos(pyaw) * rg.projSpeed,
                dmg: dmgOut / pellets.length,
                kb: rg.knockback / pellets.length,
                ttl: rg.range / rg.projSpeed,
                color: rg.id === 'shotgun' ? '#fbbf24' : '#2dd4bf'
              });
            }
            if (events) events.sfx.push(rg.id);
          }
        }
      } else {
        // Оглушённый бот тормозит по инерции
        me.vx *= Math.max(0, 1 - 4.0 * dt);
        me.vz *= Math.max(0, 1 - 4.0 * dt);
      }

      me.x += me.vx * dt;
      me.z += me.vz * dt;
    }

    // Движение и попадания снарядов
    for (var pr = world.projectiles.length - 1; pr >= 0; pr--) {
      var b = world.projectiles[pr];
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.ttl -= dt;
      var target = b.ownerId === A.id ? B : A;
      var shooter = b.ownerId === A.id ? A : B;
      var dHit = Math.hypot(b.x - target.x, b.z - target.z);
      if (dHit < 1.18) {
        var bSpeed = Math.hypot(b.vx, b.vz) || 1;
        inflictDamage(shooter, target, b.dmg, b.vx / bSpeed, b.vz / bSpeed, false, events);
        target.vx += (b.vx / bSpeed) * (b.kb / target.stats.mass);
        target.vz += (b.vz / bSpeed) * (b.kb / target.stats.mass);
        if (events) events.sparks.push({ x: b.x, z: b.z, color: b.color, count: 5 });
        world.projectiles.splice(pr, 1);
      } else if (b.ttl <= 0 || Math.hypot(b.x, b.z) > arena.radius + 3) {
        world.projectiles.splice(pr, 1);
      }
    }

    // Магнитные мины
    for (var mn = world.mines.length - 1; mn >= 0; mn--) {
      var mine = world.mines[mn];
      mine.ttl -= dt;
      var mTarget = mine.ownerId === A.id ? B : A;
      var mOwner = mine.ownerId === A.id ? A : B;
      var dm = Math.hypot(mine.x - mTarget.x, mine.z - mTarget.z);
      if (dm < 1.65) {
        var mdx = (mTarget.x - mine.x) / (dm || 1);
        var mdz = (mTarget.z - mine.z) / (dm || 1);
        inflictDamage(mOwner, mTarget, 38, mdx, mdz, false, events);
        mTarget.vx += mdx * 13.5;
        mTarget.vz += mdz * 13.5;
        mTarget.airVy = Math.max(mTarget.airVy || 0, 9.2);
        if (events) {
          events.sparks.push({ x: mine.x, z: mine.z, color: '#ef4444', count: 14 });
          events.pops.push({ x: mine.x, z: mine.z, text: '💥 МИНА!', color: '#ef4444' });
          events.sfx.push('explosion');
        }
        world.mines.splice(mn, 1);
      } else if (mine.ttl <= 0) {
        world.mines.splice(mn, 1);
      }
    }

    // Честное упругое столкновение корпусов роботов + урон от тарана на скорости!
    var cdx = B.x - A.x;
    var cdz = B.z - A.z;
    var cdist = Math.hypot(cdx, cdz) || 0.001;
    var minSep = 1.86;
    if (cdist < minSep) {
      var cnx = cdx / cdist;
      var cnz = cdz / cdist;
      var overlap = minSep - cdist;
      var totalM = A.stats.mass + B.stats.mass;
      A.x -= cnx * overlap * (B.stats.mass / totalM);
      A.z -= cnz * overlap * (B.stats.mass / totalM);
      B.x += cnx * overlap * (A.stats.mass / totalM);
      B.z += cnz * overlap * (A.stats.mass / totalM);

      var relVn = (A.vx - B.vx) * cnx + (A.vz - B.vz) * cnz;
      if (relVn > 0) {
        var impulse = (1.55 * relVn) / (1 / A.stats.mass + 1 / B.stats.mass);
        A.vx -= (impulse / A.stats.mass) * cnx;
        A.vz -= (impulse / A.stats.mass) * cnz;
        B.vx += (impulse / B.stats.mass) * cnx;
        B.vz += (impulse / B.stats.mass) * cnz;

        if (relVn > 8.5) {
          var ramDmg = (relVn - 8.0) * 1.4;
          inflictDamage(A, B, ramDmg * (A.stats.mass / 1.2), cnx, cnz, false, events);
          inflictDamage(B, A, ramDmg * (B.stats.mass / 1.2), -cnx, -cnz, false, events);
          if (events) {
            events.sparks.push({ x: (A.x + B.x) * 0.5, z: (A.z + B.z) * 0.5, color: '#fde047', count: 8 });
            events.sfx.push('clash');
          }
        }
      }
    }

    // Ловушки арены (циркулярные пилы, центральный ЭМИ-столб и края/обрывы)
    var both = [A, B];
    for (var bi = 0; bi < 2; bi++) {
      var bot = both[bi];
      var other = bi === 0 ? B : A;

      for (var s = 0; s < arena.saws.length; s++) {
        var sw = arena.saws[s];
        var dSaw = Math.hypot(bot.x - sw.x, bot.z - sw.z);
        if (dSaw < sw.r + 0.72) {
          var snx = (bot.x - sw.x) / (dSaw || 1);
          var snz = (bot.z - sw.z) / (dSaw || 1);
          inflictDamage(other, bot, 26 * dt * 3.2, snx, snz, false, events);
          bot.vx += snx * 9.5;
          bot.vz += snz * 9.5;
          if (events) events.sparks.push({ x: sw.x, z: sw.z, color: '#fb923c', count: 5 });
        }
      }

      if (arena.empCenter && Math.hypot(bot.x, bot.z) < 1.55 && Math.floor(world.timeSec * 2) % 4 === 0) {
        bot.heat = Math.min(100, bot.heat + 32 * dt);
      }

      var rad = Math.hypot(bot.x, bot.z);
      if (rad > arena.radius) {
        if (arena.openCliff) {
          // Сброс за край арены в раскалённую яму — мгновенный НОКАУТ!
          bot.hp = 0;
          bot.fellOut = true;
          other.ringOutWin = true;
          if (events) {
            events.pops.push({ x: bot.x * 0.85, z: bot.z * 0.85, text: '🔥 СБРОС В ПРОПАСТЬ!', color: '#fbbf24' });
            events.sfx.push('explosion');
          }
        } else {
          // Упругий отбойник арены
          var wnx = bot.x / rad;
          var wnz = bot.z / rad;
          bot.x = wnx * arena.radius;
          bot.z = wnz * arena.radius;
          var vn = bot.vx * wnx + bot.vz * wnz;
          if (vn > 0) {
            bot.vx -= 1.65 * vn * wnx;
            bot.vz -= 1.65 * vn * wnz;
          }
        }
      }
    }

    // Доп. бойцы для режима «Королевская свалка 4 ботов»
    if (world.extraBots && world.extraBots.length > 0) {
      var allFighters = [A, B].concat(world.extraBots);
      for (var ei = 0; ei < world.extraBots.length; ei++) {
        var ex = world.extraBots[ei];
        if (ex.hp <= 0) continue;
        // Ищем ближайшего живого врага для этого бота
        var bestTarget = A.hp > 0 ? A : B;
        var bestD = 999;
        for (var tj = 0; tj < allFighters.length; tj++) {
          var cand = allFighters[tj];
          if (cand === ex || cand.hp <= 0) continue;
          var dd = Math.hypot(cand.x - ex.x, cand.z - ex.z);
          if (dd < bestD) { bestD = dd; bestTarget = cand; }
        }
        var obsEx = world.obsTmp || new Float32Array(16);
        buildObservation(ex, bestTarget, arena, obsEx);
        var cmdEx = BrainMod.evaluateRopeBoard(ex.ropeBoard, obsEx, null, ex.stats);

        ex.meleeCd = Math.max(0, ex.meleeCd - dt);
        ex.rangedCd = Math.max(0, ex.rangedCd - dt);
        ex.stunSec = Math.max(0, ex.stunSec - dt);
        if ((ex.comboTimer || 0) > 0) {
          ex.comboTimer = Math.max(0, ex.comboTimer - dt);
          if (ex.comboTimer <= 0) ex.combo = 0;
        }
        ex.heat = Math.max(0, ex.heat - ex.stats.coolingRate * dt);
        if (ex.stunSec <= 0) {
          ex.yaw = wrapAngle(ex.yaw + clamp(Number(cmdEx.turn) || 0, -1, 1) * ex.stats.turnRate * dt);
          var efx = Math.sin(ex.yaw), efz = Math.cos(ex.yaw);
          var eth = clamp(Number(cmdEx.throttle) || 0, -1, 1);
          ex.vx += (efx * eth * ex.stats.topSpeed - ex.vx) * clamp(8.0 * ex.stats.grip * dt, 0, 1);
          ex.vz += (efz * eth * ex.stats.topSpeed - ex.vz) * clamp(8.0 * ex.stats.grip * dt, 0, 1);

          var dxT = bestTarget.x - ex.x, dzT = bestTarget.z - ex.z;
          var distT = Math.hypot(dxT, dzT) || 0.001;
          if (cmdEx.fireMelee && ex.meleeCd <= 0 && distT <= ex.stats.melee.range) {
            ex.meleeCd = ex.stats.melee.cooldown;
            inflictDamage(ex, bestTarget, ex.stats.melee.damage * 0.85, dxT / distT, dzT / distT, false, events);
            bestTarget.vx += (dxT / distT) * (ex.stats.melee.knockback * 0.85);
            bestTarget.vz += (dzT / distT) * (ex.stats.melee.knockback * 0.85);
            if (ex.stats.melee.id === 'flipper') bestTarget.airVy = Math.max(bestTarget.airVy || 0, 7.5);
            if (events) {
              events.sparks.push({ x: bestTarget.x, z: bestTarget.z, color: '#fb923c', count: 8 });
              events.sfx.push(ex.stats.melee.id);
            }
          }
        }
        ex.x += ex.vx * dt;
        ex.z += ex.vz * dt;
        if ((ex.airY || 0) > 0 || (ex.airVy || 0) > 0) {
          ex.airVy -= 22.0 * dt;
          ex.airY = Math.max(0, (ex.airY || 0) + ex.airVy * dt);
          if (ex.airY === 0) ex.airVy = 0;
        }

        // Столкновение с остальными живыми ботами и обрыв арены
        for (var cj = 0; cj < allFighters.length; cj++) {
          var oth = allFighters[cj];
          if (oth === ex || oth.hp <= 0) continue;
          var rdx = oth.x - ex.x, rdz = oth.z - ex.z;
          var rdist = Math.hypot(rdx, rdz) || 0.001;
          if (rdist < 1.84) {
            var rnx = rdx / rdist, rnz = rdz / rdist;
            var ov = (1.84 - rdist) * 0.5;
            ex.x -= rnx * ov; ex.z -= rnz * ov;
            oth.x += rnx * ov; oth.z += rnz * ov;
          }
        }
        // Если основной бот B уже выбыл, но игрок A бьёт вблизи по ex — засчитываем попадание игрока!
        if (A.hp > 0) {
          var pDist = Math.hypot(ex.x - A.x, ex.z - A.z) || 0.001;
          if (cmdA && cmdA.fireMelee && pDist <= A.stats.melee.range && A.meleeCd <= dt * 2) {
            inflictDamage(A, ex, A.stats.melee.damage, (ex.x - A.x) / pDist, (ex.z - A.z) / pDist, false, events);
            ex.vx += ((ex.x - A.x) / pDist) * A.stats.melee.knockback;
            ex.vz += ((ex.z - A.z) / pDist) * A.stats.melee.knockback;
          }
        }
        for (var es = 0; es < arena.saws.length; es++) {
          var esw = arena.saws[es];
          if (Math.hypot(ex.x - esw.x, ex.z - esw.z) < esw.r + 0.7) {
            inflictDamage(A, ex, 24 * dt * 3, 0, 1, false, events);
          }
        }
        if (Math.hypot(ex.x, ex.z) > arena.radius) {
          ex.hp = 0;
          ex.fellOut = true;
          if (events) {
            events.pops.push({ x: ex.x * 0.85, z: ex.z * 0.85, text: '🔥 В ЛАВУ!', color: '#fbbf24' });
            events.sfx.push('explosion');
          }
        }
      }

      // Если B выбыл, перенаправляем ИИ игрока на живого соперника через подмену координат цели в следующем такте
      var enemiesAlive = (B.hp > 0 ? 1 : 0);
      for (var ek = 0; ek < world.extraBots.length; ek++) {
        if (world.extraBots[ek].hp > 0) enemiesAlive++;
      }
      if (B.hp <= 0 && enemiesAlive > 0) {
        for (var em = 0; em < world.extraBots.length; em++) {
          if (world.extraBots[em].hp > 0) {
            var liveBot = world.extraBots[em];
            world.extraBots[em] = B;
            world.botB = liveBot;
            world.oppBoard = liveBot.ropeBoard || world.oppBoard;
            break;
          }
        }
      }

      if (A.hp <= 0 || enemiesAlive === 0 || world.timeSec >= 55) {
        world.finished = true;
        world.winner = (A.hp > 0 && enemiesAlive === 0) ? 'player' : (A.hp > 0 ? 'player' : 'enemy');
      }
      return events;
    }

    // Проверка завершения раунда 1×1 (лимит боя 48 секунд — победа по ХП, если никто не добил раньше)
    if (A.hp <= 0 || B.hp <= 0 || world.timeSec >= 48) {
      world.finished = true;
      if (A.hp <= 0 && B.hp <= 0) {
        world.winner = A.damageDealt >= B.damageDealt ? 'player' : 'enemy';
      } else if (B.hp <= 0) {
        world.winner = 'player';
      } else if (A.hp <= 0) {
        world.winner = 'enemy';
      } else {
        world.winner = (A.hp / A.maxHp) >= (B.hp / B.maxHp) ? 'player' : 'enemy';
      }
    }

    return events;
  }

  // ==================== СВЕРХБЫСТРЫЙ БЕЗРЕНДЕРНЫЙ ПОЛИГОН ДЛЯ ОБУЧЕНИЯ НЕЙРОСЕТИ (CURRICULUM + SELF-PLAY) ====================
  function evaluateCandidateFast(playerLoadout, policyFn, rewardWeights, hallOfFame, genIndex) {
    var rw = rewardWeights || { aggression: 0.75, ringOut: 0.65, kiting: 0.4, survival: 0.65 };
    // Поэтапное усложнение спарринг-партнёров по мере роста поколений (Curriculum Learning)
    var maxRosterIdx = Math.min(TOURNAMENT_ROSTER.length - 2, 4 + Math.floor(genIndex * 0.8));
    var sparringIndices = [
      0,
      Math.min(2, maxRosterIdx),
      Math.min(4, maxRosterIdx),
      Math.min(6, maxRosterIdx),
      maxRosterIdx
    ];
    var totalFitness = 0;
    var wins = 0;
    var ringOuts = 0;
    var dodges = 0;
    var obsA = new Float32Array(16);
    var obsB = new Float32Array(16);

    var totalBouts = sparringIndices.length + (hallOfFame && hallOfFame.length > 0 ? 1 : 0);

    for (var bIdx = 0; bIdx < totalBouts; bIdx++) {
      var isSelfPlay = bIdx >= sparringIndices.length;
      var oppEntry = isSelfPlay
        ? { loadout: playerLoadout, style: 'hybrid', skill: 1.0 }
        : TOURNAMENT_ROSTER[(sparringIndices[bIdx] + genIndex) % (TOURNAMENT_ROSTER.length - 1)];

      var arena = ARENAS[(bIdx + genIndex) % ARENAS.length];
      var world = {
        arena: arena,
        botA: createFighterState('player', playerLoadout, 0, -6.2, 0, false),
        botB: createFighterState('enemy', oppEntry.loadout, 0, 6.2, Math.PI, false),
        projectiles: [],
        mines: [],
        timeSec: 0,
        finished: false,
        winner: null
      };
      if (!isSelfPlay) {
        var spScale = 0.65 + ((oppEntry.league || 1) - 1) * 0.085;
        world.botB.maxHp = Math.round(world.botB.maxHp * spScale);
        world.botB.hp = world.botB.maxHp;
        world.botB.repairsLeft = oppEntry.league >= 4 ? 1 : 0;
      }

      var oppBoard = BrainMod.createDefaultRopeBoard(oppEntry.style || 'hybrid');
      var hofSnap = isSelfPlay ? hallOfFame[genIndex % hallOfFame.length] : null;
      var dt = 0.06;

      for (var tick = 0; tick < 320 && !world.finished; tick++) {
        buildObservation(world.botA, world.botB, arena, obsA);
        buildObservation(world.botB, world.botA, arena, obsB);

        var cmdA = policyFn(obsA, world.botA.stats);
        var cmdB;
        if (hofSnap) {
          // Бой против собственной лучшей прошлой копии из Зала Чемпионов!
          cmdB = BrainMod.evaluateRopeBoard(oppBoard, obsB, null, world.botB.stats);
        } else {
          cmdB = BrainMod.evaluateRopeBoard(oppBoard, obsB, null, world.botB.stats);
          cmdB.throttle *= oppEntry.skill;
        }
        stepBoutWorld(world, cmdA, cmdB, dt, false);
      }

      var pBot = world.botA;
      var eBot = world.botB;
      var won = world.winner === 'player' || (!world.finished && (pBot.hp / pBot.maxHp) > (eBot.hp / eBot.maxHp));
      if (won) wins += 1;
      if (pBot.ringOutWin) ringOuts += 1;
      dodges += pBot.dodgesCount;

      // Функция награды по 4 ползункам воспитания характера ИИ!
      var fit = 0;
      fit += pBot.damageDealt * (0.8 + rw.aggression * 1.4);
      fit -= pBot.damageTaken * (0.5 + rw.survival * 1.3);
      if (won) fit += 110 + (pBot.hp / pBot.maxHp) * 65 * rw.survival;
      if (pBot.ringOutWin) fit += 145 * (0.5 + rw.ringOut * 1.5);
      if (pBot.fellOut) fit -= 190;
      if (rw.kiting > 0.5 && pBot.damageTaken < 25 && pBot.damageDealt > 45) fit += 55 * rw.kiting;
      totalFitness += fit;
    }

    return {
      fitness: totalFitness / totalBouts,
      wins: wins,
      totalBouts: totalBouts,
      ringOuts: ringOuts,
      dodges: dodges
    };
  }

  // ==================== ПОЛНЫЙ МЕНЕДЖЕР ИГРЫ + 3D СЦЕНА НА RATCORE v1.0.0 ====================
  function createBotGladiatorsGame(options) {
    var opts = options || {};
    var seed = Number.isFinite(opts.seed) ? opts.seed : 20261129;

    var RC = opts.ratcore || global.RatCore;
    if (!RC || typeof RC.createEngine !== 'function') {
      throw new Error('BotGladiators: RatCore.createEngine не загружен');
    }

    var viewport = opts.viewport || { width: 384, height: 216 };
    var engine = RC.createEngine({
      preset: 'balanced',
      packs: ['pack:destruction', 'pack:studio', 'pack:cinema'],
      seed: seed,
      viewport: viewport
    });
    var T = engine.tools;
    T.save.timelineInit({ keyframeInterval: 30 });

    var playerNeural = BrainMod.createNeuralBrain({ seed: seed });
    var enemyNeural = BrainMod.createNeuralBrain({ seed: seed + 777 });

    var allUnlocked = {};
    var slotKeys = Object.keys(PartsMod.PARTS);
    for (var sk = 0; sk < slotKeys.length; sk++) {
      var group = PartsMod.PARTS[slotKeys[sk]];
      var pKeys = Object.keys(group);
      for (var pk = 0; pk < pKeys.length; pk++) allUnlocked[pKeys[pk]] = true;
    }

    var campaign = {
      status: 'hangar', // 'hangar' | 'fighting' | 'bout_won' | 'bout_lost' | 'victory'
      finalDone: false,
      endless: false,
      endlessStreak: 0,
      rosterIndex: 0, // 0..14 (15 боёв в 5 Лигах)
      credits: 500,
      unlockedParts: allUnlocked,
      activeBlueprint: 'toreador',
      paint: '#f59e0b',
      botName: 'БУЛЬДОЗЕР',
      loadout: {
        chassis: 'tracks',
        melee: 'flipper',
        ranged: 'plasma',
        armor: 'side_skirts',
        utility: 'dash',
        sensor: 'hazard_ai'
      },
      ropeBoard: BrainMod.createDefaultRopeBoard('brawler'),
      controlMode: 'ropes', // 'manual' | 'ropes' | 'neural'
      recordDemos: true,
      demoBuffer: [],
      customDnaOpponent: null,
      winsTotal: 0,
      lossesTotal: 0,
      ringOutsTotal: 0,
      cameraYaw: 0,
      cameraPitch: 0.78,
      cameraDist: 21.5
    };

    var activeBout = null;
    var sceneHandles = {
      playerEntity: null,
      enemyEntity: null,
      sawEntities: [],
      spawnedIds: []
    };

    var sawDiscMesh = T.build.fromRecipe({
      modelId: 'arena_saw_disc',
      ops: [
        { tool: 'build.primitive', args: { shape: 'cylinder', radius: 1.5, h: 0.14, color: '#f97316' }, offset: [0, 0.12, 0] },
        { tool: 'build.primitive', args: { shape: 'cylinder', radius: 0.42, h: 0.30, color: '#334155' }, offset: [0, 0.22, 0] }
      ]
    }).data;

    var hangarPedestalMesh = T.build.fromRecipe({
      modelId: 'hangar_turntable',
      ops: [
        { tool: 'build.primitive', args: { shape: 'cylinder', radius: 3.5, h: 0.36, color: '#1e293b' }, offset: [0, -0.18, 0] },
        { tool: 'build.primitive', args: { shape: 'torus', radius: 3.45, tube: 0.09, color: '#38bdf8' }, offset: [0, 0.02, 0] }
      ]
    }).data;

    function clearWorldEntities() {
      for (var i = 0; i < sceneHandles.spawnedIds.length; i++) {
        T.remove.entity({ id: sceneHandles.spawnedIds[i] });
      }
      sceneHandles.spawnedIds = [];
      sceneHandles.playerEntity = null;
      sceneHandles.enemyEntity = null;
      sceneHandles.sawEntities = [];
    }

    function spawnTrackedEntity(spec) {
      T.build.placeEntity(spec);
      sceneHandles.spawnedIds.push(spec.id);
      return spec.id;
    }

    // Подиум в ангаре: крупным планом вращается твой собранный 3D-робот!
    function buildHangarPreview3D() {
      clearWorldEntities();
      spawnTrackedEntity({ id: 'hangar_pad', mesh: hangarPedestalMesh, x: 0, y: 0, h: 1.0, allowWater: true });

      var pRecipe = PartsMod.buildRobotMeshRecipe(campaign.loadout, 'player');
      var pMesh = T.build.fromRecipe(pRecipe).data;
      sceneHandles.playerEntity = spawnTrackedEntity({
        id: 'hangar_bot',
        mesh: pMesh,
        x: 0,
        y: 0,
        h: 1.05,
        rotY: 0.5,
        allowWater: true
      });

      T.look.at({ x: 4.5, y: -5.2, h: 3.8, targetX: 0, targetY: 0, targetH: 1.65 });
    }

    function updateCameraForArena(arenaRadius) {
      void arenaRadius;
      var dist = campaign.cameraDist;
      var cx = Math.sin(campaign.cameraYaw) * dist * 0.72;
      var cy = -Math.cos(campaign.cameraYaw) * dist * 0.72;
      var ch = 15.2;
      T.look.at({ x: cx, y: cy, h: ch, targetX: 0, targetY: 0, targetH: 1.1 });
    }

    function getCurrentOpponentSpec() {
      if (campaign.customDnaOpponent) {
        return campaign.customDnaOpponent;
      }
      if (campaign.endless) {
        var idx = (campaign.rosterIndex + campaign.endlessStreak * 2) % TOURNAMENT_ROSTER.length;
        var base = TOURNAMENT_ROSTER[idx];
        return {
          league: 5,
          bout: campaign.endlessStreak + 1,
          ru: '♾️ Гранд-Боец #' + (campaign.endlessStreak + 1) + ' (' + base.ru + ')',
          en: '♾️ Endless Challenger #' + (campaign.endlessStreak + 1),
          skill: 1.04 + campaign.endlessStreak * 0.03,
          reward: 65,
          style: base.style,
          loadout: base.loadout,
          isBoss: (campaign.endlessStreak + 1) % 5 === 0
        };
      }
      return TOURNAMENT_ROSTER[clamp(campaign.rosterIndex, 0, TOURNAMENT_ROSTER.length - 1)];
    }

    function startBout(customDnaCode) {
      if (customDnaCode) {
        var decoded = BrainMod.decodeBotDNA(customDnaCode);
        if (decoded.n) enemyNeural.deserialize(decoded.n);
        campaign.customDnaOpponent = {
          league: 5,
          bout: 1,
          ru: '🧬 ДУЭЛЬ ДНК: ' + (decoded.name || 'ЧУЖОЙ БОТ'),
          en: '🧬 DNA DUEL: ' + (decoded.name || 'RIVAL BOT'),
          skill: 1.05,
          reward: 50,
          style: 'hybrid',
          loadout: PartsMod.normalizeLoadout(decoded.l),
          ropeBoard: decoded.b || BrainMod.createDefaultRopeBoard('hybrid'),
          useDecodedNeural: Boolean(decoded.n)
        };
      } else {
        campaign.customDnaOpponent = null;
      }

      var opp = getCurrentOpponentSpec();
      var arena = ARENAS[clamp((opp.league || 1) - 1, 0, ARENAS.length - 1)];

      clearWorldEntities();

      // Строим 3D-арену в RatCore строго через запечатанный ToolGuard
      var floorHex = arena.openCliff ? '#1e1b2e' : '#1e293b';
      var rimHex = arena.openCliff ? '#f97316' : '#f59e0b';
      var arenaOps = [
        { tool: 'build.primitive', args: { shape: 'cylinder', radius: arena.radius, h: 0.7, color: floorHex }, offset: [0, -0.35, 0] },
        { tool: 'build.primitive', args: { shape: 'torus', radius: arena.radius, tube: arena.openCliff ? 0.16 : 0.42, color: rimHex }, offset: [0, arena.openCliff ? 0.06 : 0.34, 0] }
      ];
      if (arena.openCliff) {
        arenaOps.push({ tool: 'build.primitive', args: { shape: 'cylinder', radius: arena.radius + 7.5, h: 0.2, color: '#ea580c' }, offset: [0, -1.75, 0] });
      }
      if (arena.empCenter) {
        arenaOps.push({ tool: 'build.primitive', args: { shape: 'cylinder', radius: 0.55, h: 2.5, color: '#38bdf8' }, offset: [0, 1.25, 0] });
      }
      var arenaMesh = T.build.fromRecipe({ modelId: 'arena_stage_' + arena.id, ops: arenaOps }).data;
      spawnTrackedEntity({ id: 'arena_floor', mesh: arenaMesh, x: 0, y: 0, h: 1.0, allowWater: true });

      sceneHandles.sawEntities = [];
      for (var s = 0; s < arena.saws.length; s++) {
        var sw = arena.saws[s];
        var sawId = spawnTrackedEntity({
          id: 'arena_saw_' + s,
          mesh: sawDiscMesh,
          x: sw.x,
          y: sw.z,
          h: 1.02,
          allowWater: true
        });
        sceneHandles.sawEntities.push({ id: sawId, x: sw.x, y: sw.z });
      }

      var pRecipe = PartsMod.buildRobotMeshRecipe(campaign.loadout, 'player');
      var eRecipe = PartsMod.buildRobotMeshRecipe(opp.loadout, opp.isBoss ? 'boss' : 'enemy');
      var pMesh = T.build.fromRecipe(pRecipe).data;
      var eMesh = T.build.fromRecipe(eRecipe).data;

      var botA = createFighterState('player', campaign.loadout, 0, -6.2, 0, false);
      // Обученный ИИ точнее держит баллистику и эффективнее расходует тепло реактора!
      var aiGen = playerNeural.getMeta().generation;
      var mastery = Math.min(0.24, aiGen * 0.014);
      if (campaign.controlMode !== 'manual' && mastery > 0) {
        botA.stats.rangedDmgMul *= (1 + mastery);
        botA.stats.coolingRate *= (1 + mastery * 0.8);
      }
      var botB = createFighterState('enemy', opp.loadout, 0, 6.2, Math.PI, opp.isBoss);
      // Плавная турнирная кривая сложности от 1-й к 5-й Лиге
      if (!opp.useDecodedNeural && !campaign.endless) {
        var leagueScale = 0.62 + ((opp.league || 1) - 1) * 0.095;
        if (!opp.isBoss) {
          botB.maxHp = Math.round(botB.maxHp * leagueScale);
          botB.hp = botB.maxHp;
        }
        botB.stats.rangedDmgMul *= leagueScale;
        botB.repairsLeft = opp.league >= 4 ? 1 : 0;
      }

      sceneHandles.playerEntity = spawnTrackedEntity({ id: 'fighter_player', mesh: pMesh, x: botA.x, y: botA.z, h: 1.04, rotY: botA.yaw, allowWater: true });
      sceneHandles.enemyEntity = spawnTrackedEntity({ id: 'fighter_enemy', mesh: eMesh, x: botB.x, y: botB.z, h: 1.04, rotY: botB.yaw, allowWater: true });

      activeBout = {
        arena: arena,
        opponent: opp,
        oppBoard: opp.ropeBoard || BrainMod.createDefaultRopeBoard(opp.style || 'hybrid'),
        botA: botA,
        botB: botB,
        projectiles: [],
        mines: [],
        timeSec: 0,
        finished: false,
        winner: null,
        obsA: new Float32Array(16),
        obsB: new Float32Array(16)
      };

      campaign.status = 'fighting';
      campaign.cameraYaw = 0;
      updateCameraForArena(arena.radius);
      return activeBout;
    }

    function sync3DEntities(bout) {
      if (!bout) return;
      if (sceneHandles.playerEntity) {
        var ph = bout.botA.fellOut ? -0.4 : 1.04;
        T.move.entity({ id: sceneHandles.playerEntity, x: Number(bout.botA.x.toFixed(3)), y: Number(bout.botA.z.toFixed(3)), h: ph, rotY: bout.botA.yaw });
      }
      if (sceneHandles.enemyEntity) {
        var eh = bout.botB.fellOut ? -0.4 : 1.04;
        T.move.entity({ id: sceneHandles.enemyEntity, x: Number(bout.botB.x.toFixed(3)), y: Number(bout.botB.z.toFixed(3)), h: eh, rotY: bout.botB.yaw });
      }
      for (var s = 0; s < sceneHandles.sawEntities.length; s++) {
        var sw = sceneHandles.sawEntities[s];
        T.move.entity({ id: sw.id, x: sw.x, y: sw.y, h: 1.02, rotY: bout.timeSec * 9.5 });
      }
    }

    function step(dtRaw, manualInput) {
      var dt = clamp(Number.isFinite(dtRaw) ? dtRaw : 1 / 60, 0.001, 0.05);

      var isLiveShow = Boolean(activeBout && activeBout.isShowMatch);
      if (!isLiveShow && (campaign.status === 'hangar' || !activeBout)) {
        if (sceneHandles.playerEntity) {
          campaign.cameraYaw = wrapAngle(campaign.cameraYaw + dt * 0.75);
          T.move.entity({ id: sceneHandles.playerEntity, x: 0, y: 0, h: 1.05, yaw: campaign.cameraYaw * 180 / Math.PI });
        }
        return { status: campaign.status, events: null };
      }

      if (!isLiveShow && campaign.status !== 'fighting') {
        return { status: campaign.status, events: null };
      }

      var bout = activeBout;
      buildObservation(bout.botA, bout.botB, bout.arena, bout.obsA);
      buildObservation(bout.botB, bout.botA, bout.arena, bout.obsB);

      // 1. Вычисляем команду робота игрока по выбранному режиму: РУКАМИ / ТАБЛИЧКИ НА ВЕРЁВОЧКАХ / НЕЙРОСЕТЬ
      var cmdA;
      if (isLiveShow) {
        cmdA = BrainMod.evaluateRopeBoard(bout.showBoardA || campaign.ropeBoard, bout.obsA, playerNeural, bout.botA.stats);
        bout.botA.activeNodeIds = cmdA.activeNodeIds || [];
        bout.botA.activeRopeIds = cmdA.activeRopeIds || [];
        bout.botA.winningRule = cmdA.winningType || '';
      } else if (campaign.controlMode === 'manual') {
        var m = manualInput || {};
        // Если игрок ведёт мышью по арене — плавно доворачиваем робота к точке прицела
        var turnCmd = Number(m.turn) || 0;
        if (Number.isFinite(m.aimWorldX) && Number.isFinite(m.aimWorldZ) && Math.abs(turnCmd) < 0.05) {
          var desiredYaw = Math.atan2(m.aimWorldX - bout.botA.x, m.aimWorldZ - bout.botA.z);
          turnCmd = clamp(wrapAngle(desiredYaw - bout.botA.yaw) * 2.6, -1, 1);
        }
        cmdA = {
          throttle: clamp(Number(m.throttle) || 0, -1, 1),
          turn: clamp(turnCmd, -1, 1),
          strafe: clamp(Number(m.strafe) || 0, -1, 1),
          fireMelee: m.fireMelee ? 1 : 0,
          fireRanged: m.fireRanged ? 1 : 0,
          useUtility: m.useUtility ? 1 : 0
        };

        // Запись живых демонстраций игрока для обучения нейросети (Imitation Learning)!
        if (campaign.recordDemos && (Math.abs(cmdA.throttle) > 0.1 || Math.abs(cmdA.turn) > 0.1 || cmdA.fireMelee || cmdA.fireRanged || cmdA.useUtility)) {
          if (Math.floor(bout.timeSec * 12) !== bout.lastDemoTick) {
            bout.lastDemoTick = Math.floor(bout.timeSec * 12);
            campaign.demoBuffer.push({
              obs: Array.from(bout.obsA),
              act: [
                cmdA.throttle,
                cmdA.turn,
                cmdA.strafe,
                cmdA.fireMelee ? 0.92 : -0.85,
                cmdA.fireRanged ? 0.92 : -0.85,
                cmdA.useUtility ? 0.92 : -0.85
              ]
            });
            if (campaign.demoBuffer.length > 360) campaign.demoBuffer.shift();
          }
        }
        bout.botA.activeNodeIds = [];
        bout.botA.activeRopeIds = [];
        bout.botA.winningRule = 'manual';
      } else if (campaign.controlMode === 'ropes') {
        cmdA = BrainMod.evaluateRopeBoard(campaign.ropeBoard, bout.obsA, playerNeural, bout.botA.stats);
        bout.botA.activeNodeIds = cmdA.activeNodeIds || [];
        bout.botA.activeRopeIds = cmdA.activeRopeIds || [];
        bout.botA.winningRule = cmdA.winningType || '';
      } else {
        cmdA = playerNeural.act(bout.obsA, bout.botA.stats);
        bout.botA.activeNodeIds = [];
        bout.botA.activeRopeIds = [];
        bout.botA.winningRule = 'neural';
      }

      // 2. Команда соперника
      var cmdB;
      if (bout.opponent.useDecodedNeural) {
        cmdB = BrainMod.evaluateRopeBoard(bout.oppBoard, bout.obsB, enemyNeural, bout.botB.stats);
      } else {
        cmdB = BrainMod.evaluateRopeBoard(bout.oppBoard, bout.obsB, null, bout.botB.stats);
        cmdB.throttle = clamp(cmdB.throttle * bout.opponent.skill, -1, 1);
      }

      var events = stepBoutWorld(bout, cmdA, cmdB, dt, true);
      sync3DEntities(bout);

      if (bout.finished) {
        if (bout.isShowMatch) {
          // Фоновый живой бой готовых 3D-ботов на главном экране — сразу запускает следующую пару гладиаторов!
          var bps = PartsMod.PRESET_BLUEPRINTS;
          var idxA = (Math.floor(bout.timeSec * 7 + campaign.winsTotal) + 1) % bps.length;
          var idxB = (idxA + 2) % bps.length;
          startShowMatch(bps[idxA].id, bps[idxB].id);
          return { status: 'hangar', events: events, bout: activeBout };
        }
        if (bout.winner === 'player') {
          campaign.winsTotal += 1;
          if (bout.botA.ringOutWin) campaign.ringOutsTotal += 1;
          campaign.credits += bout.opponent.reward || 40;

          if (campaign.customDnaOpponent) {
            campaign.status = 'bout_won';
          } else if (campaign.endless) {
            campaign.endlessStreak += 1;
            campaign.status = 'bout_won';
          } else if (campaign.rosterIndex >= TOURNAMENT_ROSTER.length - 1) {
            // ПОБЕДА НАД ФИНАЛЬНЫМ БОССОМ 5-Й ЛИГИ «АРХИТЕКТОР ОМЕГА» -> ТИТУЛ ЧЕМПИОНА!
            campaign.status = 'victory';
            campaign.finalDone = true;
          } else {
            campaign.rosterIndex += 1;
            campaign.status = 'bout_won';
          }
        } else {
          campaign.lossesTotal += 1;
          campaign.credits += 12; // Утешительный лом на апгрейд деталей!
          campaign.status = 'bout_lost';
        }
      }

      return { status: campaign.status, events: events, bout: bout };
    }

    function setPart(slot, partId) {
      var group = PartsMod.PARTS[slot];
      if (!group || !group[partId]) return { ok: false, reason: 'unknown_part' };
      var part = group[partId];
      if (!campaign.unlockedParts[partId]) {
        if (campaign.credits < part.cost) {
          return { ok: false, reason: 'no_credits', cost: part.cost };
        }
        campaign.credits -= part.cost;
        campaign.unlockedParts[partId] = true;
      }
      campaign.loadout[slot] = partId;
      if (campaign.status === 'hangar') buildHangarPreview3D();
      return { ok: true, stats: PartsMod.computeRobotStats(campaign.loadout) };
    }

    function applyBlueprint(bpId) {
      for (var i = 0; i < PartsMod.PRESET_BLUEPRINTS.length; i++) {
        var bp = PartsMod.PRESET_BLUEPRINTS[i];
        if (bp.id === bpId) {
          var keys = Object.keys(bp.loadout);
          for (var k = 0; k < keys.length; k++) {
            var pId = bp.loadout[keys[k]];
            campaign.unlockedParts[pId] = true;
            campaign.loadout[keys[k]] = pId;
          }
          campaign.activeBlueprint = bp.id;
          if (bp.botName) campaign.botName = bp.botName;
          if (bp.paint) campaign.paint = bp.paint;
          if (bp.ropePreset) campaign.ropeBoard = BrainMod.createDefaultRopeBoard(bp.ropePreset);
          playerNeural.setRewardWeights(bp.weights);
          if (campaign.status === 'hangar' && (!activeBout || !activeBout.isShowMatch)) buildHangarPreview3D();
          return { ok: true, blueprint: bp };
        }
      }
      return { ok: false };
    }

    function startQuickDuel(enemyBpId) {
      var targetBp = PartsMod.PRESET_BLUEPRINTS[0];
      for (var i = 0; i < PartsMod.PRESET_BLUEPRINTS.length; i++) {
        if (PartsMod.PRESET_BLUEPRINTS[i].id === enemyBpId) {
          targetBp = PartsMod.PRESET_BLUEPRINTS[i];
          break;
        }
      }
      campaign.customDnaOpponent = {
        league: 3,
        bout: 1,
        ru: targetBp.ru,
        en: targetBp.en,
        paint: targetBp.paint,
        skill: 0.92,
        reward: 45,
        style: targetBp.ropePreset || 'hybrid',
        loadout: PartsMod.normalizeLoadout(targetBp.loadout),
        ropeBoard: BrainMod.createDefaultRopeBoard(targetBp.ropePreset || 'hybrid'),
        useDecodedNeural: false,
        isBoss: enemyBpId === 'omega'
      };
      return startBout();
    }

    // Королевская свалка на 4 3D-роботов одновременно (каждый сам за себя на арене с пилами и обрывом в лаву!)
    function startRumble4() {
      var bps = PartsMod.PRESET_BLUEPRINTS;
      var curId = campaign.activeBlueprint;
      var rivals = [];
      for (var i = 0; i < bps.length && rivals.length < 3; i++) {
        if (bps[i].id !== curId) rivals.push(bps[i]);
      }
      while (rivals.length < 3) rivals.push(bps[rivals.length % bps.length]);

      var arena = {
        id: 99,
        ru: '🔥 Королевская Свалка (4 Бота · Лава!)',
        en: '🔥 4-Bot Royal Rumble (Lava Cliff!)',
        radius: 13.0,
        openCliff: true,
        saws: [{ x: -5.2, z: -2.6, r: 1.38 }, { x: 5.2, z: 2.6, r: 1.38 }],
        empCenter: false,
        skyPreset: 'sunset',
        floorColor: [0.20, 0.14, 0.14],
        rimColor: [1.0, 0.42, 0.10]
      };

      var botA = createFighterState('player', campaign.loadout, 0, -7.4, 0, false);
      botA.nameRu = campaign.botName;
      botA.paint = campaign.paint || '#0ea5e9';

      var botB = createFighterState('enemy', rivals[0].loadout, 0, 7.4, Math.PI, false);
      botB.nameRu = rivals[0].ru;
      botB.paint = rivals[0].paint;

      var botC = createFighterState('enemy_c', rivals[1].loadout, -7.4, 0, Math.PI * 0.5, false);
      botC.nameRu = rivals[1].ru;
      botC.paint = rivals[1].paint;
      botC.ropeBoard = BrainMod.createDefaultRopeBoard(rivals[1].ropePreset || 'brawler');

      var botD = createFighterState('enemy_d', rivals[2].loadout, 7.4, 0, -Math.PI * 0.5, false);
      botD.nameRu = rivals[2].ru;
      botD.paint = rivals[2].paint;
      botD.ropeBoard = BrainMod.createDefaultRopeBoard(rivals[2].ropePreset || 'hybrid');

      campaign.customDnaOpponent = {
        league: 3,
        bout: 1,
        ru: '🔥 3 Соперника (Свалка)',
        en: '🔥 3 Rivals (Rumble)',
        paint: rivals[0].paint,
        skill: 0.92,
        reward: 60,
        style: rivals[0].ropePreset || 'brawler',
        loadout: rivals[0].loadout,
        isRumble: true
      };

      activeBout = {
        isRumble: true,
        arena: arena,
        opponent: campaign.customDnaOpponent,
        oppBoard: BrainMod.createDefaultRopeBoard(rivals[0].ropePreset || 'brawler'),
        botA: botA,
        botB: botB,
        extraBots: [botC, botD],
        projectiles: [],
        mines: [],
        timeSec: 0,
        finished: false,
        winner: null,
        obsA: new Float32Array(16),
        obsB: new Float32Array(16),
        obsTmp: new Float32Array(16)
      };
      campaign.status = 'fighting';
      return activeBout;
    }

    function startShowMatch(bpIdA, bpIdB) {
      var bpA = PartsMod.PRESET_BLUEPRINTS[1] || PartsMod.PRESET_BLUEPRINTS[0];
      var bpB = PartsMod.PRESET_BLUEPRINTS[2] || PartsMod.PRESET_BLUEPRINTS[0];
      for (var i = 0; i < PartsMod.PRESET_BLUEPRINTS.length; i++) {
        if (PartsMod.PRESET_BLUEPRINTS[i].id === bpIdA) bpA = PartsMod.PRESET_BLUEPRINTS[i];
        if (PartsMod.PRESET_BLUEPRINTS[i].id === bpIdB) bpB = PartsMod.PRESET_BLUEPRINTS[i];
      }
      var arena = ARENAS[2]; // Арена с обрывом в лаву и циркулярной пилой!
      var botA = createFighterState('player', bpA.loadout, 0, -5.8, 0, false);
      var botB = createFighterState('enemy', bpB.loadout, 0, 5.8, Math.PI, false);
      botA.paint = bpA.paint;
      botB.paint = bpB.paint;
      activeBout = {
        isShowMatch: true,
        showNameA: bpA.ru,
        showNameB: bpB.ru,
        arena: arena,
        opponent: { league: 3, bout: 1, ru: bpB.ru, en: bpB.en, paint: bpB.paint, skill: 0.95, style: bpB.ropePreset || 'hybrid', loadout: bpB.loadout },
        oppBoard: BrainMod.createDefaultRopeBoard(bpB.ropePreset || 'hybrid'),
        showBoardA: BrainMod.createDefaultRopeBoard(bpA.ropePreset || 'brawler'),
        botA: botA,
        botB: botB,
        projectiles: [],
        mines: [],
        timeSec: 0,
        finished: false,
        winner: null,
        obsA: new Float32Array(16),
        obsB: new Float32Array(16)
      };
      campaign.status = 'hangar';
      return activeBout;
    }

    function trainEvolutionBurst(generationsCount) {
      var gens = clamp(Number(generationsCount) || 10, 1, 60);
      var lastOut = null;
      for (var g = 0; g < gens; g++) {
        lastOut = playerNeural.evolveGeneration(function (policyFn, rw, hof, gIdx) {
          return evaluateCandidateFast(campaign.loadout, policyFn, rw, hof, gIdx);
        }, 18);
      }
      return lastOut;
    }

    function trainFromPlayerDemos() {
      var st = PartsMod.computeRobotStats(campaign.loadout);
      return playerNeural.trainFromDemos(campaign.demoBuffer, st, 34);
    }

    function enterHangar() {
      campaign.status = 'hangar';
      activeBout = null;
      buildHangarPreview3D();
    }

    function enterEndlessColosseum() {
      campaign.endless = true;
      return startBout();
    }

    function getChampionRank() {
      var wr = playerNeural.getMeta().winrate;
      if (campaign.lossesTotal === 0 && wr >= 80) return 'S+';
      if (campaign.lossesTotal <= 2) return 'S';
      if (campaign.lossesTotal <= 5) return 'A';
      return 'B';
    }

    function exportArenaHtml() {
      var res = T.studio.exportSingleHtml({ title: 'BOT GLADIATORS 3D — ' + campaign.botName });
      return res && res.ok ? res.data : null;
    }

    function getSummary() {
      var opp = getCurrentOpponentSpec();
      var aiMeta = playerNeural.getMeta();
      return {
        status: campaign.status,
        finalDone: campaign.finalDone,
        endless: campaign.endless,
        endlessStreak: campaign.endlessStreak,
        rosterIndex: campaign.rosterIndex,
        totalRoster: TOURNAMENT_ROSTER.length,
        league: opp.league,
        boutInLeague: opp.bout,
        opponentNameRu: opp.ru,
        opponentNameEn: opp.en,
        isBossBout: Boolean(opp.isBoss),
        credits: campaign.credits,
        controlMode: campaign.controlMode,
        generation: aiMeta.generation,
        winrate: aiMeta.winrate,
        demosCount: campaign.demoBuffer.length,
        skills: aiMeta.skills.slice(),
        history: aiMeta.history.slice(),
        winsTotal: campaign.winsTotal,
        lossesTotal: campaign.lossesTotal,
        ringOutsTotal: campaign.ringOutsTotal,
        rank: getChampionRank(),
        stats: PartsMod.computeRobotStats(campaign.loadout)
      };
    }

    buildHangarPreview3D();

    return {
      engine: engine,
      campaign: campaign,
      playerNeural: playerNeural,
      getActiveBout: function () { return activeBout; },
      getSummary: getSummary,
      setPart: setPart,
      applyBlueprint: applyBlueprint,
      startBout: startBout,
      startQuickDuel: startQuickDuel,
      startRumble4: startRumble4,
      startShowMatch: startShowMatch,
      enterHangar: enterHangar,
      enterEndlessColosseum: enterEndlessColosseum,
      step: step,
      trainEvolutionBurst: trainEvolutionBurst,
      trainFromPlayerDemos: trainFromPlayerDemos,
      exportBotDNA: function () {
        return BrainMod.encodeBotDNA({
          name: campaign.botName,
          loadout: campaign.loadout,
          ropeBoard: campaign.ropeBoard,
          neural: playerNeural
        });
      },
      exportArenaHtml: exportArenaHtml,
      updateCamera: updateCameraForArena
    };
  }

  var api = {
    ARENAS: ARENAS,
    TOURNAMENT_ROSTER: TOURNAMENT_ROSTER,
    evaluateCandidateFast: evaluateCandidateFast,
    createBotGladiatorsGame: createBotGladiatorsGame
  };

  global.BGArena = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
