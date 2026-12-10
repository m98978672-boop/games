import {resetPoliceCar} from './police-car.js?v=pursuit1';
// Two-level arcade wanted system. Not saved: a reload starts a fresh encounter.
export const WANTED_ESCAPE_SECONDS=30;
export function createWanted() {
  return {level:0,remaining:0,arrival:0,arrest:0,officer:{active:false,x:0,y:0,yawDeg:0,moving:false}};
}
export const escapeSeconds=level=>level>=2?45:WANTED_ESCAPE_SECONDS;
export function reportCrime(wanted,severity=1) {
  const fresh=!wanted.level;
  wanted.level=Math.max(wanted.level,severity>=2?2:1);wanted.remaining=escapeSeconds(wanted.level);wanted.arrest=0;
  if(fresh)wanted.arrival=2;
  return fresh;
}
export function clearWanted(wanted) {
  wanted.level=0;wanted.remaining=0;wanted.arrival=0;wanted.arrest=0;wanted.officer.active=false;wanted.officer.moving=false;wanted.officer.stun=0;wanted.officer.aiming=false;
  if(wanted.vehicle)resetPoliceCar(wanted.vehicle);
}
export function stunOfficer(wanted,seconds=2.6) {
  if(wanted.officer.active){wanted.officer.stun=Math.max(wanted.officer.stun||0,seconds);wanted.arrest=0;wanted.officer.moving=false;}
}
export function findOfficerSpawn(player,blocked,visible) {
  for(const radius of [7,10,13]) for(const [x,y] of [[0,-1],[1,0],[-1,0],[0,1],[.707,-.707],[-.707,-.707],[.707,.707],[-.707,.707]]){
    const p={x:player.x+x*radius,y:player.y+y*radius};
    if(!blocked(p.x,p.y) && visible(p,player))return p;
  }
  return null;
}
export function stepWanted(wanted,player,dt,{blocked,visible,canSpawn=true,canArrest=true,canPursue=true,seenByVehicle=false}) {
  if(!wanted.level)return '';
  const cop=wanted.officer;
  if(!cop.active && canSpawn){
    wanted.arrival-=dt;
    if(wanted.arrival<=0){
      const p=findOfficerSpawn(player,blocked,visible);
      if(p)Object.assign(cop,p,{active:true,moving:false,yawDeg:0});
      else wanted.arrival=2;
    }
  }
  const d=cop.active?Math.hypot(player.x-cop.x,player.y-cop.y):Infinity;
  const stunned=(cop.stun||0)>0;
  if(stunned)cop.stun=Math.max(0,cop.stun-dt);
  const seen=cop.active && !stunned && d<(wanted.level>=2?14:11) && visible(cop,player);
  wanted.remaining=seen||seenByVehicle?escapeSeconds(wanted.level):wanted.remaining-dt;
  if(wanted.remaining<=0){clearWanted(wanted);return 'escaped';}
  if(!cop.active)return '';
  cop.moving=false;
  if(stunned){wanted.arrest=0;return '';}
  if(!canArrest) wanted.arrest=0;
  if(!canPursue)return '';
  if(canArrest && d<1.4 && visible(cop,player)) {
    wanted.arrest+=dt;
    if(wanted.arrest>=1.4){clearWanted(wanted);return 'arrested';}
  } else wanted.arrest=0;
  if(d>.01)cop.yawDeg=Math.atan2(-(player.x-cop.x),player.y-cop.y)*180/Math.PI;
  if(d>1.12){
    const step=Math.min(d-1.12,dt*2.35),nx=cop.x+(player.x-cop.x)/d*step,ny=cop.y+(player.y-cop.y)/d*step;
    if(!blocked(nx,ny)){cop.x=nx;cop.y=ny;cop.moving=true;}
    else if(!blocked(nx,cop.y)){cop.x=nx;cop.moving=true;}
    else if(!blocked(cop.x,ny)){cop.y=ny;cop.moving=true;}
  }
  return '';
}
