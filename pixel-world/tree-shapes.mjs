// Deterministic, relative voxel shapes. dy=0 is the base above the ground.
export function treeShape(type, stage, legacy = false, shapeVersion = 3) {
  const tall = stage >= 3;
  const height = type === 'birch' ? (tall ? 7 : 5) : type === 'pine' ? (tall ? 8 : 6) : type === 'spruce' ? (tall ? 7 : 5) : (tall ? 6 : 4);
  const blocks = new Map();
  const add = (x, y, z, kind) => blocks.set(`${x},${y},${z}`, {x, y, z, kind});
  if (type === 'pine' || type === 'spruce') {
    for (let y = 2; y <= height; y++) {
      const belowTop = height - y;
      let radius = legacy
        ? (belowTop === 0 ? 0 : belowTop === 1 ? 1 : (type === 'spruce' ? (belowTop % 2 ? 2 : 1) : (belowTop >= 3 && belowTop % 2 === 1 ? 2 : 1)))
        : (belowTop === 0 ? 0 : belowTop <= 2 ? 1 : 2);
      if (!tall) radius = Math.min(radius, 2);
      for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) {
        if (radius === 2 && Math.abs(x) === 2 && Math.abs(z) === 2) continue;
        add(x, y, z, 'leaves');
      }
    }
  } else {
    const r = type === 'oak' && tall ? 3 : 2;
    for (let y = height - 2; y <= height + 1; y++) {
      // Oak v3 is a single rounded canopy: a narrower lower rim, one
      // widest middle layer, and a progressively tapered top. Version 2 is
      // retained exactly so saved trees can be migrated without losing edits.
      const radius = type === 'oak' && shapeVersion >= 3
        ? (y === height - 2 ? r - 1 : y === height - 1 ? r : y === height ? r - 1 : Math.max(1, r - 2))
        : (y >= height ? r - 1 : r);
      for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) {
        if (Math.abs(x) === radius && Math.abs(z) === radius && radius > 1) continue;
        add(x, y, z, 'leaves');
      }
    }
  }
  for (let y = 0; y < height; y++) add(0, y, 0, 'log');
  return [...blocks.values()];
}

// Timed fall: a short wobble, accelerating tilt, damped ground impact and rest.
export function treeFallPose(seconds) {
  const t = Math.max(0, seconds);
  if (t < 0.22) return { angle: Math.sin(t * 22) * .016, compression: 0, impact: false, done: false };
  const progress = Math.min(1, (t - .22) / 1.4);
  if (progress < 1) return { angle: (Math.PI / 2) * progress * progress, compression: .06 * progress, impact: false, done: false };
  const sinceImpact = t - 1.62;
  return { angle: Math.PI / 2 - .07 * Math.exp(-sinceImpact * 5) * Math.abs(Math.sin(sinceImpact * 11)),
    compression: .06 + .07 * Math.exp(-sinceImpact * 5), impact: true, done: t >= 2.35 };
}
