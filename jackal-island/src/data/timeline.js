// Проигрывание ключевых кадров перезарядки (из пака оружия).
const PROP_NAMES = ["speedloader", "shell1", "shell2", "clip", "rounds"];
const ZERO6 = [0, 0, 0, 0, 0, 0];
function sample(track, t) {
  if (t <= track[0][0]) return track[0][1].slice();
  const last = track[track.length - 1];
  if (t >= last[0]) return last[1].slice();
  let i = 0;
  while (i < track.length - 2 && track[i + 1][0] <= t) i++;
  const [t0, a] = track[i];
  const [t1, c] = track[i + 1];
  let u = (t - t0) / Math.max(1e-6, t1 - t0);
  u = u * u * (3 - 2 * u);
  return a.map((v, k) => v + (c[k] - v) * u);
}
function poseAt(tl, t) {
  const pose = { gun: ZERO6.slice(), parts: {}, props: {} };
  if (!tl) return pose;
  if (tl.gun) pose.gun = sample(tl.gun, t);
  if (tl.lh) pose.lh = sample(tl.lh, t);
  if (tl.rh) pose.rh = sample(tl.rh, t);
  if (tl.parts) {
    for (const k of Object.keys(tl.parts)) pose.parts[k] = sample(tl.parts[k], t);
  }
  if (tl.props) {
    for (const k of Object.keys(tl.props)) pose.props[k] = sample(tl.props[k], t);
  }
  return pose;
}
function eventsBetween(tl, t0, t1) {
  return tl.events.filter((e) => e.t > t0 && e.t <= t1);
}
function stepIndex(tl, t) {
  let idx = 0;
  for (let i = 0; i < tl.steps.length; i++) if (t >= tl.steps[i][0]) idx = i;
  return idx;
}
export {
  PROP_NAMES,
  eventsBetween,
  poseAt,
  sample,
  stepIndex
};
