// Дождь вокруг камеры: один фиксированный буфер без allocations в кадре.
const THREE = window.THREE;

export class WeatherFX {
  constructor(scene, count = 700) {
    this.count = count;
    this.drops = Array.from({ length: count }, () => ({
      x: (Math.random() - 0.5) * 48,
      y: Math.random() * 20,
      z: (Math.random() - 0.5) * 48,
      speed: 13 + Math.random() * 9,
    }));
    this.positions = new Float32Array(count * 6);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.material = new THREE.LineBasicMaterial({ color: 0xaac4d8, transparent: true, opacity: 0, depthWrite: false });
    this.lines = new THREE.LineSegments(this.geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    scene.add(this.lines);
  }

  update(dt, camera, weather, underwater) {
    const rain = weather?.rain || 0;
    this.lines.visible = rain > 0.025 && !underwater;
    if (!this.lines.visible) return;
    this.material.opacity = Math.min(0.62, rain * 0.48);
    const cam = camera.position;
    const wind = weather.wind || 0;
    for (let i = 0; i < this.count; i++) {
      const d = this.drops[i];
      d.y -= d.speed * dt * (0.75 + rain * 0.5);
      d.x += wind * 4 * dt;
      if (d.y < -2 || Math.abs(d.x) > 28 || Math.abs(d.z) > 28) {
        d.x = (Math.random() - 0.5) * 48;
        d.y = 16 + Math.random() * 5;
        d.z = (Math.random() - 0.5) * 48;
      }
      const x = cam.x + d.x;
      const y = cam.y + d.y;
      const z = cam.z + d.z;
      const j = i * 6;
      this.positions[j] = x;
      this.positions[j + 1] = y;
      this.positions[j + 2] = z;
      this.positions[j + 3] = x + wind * 0.22;
      this.positions[j + 4] = y - 0.65 - rain * 0.35;
      this.positions[j + 5] = z + wind * 0.12;
    }
    this.geometry.attributes.position.needsUpdate = true;
  }
}
