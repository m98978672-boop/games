// Each customer walks from the pavement into the store, browses, approaches
// the till, then returns to the pavement. Dwell times make the actions visible.
export function shopCustomerRoute(shop, phase=0) {
  const offsets=[[0,-13],[0,-9.6],[0,-7],[0,-4],[-2,-4],[0,-4],[2.5,-4],[0,-4],[0,-7],[0,-9.6],[0,-13]];
  const points=offsets.map(([x,y])=>({x:shop.x+x,y:shop.y+y}));
  const segments=points.slice(1).map((p,i)=>({a:points[i],b:p,duration:Math.hypot(p.x-points[i].x,p.y-points[i].y)/.9,wait:[0,0,0,0,4,0,3,0,0,0,5][i+1]}));
  const period=segments.reduce((n,s)=>n+s.duration+s.wait,0);
  return t=>{
    let time=((t+phase)%period+period)%period;
    for(const s of segments){
      const yawDeg=Math.atan2(-(s.b.x-s.a.x),s.b.y-s.a.y)*180/Math.PI;
      if(time<s.duration){
        const f=time/s.duration,e=f*f*(3-2*f);
        return {x:s.a.x+(s.b.x-s.a.x)*e,y:s.a.y+(s.b.y-s.a.y)*e,yawDeg,gait:Math.sin(time*7)*Math.min(1,f*5,(1-f)*5)};
      }
      time-=s.duration;
      if(time<s.wait)return {...s.b,yawDeg,gait:0};
      time-=s.wait;
    }
    return {...points[0],yawDeg:0,gait:0};
  };
}
