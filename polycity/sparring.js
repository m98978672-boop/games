export const RING = Object.freeze({ x: -17, y: -24.5, opponentY: -22.95, radius: 3.5 });
export function createSparring() {
  return { active: false, hp: 100, opponent: 100, nextAttack: 0, strikeAt: 0, cooldown: 0, result: '' };
}
export function startSparring(state, time) {
  Object.assign(state, { active: true, hp: 100, opponent: 100, nextAttack: time + .6, strikeAt: 0, cooldown: time, result: '' });
}
export function playerPunch(state, player, time) {
  if (!state.active || time < state.cooldown) return null;
  state.cooldown = time + .46;
  const x = RING.x - player.x, y = RING.opponentY - player.y;
  const d = Math.hypot(x,y), facing = Math.sin(player.yaw) * x + Math.cos(player.yaw) * y;
  if (d > 1.82 || facing < d * .60) return 'miss';
  state.opponent = Math.max(0,state.opponent - 17);
  if (!state.opponent) { state.active = false; state.strikeAt = 0; state.result = 'win'; }
  return state.result || 'hit';
}
export function stepSparring(state, player, time, guard) {
  if (!state.active) return '';
  if (Math.hypot(player.x-RING.x,player.y-RING.y) > RING.radius) {
    state.active = false; state.strikeAt = 0; state.result = 'left'; return 'left';
  }
  if (state.strikeAt && time >= state.strikeAt) {
    state.strikeAt = 0; state.nextAttack = time + .82;
    if (Math.hypot(player.x-RING.x,player.y-RING.opponentY) > 1.85) return 'dodged';
    state.hp = Math.max(0,state.hp-(guard ? 4 : 19));
    if (!state.hp) { state.active = false; state.result = 'loss'; return 'loss'; }
    return guard ? 'guard' : 'hurt';
  }
  if (!state.strikeAt && time >= state.nextAttack) { state.strikeAt = time + .53; return 'warn'; }
  return '';
}

// Arcade-only pulse: the training partner is the only supported target.
export function trainingPulse(state, player, time, occluded) {
  if (!state.active || time < state.cooldown) return null;
  state.cooldown=time+.82;
  const dx=RING.x-player.x, dy=RING.opponentY-player.y, d=Math.hypot(dx,dy);
  if (d>4 || dx*Math.sin(player.yaw)+dy*Math.cos(player.yaw)<d*.90 || occluded) return 'miss';
  state.opponent=Math.max(0,state.opponent-26);
  if(state.opponent) return 'hit';
  state.active=false;state.strikeAt=0;state.result='win';return 'win';
}
