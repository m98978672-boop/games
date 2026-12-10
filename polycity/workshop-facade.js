// Original workshop facade details, expressed as RatCore recipes rather than
// raw triangle buffers. The two roller shutters are decorative: the existing
// pedestrian entrance remains the actual opening between them.
export function workshopFacadeRecipe() {
  const ops=[];
  const box=(w,h,d,color,x,y,z)=>ops.push({tool:'build.primitive',args:{shape:'box',w,h,d,color},offset:[x,y,z]});
  for(const side of [-1,1]) {
    const x=side*5;
    // Metal shutter panels lie at the existing front-wall surface. Horizontal
    // ribs and small glazed lites give the workshop a recognizable silhouette.
    box(4.35,3.05,.12,'#647572',x,.32,7.76);
    for(let n=0;n<10;n++) box(4.10,.035,.025,n%2?'#82928a':'#455b59',x,.51+n*.245,7.8325);
    for(const dx of [-1,1]) box(1.12,.33,.035,'#334d51',x+dx,2.73,7.8375);
    for(const dx of [-2.22,2.22]) box(.11,3.16,.16,'#424d48',x+dx,.29,7.78);
    box(4.55,.13,.16,'#424d48',x,3.34,7.78);
    box(4.12,.075,.16,'#c6a668',x,.38,7.78);
  }
  // Low roof vents, placed on top of the existing slab. They are visual only
  // and do not change the old collision footprint, doorway or NPC positions.
  for(const side of [-1,1]) {
    box(.75,.35,.85,'#656e68',side*5.9,6.38,-2.3);
    box(.89,.11,1.0,'#4c5d59',side*5.9,6.73,-2.3);
  }
  return ops;
}

// Distant version keeps the same recognizable two-door silhouette without ribs.
export function workshopFacadeLowRecipe() {
  return workshopFacadeRecipe().filter(op =>
    (op.args.w === 4.35 && op.args.h === 3.05) ||
    (op.args.w === .75 && op.args.h === .35) ||
    (op.args.w === .89 && op.args.h === .11));
}

// Wall-mounted pegboards and a toolbox on the existing solid back counter.
// No detail introduces a new floor obstacle or changes the mechanic's route.
export function workshopInteriorRecipe() {
  const ops=[];
  const box=(w,h,d,color,x,y,z)=>ops.push({tool:'build.primitive',args:{shape:'box',w,h,d,color},offset:[x,y,z]});
  for(const side of [-1,1]) {
    const x=side*4.6;
    box(4.5,2.0,.08,'#435752',x,2.15,-7.20);
    for(const dx of [-2.28,2.28]) box(.10,2.12,.11,'#8d9c87',x+dx,2.09,-7.19);
    for(const h of [2.09,4.12]) box(4.65,.10,.11,'#8d9c87',x,h,-7.19);
    const z=-7.1375, steel='#c2c8b9', dark='#566967', red='#b16d50';
    // Open-ended spanner: handle and two jaws.
    box(.10,.78,.035,steel,x-1.45,2.60,z);
    box(.34,.10,.035,steel,x-1.45,3.34,z);
    for(const dx of [-.13,.13]) box(.08,.18,.035,steel,x-1.45+dx,3.39,z);
    // Hammer with a wood handle and broad metal head.
    box(.10,.90,.035,'#c2a36d',x-.72,2.55,z);
    box(.42,.17,.04,dark,x-.72,3.42,z);
    // Screwdriver with a separate coloured grip.
    box(.09,.72,.035,steel,x,2.88,z);
    box(.17,.36,.045,red,x,2.52,-7.1325);
    // Smaller wrench, again with an open jaw rather than a solid cross.
    box(.10,.68,.035,steel,x+.72,2.68,z);
    box(.30,.09,.035,steel,x+.72,3.32,z);
    for(const dx of [-.11,.11]) box(.08,.15,.035,steel,x+.72+dx,3.36,z);
    // Grease gun: reservoir, handle and narrow angled-looking nozzle.
    box(.22,.55,.05,'#b99b68',x+1.42,2.65,-7.13);
    box(.38,.08,.04,steel,x+1.50,3.20,z);
    box(.09,.25,.04,dark,x+1.60,2.52,z);
  }
  box(1.65,.56,.76,'#9b4e3e',0,1.35,-5.95);
  for(let n=0;n<3;n++){
    box(1.45,.055,.035,'#cf9a73',0,1.45+n*.15,-5.5525);
    box(.24,.035,.045,'#d9d2bb',0,1.46+n*.15,-5.5475);
  }
  return ops;
}
