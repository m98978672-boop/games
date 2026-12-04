// Independent generated reference illustrations, not renders of the meshes.
export const PHOTO_REFERENCES = [
  {id:'hydrant',name:'Гидрант',streetIndex:2,note:'Ракурсы заметно расходятся: восстановление требует ручной правки.'},
  {id:'mailbox',name:'Почтовый ящик',streetIndex:3,note:'Простая форма; прорезь может потеряться и не вырезана в геометрии.'},
  {id:'bollard',name:'Дорожный столбик',streetIndex:8,note:'Симметричный объект; рельеф и цвет приблизительные.'},
  {id:'bench',name:'Парковая скамейка',streetIndex:5,note:'Тонкие рейки и промежутки могут теряться при восстановлении.'},
];
export const PHOTO_VIEWS = ['front','side','top'];
export function referenceUrl(id,view) {return `./references/${id}-${view}.png`;}
// Checks are topology/mesh diagnostics, not a self-intersection or visual audit.
export function geometryIssues(inspection){
  const d=inspection.defects;
  if(!d || !inspection.watertight)return ['оболочка не замкнута или нет отчёта'];
  return ['open','nonManifold','degen','uvZero','uvFlip','normalMismatch','tJunctions']
    .filter(k=>!Number.isFinite(d[k]) || d[k]!==0 || (k==='normalMismatch' && !d.normalsChecked));
}
