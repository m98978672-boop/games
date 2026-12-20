// Deterministic, relative voxel shapes. dy=0 is the base above the ground.
export function treeShape(type, stage) {
  const tall = stage >= 3;
  const height = type === 'birch' ? (tall ? 7 : 5) : type === 'pine' ? (tall ? 8 : 6) : type === 'spruce' ? (tall ? 7 : 5) : (tall ? 6 : 4);
  const blocks = new Map();
  const add = (x, y, z, kind) => blocks.set(`${x},${y},${z}`, {x, y, z, kind});
  if (type === 'pine' || type === 'spruce') {
    for (let y = 2; y <= height; y++) {
      const belowTop = height - y;
      let radius = belowTop === 0 ? 0 : belowTop === 1 ? 1 : (type === 'spruce' ? (belowTop % 2 ? 2 : 1) : (belowTop >= 3 && belowTop % 2 === 1 ? 2 : 1));
      if (!tall) radius = Math.min(radius, 2);
      for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) {
        if (radius === 2 && Math.abs(x) === 2 && Math.abs(z) === 2) continue;
        add(x, y, z, 'leaves');
      }
    }
  } else {
    const r = type === 'oak' && tall ? 3 : 2;
    for (let y = height - 2; y <= height + 1; y++) {
      const radius = y >= height ? r - 1 : r;
      for (let x = -radius; x <= radius; x++) for (let z = -radius; z <= radius; z++) {
        if (Math.abs(x) === radius && Math.abs(z) === radius && radius > 1) continue;
        add(x, y, z, 'leaves');
      }
    }
  }
  for (let y = 0; y < height; y++) add(0, y, 0, 'log');
  return [...blocks.values()];
}
