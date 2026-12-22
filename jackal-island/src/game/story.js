// Сюжет «Остров Шакалов»: шаги, диалоги, волны нападений и концовки.
// Шаг считается пройденным, когда выполнено его условие done — даже если игрок
// сделал это заранее (например, освободил Анну до разговора о ней).
import { B } from '../world/blocks.js';
import { snapToStand } from '../world/pathfind.js';

export const CHAPTERS = {
  wreck: 'Глава 1. Крушение',
  tax: 'Глава 2. Дань',
  anna: 'Глава 3. Клетка',
  iron: 'Глава 4. Железо и сера',
  prepare: 'Глава 5. Ночной налёт',
  dynamite: 'Глава 6. Ворота',
  hook: 'Глава 7. Атаман Крюк',
  radio: 'Глава 8. Сигнал',
  free: 'Эпилог',
};

const ORDER = [
  'wreck', 'village', 'workbench', 'tax', 'taxReport', 'anna', 'annaHome', 'iron', 'prepare', 'raid',
  'prisoner', 'dynamite', 'gate', 'hook', 'judge', 'crystal', 'radio', 'defend', 'boat', 'free',
];

const at = (e) => (e ? { x: e.x, y: e.y, z: e.z } : null);

const STEPS = {
  wreck: {
    text: () => 'Вы очнулись на берегу. Обыщите ящик у разбитого катера (F или правая кнопка мыши).',
    target: (s) => s.chestPos('wreck'),
    done: (s) => s.game.opened.has('wreck') || s.flags.metMatvey,
  },
  village: {
    text: () => 'Найдите людей: идите в рыбачий посёлок на северо-западе и поговорите со старостой Матвеем.',
    target: (s) => at(s.npc('matvey')),
    done: (s) => s.flags.metMatvey,
  },
  workbench: {
    text: (s) => (s.hasTable()
      ? 'Верстак готов. Вернитесь к Матвею.'
      : 'Сделайте верстак: сломайте дерево, из брёвен — доски, из досок — верстак (инвентарь — E).'),
    target: (s) => (s.hasTable() ? at(s.npc('matvey')) : null),
    done: (s) => s.flags.workbenchDone,
  },
  tax: {
    text: (s) => (s.wave ? `Сборщики дани идут в посёлок! Отбейтесь. Осталось: ${s.waveLeft()}` : 'Что-то не так… Осмотритесь в посёлке.'),
    target: (s) => s.waveTarget() || s.game.features.villageCenter,
    done: (s) => s.flags.taxDefeated,
  },
  taxReport: {
    text: () => 'Поговорите с Матвеем.',
    target: (s) => at(s.npc('matvey')),
    done: (s) => s.flags.taxReported,
  },
  anna: {
    text: (s) => (s.game.player.inventory.has('key')
      ? 'Ключ у вас. Откройте клетку доктора на старой мельнице.'
      : 'Доктор Анна в клетке на старой мельнице (на востоке). Ключ — у главаря по прозвищу Шрам.'),
    target: (s) => {
      if (s.game.player.inventory.has('key')) return at(s.npc('anna'));
      return at(s.entityByType('scar')) || s.game.items.find((i) => i.key === 'key') || at(s.npc('anna'));
    },
    done: (s) => s.flags.annaFreed,
  },
  annaHome: {
    text: () => 'Анна пошла домой. Поговорите с ней в посёлке.',
    target: (s) => at(s.npc('anna')),
    done: (s) => s.flags.annaThanked,
  },
  iron: {
    text: (s) => {
      const inv = s.game.player.inventory;
      const iron = Math.min(3, inv.count('iron_ore') + inv.count('iron_ingot'));
      const sulfur = Math.min(2, inv.count('sulfur'));
      if (iron >= 3 && sulfur >= 2) return 'Всё собрано. Отнесите Степану (мастерская в посёлке).';
      const pick = ['wood_pickaxe', 'stone_pickaxe', 'iron_pickaxe'].some((k) => inv.has(k));
      return `Степану нужны железо и сера из старого рудника на западе: железо ${iron}/3, сера ${sulfur}/2.${pick ? '' : ' Руду берёт только кирка — сделайте её на верстаке.'}`;
    },
    target: (s) => (s.hasOre() ? at(s.npc('stepan')) : s.game.features.mineEntrance),
    done: (s) => s.flags.ammoCraft,
  },
  prepare: {
    text: () => 'Шакалы готовят налёт. Запаситесь патронами и бинтами, поставьте укрытия и скажите Матвею, что готовы.',
    target: (s) => at(s.npc('matvey')),
    done: (s) => s.flags.raidStarted,
  },
  raid: {
    text: (s) => (s.wave ? `Ночной налёт! Волна ${s.wave.index + 1}/${s.wave.list.length}, осталось врагов: ${s.waveLeft()}` : 'Ночной налёт!'),
    target: (s) => s.waveTarget(),
    done: (s) => s.flags.raidDefeated,
  },
  prisoner: {
    text: () => 'Один из бандитов сдался. Допросите пленного в посёлке.',
    target: (s) => at(s.npc('prisoner')),
    done: (s) => s.flags.prisonerTalked,
  },
  dynamite: {
    text: () => 'Ворота форта можно только взорвать. Добудьте динамит из ящика в лагере на карьере (на севере).',
    target: (s) => s.chestPos('quarry'),
    done: (s) => s.game.opened.has('quarry') || s.flags.gateBreached || s.flags.hookDefeated,
  },
  gate: {
    text: () => 'Взорвите ворота форта Крюка: поставьте динамит вплотную к ним и отбегите.',
    target: (s) => s.game.features.fortGate,
    done: (s) => s.flags.gateBreached || s.flags.hookDefeated,
  },
  hook: {
    text: () => 'Штурмуйте форт и победите атамана Крюка в цитадели.',
    target: (s) => at(s.entityByType('hook')) || s.chestPos('keep'),
    done: (s) => s.flags.hookDefeated,
  },
  judge: {
    text: () => 'Крюк бросил оружие. Подойдите и решите его судьбу (F).',
    target: (s) => at(s.entityByType('hook')),
    done: (s) => s.flags.hookJudged,
  },
  crystal: {
    text: () => 'Заберите кристалл передатчика из сундука в цитадели.',
    target: (s) => s.chestPos('keep'),
    done: (s) => s.game.player.inventory.has('crystal') || s.flags.radioUsed,
  },
  radio: {
    text: () => 'Поднимитесь на радиовышку на северо-западном холме и вызовите помощь.',
    target: (s) => s.game.features.radio,
    done: (s) => s.flags.radioUsed,
  },
  defend: {
    text: (s) => {
      const t = Math.max(0, Math.ceil(s.timers.defend || 0));
      return `Шакалы засекли сигнал! Продержитесь у вышки: катер придёт через ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}.`;
    },
    target: (s) => s.waveTarget() || s.game.features.radio,
    done: (s) => s.flags.defended,
  },
  boat: {
    text: () => 'Катер у причала! Идите к капитану.',
    target: (s) => at(s.npc('captain')) || s.game.features.dock,
    done: (s) => !!s.flags.ending,
  },
  free: {
    text: () => 'Свободная игра: стройте, исследуйте остров. Изредка шайки возвращаются по ночам.',
    target: (s) => s.waveTarget(),
    done: () => false,
  },
};

