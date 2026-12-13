// Двухполосная трасса: обгон только при достаточном обзоре, без
// перекрёстков и транспорта на встречной полосе впереди И сзади.
export function passingCandidate(self, vehicles, junctions, roadZ, roadEnd) {
  if (Math.abs(self.pos.z - (roadZ + self.direction * 1.7)) > .35) return null;
  const lead = vehicles.filter(v => v !== self && v.direction === self.direction &&
    Math.abs(v.pos.z - self.pos.z) < 1.1 && (v.pos.x - self.pos.x) * self.direction > 0)
    .sort((a,b) => (a.pos.x-b.pos.x)*self.direction)[0];
  if (!lead) return null;
  const gap = (lead.pos.x-self.pos.x)*self.direction - (lead.v.length+self.v.length)/2;
  if (gap < 3 || gap > 24 || self.maxSpeed - lead.speed < 1.5) return null;
  // Консервативный расчёт времени манёвра, включая выезд и возвращение.
  const time = 2.5 + (gap + (self.v.length + lead.v.length) / 2 + 6) / (self.maxSpeed - lead.speed);
  if (time > 16) return null;
  const distance = Math.max(55, self.maxSpeed * time + 10);
  if (roadEnd - self.direction * self.pos.x < distance) return null;
  if (junctions.some(j => { const d = (j.x-self.pos.x)*self.direction; return d > -10 && d < distance; })) return null;
  const opposingZ = roadZ - self.direction * 1.7;
  if (vehicles.some(v => v !== self && Math.abs(v.pos.z - opposingZ) < 2.2 &&
    (v.pos.x-self.pos.x)*self.direction > -(25 + Math.abs(v.speed)*time) && (v.pos.x-self.pos.x)*self.direction < distance + Math.abs(v.speed)*time)) return null;
  return lead;
}
export function canReturn(self, vehicles, roadZ) {
  const home = roadZ + self.direction * 1.7;
  return !vehicles.some(v => v !== self && Math.abs(v.pos.z-home) < 2.3 &&
    Math.abs(v.pos.x-self.pos.x) < (v.v.length+self.v.length)/2 + 5);
}
export function passingLaneStep(agent, dt, roadZ) {
  const goal = roadZ + agent.direction * ((agent.pass?.phase ?? agent.phase) === 'return' ? 1.7 : -1.7);
  const d = goal - agent.pos.z;
  agent.pos.z += Math.sign(d) * Math.min(Math.abs(d), 1.1 * dt);
  return Math.abs(goal-agent.pos.z) < .001;
}
