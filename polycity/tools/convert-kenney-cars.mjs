// Convert the credited Kenney Car Kit 1.4 OBJ/MTL files into RatCore recipe
// inputs. Usage: node polycity/tools/convert-kenney-cars.mjs <OBJ directory>
// (Source download is separate; see third-party/kenney-car-kit/README.md.)
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const dir=process.argv[2];
if(!dir)throw Error('Pass the directory containing the original OBJ and MTL files');
const data={};
for(const name of ['sedan','taxi','police','sedanSports','suv']){
  const colors={},verts=[],groups=new Map();let material='',discarded=0;
  for(const line of readFileSync(join(dir,`${name}.mtl`),'utf8').split(/\r?\n/)){
    const [kind,...args]=line.trim().split(/\s+/);
    if(kind==='newmtl')material=args[0];
    if(kind==='Kd')colors[material]='#'+args.slice(0,3).map(n=>Math.round(Number(n)*255).toString(16).padStart(2,'0')).join('');
  }
  for(const line of readFileSync(join(dir,`${name}.obj`),'utf8').split(/\r?\n/)){
    const [kind,...args]=line.trim().split(/\s+/);
    if(kind==='v')verts.push(args.slice(0,3).map(Number));
    if(kind==='usemtl')material=args[0];
    if(kind!=='f')continue;
    if(!colors[material])throw Error(`Missing material ${material}`);
    if(!groups.has(material))groups.set(material,{material,color:colors[material],positions:[],indices:[],lookup:new Map()});
    const g=groups.get(material),polygon=args.map(ref=>{
      const n=Number(ref.split('/')[0]);if(!Number.isInteger(n)||n<=0||n>verts.length)throw Error('Unsupported OBJ index');
      if(!g.lookup.has(n)){g.lookup.set(n,g.positions.length/3);g.positions.push(...verts[n-1]);}
      return g.lookup.get(n);
    });
    for(let i=1;i<polygon.length-1;i++){
      const [a,b,c]=[polygon[0],polygon[i],polygon[i+1]].map(n=>g.positions.slice(n*3,n*3+3));
      const u=b.map((x,j)=>x-a[j]),v=c.map((x,j)=>x-a[j]);
      const area=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]);
      if(area<1e-12){discarded++;continue;}
      g.indices.push(polygon[0],polygon[i],polygon[i+1]);
    }
  }
  data[name]=Array.from(groups.values(),({lookup,...group})=>group);
  console.log(`${name}: dropped ${discarded} zero-area faces`);
}
const output='// Generated from Kenney Car Kit 1.4 (CC0); see third-party/kenney-car-kit.\nexport const KENNEY_CARS='+JSON.stringify(data)+';\n';
writeFileSync('polycity/kenney-car-data.js',output);
console.log(`Converted ${Object.keys(data).join(', ')} (${output.length} bytes)`);