export class Story {
  constructor(game) {
    this.game = game;
    this.step = 'wreck';
    this.flags = {};
    this.timers = {};
    this.wave = null;
    this.chapter = CHAPTERS.wreck;
  }

  serialize() {
    return { step: this.step, flags: { ...this.flags }, timers: { ...this.timers }, chapter: this.chapter };
  }

  load(data) {
    if (!data) return;
    this.step = ORDER.includes(data.step) ? data.step : 'wreck';
    this.flags = { ...(data.flags || {}) };
    this.timers = { ...(data.timers || {}) };
    this.chapter = data.chapter || CHAPTERS.wreck;
  }

  // Вызывается после создания мира и персонажей.
  start() {
    this.placeNpcs();
    // Ключ не должен пропасть, если его не успели подобрать.
    const g = this.game;
    if (this.flags.scarDead && !this.flags.annaFreed && !g.player.inventory.has('key') && !g.items.some((i) => i.key === 'key')) {
      const scar = g.features.guards.find((q) => q.type === 'scar');
      g.dropItem('key', 1, scar.x, scar.y + 1, scar.z);
    }
    if (this.step === 'tax') this.timers.tax = 3;
    if (this.step === 'raid') this.startRaid(true);
    if (this.step === 'defend') this.startDefense();
    this.advance();
    this.announce();
  }

