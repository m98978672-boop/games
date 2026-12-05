import {KENNEY_CARS} from './kenney-car-data.js';

// Author's OBJ: +Z points forwards; RatCore world forward is -Z. Each
// material is a separate indexed recipe part so color boundaries survive.
// Dimensions fit the existing conservative car collision and exit checks.
const SIZE={sedan:[1.55,1.65,1.78],taxi:[1.55,1.55,1.66],police:[1.55,1.65,1.5],sedanSports:[1.7,1.65,1.78],suv:[1.55,1.65,1.66]};
export function kenneyCarRecipe(name,paint){
  const groups=KENNEY_CARS[name],scale=SIZE[name];
  if(!groups||!scale)throw new RangeError(`Unknown car model: ${name}`);
  return groups.map(group=>{
    const positions=group.positions.map((value,i)=>value*scale[i%3]*(i%3===2?-1:1));
    // The mirrored Z axis reverses winding.
    const indices=group.indices.slice();
    for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
    const color=group.material==='window'?'#41565d':paint&&group.material.startsWith('paint')?paint:group.color;
    return {tool:'build.indexed',args:{positions,indices,color,stitch:false}};
  });
}
