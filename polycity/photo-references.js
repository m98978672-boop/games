import { HEAD_BOUNDS } from './photo-character.js';
// Independent generated reference illustrations, not renders of the meshes.
export const PHOTO_REFERENCES = [
  {id:'hydrant',name:'Гидрант',streetIndex:2,note:'Ракурсы заметно расходятся: восстановление требует ручной правки.'},
  {id:'mailbox',name:'Почтовый ящик',streetIndex:3,note:'Простая форма; прорезь может потеряться и не вырезана в геометрии.'},
  {id:'bollard',name:'Дорожный столбик',streetIndex:8,note:'Симметричный объект; рельеф и цвет приблизительные.'},
  {id:'trashbin',name:'Урна',streetIndex:6,note:'Прорезь и рельеф могут не сохраниться в объёме.'},
  {id:'trafficlight',name:'Светофор',bounds:{x:[-.28,.28],y:[0,3.9],z:[-.25,.25]},color:'#394647',note:'Тонкая стойка может исчезнуть при восстановлении; исходники пока для ручной доработки.'},
  {id:'person-head',name:'Голова прохожего',views:['front','back','side','top'],bounds:HEAD_BOUNDS,color:'#bd8a66',note:'Исходные изображения используются для построения головы. Верхний ракурс наклонён, форма и цвета приблизительные.'},
  {id:'bench',name:'Парковая скамейка',streetIndex:5,note:'Тонкие рейки и промежутки могут теряться при восстановлении.'},
];
export const TEXTURE_REFERENCES = [
  {id:'brick',name:'Кирпичная кладка'},
  {id:'asphalt',name:'Асфальт'},
  {id:'wood',name:'Деревянные доски'},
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
