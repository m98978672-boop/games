// A deterministic, connected coastal sea and tidal river for a finite world.
// Coordinates describe one shared water surface; terrain is carved by the caller.
export function coastalWaterCells(width, depth) {
  if (width < 64 || depth < 64) return [];
  const unique = new Map();
  const add = (x,z) => {
    if (x < 2 || z < 2 || x >= width-2 || z >= depth-2) return;
    unique.set(x + ',' + z, {x,z});
  };
  // Fixed shore ensures that the river mouth is connected for every seed.
  const coast = width - 26;
  for (let z=2; z<depth-2; z++) for (let x=coast; x<width-2; x++) add(x,z);
  const start = Math.floor(width/2) + 10, center = Math.floor(depth/2);
  for (let x=start; x<width-2; x++) {
    const mid = Math.round(center + 12*Math.sin((x-start)/36) + 3*Math.sin((x-start)/13));
    for (let dz=-2; dz<=2; dz++) add(x,mid+dz);
  }
  return [...unique.values()];
}
