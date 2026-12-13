// Одинаковая минимальная ширина обзора на портретных и широких экранах.
// Пользовательский масштаб не меняется при повороте устройства.
export function cameraBounds(width, height, view) {
  const aspect = Math.max(1, width) / Math.max(1, height);
  const halfHeight = view / Math.min(1, aspect);
  return { left: -halfHeight * aspect, right: halfHeight * aspect, top: halfHeight, bottom: -halfHeight };
}
