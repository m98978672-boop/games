/* ============================================================
   GTR — контроль районов и влияние банд (src/territory.js)
   ------------------------------------------------------------
   Районы не просто подписи на карте: у каждого есть хозяин,
   уровень контроля и конкурирующее влияние трёх банд. Работы,
   дела и покупка бизнеса меняют расклад; смена хозяина даёт
   локальный бонус. Состояние сериализуется в сохранение игрока.

   Модуль работает в браузере (window.RatCityTerritory) и Node.
   ============================================================ */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  if (root) root.RatCityTerritory = mod;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  var CORE = root && root.RatCityCore ? root.RatCityCore : (typeof require === 'function' ? require('./core.js') : null);
  var INITIAL_OWNERS = {
    docks: 'dock',
    hood: 'tail',
    clubland: 'neon',
    market: 'tail',
    downtown: 'neon',
    spillway: 'dock',
  };
  var INITIAL_CONTROL = 60;
  var INITIAL_RIVAL_INFLUENCE = 20;

  function gangExists(id) {
    return CORE.GANGS.some(function (gang) { return gang.id === id; });
  }

  function districtExists(id) {
    return CORE.MAP.districts.some(function (district) { return district.id === id; });
  }

  function makeDistrict(districtId, owner) {
    var scores = {};
    CORE.GANGS.forEach(function (gang) {
      scores[gang.id] = gang.id === owner ? INITIAL_CONTROL : INITIAL_RIVAL_INFLUENCE;
    });
    return { owner: owner, influence: scores };
  }

  /** Новая карта влияния: каждая банда начинает с двух районов. */
  function create() {
    var state = {};
    CORE.MAP.districts.forEach(function (district) {
      var owner = INITIAL_OWNERS[district.id] || CORE.GANGS[0].id;
      state[district.id] = makeDistrict(district.id, owner);
    });
    return state;
  }

  /** Чтение сейва с миграцией и жёстким белым списком районов/банд. */
  function normalize(raw) {
    var state = create();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return state;
    CORE.MAP.districts.forEach(function (district) {
      var incoming = raw[district.id];
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return;
      var fallback = state[district.id];
      var owner = gangExists(incoming.owner) ? incoming.owner : fallback.owner;
      var inputScores = incoming.influence && typeof incoming.influence === 'object' && !Array.isArray(incoming.influence)
        ? incoming.influence : {};
      var scores = {};
      var total = 0;
      CORE.GANGS.forEach(function (gang) {
        var n = Number(inputScores[gang.id]);
        scores[gang.id] = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback.influence[gang.id];
        total += scores[gang.id];
      });
      // Пустой/испорченный расклад не должен обнулить контроль района.
      if (total === 0) scores = fallback.influence;
      // Владелец — тот, кто действительно лидирует. Не даём сейву
      // нарисовать одноцветную карту при противоположных очках влияния.
      var leader = owner;
      CORE.GANGS.forEach(function (gang) {
        if (scores[gang.id] > scores[leader]) leader = gang.id;
      });
      if (scores[leader] > scores[owner]) owner = leader;
      state[district.id] = { owner: owner, influence: scores };
    });
    return state;
  }

  function entryFor(state, districtId) {
    if (!districtExists(districtId)) return null;
    if (!state || typeof state !== 'object') return null;
    var entry = state[districtId];
    if (!entry || typeof entry !== 'object' || !entry.influence) {
      var owner = INITIAL_OWNERS[districtId] || CORE.GANGS[0].id;
      entry = makeDistrict(districtId, owner);
      state[districtId] = entry;
    }
    return entry;
  }

  /** Снимок безопасных данных для HUD/рендера. */
  function get(state, districtId) {
    var entry = entryFor(state, districtId);
    if (!entry) return null;
    var owner = gangExists(entry.owner) ? entry.owner : (INITIAL_OWNERS[districtId] || CORE.GANGS[0].id);
    var scores = {};
    CORE.GANGS.forEach(function (gang) {
      var n = Number(entry.influence[gang.id]);
      scores[gang.id] = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : INITIAL_RIVAL_INFLUENCE;
    });
    var ownerScore = scores[owner];
    return {
      districtId: districtId,
      owner: owner,
      control: ownerScore,
      influence: scores,
      ownerInfluence: ownerScore,
    };
  }

  /**
   * Повысить влияние банды действием в районе.
   * Вражеское действие одновременно ослабляет текущего хозяина; для
   * захвата обычно нужно несколько активностей в этом районе.
   */
  function addInfluence(state, districtId, gangId, points) {
    var entry = entryFor(state, districtId);
    var amount = Math.round(Number(points));
    if (!entry || !gangExists(gangId) || !Number.isFinite(amount) || amount <= 0) {
      return { ok: false, captured: false, previousOwner: null, owner: null };
    }
    amount = Math.max(1, Math.min(35, amount));
    var previousOwner = entry.owner;
    var before = Number(entry.influence[gangId]);
    if (!Number.isFinite(before)) before = INITIAL_RIVAL_INFLUENCE;
    entry.influence[gangId] = Math.max(0, Math.min(100, before + amount));

    if (previousOwner !== gangId) {
      var ownerScore = Number(entry.influence[previousOwner]);
      if (!Number.isFinite(ownerScore)) ownerScore = INITIAL_CONTROL;
      entry.influence[previousOwner] = Math.max(0, ownerScore - Math.max(1, Math.round(amount * 0.28)));
    }

    // Сохраняем текущего владельца при ничьей, чтобы границы не дрожали.
    var leader = previousOwner;
    CORE.GANGS.forEach(function (gang) {
      if (Number(entry.influence[gang.id]) > Number(entry.influence[leader])) leader = gang.id;
    });
    var captured = leader !== previousOwner && Number(entry.influence[leader]) > Number(entry.influence[previousOwner]);
    if (captured) entry.owner = leader;

    var snapshot = get(state, districtId);
    return {
      ok: true,
      districtId: districtId,
      previousOwner: previousOwner,
      owner: snapshot.owner,
      captured: captured,
      points: amount,
      gangInfluence: snapshot.influence[gangId],
      control: snapshot.control,
      influence: snapshot.influence,
    };
  }

  function countOwned(state, gangId) {
    if (!gangExists(gangId)) return 0;
    return CORE.MAP.districts.reduce(function (count, district) {
      var entry = entryFor(state, district.id);
      return count + (entry && entry.owner === gangId ? 1 : 0);
    }, 0);
  }

  return {
    INITIAL_OWNERS: INITIAL_OWNERS,
    create: create,
    normalize: normalize,
    get: get,
    addInfluence: addInfluence,
    countOwned: countOwned,
  };
});
