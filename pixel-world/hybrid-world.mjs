import { StreamingWorld } from './streaming-world.mjs';

// Keeps the existing central map intact while placing the surrounding terrain in
// independently generated chunks. Indices outside the central array are tagged,
// so negative coordinates cannot alias an existing voxel.
export function hybridIndex(x, y, z, width, depth) {
  return x >= 0 && x < width && z >= 0 && z < depth
    ? (y * depth + z) * width + x : `@${x},${y},${z}`;
}
export function createHybridTiles(base, seed, tileTypes, height, snapshot, version = 2) {
  const chunks = new StreamingWorld(seed, tileTypes, height, 256, version);
  chunks.restore(snapshot);
  const view = new Proxy(base, {
    get(target, property) {
      if (typeof property === 'string' && property[0] === '@') {
        const [x,y,z] = property.slice(1).split(',').map(Number);
        return chunks.get(x,y,z);
      }
      const value = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, property, value) {
      if (typeof property === 'string' && property[0] === '@') {
        const [x,y,z] = property.slice(1).split(',').map(Number);
        return chunks.set(x,y,z,value);
      }
      return Reflect.set(target, property, value, target);
    },
  });
  return {view, chunks};
}
