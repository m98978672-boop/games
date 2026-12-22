// Частицы, трассеры, вспышки выстрелов и лазер снайпера.
const THREE = window.THREE;
const MAX = 900;

export class Effects {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.particles = [];
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const cloud = (material) => {
      const mesh = new THREE.InstancedMesh(geo, material, MAX);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      scene.add(mesh);
      return mesh;
    };
    this.mesh = cloud(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.soft = cloud(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.38, depthWrite: false }));
    this.matrix = new THREE.Matrix4();
    this.color = new THREE.Color();

    this.flashTexture = this.radial('#fffbe0', '#ffb52e');
    this.flashes = [];
    this.tracers = [];
    this.lasers = new Map();
  }

  radial(inner, outer) {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const g = canvas.getContext('2d');
    const grad = g.createRadialGradient(16, 16, 1, 16, 16, 16);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.35, outer);
    grad.addColorStop(1, 'rgba(255,120,20,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(canvas);
  }

  add(p) {
    if (this.particles.length >= MAX) this.particles.shift();
    this.particles.push({ gravity: 16, drag: 0.5, collide: true, grow: 0, age: 0, vx: 0, vy: 0, vz: 0, ...p });
  }

  // color — [r,g,b] 0..255, light — яркость 0..1.
  burst(x, y, z, color, count, { speed = 3, size = 0.09, life = 0.7, up = 2, light = 1, gravity = 16, spread = 0.3 } = {}) {
    for (let i = 0; i < count; i++) {
      const jitter = 0.75 + Math.random() * 0.4;
      this.add({
        x: x + (Math.random() - 0.5) * spread,
        y: y + (Math.random() - 0.5) * spread,
        z: z + (Math.random() - 0.5) * spread,
        vx: (Math.random() - 0.5) * speed * 2,
        vy: Math.random() * up,
        vz: (Math.random() - 0.5) * speed * 2,
        size: size * (0.6 + Math.random() * 0.7),
        life: life * (0.6 + Math.random() * 0.7),
        r: (color[0] / 255) * jitter * light,
        g: (color[1] / 255) * jitter * light,
        b: (color[2] / 255) * jitter * light,
        gravity,
      });
    }
  }

  smoke(x, y, z, count = 6, { size = 0.25, life = 1.6, shade = 0.35, rise = 0.8 } = {}) {
    for (let i = 0; i < count; i++) {
      const c = shade * (0.8 + Math.random() * 0.4);
      this.add({
        x: x + (Math.random() - 0.5) * 0.5,
        y: y + Math.random() * 0.3,
        z: z + (Math.random() - 0.5) * 0.5,
        vx: (Math.random() - 0.5) * 0.6,
        vy: rise * (0.6 + Math.random()),
        vz: (Math.random() - 0.5) * 0.6,
        size: size * (0.5 + Math.random() * 0.6),
        life: life * (0.6 + Math.random() * 0.8),
        r: c, g: c, b: c,
        gravity: -0.2,
        drag: 1.2,
        collide: false,
        grow: 0.18,
        soft: true,
      });
    }
  }

  flash(x, y, z, size = 0.5, life = 0.06) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.flashTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    sprite.position.set(x, y, z);
    sprite.scale.set(size, size, 1);
    sprite.material.rotation = Math.random() * Math.PI;
    this.scene.add(sprite);
    this.flashes.push({ sprite, life, total: life, size });
  }

  tracer(from, to, color = 0xffe29a) {
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(from.x, from.y, from.z), new THREE.Vector3(to.x, to.y, to.z)]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
    this.scene.add(line);
    this.tracers.push({ line, life: 0.09 });
  }

  laser(id, from, to, strength) {
    let laser = this.lasers.get(id);
    if (!laser) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xff2a2a, transparent: true, depthWrite: false }));
      line.frustumCulled = false;
      this.scene.add(line);
      laser = { line };
      this.lasers.set(id, laser);
    }
    const pos = laser.line.geometry.attributes.position;
    pos.setXYZ(0, from.x, from.y, from.z);
    pos.setXYZ(1, to.x, to.y, to.z);
    pos.needsUpdate = true;
    laser.line.material.opacity = 0.25 + strength * 0.75;
    laser.ttl = 0.08;
  }

  update(dt) {
    const list = this.particles;
    let alive = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy -= p.gravity * dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      const nz = p.z + p.vz * dt;
      if (p.collide && this.world.isSolid(Math.floor(nx), Math.floor(ny), Math.floor(nz))) {
        p.vx *= 0.4;
        p.vz *= 0.4;
        p.vy = 0;
      } else {
        p.x = nx;
        p.y = ny;
        p.z = nz;
      }
      list[alive++] = p;
    }
    list.length = alive;
    let solid = 0;
    let soft = 0;
    for (let i = 0; i < alive; i++) {
      const p = list[i];
      const fade = 1 - Math.max(0, p.age / p.life - 0.6) / 0.4;
      const s = (p.size + p.grow * p.age) * (p.grow ? fade : 0.5 + 0.5 * fade);
      this.matrix.makeScale(s, s, s);
      this.matrix.setPosition(p.x, p.y, p.z);
      const mesh = p.soft ? this.soft : this.mesh;
      const n = p.soft ? soft++ : solid++;
      mesh.setMatrixAt(n, this.matrix);
      mesh.setColorAt(n, this.color.setRGB(p.r, p.g, p.b));
    }
    for (const [mesh, count] of [[this.mesh, solid], [this.soft, soft]]) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    this.flashes = this.flashes.filter((f) => {
      f.life -= dt;
      if (f.life <= 0) {
        this.scene.remove(f.sprite);
        f.sprite.material.dispose();
        return false;
      }
      f.sprite.material.opacity = Math.min(1, (f.life / f.total) * 1.5);
      return true;
    });
    this.tracers = this.tracers.filter((t) => {
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        t.line.material.dispose();
        return false;
      }
      t.line.material.opacity = t.life / 0.09;
      return true;
    });
    for (const [id, laser] of this.lasers) {
      laser.ttl -= dt;
      if (laser.ttl <= 0) {
        this.scene.remove(laser.line);
        laser.line.geometry.dispose();
        laser.line.material.dispose();
        this.lasers.delete(id);
      }
    }
  }

  clear() {
    this.particles.length = 0;
    this.update(1);
  }
}