  placeNpcs() {
    const f = this.game.features;
    const g = this.game;
    g.spawnNpc('matvey', f.npcs.matvey);
    g.spawnNpc('stepan', f.npcs.stepan);
    g.spawnNpc('marfa', f.npcs.marfa);
    g.spawnNpc('anna', this.flags.annaFreed ? f.npcs.annaHome : f.npcs.annaCage);
    if (this.flags.raidDefeated) g.spawnNpc('prisoner', f.npcs.prisoner);
    if (this.flags.defended) this.spawnCaptain();
    if (this.flags.hookDefeated && !this.flags.hookJudged) {
      const keep = f.guards.find((q) => q.type === 'hook');
      const hook = g.spawnNpc('captain', keep);
      this.makeSurrendered(hook);
    }
  }

  spawnCaptain() {
    const dock = this.game.features.dock;
    this.game.spawnNpc('captain', { x: dock.x, y: dock.y, z: dock.z - 1, yaw: 0 });
  }

  npc(type) {
    return this.game.entities.find((e) => e.kind === 'npc' && e.type === type && !e.surrendered);
  }

  entityByType(type) {
    return this.game.entities.find((e) => e.type === type && !e.dead);
  }

  chestPos(key) {
    const c = this.game.features.chests[key];
    return c ? { x: c.x + 0.5, y: c.y, z: c.z + 0.5 } : null;
  }

  hasTable() {
    return !!this.flags.craftedTable || this.game.player.inventory.has('crafting_table');
  }

  hasOre() {
    const inv = this.game.player.inventory;
    return inv.count('iron_ore') + inv.count('iron_ingot') >= 3 && inv.count('sulfur') >= 2;
  }

  objective() {
    const def = STEPS[this.step];
    return { step: this.step, chapter: this.chapter, text: def.text(this), target: def.target(this) };
  }

  advance() {
    let moved = false;
    let i = ORDER.indexOf(this.step);
    while (i < ORDER.length - 1 && STEPS[ORDER[i]].done(this)) {
      i++;
      this.step = ORDER[i];
      this.enter(this.step);
      moved = true;
    }
    if (moved) this.announce();
    return moved;
  }

  announce() {
    const chapter = CHAPTERS[this.step];
    if (chapter && chapter !== this.chapter) {
      this.chapter = chapter;
      this.game.emit('chapter', { title: chapter });
    }
    this.game.emit('objective', this.objective());
  }

  enter(step) {
    if (step === 'tax') this.timers.tax = 6;
    if (step === 'prisoner' && !this.npc('prisoner')) this.game.spawnNpc('prisoner', this.game.features.npcs.prisoner);
    if (step === 'boat' && !this.npc('captain')) {
      this.spawnCaptain();
      this.game.message('Вдалеке гудит мотор — катер с материка у причала!');
    }
  }

  // ——— События из игры ———
  handle(type, data) {
    const g = this.game;
    switch (type) {
      case 'craft':
        if (data.id === 'crafting_table') this.flags.craftedTable = true;
        break;
      case 'placed':
        if (data.key === 'crafting_table') this.flags.craftedTable = true;
        break;
      case 'chest':
        if (data.key === 'quarry') this.flags.quarryLooted = true;
        break;
      case 'kill':
        this.onKill(data.entity);
        break;
      case 'cage':
        this.freeAnna();
        break;
      case 'explosion':
        if (!this.flags.gateBreached) this.checkGate();
        break;
      case 'break':
        if (!this.flags.gateBreached && data.id === B.gate) this.checkGate();
        break;
      case 'surrender':
        this.flags.hookDefeated = true;
        g.message('Крюк бросил автомат и поднял руки!');
        break;
      default:
        break;
    }
    this.advance();
  }

