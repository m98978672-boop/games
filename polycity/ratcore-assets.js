export function cabinRecipe(profile) {
  const a=profile===2?.98:.85, b=profile===1?.65:.55, h=profile===2?1.49:1.30;
  return { name:`Кабина ${profile+1}`, color:'#485658',
    vertices:[[-.71,.9,-a],[.71,.9,-a],[.71,.9,a],[-.71,.9,a],[-.59,h,-b],[.59,h,-b],[.59,h,b],[-.59,h,b]],
    faces:[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]] };
}
export function buildCabin(build, profile, checked) {
  const json=cabinRecipe(profile);
  const report=checked(build.inspect({json}));
  if (!report.watertight || report.triCount!==12) throw new Error(`${json.name}: ${report.verdict}`);
  return checked(build.fromJSON({json,center:false})).mesh;
}

const ratTexKinds=['bricks','wood','noise','noise','panels','noise','noise','noise','metal','panels','noise','noise','bricks','panels','metal','wood'];
export function ratTexSide(tools,id,variant,side,checked) {
  const base=id%1024, family=base>>6, profile=(base>>3)&7, grade=base&7;
  const rgb=[126+profile*8,112+((profile*5)%8)*9,100+((profile*3)%8)*9];
  const tone=variant*6+grade*2+side*3;
  const hex=delta=>'#'+rgb.map(c=>(c+tone+delta).toString(16).padStart(2,'0')).join('');
  const texture=checked(tools.build.texGenerate({kind:ratTexKinds[family],width:64,height:64,
    baseColor:hex(0),accentColor:hex(-44-grade*2),seed:793+id*24+variant*6+side,withNormals:false,withDamaged:false}));
  return checked(tools.bridge.exportTexture({texture}));
}
