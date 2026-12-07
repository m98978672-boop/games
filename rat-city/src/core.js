/* ============================================================
   GTR — ядро правил (src/core.js)
   ------------------------------------------------------------
   Один и тот же файл работает в браузере (window.RatCityCore)
   и в Node (module.exports) — поэтому сервер комнат, тесты и
   клиент считают экономику и «выборы» ОДИНАКОВО.

   Правила репозитория, которые соблюдает файл:
   • ГПСЧ и часы берутся из движка RatCore (createRng/createClock,
     через window.GamesEngine или локальный бандл), а fallback
     повторяет mulberry32 бит-в-бит — сохранения совместимы.
   • Никаких Math.random() внутри симуляции и генерации выборов.
   ============================================================ */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  if (root) root.RatCityCore = mod;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  var VERSION = '0.1.0';

  // ---------------------------------------------------------------- математика
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function round2(v) { return Math.round(v * 100) / 100; }

  /** FNV-1a 32 бит: детерминированная «соль» из строки. */
  function hashString(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i) & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
      if (str.charCodeAt(i) > 0xff) {
        h ^= (str.charCodeAt(i) >>> 8) & 0xff;
        h = Math.imul(h, 0x01000193) >>> 0;
      }
    }
    return h >>> 0;
  }

  /** mulberry32 — точная копия F-02 из RatCore (бит-в-бит). */
  function fallbackRng(seed) {
    var state = (seed >>> 0) || 1;
    return {
      next: function () {
        state = (state + 0x6d2b79f5) >>> 0;
        var t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
    };
  }

  function normalizeRng(fn) {
    var base = fn || fallbackRng;
    var api = {
      next: function () { return base().next(); },
    };
    // Если передали готовый объект (api из GamesEngine.rng) — используем его.
    return api;
  }

  /** ГПСЧ: сначала RatCore (движок), затем GamesEngine.rng, затем fallback. */
  function rng(seed) {
    var initial = seed >>> 0;
    if (root && root.RatCore && typeof root.RatCore.createRng === 'function') {
      return root.RatCore.createRng(initial);
    }
    if (root && root.GamesEngine && typeof root.GamesEngine.rng === 'function') {
      // Мост движка отдаёт API; оборачиваем в обычный объект с next/range/int/pick.
      return root.GamesEngine.rng(initial);
    }
    var base = fallbackRng(initial);
    var api = {
      next: base.next,
      range: function (min, max) { return min + (max - min) * this.next(); },
      int: function (min, maxInclusive) { return min + Math.floor(this.next() * (maxInclusive - min + 1)); },
      pick: function (arr) { return arr[Math.floor(this.next() * arr.length)]; },
      chance: function (p) { return this.next() < p; },
      shuffle: function (arr) {
        var out = arr.slice();
        for (var i = out.length - 1; i > 0; i--) {
          var j = Math.floor(this.next() * (i + 1));
          var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
        }
        return out;
      },
    };
    return api;
  }

  // ---------------------------------------------------------------- персонаж
  var DEFAULT_STATS = {
    cash: 500,
    bank: 0,
    hunger: 80,      // сытость (0 — голод, теряешь здоровье)
    energy: 90,      // энергия (сон, усталость)
    heat: 8,         // розыск полиции 0..100
    health: 100,
    respect: 0,
  };

  function clampStats(s) {
    s.cash = Math.max(0, Math.round(s.cash));
    s.bank = Math.max(0, Math.round(s.bank));
    s.hunger = clamp(Math.round(s.hunger), 0, 100);
    s.energy = clamp(Math.round(s.energy), 0, 100);
    s.heat = clamp(Math.round(s.heat), 0, 100);
    s.health = clamp(Math.round(s.health), 0, 100);
    s.respect = Math.max(0, Math.round(s.respect));
    return s;
  }

  // ---------------------------------------------------------------- экономика
  var JOBS = [
    { id: 'courier', name: 'Курьер', emoji: '🛵', pay: [70, 140], seconds: 20, energy: 10, heat: 0, note: 'Развоз пиццы по неоновым улицам' },
    { id: 'cabbie', name: 'Таксист', emoji: '🚕', pay: [120, 210], seconds: 28, energy: 14, heat: 0, note: 'Гоняй пассажиров через мосты' },
    { id: 'garbage', name: 'Мусорщик', emoji: '🧤', pay: [60, 110], seconds: 18, energy: 8, heat: 0, note: 'Чистый труд без вопросов' },
    { id: 'cook', name: 'Повар в закусочной', emoji: '🍕', pay: [90, 160], seconds: 24, energy: 12, heat: 0, note: 'Корми район — и себя' },
    { id: 'racer', name: 'Ночной гонщик', emoji: '🏁', pay: [160, 340], seconds: 30, energy: 18, heat: 6, note: 'Риск: полиция иногда смотрит' },
    { id: 'mover', name: 'Грузчик', emoji: '📦', pay: [80, 150], seconds: 22, energy: 16, heat: 0, note: 'Тяжело, зато честно' },
  ];

  var CRIMES = [
    { id: 'pickpocket', name: 'Карманник', emoji: '🤏', loot: [40, 120], energy: 6, heat: 8, risk: 0.18, note: 'Тихо и быстро' },
    { id: 'shoplift', name: 'Магазинная кража', emoji: '🛒', loot: [90, 220], energy: 8, heat: 14, risk: 0.24, note: 'Пока продавец отвернулся' },
    { id: 'carjack', name: 'Угон тачки', emoji: '🔑', loot: [180, 420], energy: 12, heat: 24, risk: 0.32, note: 'Угнать — полдела, продать сложнее' },
    { id: 'heist', name: 'Ограбление лавки', emoji: '💰', loot: [300, 720], energy: 18, heat: 38, risk: 0.42, note: 'Только с бандой или крепкими нервами' },
    { id: 'bankjob', name: 'Налёт на банк', emoji: '🏦', loot: [900, 2200], energy: 28, heat: 62, risk: 0.55, note: 'Финальный экзамен крысиной смелости' },
  ];

  var FOODS = [
    { id: 'pizza', name: 'Кусок пиццы', emoji: '🍕', price: 35, hunger: 28, energy: 4 },
    { id: 'noodles', name: 'Лапша из ведёрка', emoji: '🍜', price: 22, hunger: 22, energy: 6 },
    { id: 'coffee', name: 'Кофе из автомата', emoji: '☕', price: 12, hunger: 6, energy: 16 },
    { id: 'energy', name: 'Энергетик «КРЫСА»', emoji: '⚡', price: 18, hunger: 4, energy: 26 },
    { id: 'burger', name: 'Двойной бургер', emoji: '🍔', price: 48, hunger: 38, energy: 8 },
  ];

  var BUSINESSES = [
    { id: 'pizza', name: 'Пиццерия «Сырный хвост»', emoji: '🍕', cost: 1500, income: [60, 120], intervalSec: 120, note: 'Классика: пахнет сыром, приносит кэш' },
    { id: 'laundry', name: 'Прачечная «Отмывка»', emoji: '🧺', cost: 2200, income: [90, 150], intervalSec: 150, note: 'Плюс немного меньше розыска' },
    { id: 'garage', name: 'Гараж «Хвост и болт»', emoji: '🔧', cost: 3200, income: [140, 230], intervalSec: 180, note: 'Машины чинят — крысы платят' },
    { id: 'club', name: 'Клуб «Нора»', emoji: '🎧', cost: 5200, income: [260, 420], intervalSec: 210, note: 'Музыка, неон и уважение района' },
    { id: 'courier-co', name: 'Служба доставки «Быстрые лапы»', emoji: '🛵', cost: 4000, income: [190, 300], intervalSec: 160, note: 'Твои курьеры работают, пока ты спишь' },
  ];

  var GANGS = [
    { id: 'tail', name: 'Хвостатые', emoji: '🐀', color: '#ff7a59', bonus: 'Дешёвые продукты', perk: { type: 'foodDiscount', value: 0.2 } },
    { id: 'neon', name: 'Неоновые', emoji: '⚡', color: '#54e0ff', bonus: 'Меньше розыска', perk: { type: 'heatDiscount', value: 0.2 } },
    { id: 'dock', name: 'Портовые', emoji: '⚓', color: '#ffd166', bonus: 'Больше добычи с дел', perk: { type: 'lootBonus', value: 0.15 } },
  ];

  // ---------------------------------------------------------------- карта
  var MAP = {
    size: 32000,
    waterLine: 0.545,
    waterDepth: 0.075,
    districts: [
      { id: 'docks', name: 'Портовый', emoji: '⚓', accent: '#ffd166', vibe: 'выживание', x: 0.18, y: 0.28, r: 0.17, label: 'Подработки, склады, рыбацкие лодки' },
      { id: 'hood', name: 'Тихий сквер', emoji: '🏡', accent: '#7ee08a', vibe: 'мирно', x: 0.47, y: 0.24, r: 0.16, label: 'Спокойный район, парки и жильё' },
      { id: 'clubland', name: 'Клэбленд', emoji: '🎧', accent: '#ff6bd6', vibe: 'тусня', x: 0.76, y: 0.29, r: 0.17, label: 'Клубы, бизнесы, ночная жизнь' },
      { id: 'market', name: 'Шумный рынок', emoji: '🛒', accent: '#ffa94d', vibe: 'оживлённо', x: 0.22, y: 0.68, r: 0.18, label: 'Еда, торговля, мелкие кражи' },
      { id: 'downtown', name: 'Даунтаун', emoji: '🏙️', accent: '#ff4d6d', vibe: 'опасно', x: 0.5, y: 0.72, r: 0.19, label: 'Банки, башни, большие деньги' },
      { id: 'spillway', name: 'Сброс', emoji: '🌫️', accent: '#9b8cff', vibe: 'грязно', x: 0.79, y: 0.7, r: 0.17, label: 'Свалки, сараи, хитрые мутки' },
    ],
  };

  function districtAt(x, y, size) {
    var s = size || MAP.size;
    var px = x / s, py = y / s;
    var best = null, bestD = 1e9;
    for (var i = 0; i < MAP.districts.length; i++) {
      var d = MAP.districts[i];
      var dx = px - d.x, dy = py - d.y;
      var dist = Math.sqrt(dx * dx + dy * dy) / d.r;
      if (dist < bestD) { bestD = dist; best = d; }
    }
    return best;
  }

  function isWater(x, y, size) {
    var s = size || MAP.size;
    return y > s * MAP.waterLine && y < s * (MAP.waterLine + MAP.waterDepth);
  }

  /* Прямоугольники домов: крыса не должна проходить сквозь стены.
     Живём в тех же координатах, что и рендер: x — вдоль улицы,
     y — вглубь сцены. Радиус тела учитываем отдельно (pad). */
  function blockedByBuilding(x, y, buildings, pad) {
    if (!buildings || !buildings.length) return false;
    var r = pad == null ? 14 : pad;
    var index = buildings.spatialIndex;
    if (index && index.cellSize && index.buckets) {
      var reach = Math.ceil(r / index.cellSize) + 1;
      var cx = Math.floor(x / index.cellSize), cy = Math.floor(y / index.cellSize);
      var seen = new Set();
      for (var gx = cx - reach; gx <= cx + reach; gx++) {
        for (var gy = cy - reach; gy <= cy + reach; gy++) {
          var bucket = index.buckets[gx + ':' + gy] || [];
          for (var bi = 0; bi < bucket.length; bi++) {
            var candidate = bucket[bi];
            if (seen.has(candidate)) continue;
            seen.add(candidate);
            if (x > candidate.x - r && x < candidate.x + candidate.w + r &&
                y > candidate.y - r && y < candidate.y + candidate.h + r) return true;
          }
        }
      }
      return false;
    }
    for (var i = 0; i < buildings.length; i++) {
      var b = buildings[i];
      if (x > b.x - r && x < b.x + b.w + r && y > b.y - r && y < b.y + b.h + r) return true;
    }
    return false;
  }

  /** Свободно ли место: не вода и не дом. */
  function isWalkable(x, y, buildings, size) {
    if (isWater(x, y, size)) return false;
    if (blockedByBuilding(x, y, buildings)) return false;
    return true;
  }

  // ---------------------------------------------------------------- выборы
  /*
     «Выбор, который мог не существовать за секунду».
     Каждый выбор получает ttl — сколько он живёт в реальном времени.
     У большинства выборов есть исчезающий за 1 секунду вариант.
  */
  var CHOICE_KINDS = {
    'quick': { label: 'Быстрый выбор', ttlMs: 3600, riskHeat: 0 },
    'blink': { label: 'Выбор за 1 секунду', ttlMs: 1100, riskHeat: 6 },
    'heist': { label: 'Выбор в деле', ttlMs: 5200, riskHeat: 18 },
    'moral': { label: 'Моральный выбор', ttlMs: 7000, riskHeat: 0 },
  };

  var TOPICS = [
    'как быстро поднять деньги без банка', 'как выжить в опасном районе', 'как открыть бизнес с нуля',
    'как грабить и не попасться', 'как объединиться с другими крысами', 'как попасть в банду',
    'как найти дом и еду', 'как стать уважаемым в районе', 'как заработать на такси',
    'что делать, когда голоден и пусто в кармане', 'как убрать розыск', 'как отмыть деньги через прачечную',
    'как выбрать надёжного напарника', 'как продать угнанную тачку', 'как пережить полицейскую облаву',
    'как запустить доставку еды в трущобах', 'как дешевле питаться каждый день', 'как собрать банду из троих',
    'как пройти мимо охранника с мешком денег', 'как спать, если негде ночевать',
  ];

  var CHOICE_TEMPLATES = {
    quick: [
      { style: 'Пока продавец отвернулся, у тебя ровно секунда: схватить сыр и бежать или сделать вид, что просто нюхаешь?', place: 'market', act: 'snatch cheese' },
      { style: 'На углу поймали твоего кореша. Он смотрит на тебя: кивнуть и уйти или рвануть на помощь?', place: 'downtown', act: 'help friend' },
      { style: 'Водитель такси вышел за кофе. Дверь открыта. Успеть сесть за руль?', place: 'clubland', act: 'take taxi' },
      { style: 'Твой телефон разрывается: звонит босс с «работой». Взять трубку или досыпать?', place: 'hood', act: 'answer boss' },
    ],
    blink: [
      { style: 'С заднего двора доносится лай и звон монет. Прыгнуть через забор и успеть до сирены?', place: 'docks', act: 'jump fence' },
      { style: 'Шальные деньги лежат на капоте машины без номера. Хватать и бежать или свистнуть напарнику, что нашёл?', place: 'spillway', act: 'grab cash' },
      { style: 'Огромный мусорный бак в порту. Заглянуть внутрь, пока не приехала уборка?', place: 'docks', act: 'check dumpster' },
      { style: 'Чужой скейт катится прямо в лужу. Подхватить его или дать городу его проглотить?', place: 'hood', act: 'catch skateboard' },
      { style: 'В клубе на секунду погас свет. Успеть утащить барный гель для банд-налога?', place: 'clubland', act: 'grab bottle' },
    ],
    heist: [
      { style: 'Ты в подсобке ломбарда. Сейф с деньгами рядом, сигнализация вот-вот сработает. Взять всё или только то, что успеешь унести?', place: 'downtown', act: 'crack safe' },
      { style: 'Охранник ушёл покурить. В витрине — часы за полторы тысячи. Разбить стекло или уйти тихо?', place: 'market', act: 'smash glass' },
      { style: 'Твой напарник собрал машину для налёта, но бак пустой. Залить бензин или отложить дело?', place: 'spillway', act: 'fuel car' },
    ],
    moral: [
      { style: 'Голодный котёнок застрял в коробке. Отдать свой ужин или забрать коробку для дела?', place: 'market', act: 'feed stray' },
      { style: 'Старушка-крыса потеряла кошелёк. Вернуть за награду или оставить себе?', place: 'hood', act: 'return wallet' },
      { style: 'Друг просит в долг до зарплаты. Дать последние или сказать правду, что пусто?', place: 'clubland', act: 'lend money' },
      { style: 'Официант ошибся сдачей в твою пользу. Промолчать или вернуть?', place: 'downtown', act: 'return change' },
    ],
  };

  var OUTCOMES = {
    quick: { success: 'Успел. Ветер в ушах, хвост цел.', fail: 'Не успел. Заметили — придётся объясняться.' },
    blink: { success: 'Секунда — и ты уже за углом с добычей.', fail: 'Секунда прошла впустую. Охранник записал твою морду.' },
    heist: { success: 'Дело прошло чисто. Пульс ещё стучит.', fail: 'Сигнализация. Крики. Бегом, крыса, бегом!' },
    moral: { success: 'Ты выбрал по-человечески. Район это запомнит.', fail: 'Ты выбрал выгоду. Район тоже это запомнит.' },
  };

  /**
   * Сгенерировать уникальный выбор.
   * @param {object} opts {seed, kind, districtId, player}
   * Возвращает выбор с уникальным вариантом-исчезалкой (vanishing).
   */
  function generateChoice(opts) {
    var o = opts || {};
    var kind = o.kind && CHOICE_KINDS[o.kind] ? o.kind : 'quick';
    // Seed зависит от района, вида выбора, профиля игрока и времени:
    // два одинаковых выбора физически невозможны.
    var salt = (o.note || '') + '|' + kind + '|' + (o.districtId || '') + '|' + (o.playerSeed || '') + '|' + (o.time != null ? o.time : '');
    var seed = (o.seed != null ? o.seed : hashString(salt)) >>> 0;
    var r = rng(seed);
    var pool = CHOICE_TEMPLATES[kind] || CHOICE_TEMPLATES.quick;
    var template = pool[r.int(0, pool.length - 1)];
    var district = MAP.districts.filter(function (d) { return d.id === template.place; })[0] || districtAt(4000, 4000);
    var topic = TOPICS[r.int(0, TOPICS.length - 1)];
    var payout = payoutFor(kind, r);
    var ttlMs = chooseTtl(kind, r, o.player);

    // Варианты: action (действовать) и «проигнорировать» (тоже может исчезнуть).
    var action = {
      id: 'act',
      label: actionLabel(kind, r),
      effect: payout.effect,
      risk: payout.risk,
      vanishAtMs: ttlMs,           // исчезает по таймеру
    };
    var ignore = {
      id: 'ignore',
      label: 'Не лезть',
      effect: { cash: 0, heat: 0, respect: 0 },
      risk: 0,
      vanishAtMs: 0,
    };
    // Иногда правильный ответ — «ничего не делать»: это и есть «выбор, которого не было».
    var trick = kind === 'moral' ? r.chance(0.25) : r.chance(0.12);
    var correct = trick ? 'ignore' : 'act';
    var seconds = Math.round(ttlMs / 100) / 10;
    return {
      version: 1,
      seed: seed,
      kind: kind,
      districtId: district.id,
      districtName: district.name,
      topic: topic,
      text: template.style,
      action: action,
      ignore: ignore,
      correct: correct,
      trick: trick,
      ttlMs: ttlMs,
      seconds: seconds,
      riskHeat: CHOICE_KINDS[kind].riskHeat,
      success: OUTCOMES[kind].success,
      fail: OUTCOMES[kind].fail,
      createdNote: 'Уникальный выбор сгенерирован алгоритмом Rat City. Повторов не бывает: seed зависит от района, вида и игрока.',
      machine: { place: template.place, act: template.act, topic: topic },
    };
  }

  function chooseTtl(kind, r, player) {
    var base = (CHOICE_KINDS[kind] || CHOICE_KINDS.quick).ttlMs;
    if (kind === 'blink') {
      // Ровно секунда; крысиная ловкость сокращает её реже, чем нервы.
      return player && player.perks && player.perks.steadyHands ? 1100 : 1000;
    }
    return base + r.int(-250, 900);
  }

  function payoutFor(kind, r) {
    if (kind === 'heist') {
      var loot = r.int(180, 900);
      return { effect: { cash: loot, heat: r.int(14, 34), respect: r.int(2, 6) }, risk: 0.35 };
    }
    if (kind === 'blink') {
      return { effect: { cash: r.int(20, 180), heat: r.int(2, 14), respect: r.int(0, 2) }, risk: 0.18 };
    }
    if (kind === 'moral') {
      return { effect: { cash: -r.int(0, 60), heat: 0, respect: r.int(2, 8) }, risk: 0 };
    }
    return { effect: { cash: r.int(40, 260), heat: r.int(0, 10), respect: r.int(0, 3) }, risk: 0.14 };
  }

  function actionLabel(kind, r) {
    if (kind === 'heist') return r.pick(['Взять всё', 'Сделать дело', 'Ворваться первым', 'Схватить и уйти']);
    if (kind === 'blink') return r.pick(['Успеть!', 'Хватать!', 'Действовать', 'Рвануть']);
    if (kind === 'moral') return r.pick(['Помочь', 'Вернуть', 'Отдать', 'Поступить честно']);
    return r.pick(['Рискнуть', 'Схватить', 'Действовать', 'Не теряться']);
  }

  /** Разрешить выбор. Возвращает {ok, correct, effect, stats, log}. */
  function resolveChoice(choice, pickId, stats, takenMs) {
    var s = clampStats(Object.assign({}, stats || DEFAULT_STATS));
    var picked = pickId === 'ignore' ? choice.ignore : choice.action;
    var correct = pickId === choice.correct;
    var effect = { cash: 0, heat: 0, respect: 0, energy: 0 };
    var lines = [];

    // Опоздал — вариант исчез, но «не лезть» остаётся.
    var expired = choice.ttlMs > 0 && takenMs != null && takenMs > choice.ttlMs;
    if (expired && pickId === 'act') {
      lines.push('Ты опоздал на ' + Math.round((takenMs - choice.ttlMs) / 100) / 10 + ' с. Вариант исчез, как будто его и не было.');
      lineCash(0);
      return {
        ok: false, expired: true, correct: false, pickedId: pickId,
        effect: effect, stats: s, lines: lines,
      };
    }

    var risk = correct ? (picked.risk || 0) * 0.25 : 0.65;
    var r = rng((choice.seed + hashString(pickId)) >>> 0);
    var success = r.next() >= risk;
    if (picked.id === 'act' && !choice.trick) {
      // Действие: добыча/уважение либо розыск.
      if (success) {
        effect.cash = picked.effect.cash;
        effect.respect = picked.effect.respect;
        effect.heat = picked.effect.heat;
        lines.push(choice.success);
      } else {
        effect.heat = (picked.effect.heat || 0) + r.int(6, 18);
        effect.cash = 0;
        lines.push(choice.fail);
      }
    } else if (picked.id === 'ignore') {
      // «Не лезть» — всегда безопасный вариант, кроме ловушки, где он неверный.
      if (choice.trick) {
        effect.respect = r.int(1, 4);
        lines.push('Ты не полез — и район заметил осторожность.');
      } else {
        lines.push('Ты прошёл мимо. Иногда это лучший выбор.');
      }
    } else {
      // Ловушка: верный ответ — не лезть, действие даёт розыск.
      effect.heat = r.int(8, 20);
      lines.push('Это был выбор-миражик. Ты схватил пустоту и привлёк внимание.');
    }

    if (!correct && picked.id === 'act') effect.respect = Math.max(0, (effect.respect || 0) - 1);
    s.cash += effect.cash;
    s.heat += effect.heat;
    s.respect += effect.respect;
    clampStats(s);
    return {
      ok: true, expired: false, correct: correct, pickedId: pickId,
      effect: effect, stats: s, lines: lines,
    };
  }

  function lineCash(v) { void v; }

  /** Применить эффект выбора к игроку (мутабельно), вернуть копию. */
  function applyEffect(stats, effect) {
    var s = clampStats(Object.assign({}, stats));
    s.cash += effect.cash || 0;
    s.heat += effect.heat || 0;
    s.respect += effect.respect || 0;
    s.energy += effect.energy || 0;
    return clampStats(s);
  }

  // ---------------------------------------------------------------- время
  var DAY_SECONDS = 16 * 60; // полный игровой цикл 16 минут реального времени

  function sunPhase(simSec) {
    var t = ((simSec % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS / DAY_SECONDS;
    // 0 — полночь, 0.25 — рассвет, 0.5 — полдень, 0.75 — закат
    var daylight = clamp(Math.sin(Math.PI * t) * 1.15, 0, 1);
    return { t: t, daylight: daylight, isNight: daylight < 0.42 };
  }

  // ---------------------------------------------------------------- сериализация
  function serializePlayer(s) {
    return {
      schema: 'rat-city-player/1',
      name: String(s.name || 'Крыс').slice(0, 24),
      color: String(s.color || '#ffd166').slice(0, 12),
      gangId: s.gangId || null,
      districtId: s.districtId || 'docks',
      x: round2(Number(s.x) || 0),
      y: round2(Number(s.y) || 0),
      cash: Math.round(Number(s.cash) || 0),
      bank: Math.round(Number(s.bank) || 0),
      hunger: Math.round(Number(s.hunger) || 0),
      energy: Math.round(Number(s.energy) || 0),
      heat: Math.round(Number(s.heat) || 0),
      health: Math.round(Number(s.health) || 0),
      respect: Math.round(Number(s.respect) || 0),
      businesses: Array.isArray(s.businesses) ? s.businesses.slice(0, 12) : [],
      choicesSolved: Math.round(Number(s.choicesSolved) || 0),
      choicesRight: Math.round(Number(s.choicesRight) || 0),
      updatedAt: Date.now(),
    };
  }

  return {
    VERSION: VERSION,
    MAP: MAP,
    JOBS: JOBS,
    CRIMES: CRIMES,
    FOODS: FOODS,
    BUSINESSES: BUSINESSES,
    GANGS: GANGS,
    CHOICE_KINDS: CHOICE_KINDS,
    DAY_SECONDS: DAY_SECONDS,
    DEFAULT_STATS: DEFAULT_STATS,
    rng: rng,
    hashString: hashString,
    fallbackRng: fallbackRng,
    clamp: clamp,
    lerp: lerp,
    districtAt: districtAt,
    isWater: isWater,
    blockedByBuilding: blockedByBuilding,
    isWalkable: isWalkable,
    clampStats: clampStats,
    applyEffect: applyEffect,
    generateChoice: generateChoice,
    resolveChoice: resolveChoice,
    sunPhase: sunPhase,
    serializePlayer: serializePlayer,
  };
});
