// Original arcade pistol. Only ammunition is persisted; an old save starts
// with the default supply and an interrupted session never persists cooldowns.
export const MAGAZINE=8, MAX_RESERVE=96, AMMO_PACK=24, AMMO_PRICE=20, RANGE=28;
const valid=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
export function createFirearm(saved){
  return {mag:valid(saved?.mag,MAGAZINE)?saved.mag:MAGAZINE,
    reserve:valid(saved?.reserve,MAX_RESERVE)?saved.reserve:24,selected:false,lastShot:-Infinity};
}
export function fire(weapon,time){
  if(time-weapon.lastShot<.35)return 'cooldown';
  if(!weapon.mag)return 'empty';
  weapon.lastShot=time;weapon.mag--;return 'fired';
}
export function reload(weapon){
  const count=Math.min(MAGAZINE-weapon.mag,weapon.reserve);
  weapon.mag+=count;weapon.reserve-=count;return count;
}
export function buyAmmo(weapon,cash){
  if(cash<AMMO_PRICE||weapon.reserve>=MAX_RESERVE)return 0;
  weapon.reserve=Math.min(MAX_RESERVE,weapon.reserve+AMMO_PACK);return AMMO_PRICE;
}
// Hitscan with a small horizontal aim allowance. Player eye and character
// heights are in world coordinates, not screen pixels. A 2-D solid-geometry
// visibility callback is deliberately conservative around buildings/vehicles.
export function aimedTarget(player,targets,visible){
  const sx=Math.sin(player.yaw),sy=Math.cos(player.yaw),slope=Math.tan(player.pitch||0);
  let nearest=null,best=RANGE;
  for(const target of targets){
    const p=target.pose,dx=p.x-player.x,dy=p.y-player.y,along=dx*sx+dy*sy;
    if(along<=.15||along>=best)continue;
    const across=Math.abs(dx*sy-dy*sx);
    if(across>.48+along*.012)continue;
    const height=2.9+slope*along,base=p.h??1.25;
    if(height<base-.12||height>base+1.7)continue;
    if(!visible(player,p))continue;
    nearest=target;best=along;
  }
  return nearest;
}