  onKill(e) {
    const g = this.game;
    if (e.type === 'scar') {
      this.flags.scarDead = true;
      if (!this.flags.annaFreed && !g.player.inventory.has('key')) {
        g.dropItem('key', 1, e.x, e.y + 1, e.z, null, { x: 0, y: 4, z: 0 }, 0.8);
        g.message('Шрам выронил ключ от клетки!');
      }
    }
    if (e.type === 'hook') {
      this.flags.hookDefeated = true;
      this.flags.hookJudged = true;
      this.flags.hookFate = 'death';
    }
    if (this.wave && this.wave.ids.has(e.id)) this.wave.ids.delete(e.id);
  }

  checkGate() {
    const g = this.game;
    const gate = g.features.gate;
    const left = gate.filter(([x, y, z]) => g.world.get(x, y, z) === B.gate).length;
    if (gate.length - left >= 6) {
      this.flags.gateBreached = true;
      g.message('Ворота форта разнесены в щепки!');
      g.alarm('fort', 'Ворота! Они взорвали ворота!');
    }
  }

  freeAnna() {
    const g = this.game;
    if (this.flags.annaFreed) return;
    this.flags.annaFreed = true;
    const anna = g.entities.find((e) => e.type === 'anna');
    if (anna) g.bark(anna, 'Свободна! Бежим. Встретимся в посёлке.');
    g.schedule(2.5, () => {
      const home = g.features.npcs.annaHome;
      if (!anna) return;
      Object.assign(anna, { x: home.x, y: home.y, z: home.z, yaw: home.yaw });
      anna.ai.baseYaw = home.yaw;
    });
    g.emit('toast', { title: 'Доктор Анна свободна', text: 'Она ждёт вас в посёлке.' });
  }

  update(dt) {
    const g = this.game;
    const t = this.timers;
    if (this.step === 'tax' && !this.wave && !this.flags.taxDefeated) {
      const vc = g.features.villageCenter;
      const near = Math.hypot(g.player.x - vc.x, g.player.z - vc.z) < 70;
      if (near && !g.player.dead) {
        t.tax = (t.tax ?? 6) - dt;
        if (t.tax <= 0) this.startTax();
      }
    }
    // Если сломали решётку клетки и подошли к Анне — она тоже свободна.
    if (!this.flags.annaFreed) {
      const anna = g.entities.find((e) => e.type === 'anna');
      const open = g.features.cage.some(([x, y, z]) => g.world.get(x, y, z) !== B.bars);
      if (anna && open && Math.hypot(anna.x - g.player.x, anna.z - g.player.z) < 2.2 && Math.abs(anna.y - g.player.y) < 2) {
        this.freeAnna();
        this.advance();
      }
    }
    if (this.wave) this.updateWave(dt);
    if (this.step === 'defend') {
      t.defend -= dt;
      if (t.defend <= 0) {
        this.flags.defended = true;
        this.wave = null;
        g.message('Катер у причала. Шакалы разбегаются!');
        for (const e of g.entities) if (e.wave === 'defend' && !e.dead) e.remove = true;
        this.advance();
      }
    }
    if (this.step === 'free') this.updateRaids();
  }

  // ——— Волны ———
  startWave(name, list, target, { pause = 7, onDone }) {
    this.wave = { name, list, index: 0, ids: new Set(), target, pause, onDone, timer: 0, spawned: false };
    this.spawnWaveGroup();
  }

