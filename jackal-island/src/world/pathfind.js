// A* по «стоячим» клеткам: шаг вверх на 1, спуск до 3, диагонали без срезания углов.

export function passable(world, x, y, z) {
  return world.solidHeight(x, y, z) === 0;
}

export function standable(world, x, y, z) {
  if (!passable(world, x, y, z) || !passable(world, x, y + 1, z)) return false;
  return world.solidHeight(x, y - 1, z) > 0 || world.isWater(x, y, z);
}

// Ближайшая по высоте стоячая клетка рядом с точкой.
export function snapToStand(world, x, y, z) {
  const cx = Math.floor(x);
  const cz = Math.floor(z);
  const cy = Math.floor(y + 0.01);
  for (const dy of [0, 1, -1, 2, -2, -3, 3, -4]) {
    if (standable(world, cx, cy + dy, cz)) return { x: cx, y: cy + dy, z: cz };
  }
  return null;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

class Heap {
  constructor() {
    this.items = [];
  }

  push(node) {
    const items = this.items;
    items.push(node);
    let i = items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (items[p].f <= node.f) break;
      items[i] = items[p];
      i = p;
    }
    items[i] = node;
  }

  pop() {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length) {
      let i = 0;
      const n = items.length;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && items[c + 1].f < items[c].f) c++;
        if (items[c].f >= last.f) break;
        items[i] = items[c];
        i = c;
      }
      items[i] = last;
    }
    return top;
  }

  get size() {
    return this.items.length;
  }
}

export function findPath(world, from, to, { maxNodes = 1800, maxDrop = 3 } = {}) {
  const start = snapToStand(world, from.x, from.y, from.z);
  const goal = snapToStand(world, to.x, to.y, to.z) || { x: Math.floor(to.x), y: Math.floor(to.y), z: Math.floor(to.z) };
  if (!start) return null;
  const key = (x, y, z) => (y * 128 + (x & 0x3ff)) * 1024 + (z & 0x3ff);
  const h = (x, y, z) => {
    const dx = Math.abs(x - goal.x);
    const dz = Math.abs(z - goal.z);
    return Math.max(dx, dz) + 0.41 * Math.min(dx, dz) + Math.abs(y - goal.y) * 0.6;
  };
  const open = new Heap();
  const seen = new Map();
  const first = { x: start.x, y: start.y, z: start.z, g: 0, f: h(start.x, start.y, start.z), parent: null };
  open.push(first);
  seen.set(key(start.x, start.y, start.z), first);
  let best = first;
  let bestH = first.f;
  let expanded = 0;
  while (open.size && expanded < maxNodes) {
    const node = open.pop();
    if (node.closed) continue;
    node.closed = true;
    expanded++;
    const dist = h(node.x, node.y, node.z);
    if (dist < bestH) { bestH = dist; best = node; }
    if (node.x === goal.x && node.z === goal.z && Math.abs(node.y - goal.y) <= 1) return trace(node);
    for (const [dx, dz] of DIRS) {
      const nx = node.x + dx;
      const nz = node.z + dz;
      const diagonal = dx !== 0 && dz !== 0;
      if (diagonal && !(passable(world, node.x + dx, node.y, node.z) && passable(world, node.x, node.y, node.z + dz)
        && passable(world, node.x + dx, node.y + 1, node.z) && passable(world, node.x, node.y + 1, node.z + dz))) continue;
      let ny = null;
      let cost = diagonal ? 1.414 : 1;
      if (standable(world, nx, node.y, nz)) ny = node.y;
      else if (!diagonal && passable(world, node.x, node.y + 2, node.z) && standable(world, nx, node.y + 1, nz)) {
        ny = node.y + 1;
        cost += 0.6;
      } else if (passable(world, nx, node.y, nz) && passable(world, nx, node.y + 1, nz)) {
        for (let d = 1; d <= maxDrop; d++) {
          if (standable(world, nx, node.y - d, nz)) { ny = node.y - d; cost += 0.3 * d; break; }
          if (!passable(world, nx, node.y - d, nz)) break;
        }
      }
      if (ny === null) continue;
      if (world.isWater(nx, ny, nz)) cost += 2;
      const g = node.g + cost;
      const k = key(nx, ny, nz);
      const known = seen.get(k);
      if (known && known.g <= g) continue;
      const next = { x: nx, y: ny, z: nz, g, f: g + h(nx, ny, nz), parent: node };
      seen.set(k, next);
      open.push(next);
    }
  }
  // Цель недостижима — идём к ближайшей достигнутой точке.
  return best === first ? null : trace(best);
}

function trace(node) {
  const path = [];
  for (let n = node; n.parent; n = n.parent) path.push({ x: n.x + 0.5, y: n.y, z: n.z + 0.5 });
  return path.reverse();
}
