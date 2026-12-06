// Scene files contain references and transforms only, never executable code or meshes.
export const SCENE_VERSION = 1;
export const MAX_OBJECTS = 100;
const validSource = /^(catalog:\d+|city:[a-z0-9/-]+|car:[a-zA-Z0-9]+|basecar:[a-zA-Z0-9]+|workshop:(facade|interior)|local:vehicle|map:(building-repair|building-south-repair))$/;
export function validateScene(value) {
  if (!value || value.version !== SCENE_VERSION || !Array.isArray(value.objects) || value.objects.length > MAX_OBJECTS) throw Error('Неверный формат сцены или больше 100 объектов.');
  const ids = new Set();
  return { version: SCENE_VERSION, objects: value.objects.map(o => {
    if (!o || typeof o.id !== 'string' || !/^obj-[a-zA-Z0-9-]{1,50}$/.test(o.id) || ids.has(o.id) || typeof o.source !== 'string' || !validSource.test(o.source)) throw Error('Неверное имя или тип объекта в сцене.');
    ids.add(o.id);
    const {x,y,h,yaw,scale}=o;
    if (![x,y,h,yaw,scale].every(n=>typeof n==='number' && Number.isFinite(n)) || Math.abs(x)>490 || Math.abs(y)>490 || Math.abs(h)>300 || Math.abs(yaw)>36000 || scale<.05 || scale>100) throw Error('Координаты или масштаб объекта вне допустимых границ.');
    return {id:o.id,source:o.source,x,y,h,yaw,scale};
  }) };
}
export const emptyScene = () => ({version:SCENE_VERSION,objects:[]});
