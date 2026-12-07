// All pieces of a resident are registered body first. If that body is beyond
// the existing rendering radius, skip calculating the other seven poses too.
// A missing entry deliberately means «unknown», not «hidden».
export function pedestrianGroup(id) {
  if (!/^(walk-|cross:|customer:)/.test(id)) return null;
  return id.replace(/:(body|arm:-?1|leg:-?1|shin:-?1|head)$/, '');
}
export function skipHiddenPedestrian(group, decisions) {
  return group !== null && decisions.get(group) === false;
}
