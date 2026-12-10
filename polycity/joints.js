// Clip overlapping solid boxes into disjoint rectangular pieces before RatCore
// builds geometry. Later recipe entries (trim, windows, caps) own the cutout.
const EPS = 1e-7;
const valid = (a, b) => b.every((max, i) => max - a[i] > EPS);
function bounds(op) {
  const { w, h, d } = op.args, [x, y, z] = op.offset;
  return [[x - w / 2, y, z - d / 2], [x + w / 2, y + h, z + d / 2]];
}
function subtract([low, high], [otherLow, otherHigh]) {
  const a = low.map((v, i) => Math.max(v, otherLow[i]));
  const b = high.map((v, i) => Math.min(v, otherHigh[i]));
  if (!valid(a, b)) return [[low, high]];
  const parts = [], middleLow = [...low], middleHigh = [...high];
  for (let axis = 0; axis < 3; axis++) {
    const before = [...middleHigh]; before[axis] = a[axis];
    if (valid(middleLow, before)) parts.push([[...middleLow], before]);
    const after = [...middleLow]; after[axis] = b[axis];
    if (valid(after, middleHigh)) parts.push([after, [...middleHigh]]);
    middleLow[axis] = a[axis]; middleHigh[axis] = b[axis];
  }
  return parts;
}
export function clipBoxJoints(ops) {
  const cutters = [], output = [];
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i];
    if (op.args.shape !== 'box') { output.push(op); continue; }
    const original = bounds(op);
    let pieces = [original];
    for (const cutter of cutters) {
      if (original[1].some((max, axis) => max <= cutter[0][axis] + EPS || cutter[1][axis] <= original[0][axis] + EPS)) continue;
      pieces = pieces.flatMap(piece => subtract(piece, cutter));
      if (!pieces.length) break;
    }
    cutters.push(original);
    for (const [a, b] of pieces) {
      output.push({ ...op, args: { ...op.args, w: b[0] - a[0], h: b[1] - a[1], d: b[2] - a[2] },
        offset: [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2] });
    }
  }
  return output.reverse();
}
