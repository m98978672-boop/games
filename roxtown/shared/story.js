// Participant-owned story progress. The host can migrate without turning a player's mission into a room-wide flag.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./shared.js'));
  else factory(root.S);
})(typeof self !== 'undefined' ? self : this, function (S) {
  const phases = Object.freeze(['intro', 'briefing', 'free-roam']);
  const statuses = Object.freeze(['available', 'active', 'complete']);
  const missions = Object.freeze({
    1: Object.freeze({ id: 'first-light', title: 'A PLACE TO START', objective: 'Find the safehouse marker.', landmark: 'SAFEHOUSE' }),
  });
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
    let phase = state.phase, status = state.status;
    if (action === 'tick') {
      if (phase === 'intro' && now - state.phaseAt >= 13) phase = 'briefing';
      else if (phase === 'briefing' && now - state.phaseAt >= 8) phase = 'free-roam';
      else return state;
    } else if ((action === 'skip-intro' || action === 'free-roam') && phase !== 'free-roam') phase = 'free-roam';
    else if (action === 'begin' && status !== 'active') { phase = 'free-roam'; status = 'active'; }
    else if (action === 'complete' && phase === 'free-roam' && status === 'active') status = 'complete';
    else return state;
    return { ...state, phase, status, phaseAt: now, revision: (state.revision | 0) + 1 };
  }
  S.STORY = Object.freeze({
    phases, statuses, missions,
    phaseCode: (value) => code(phases, value),
    statusCode: (value) => code(statuses, value),
    phaseFromCode: (value) => fromCode(phases, value, 'intro'),
    statusFromCode: (value) => fromCode(statuses, value, 'available'),
    make,
    transition,
  });
  return S.STORY;
});
