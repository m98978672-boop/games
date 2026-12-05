// A short, deterministic back-and-forth walk with rests and smooth turns.
// It stays in the corridor, not through walls or furniture.
export function indoorPatrol(x, y0, y1, phase=0) {
  const move=3, wait=2, period=2*(move+wait);
  return t=>{
    const clock=((t+phase)%period+period)%period;
    const leg=clock>=move+wait?1:0;
    const local=clock-leg*(move+wait);
    const reverse=leg===1;
    const f=Math.min(1,local/move), ease=f*f*(3-2*f);
    const y=reverse?y1+(y0-y1)*ease:y0+(y1-y0)*ease;
    const stride=local<move?Math.sin(local*7)*Math.min(1,f*5,(1-f)*5):0;
    const turn=local<move?0:Math.max(0,Math.min(1,(local-move-1)*1.4));
    return {x,y,yawDeg:(reverse?180:0)+(reverse?-180:180)*turn,gait:stride};
  };
}