  spawnWaveGroup() {
    const w = this.wave;
    const g = this.game;
    const { point, types } = w.list[w.index];
    types.forEach((type, k) => {
      const px = point[0] + (k % 3) - 1 + g.random.range(-0.5, 0.5);
      const pz = point[1] + Math.floor(k / 3) + g.random.range(-0.5, 0.5);
      const ground = g.features.heights[Math.floor(px) + Math.floor(pz) * g.world.w] + 1;
      const spot = snapToStand(g.world, px, ground, pz);
      const y = spot ? spot.y : ground;
      const e = g.spawnBandit(type, spot ? spot.x + 0.5 : px, y, spot ? spot.z + 0.5 : pz, { wave: w.name });
      e.ai.state = 'march';
      e.ai.target = { x: w.target.x + g.random.range(-3, 3), y: w.target.y, z: w.target.z + g.random.range(-3, 3) };
      e.ai.home = { ...e.ai.target };
      w.ids.add(e.id);
    });
    w.spawned = true;
    g.emit('wave', { name: w.name, index: w.index, total: w.list.length });
  }

  updateWave(dt) {
    const w = this.wave;
    if (w.ids.size > 0) {
      // Противник мог пропасть (упал за край мира).
      for (const id of w.ids) if (!this.game.entities.some((e) => e.id === id && !e.dead)) w.ids.delete(id);
      return;
    }
    if (w.index + 1 < w.list.length) {
      w.timer += dt;
      if (w.timer >= w.pause) {
        w.timer = 0;
        w.index++;
        this.spawnWaveGroup();
      }
      return;
    }
    if (w.name !== 'defend') {
      this.wave = null;
      w.onDone?.();
      this.advance();
    }
  }

  waveLeft() {
    return this.wave ? this.wave.ids.size : 0;
  }

