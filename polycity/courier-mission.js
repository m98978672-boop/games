// A small, repeatable walking delivery on the measured northern bridge.
// Its save is independent of both the editor and legacy campaign saves.
export const COURIER_KEY='polycity.uploaded-city.courier.v1';
export const PICKUP=Object.freeze({x:-8.5,y:90,h:6.5});
export const DROP_OFF=Object.freeze({x:20,y:90,h:6.5});
export const COURIER_SECONDS=120;
export const INTERACTION_RADIUS=2;
const statuses=new Set(['ready','active','completed','failed','cancelled']);
export function freshCourier(){return {version:1,status:'ready',completed:0,remaining:COURIER_SECONDS,position:null};}
export function validPosition(p){return !!p&&[p.x,p.y,p.h].every(Number.isFinite)&&Math.abs(p.x)<=250&&Math.abs(p.y)<=250&&p.h>=0&&p.h<=40;}
export function readCourier(raw){
 if(!raw||raw.version!==1||!statuses.has(raw.status)||!Number.isSafeInteger(raw.completed)||raw.completed<0||raw.completed>1000000||!Number.isFinite(raw.remaining)||raw.remaining<0||raw.remaining>COURIER_SECONDS)throw Error('Неверное сохранение доставки.');
 if(raw.status==='active'&&(!validPosition(raw.position)||raw.remaining<=0))throw Error('Неверное сохранение активной доставки.');
 return {version:1,status:raw.status,completed:raw.completed,remaining:raw.remaining,position:raw.status==='active'?{x:raw.position.x,y:raw.position.y,h:raw.position.h}:null};
}
export function near(point,pos){return validPosition(pos)&&Math.abs(pos.h-point.h)<2&&Math.hypot(pos.x-point.x,pos.y-point.y)<=INTERACTION_RADIUS;}
export function interactCourier(s,pos){
 if(s.status==='active')return near(DROP_OFF,pos)?{...s,status:'completed',completed:Math.min(1000000,s.completed+1),position:null}:s;
 return near(PICKUP,pos)?{...s,status:'active',remaining:COURIER_SECONDS,position:{x:pos.x,y:pos.y,h:pos.h}}:s;
}
export function advanceCourier(s,seconds){
 if(s.status!=='active'||!Number.isFinite(seconds)||seconds<=0)return s;
 const remaining=Math.max(0,s.remaining-seconds);return remaining===0?{...s,status:'failed',remaining,position:null}:{...s,remaining};
}
export function cancelCourier(s){return s.status==='active'?{...s,status:'cancelled',position:null}:s;}
export function updateCourierPosition(s,pos){return s.status==='active'&&validPosition(pos)?{...s,position:{x:pos.x,y:pos.y,h:pos.h}}:s;}
