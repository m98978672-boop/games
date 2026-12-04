// Provoked street residents pursue for a short time, telegraph, and strike only
// at close range with a clear line of sight. They then walk back to their route.
export function createStreetCombat() {
  return {mode:'calm',x:0,y:0,yawDeg:0,homeX:0,homeY:0,until:0,strikeAt:0,nextAttack:0,moving:false};
}
export function provoke(state,pose,time) {
  if(state.mode==='calm')Object.assign(state,{x:pose.x,y:pose.y,homeX:pose.x,homeY:pose.y,yawDeg:pose.yawDeg});
  Object.assign(state,{mode:'pursue',until:time+12,strikeAt:0,nextAttack:time+1.05});
}
export function stepStreetCombat(state,player,time,dt,blocked,visible,available=true) {
  if(state.mode==='calm')return '';
  state.moving=false;
  const distance=Math.hypot(player.x-state.x,player.y-state.y);
  if(!available || time>state.until || distance>14) {state.mode='return';state.strikeAt=0;}
  const goal=state.mode==='return'?{x:state.homeX,y:state.homeY}:player;
  const dx=goal.x-state.x,dy=goal.y-state.y,d=Math.hypot(dx,dy);
  if(state.mode==='return' && d<.06){state.mode='calm';state.x=state.homeX;state.y=state.homeY;return 'calm';}
  if(d>.01)state.yawDeg=Math.atan2(-dx,dy)*180/Math.PI;
  if(state.mode==='pursue' && state.strikeAt && time>=state.strikeAt){
    state.strikeAt=0;state.nextAttack=time+1.5;
    if(distance<1.55 && visible(state,player))return 'hit';
    return 'miss';
  }
  if(state.mode==='pursue' && !state.strikeAt && time>=state.nextAttack && distance<1.5 && visible(state,player)){
    state.strikeAt=time+.55;return 'warn';
  }
  if(!state.strikeAt && d>(state.mode==='return'?.06:1.12)){
    const amount=Math.min(d-(state.mode==='return'?0:1.12),dt*1.65),nx=state.x+dx/d*amount,ny=state.y+dy/d*amount;
    if(!blocked(nx,ny)) {state.x=nx;state.y=ny;state.moving=true;}
    else if(!blocked(nx,state.y)){state.x=nx;state.moving=true;}
    else if(!blocked(state.x,ny)){state.y=ny;state.moving=true;}
  }
  return '';
}
