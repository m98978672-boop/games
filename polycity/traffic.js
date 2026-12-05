// All junctions share a signal cycle. Clearance phases let vehicles exit
// before perpendicular traffic or pedestrians enter the intersection.
const PERIOD = 30, BLOCK = 32, EDGE = 160, GAP = 5.25, STOP = 8.25;
const wrap = (n, limit) => ((n % limit) + limit) % limit;
export function signal(time) {
  const t = wrap(time, PERIOD);
  return t < 9 ? 'north' : t < 12 ? 'clear' : t < 21 ? 'east' : t < 24 ? 'clear' : 'walk';
}
export function makeCar(i) {
  const alongY = !(i % 2), direction = i % 4 < 2 ? 1 : -1;
  const street = [0, -1, 1, -2, 2, -3, 3, -4, 4][Math.floor(i / 8)];
  return { alongY, direction, lane: street * BLOCK + (alongY ? 2.15 : -2.15) * direction,
    // Begin safely outside the intersection. A second car is half a city away.
    progress: 72 + Math.floor(i / 4) % 2 * EDGE + Math.floor(i / 8) * BLOCK % 64 };
}
export function carPose(car) {
  if(car.taken)return {x:car.x,y:car.y,yawDeg:-car.yaw*180/Math.PI};
  const s = (car.progress - EDGE) * car.direction;
  return { x: car.alongY ? car.lane : s, y: car.alongY ? s : car.lane,
    yawDeg: car.alongY ? (car.direction === 1 ? 0 : 180) : -car.direction * 90 };
}
export function stepTraffic(cars, time, dt, obstacle, crossers=[]) {
  const phase = signal(time);
  const traffic = cars.filter(car=>!car.taken);
  const steps = traffic.map(car => {
    let distance = dt * 8.4;
    if (phase !== (car.alongY ? 'north' : 'east')) {
      // A stop line already passed is not applied again until the next block.
      const toLine = wrap(-STOP - car.progress + 1e-7, BLOCK);
      distance = Math.min(distance, Math.max(0, toLine - 1e-7));
    }
    for (const carObstacle of (Array.isArray(obstacle) ? obstacle : obstacle ? [obstacle] : [])) {
      const p = carPose(car);
      const along = car.alongY ? carObstacle.y-p.y : carObstacle.x-p.x;
      const across = Math.abs(car.alongY ? carObstacle.x-p.x : carObstacle.y-p.y);
      const alignment=Math.abs(car.alongY ? Math.cos(carObstacle.yaw) : Math.sin(carObstacle.yaw));
      if (across < 2.65-alignment*.9 && along*car.direction>=0)
        distance=Math.min(distance, Math.max(0,along*car.direction-3.7));
    }
    for (const person of crossers) {
      const p=carPose(car);
      const ahead=(car.alongY?person.y-p.y:person.x-p.x)*car.direction;
      const across=Math.abs(car.alongY?person.x-p.x:person.y-p.y);
      if (ahead>=0 && across<1.18) distance=Math.min(distance,Math.max(0,ahead-2.45));
    }
    for (const other of traffic) {
      if (other === car || other.lane !== car.lane || other.alongY !== car.alongY) continue;
      const gap = wrap(other.progress - car.progress, 2 * EDGE);
      distance = Math.min(distance, Math.max(0, gap - GAP));
    }
    return distance;
  });
  traffic.forEach((car, i) => { car.progress = wrap(car.progress + steps[i], 2 * EDGE); car.trafficSpeed=dt>0?steps[i]/dt:0; });
}
export function pedestrianProgress(t) {
  const cycle = Math.floor(t / PERIOD), phase = wrap(t, PERIOD);
  const f = Math.max(0, Math.min(1, (phase - 24.15) / 5.6));
  return cycle % 2 ? 1 - f : f;
}
