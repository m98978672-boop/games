// Walk the whole segment rather than testing only its endpoint; the chase camera
// must stop in front of a wall instead of appearing on its far side.
export function driveCamera(car, mode, blocked) {
  const {x,y,yaw}=car,s=Math.sin(yaw),c=Math.cos(yaw);
  if(mode==='inside'){
    const cx=x+s*1.8,cy=y+c*1.8;
    return {x:cx,y:cy,h:2.85,targetX:cx+s*10,targetY:cy+c*10,targetH:2.8,fovDeg:72};
  }
  let distance=0;
  for(let d=.25;d<=6;d+=.25){if(blocked(x-s*d,y-c*d,.25))break;distance=d;}
  // Very close to an obstruction, a forward view is better than clipping a wall.
  if(distance<1.5)return driveCamera(car,'inside',blocked);
  return {x:x-s*distance,y:y-c*distance,h:3.3+distance*.30,targetX:x+s*2.5,targetY:y+c*2.5,targetH:2.0,fovDeg:65};
}
