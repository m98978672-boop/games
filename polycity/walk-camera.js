// Third-person outdoor camera. Sample the entire segment so a thin wall
// cannot end up between the camera and player. The game uses a horizontal
// collision map, so this is intentionally conservative near low objects.
export function walkCamera(player, blocked) {
  const {x,y,yaw,pitch=0}=player, s=Math.sin(yaw),c=Math.cos(yaw);
  let distance=0;
  for(let d=.25;d<=4.5;d+=.25){
    if(blocked(x-s*d,y-c*d,.18))break;
    distance=d;
  }
  if(distance<1.25){
    return {x,y,h:2.9,targetX:x+s*Math.cos(pitch)*10,targetY:y+c*Math.cos(pitch)*10,targetH:2.9+Math.sin(pitch)*10,fovDeg:62,thirdPerson:false};
  }
  return {x:x-s*distance,y:y-c*distance,h:3.35,targetX:x+s*Math.cos(pitch)*5,
    targetY:y+c*Math.cos(pitch)*5,targetH:2.12+Math.sin(pitch)*5,fovDeg:65,thirdPerson:true};
}
