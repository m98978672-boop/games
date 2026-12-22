// Движение прямоугольного тела (ноги в y) по блокам, с подъёмом на полублоки.
const EPS = 1e-4;

export function boxHits(world, x, y, z, width, height) {
  const r = width / 2;
  const x0 = Math.floor(x - r);
  const x1 = Math.floor(x + r - EPS);
  const z0 = Math.floor(z - r);
  const z1 = Math.floor(z + r - EPS);
  const y0 = Math.floor(y);
  const y1 = Math.floor(y + height - EPS);
  let top = -Infinity;
  let bottom = Infinity;
  for (let cy = y0; cy <= y1; cy++) {
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const h = world.solidHeight(cx, cy, cz);
        if (h > 0 && cy + h > y + EPS && cy < y + height - EPS) {
          if (cy + h > top) top = cy + h;
          if (cy < bottom) bottom = cy;
        }
      }
    }
  }
  return top === -Infinity ? null : { top, bottom };
}

export function moveBody(world, body, dt, { step = 0.6 } = {}) {
  const { width, height } = body;
  let blocked = false;
  const wasOnGround = body.onGround;
  // Вертикаль.
  const dy = body.vy * dt;
  body.onGround = false;
  if (dy !== 0) {
    const ny = body.y + dy;
    const hit = boxHits(world, body.x, ny, body.z, width, height);
    if (hit) {
      if (dy < 0) {
        body.y = hit.top;
        body.onGround = true;
      } else {
        body.y = hit.bottom - height - EPS;
      }
      body.vy = 0;
    } else {
      body.y = ny;
    }
  } else if (boxHits(world, body.x, body.y - 0.02, body.z, width, height)) {
    body.onGround = true;
  }
  // Горизонталь: по осям по отдельности.
  for (const axis of ['x', 'z']) {
    const v = axis === 'x' ? body.vx : body.vz;
    const delta = v * dt;
    if (delta === 0) continue;
    const next = body[axis] + delta;
    const nx = axis === 'x' ? next : body.x;
    const nz = axis === 'z' ? next : body.z;
    const hit = boxHits(world, nx, body.y, nz, width, height);
    if (!hit) {
      body[axis] = next;
      continue;
    }
    if (step > 0 && (wasOnGround || body.onGround) && hit.top - body.y <= step + EPS
      && !boxHits(world, nx, hit.top, nz, width, height)) {
      body[axis] = next;
      body.y = hit.top;
      body.onGround = true;
      continue;
    }
    const r = width / 2;
    const snapped = delta > 0 ? Math.floor(next + r) - r - EPS : Math.floor(next - r) + 1 + r + EPS;
    const sx = axis === 'x' ? snapped : body.x;
    const sz = axis === 'z' ? snapped : body.z;
    if ((delta > 0 ? snapped > body[axis] : snapped < body[axis]) && !boxHits(world, sx, body.y, sz, width, height)) {
      body[axis] = snapped;
    }
    if (axis === 'x') body.vx = 0;
    else body.vz = 0;
    blocked = true;
  }
  return blocked;
}

export function overlapsBlock(body, bx, by, bz) {
  const r = body.width / 2;
  return body.x + r > bx && body.x - r < bx + 1
    && body.z + r > bz && body.z - r < bz + 1
    && body.y + body.height > by && body.y < by + 1;
}
