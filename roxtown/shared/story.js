// Room-wide story progression. Each human snapshot carries the same state so online hosts can hand the city over safely.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./shared.js'));
  else factory(root.S);
})(typeof self !== 'undefined' ? self : this, function (S) {
  const phases = Object.freeze(['intro', 'briefing', 'free-roam']);
  const statuses = Object.freeze(['available', 'active', 'complete']);
  const missions = Object.freeze({
    1: Object.freeze({ id: 'first-light', title: 'A PLACE TO START', objective: 'Find the safehouse marker.', target: 'safehouse' }),
    2: Object.freeze({ id: 'fresh-paint', title: 'FRESH PAINT', objective: 'Drive slowly through any chop shop.', target: 'chop-shop' }),
    3: Object.freeze({ id: 'call-in-a-favor', title: 'CALL IN A FAVOR', objective: 'Honk beside a gang member to recruit them.', target: 'crew' }),
  });
  const missionCount = Object.keys(missions).length;
  const code = (list, value) => Math.max(0, list.indexOf(value));
  const fromCode = (list, value, fallback) => list[value | 0] || fallback;
  function make(run, saved) {
    saved = saved || {};
    const mission = missions[saved.mission | 0] ? saved.mission | 0 : 1;
    return {
      run: Number.isSafeInteger(saved.run) && saved.run >= 0 ? saved.run : (run >>> 0),
      mission,
      phase: phases.includes(saved.phase) ? saved.phase : fromCode(phases, saved.phaseCode, 'intro'),
      status: statuses.includes(saved.status) ? saved.status : fromCode(statuses, saved.statusCode, 'available'),
      revision: Math.max(0, saved.revision | 0),
      phaseAt: Number.isFinite(saved.phaseAt) ? Math.max(0, saved.phaseAt) : 0,
    };
  }
  function transition(state, action, now = 0) {
    if (!state) return state;
    let phase = state.phase, status = state.status, mission = state.mission;
    if (action === 'tick') {
      if (phase === 'intro' && now - state.phaseAt >= 13) phase = 'briefing';
      else if (phase === 'briefing' && now - state.phaseAt >= 8) phase = 'free-roam';
      else return state;
    } else if ((action === 'skip-intro' || action === 'free-roam') && phase !== 'free-roam') phase = 'free-roam';
    else if (action === 'begin' && status !== 'active') {
      if (status === 'complete') mission = mission >= missionCount ? 1 : mission + 1;
      phase = 'free-roam'; status = 'active';
    } else if (action === 'complete' && phase === 'free-roam' && status === 'active') status = 'complete';
    else return state;
    return { ...state, mission, phase, status, phaseAt: now, revision: (state.revision | 0) + 1 };
  }
  function objective(state, target, now = 0) {
    const mission = state && missions[state.mission];
    if (!mission || mission.target !== target || state.phase !== 'free-roam' || state.status !== 'active') return state;
    return transition(state, 'complete', now);
  }
  S.STORY = Object.freeze({
    phases, statuses, missions, missionCount,
    phaseCode: (value) => code(phases, value),
    statusCode: (value) => code(statuses, value),
    phaseFromCode: (value) => fromCode(phases, value, 'intro'),
    statusFromCode: (value) => fromCode(statuses, value, 'available'),
    make,
    transition,
    objective,
  });
  return S.STORY;
});