  waveTarget() {
    if (!this.wave) return null;
    const p = this.game.player;
    let best = null;
    let bestD = Infinity;
    for (const e of this.game.entities) {
      if (!this.wave.ids.has(e.id) || e.dead) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < bestD) { best = e; bestD = d; }
    }
    return at(best);
  }

  group(point, types) {
    const easy = this.game.difficulty === 'easy';
    return { point, types: easy && types.length > 2 ? types.slice(0, -1) : types };
  }

  startTax() {
    const f = this.game.features;
    this.game.message('Сборщики дани: «Эй, рыбаки! Где наша доля?»');
    this.startWave('tax', [this.group(f.taxSpawn, ['thug', 'thug', 'thug'])], f.villageCenter, {
      onDone: () => {
        this.flags.taxDefeated = true;
        this.game.emit('toast', { title: 'Посёлок отбит', text: 'Поговорите с Матвеем.' });
      },
    });
    this.advance();
    this.announce();
  }

  startRaid(resume = false) {
    const f = this.game.features;
    if (!resume) this.game.setClock(22);
    this.flags.raidStarted = true;
    const [a, b, c] = f.raidSpawns;
    this.game.message('Налёт! Шакалы идут с трёх сторон!');
    this.startWave('raid', [
      this.group(a, ['thug', 'thug', 'thug']),
      this.group(b, ['thug', 'gunner', 'thug', 'gunner']),
      this.group(c, ['brute', 'gunner', 'thug', 'brute']),
    ], f.villageCenter, {
      pause: 8,
      onDone: () => {
        this.flags.raidDefeated = true;
        this.game.emit('toast', { title: 'Налёт отбит!', text: 'Один из бандитов сдался в плен.' });
      },
    });
  }

  startDefense() {
    const g = this.game;
    const base = g.features.towerBase;
    if (!(this.timers.defend > 0)) this.timers.defend = 100;
    const around = (dx, dz) => [base.x + dx, base.z + dz];
    this.startWave('defend', [
      this.group(around(22, 8), ['thug', 'thug', 'thug']),
      this.group(around(4, 26), ['thug', 'gunner', 'thug']),
      this.group(around(-20, 4), ['gunner', 'brute', 'gunner']),
    ], base, { pause: 12, onDone: null });
    // Засада идёт сразу к игроку.
    for (const e of g.entities) if (e.wave === 'defend') g.alertMob(e, 1.5);
  }

  // После концовки бандиты изредка возвращаются ночью.
  updateRaids() {
    const g = this.game;
    if (this.wave || !g.isNight()) return;
    const day = g.day();
    if ((this.flags.lastRaidDay || 0) >= day || day % 2) return;
    const vc = g.features.villageCenter;
    if (Math.hypot(g.player.x - vc.x, g.player.z - vc.z) > 60) return;
    this.flags.lastRaidDay = day;
    const spawns = g.features.raidSpawns;
    g.message('Остатки Шакалов идут на посёлок!');
    this.startWave('night', [this.group(g.random.pick(spawns), ['thug', 'thug', 'gunner', 'brute'])], vc, {
      onDone: () => {
        g.giveItem('coin', 15);
        g.message('Посёлок снова отбит. Жители благодарят (+15 монет).');
      },
    });
  }

  // ——— Радио ———
  useRadio() {
    const g = this.game;
    if (this.flags.radioUsed) {
      g.message('Связь установлена. Катер уже в пути.');
      return;
    }
    if (!g.player.inventory.has('crystal')) {
      g.message('В передатчике не хватает кристалла. Говорят, Крюк держит его в форте.');
      return;
    }
    if (!this.flags.hookDefeated) {
      g.message('Пока Крюк на острове, вызывать катер слишком опасно.');
      return;
    }
    g.dialog({
      speaker: 'Передатчик',
      text: '— Приём! Говорит остров Шакалов, нам нужна помощь!\n— Вас слышу… Катер выходит. Держитесь полторы минуты!\n\nНо сигнал услышали не только на материке.',
      choices: [{
        label: 'Приготовиться к бою',
        action: () => {
          g.player.inventory.remove('crystal', 1);
          this.flags.radioUsed = true;
          this.timers.defend = 100;
          this.advance();
          this.startDefense();
        },
      }],
    });
  }

  // ——— Разговоры ———
  talk(npc) {
    const g = this.game;
    g.emit('talk', { type: npc.type });
    if (npc.surrendered) return this.judgeHook(npc);
    const handler = {
      matvey: () => this.talkMatvey(),
      stepan: () => this.talkStepan(),
      marfa: () => this.talkMarfa(),
      anna: () => this.talkAnna(npc),
      prisoner: () => this.talkPrisoner(),
      captain: () => this.talkCaptain(),
    }[npc.type];
    return handler?.();
  }

  say(speaker, text, choices = [{ label: 'Понятно' }]) {
    this.game.dialog({
      speaker,
      text,
      choices: choices.map((c) => ({
        label: c.label,
        action: () => {
          c.action?.();
          this.advance();
        },
      })),
    });
  }

  talkMatvey() {
    const g = this.game;
    const f = this.flags;
    const name = 'Матвей, староста';
    if (!f.metMatvey) {
      this.say(name, 'Живой! Мы видели, как катер бросило на камни. Только радоваться рано: это остров Шакалов. Бандиты атамана Крюка держат нас в страхе, отбирают рыбу и хлеб, а нашего доктора Анну увезли на старую мельницу.', [{
        label: 'Как отсюда выбраться?',
        action: () => this.say(name, 'На горе есть радиовышка. Вызовешь материк — пришлют катер. Только кристалл от передатчика Крюк запер у себя в форте.\n\nНо сначала научись выживать: сломай дерево, из брёвен сделай доски, из досок — верстак. Без него ни инструмента, ни патронов.', [{ label: 'Сделаю', action: () => { f.metMatvey = true; } }]),
      }]);
      return;
    }
    if (this.step === 'workbench') {
      if (this.hasTable()) {
        this.say(name, 'Вот это по-нашему! Держи: хлеб, факелы и патроны для пистолета. Что за шум на дороге?..', [{
          label: 'Спасибо',
          action: () => {
            f.workbenchDone = true;
            g.giveItem('bread', 3);
            g.giveItem('torch', 8);
            g.giveItem('ammo_9mm', 24);
            g.giveItem('canned', 2);
          },
        }]);
      } else {
        this.say(name, 'Дерево — прямо за домами. Держи левую кнопку на стволе, потом открой инвентарь (E): бревно → доски → верстак.');
      }
      return;
    }
    if (this.step === 'taxReport') {
      this.say(name, 'Они вернутся, и злее. Крюк не прощает. Без доктора нам не выжить: Анна в клетке на старой мельнице, на востоке по дороге. Ключ у главаря по прозвищу Шрам.\n\nОсторожнее: там вышка с часовым. Подкрадывайся (Shift) и бей из укрытия.', [{
        label: 'Приведу её',
        action: () => { f.taxReported = true; g.giveItem('coin', 10); },
      }]);
      return;
    }
    if (this.step === 'prepare') {
      this.say(name, 'Люди видели факелы на дороге. Крюк собирает всех, кто есть. Бой будет ночью, прямо здесь. Ты готов?', [
        { label: 'Готов. Пусть идут', action: () => { this.startRaid(); } },
        { label: 'Ещё нет, дайте время' },
      ]);
      return;
    }
    if (this.step === 'raid' || this.step === 'tax') {
      this.say(name, 'Не время болтать! Они уже здесь!');
      return;
    }
    const lines = {
      anna: 'Мельница на востоке, по дороге. Ключ — у Шрама.',
      iron: 'Степан говорит, в старом руднике есть и железо, и сера. Только там теперь не только камни — волки и бандиты.',
      dynamite: 'Пленный не врёт: у них на карьере целый ящик динамита.',
      gate: 'Ставь динамит прямо у ворот и беги. И возьми побольше бинтов.',
      hook: 'Береги себя. За тобой весь посёлок.',
      radio: 'Вышка на северо-западе, на самом холме.',
    };
    const text = f.ending
      ? 'Пока ты здесь, нам нечего бояться. Заходи на уху.'
      : lines[this.step] || 'Ночью в лесу волки. Ночуй в кровати — так и время пройдёт, и вернуться будет куда.';
    this.say(name, text);
  }

  talkStepan() {
    const g = this.game;
    const name = 'Степан, механик';
    if (this.step === 'iron' && this.hasOre()) {
      this.say(name, 'Вот это дело! Смотри: сера да уголь — порох, железо — гильзы. Теперь крутить патроны будешь сам. А это тебе за труды — мой старый дробовик.', [{
        label: 'Отличный дробовик!',
        action: () => {
          const inv = g.player.inventory;
          let need = 3;
          const ore = Math.min(need, inv.count('iron_ore'));
          if (ore) inv.remove('iron_ore', ore);
          need -= ore;
          if (need) inv.remove('iron_ingot', need);
          inv.remove('sulfur', 2);
          this.flags.ammoCraft = true;
          g.giveItem('shotgun', 1);
          g.giveItem('ammo_shell', 18);
          g.message('Открыты новые рецепты: патроны, гранаты, динамит.');
        },
      }]);
      return;
    }
    if (this.step === 'iron') {
      this.say(name, 'Принеси 3 железной руды и 2 серы из старого рудника на западе. Нужна кирка: деревянная сойдёт, каменная — быстрее. Факелы не забудь, там темень.');
      return;
    }
    if (this.flags.ammoCraft) {
      this.say(name, 'Верстак и печь в мастерской — твои. Крути патроны, сколько влезет.');
    } else {
      this.say(name, 'Руки у меня на месте, а вот железа нет. Разберись с делами — потом поговорим.');
    }
  }

  talkMarfa() {
    this.say('Марфа, торговка', 'За монеты достану что хочешь. Шакалы монетами не бедствуют — ты их и потряси.', [
      { label: 'Торговать', action: () => this.game.emit('trade', {}) },
      { label: 'В другой раз' },
    ]);
  }

  talkAnna(npc) {
    const g = this.game;
    const name = 'Доктор Анна';
    if (!this.flags.annaFreed) {
      this.say(name, 'Ты не из них… Ключ у Шрама! Здоровый такой, главный здесь. Только тише — часовой на вышке всё видит.');
      return;
    }
    if (this.step === 'annaHome') {
      this.say(name, 'Спасибо. Держи аптечки и бинты — пригодятся. И зайди к Степану: если добудешь ему железо и серу, он научит делать патроны.', [{
        label: 'Зайду',
        action: () => {
          this.flags.annaThanked = true;
          g.giveItem('medkit', 2);
          g.giveItem('bandage', 4);
        },
      }]);
      return;
    }
    if (g.player.hp < g.player.maxHp && (this.flags.healedDay || 0) < g.day()) {
      this.say(name, 'Ну-ка, покажи раны… Сейчас заштопаем.', [{
        label: 'Подлечить',
        action: () => {
          g.player.hp = g.player.maxHp;
          this.flags.healedDay = g.day();
          g.message('Здоровье восстановлено.');
        },
      }]);
      return;
    }
    this.say(npc.name, g.player.hp < g.player.maxHp ? 'Сегодня я уже всех перевязала. Возьми бинты у Марфы.' : 'Выглядишь бодро. Так и держать.');
  }

  talkPrisoner() {
    const name = 'Пленный бандит';
    if (!this.flags.prisonerTalked) {
      this.say(name, 'Не бей! Всё расскажу… Ворота форта железом обшиты — топором не взять, гранатой тоже. Но у наших на карьере ящик с динамитом. Кристалл у Крюка в сундуке, в цитадели. Как станет жарко — позовёт людей и начнёт гранатами швыряться.', [{
        label: 'Живи пока',
        action: () => { this.flags.prisonerTalked = true; },
      }]);
      return;
    }
    this.say(name, 'Я всё сказал, честно… Ворота — только динамит.');
  }

  talkCaptain() {
    if (this.flags.ending) {
      this.say('Капитан', 'Я тут ещё постою, наберу рыбы. Передумаешь — приходи.');
      return;
    }
    this.say('Капитан', 'Ну и дыра… Слышал по радио, ты тут всю банду разогнал. Садись, отвезу на материк. Или останешься? Посёлку без тебя будет туго.', [
      { label: 'Уплыть домой', action: () => this.finish('leave') },
      { label: 'Остаться на острове', action: () => this.finish('stay') },
      { label: 'Подумать' },
    ]);
  }

  makeSurrendered(hook) {
    hook.surrendered = true;
    hook.type = 'hook';
    hook.name = 'Атаман Крюк';
  }

  judgeHook(hook) {
    const g = this.game;
    this.say('Атаман Крюк', 'Стой… твоя взяла. Кристалл в сундуке, забирай. Отпусти меня — уплыву на плоту и больше не вернусь. Клянусь. И тайник свой отдам.', [
      {
        label: 'Пощадить',
        action: () => {
          this.flags.hookJudged = true;
          this.flags.hookFate = 'mercy';
          hook.remove = true;
          g.giveItem('coin', 40);
          g.giveItem('gold', 3);
          g.message('Крюк уходит, не оглядываясь. Его тайник — ваш.');
        },
      },
      {
        label: 'Покончить с ним',
        action: () => {
          this.flags.hookJudged = true;
          this.flags.hookFate = 'death';
          hook.surrendered = false;
          hook.kind = 'bandit';
          g.damageEntity(hook, 999, { source: 'player', silent: true });
        },
      },
      { label: 'Подумать' },
    ]);
  }

  finish(ending) {
    const g = this.game;
    this.flags.ending = ending;
    const fate = this.flags.hookFate === 'mercy'
      ? 'Крюк, которого вы пощадили, так и не вернулся. Говорят, где-то видели плот с рваным парусом.'
      : 'Без атамана Шакалы разбежались кто куда, а форт пустует.';
    const text = ending === 'leave'
      ? `Катер уносит вас на материк. ${fate}\n\nА в рыбачьем посёлке каждую осень Матвей зажигает на причале фонарь — в вашу честь.`
      : `Вы машете капитану рукой и остаётесь. ${fate}\n\nОстров перестают называть Шакальим. В форте теперь склад, Анна открыла лазарет, а Степан учит мальчишек чинить моторы.`;
    g.emit('finale', {
      title: 'Победа!',
      subtitle: ending === 'leave' ? 'Возвращение домой' : 'Новый дом',
      text,
      ending,
      stats: { ...g.stats, hookFate: this.flags.hookFate || 'death', difficulty: g.difficultyInfo().name },
    });
    this.advance();
  }
}
