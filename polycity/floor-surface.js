// RatCore duplicates vertices at UV seams; build.indexed preserves the source
// colors on those duplicates. The pattern lives in the slab, not on a decal.
export function floorSurface(style) {
  const xs = [-7.2,-4,-1.65,-1.42,-.72,0,.72,1.42,1.65,4,7.2];
  const zs = [-7.2,-5.4,-3.6,-1.8,0,1.8,3.6,5.4,7.2];
  const positions = [], indices = [], colors = [];
  const w = xs.length, h = zs.length;
  const rgb = hex => hex.slice(1).match(/../g).map(v => parseInt(v,16));
  const base = rgb(style.floor), accent = rgb(style.accent);
  const pack = (r,g,b) => (0xff000000 | b << 16 | g << 8 | r) >>> 0;
  const vertex = (x,y,z,color) => { positions.push(x,y,z); colors.push(color); return colors.length-1; };
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    const blend = i===3 || i===7 ? .58 : i>=4 && i<=6 ? (j+i)%2 ? .31 : .09 : 0;
    vertex(xs[i],.14,zs[j],pack(...base.map((c,k)=>Math.round(c+(accent[k]-c)*blend))));
  }
  for (let j=0;j<h-1;j++) for (let i=0;i<w-1;i++) {
    const a=j*w+i;
    indices.push(a,a+w,a+1,a+1,a+w,a+w+1);
  }
  const rim = [];
  for (let i=0;i<w;i++) rim.push(i);
  for (let j=1;j<h;j++) rim.push(j*w+w-1);
  for (let i=w-2;i>=0;i--) rim.push((h-1)*w+i);
  for (let j=h-2;j>0;j--) rim.push(j*w);
  const bottom = rim.map(i=>vertex(positions[3*i],0,positions[3*i+2],colors[i]));
  const center = vertex(0,0,0,pack(...base));
  for (let i=0;i<rim.length;i++) {
    const j=(i+1)%rim.length;
    indices.push(rim[i],rim[j],bottom[i],rim[j],bottom[j],bottom[i],center,bottom[i],bottom[j]);
  }
  return { positions, indices, colors, color: style.floor };
}
