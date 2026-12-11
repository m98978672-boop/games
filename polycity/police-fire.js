// One officer, one telegraphed hitscan attack. The player gets time to break
// line of sight; this is an arcade encounter, not a ballistics simulation.
export const POLICE_RANGE=14, POLICE_DAMAGE=14;
export function createPoliceFire(){return {aimUntil:0,nextAt:0};}
export function resetPoliceFire(state){state.aimUntil=0;state.nextAt=0;}
export function stepPoliceFire(state,officer,player,time,{enabled,visible}){
  const d=Math.hypot(officer.x-player.x,officer.y-player.y);
  const eligible=enabled && officer.active && !(officer.stun>0) && d>1.6 && d<POLICE_RANGE && visible(officer,player);
  if(!eligible){
    if(state.aimUntil){state.aimUntil=0;state.nextAt=time+.8;}
    officer.aiming=false;return '';
  }
  if(state.aimUntil){
    officer.aiming=true;
    if(time<state.aimUntil)return '';
    state.aimUntil=0;state.nextAt=time+2.5;officer.aiming=false;
    return 'hit';
  }
  officer.aiming=false;
  if(time>=state.nextAt){state.aimUntil=time+1.25;officer.aiming=true;return 'warn';}
  return '';
}
