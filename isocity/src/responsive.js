// Одинаковая минимальная ширина обзора на портретных и широких экранах.
// Пользовательский масштаб не меняется при повороте устройства.
export function cameraBounds(width, height, view) {
  const aspect = Math.max(1, width) / Math.max(1, height);
  const halfHeight = view / Math.min(1, aspect);
  return { left: -halfHeight * aspect, right: halfHeight * aspect, top: halfHeight, bottom: -halfHeight };
}

// Масштаб ограничен окрестностями машины даже при многократном отдалении.
export function truckCameraZoom(view, factor) {
  return Math.max(12, Math.min(28, view * factor));
}

export function followTruck(target, position) {
  target.set(position.x, 0, position.z);
}
