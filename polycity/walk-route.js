// A→B route with intermediate waypoints, traversed in both directions.
export function walkRoute(points, speed, phase=0) {
  const segments=points.slice(1).map((b,i)=>{
    const a=points[i], dx=b.x-a.x,dy=b.y-a.y;
    return {a,dx,dy,length:Math.hypot(dx,dy)};
  }).filter(s=>s.length>0);
  const length=segments.reduce((n,s)=>n+s.length,0);
  if(!length) throw new RangeError('Маршруту нужны разные точки A и B');
  return t=>{
    const cycle=((t*speed+phase)%(2*length)+2*length)%(2*length);
    const reverse=cycle>=length;
    let distance=reverse?2*length-cycle:cycle;
    for(const [i,s] of segments.entries()){
      if(distance<=s.length || i===segments.length-1){
        const f=distance/s.length, sign=reverse?-1:1;
        return {x:s.a.x+s.dx*f,y:s.a.y+s.dy*f,yawDeg:Math.atan2(-s.dx*sign,s.dy*sign)*180/Math.PI};
      }
      distance-=s.length;
    }
  };
}
