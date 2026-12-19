/* Камера хранится в координатах сцены: x, y — горизонталь, h — высота. */
export function fly(camera, forward, side, up, step = 0.3) {
  const dx = camera.targetX - camera.x, dy = camera.targetY - camera.y, dh = camera.targetH - camera.h;
  const length = Math.hypot(dx, dy, dh) || 1;
  const flat = Math.hypot(dx, dy) || 1;
  const x = step * (forward * dx / length + side * dy / flat);
  const y = step * (forward * dy / length - side * dx / flat);
  const h = step * (forward * dh / length + up);
  return { ...camera, x: camera.x+x, y: camera.y+y, h: camera.h+h,
    targetX: camera.targetX+x, targetY: camera.targetY+y, targetH: camera.targetH+h };
}
/* Одновременное нажатие нескольких направлений не ускоряет диагональ. */
export function flyVector(camera, directions, distance) {
  const forward = Number(directions.has('forward')) - Number(directions.has('back'));
  const side = Number(directions.has('right')) - Number(directions.has('left'));
  const up = Number(directions.has('up')) - Number(directions.has('down'));
  const n = Math.hypot(forward, side, up);
  return n ? fly(camera, forward / n, side / n, up / n, distance) : camera;
}
export function look(camera, dx, dy) {
  let x = camera.targetX-camera.x, y = camera.targetY-camera.y, h = camera.targetH-camera.h;
  const radius = Math.hypot(x,y,h) || 1;
  const angle = Math.atan2(y,x) - dx * 0.008;
  const elevation = Math.max(-1.55, Math.min(1.55, Math.atan2(h,Math.hypot(x,y)) - dy * 0.008));
  x = Math.cos(elevation)*Math.cos(angle)*radius; y = Math.cos(elevation)*Math.sin(angle)*radius; h = Math.sin(elevation)*radius;
  return { ...camera, targetX: camera.x+x, targetY: camera.y+y, targetH: camera.h+h };
}
export function pan(camera, dx, dy, viewportHeight) {
  const vx = camera.targetX-camera.x, vy = camera.targetY-camera.y, vh = camera.targetH-camera.h;
  const radius = Math.hypot(vx,vy,vh) || 1, flat = Math.hypot(vx,vy) || 1;
  const factor = 2*radius*Math.tan((camera.fovDeg || 60)*Math.PI/360)/Math.max(1,viewportHeight);
  const right = [vy/flat,-vx/flat,0];
  const up = [-vx*vh/(flat*radius),-vy*vh/(flat*radius),flat/radius];
  const x = (-dx*right[0]+dy*up[0])*factor, y = (-dx*right[1]+dy*up[1])*factor, h = dy*up[2]*factor;
  return { ...camera, x:camera.x+x,y:camera.y+y,h:camera.h+h,targetX:camera.targetX+x,targetY:camera.targetY+y,targetH:camera.targetH+h };
}
export function scaleMesh(mesh, factors) {
  if (!Array.isArray(factors) || factors.length !== 3 || factors.some(n => !Number.isFinite(n) || n < 0.01 || n > 100)) throw new Error('Множители должны быть от 0,01 до 100');
  const p = mesh.positions, bounds = [[Infinity,-Infinity],[Infinity,-Infinity],[Infinity,-Infinity]];
  for (let i=0;i<p.length;i++) { const b=bounds[i%3]; b[0]=Math.min(b[0],p[i]); b[1]=Math.max(b[1],p[i]); }
  const center = bounds.map(([min,max]) => (min+max)/2);
  return { positions: Array.from(p, (v,i) => center[i%3]+(v-center[i%3])*factors[i%3]), indices:Array.from(mesh.indices) };
}
