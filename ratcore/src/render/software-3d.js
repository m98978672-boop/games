// RatCore Render — Программный 3D растровый рендерер с Z-Buffer + Object-ID буфером (A-22..A-25)
// Работает без GPU и DOM (в браузере и Node.js), служит глазами для tools.look и tools.see.
// Жёстко требует запечатанных мешей из AssetVault (сырой меш -> RC-101).

import { clamp, vec3Sub, vec3Cross, vec3Dot, vec3Normalize } from '../core/math.js';
import { RasterSurface, packRGBA, unpackRGBA } from '../assets/raster.js';
import { worldToScene } from '../world/coords.js';

export class Software3DRenderer {
  constructor({ width = 160, height = 90 } = {}) {
    this.width = width;
    this.height = height;
    this.surface = new RasterSurface(width, height, packRGBA(18, 28, 42, 255));
    this.zBuffer = new Float32Array(width * height);
    this.objectIdBuffer = new Uint32Array(width * height);
    this.sunDir = vec3Normalize([0.45, 0.8, 0.35]);
  }

  resize(width, height) {
    if (this.width === width && this.height === height) return;
    this.width = Math.max(8, width | 0);
    this.height = Math.max(8, height | 0);
    this.surface = new RasterSurface(this.width, this.height, packRGBA(18, 28, 42, 255));
    this.zBuffer = new Float32Array(this.width * this.height);
    this.objectIdBuffer = new Uint32Array(this.width * this.height);
  }

  renderScene({ vault, entities = [], camera = {}, bgColor = packRGBA(18, 28, 42, 255) }) {
    this.surface.clear(bgColor);
    this.zBuffer.fill(Infinity);
    this.objectIdBuffer.fill(0);

    const camPos = worldToScene(camera.x || 0, camera.y || -10, camera.h || 6);
    const lookTarget = worldToScene(camera.targetX || 0, camera.targetY || 0, camera.targetH || 1);
    const forward = vec3Normalize(vec3Sub(lookTarget, camPos));
    const right = vec3Normalize(vec3Cross(forward, [0, 1, 0]));
    const up = vec3Cross(right, forward);

    const fovRad = ((camera.fovDeg || 60) * Math.PI) / 180;
    const f = 1 / Math.tan(fovRad * 0.5);
    const aspect = this.width / this.height;
    const halfW = this.width * 0.5;
    const halfH = this.height * 0.5;

    let drawnTris = 0;

    for (let eIdx = 0; eIdx < entities.length; eIdx++) {
      const ent = entities[eIdx];
      if (!ent || !ent.mesh) continue;
      // Жёсткая проверка ToolGuard — сырой меш мгновенно выбросит RC-101!
      const meshEntry = vault.readSealedMesh(ent.mesh, 'Software3DRenderer');
      const { positions, indices, colors, normals, uvs } = meshEntry.buffers;
      const objNumericId = ent.numericId || (eIdx + 1);
      // Текстура сущности: запечатанный хэндл из AssetVault. Читаем копию
      // пикселей через тот же замок, что и меш, — сырые пиксели снаружи
      // по-прежнему отклоняются (RC-102).
      let texture = null;
      if (ent.texture) {
        try {
          const texEntry = vault.readSealedTexture(ent.texture, 'Software3DRenderer');
          texture = { pixels: texEntry.pixels, width: texEntry.width, height: texEntry.height };
        } catch {
          texture = null;
        }
      }
      const [ox, oy, oz] = worldToScene(ent.x || 0, ent.y || 0, ent.h || 0);
      const scale = ent.scale || 1;
      const yawRad = ((ent.yaw || 0) * Math.PI) / 180;
      const cosY = Math.cos(yawRad);
      const sinY = Math.sin(yawRad);

      const transform = (vi) => {
        const lx = positions[vi * 3] * scale;
        const ly = positions[vi * 3 + 1] * scale;
        const lz = positions[vi * 3 + 2] * scale;
        const wx = ox + lx * cosY - lz * sinY;
        const wy = oy + ly;
        const wz = oz + lx * sinY + lz * cosY;
        const rel = [wx - camPos[0], wy - camPos[1], wz - camPos[2]];
        const cx = vec3Dot(rel, right);
        const cy = vec3Dot(rel, up);
        const cz = vec3Dot(rel, forward);
        return { w: [wx, wy, wz], cx, cy, cz };
      };

      const vertexShade = camera.mode === 'smooth' && normals ? new Float32Array(positions.length / 3) : null;
      if (vertexShade) for (let i = 0; i < vertexShade.length; i++) {
        const [x,y,z] = normals.subarray(i*3,i*3+3);
        const light = vec3Dot([x*cosY-z*sinY,y,x*sinY+z*cosY],this.sunDir);
        vertexShade[i] = 0.52 + 0.48 * Math.max(0,light);
      }
      for (let t = 0; t < indices.length; t += 3) {
        const i0 = indices[t], i1 = indices[t + 1], i2 = indices[t + 2];
        const v0 = transform(i0);
        const v1 = transform(i1);
        const v2 = transform(i2);
        if (v0.cz <= 0.1 || v1.cz <= 0.1 || v2.cz <= 0.1) continue;

        const proj = (v) => [
          halfW + (v.cx * f / (v.cz * aspect)) * halfW,
          halfH - (v.cy * f / v.cz) * halfH,
          v.cz,
        ];
        const p0 = proj(v0);
        const p1 = proj(v1);
        const p2 = proj(v2);

        const n = vec3Normalize(vec3Cross(vec3Sub(v1.w, v0.w), vec3Sub(v2.w, v0.w)));
        const shade = clamp(0.32 + Math.max(0, Math.abs(vec3Dot(n, this.sunDir))) * 0.68, 0.25, 1.0);
        const baseCol = colors ? colors[i0] : packRGBA(130, 175, 215, 255);
        const [br, bg, bb] = unpackRGBA(baseCol);
        const shaded = packRGBA((br * shade) | 0, (bg * shade) | 0, (bb * shade) | 0, 255);

        // Цвета вершин могут отличаться — это запечённая текстура (её кладёт
        // build.indexed). Тогда цвет интерполируется по грани, и на модели
        // видно рисунок, а не одну заливку на треугольник.
        let vertexColors = null;
        if (colors && i0 < colors.length && i1 < colors.length && i2 < colors.length) {
          const c0 = unpackRGBA(colors[i0]);
          const c1 = unpackRGBA(colors[i1]);
          const c2 = unpackRGBA(colors[i2]);
          if (c0[0] !== c1[0] || c1[0] !== c2[0] || c0[1] !== c1[1] || c0[2] !== c2[2]) {
            vertexColors = new Float32Array([c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], c2[0], c2[1], c2[2]]);
          }
        }
        const uvTri = uvs ? [uvs[i0 * 2], uvs[i0 * 2 + 1], uvs[i1 * 2], uvs[i1 * 2 + 1], uvs[i2 * 2], uvs[i2 * 2 + 1]] : null;

        this._rasterTri(p0, p1, p2, shaded, objNumericId,
          vertexShade && [br, bg, bb, vertexShade[i0], vertexShade[i1], vertexShade[i2]],
          vertexColors, uvTri, texture ? texture.pixels : null, texture ? [texture.width, texture.height] : null);
        drawnTris++;
      }
    }

    return {
      width: this.width,
      height: this.height,
      drawnTris,
      nonEmptyRatio: this.surface.nonBackgroundRatio(bgColor),
      surface: this.surface,
      objectIdBuffer: this.objectIdBuffer,
      zBuffer: this.zBuffer,
    };
  }

  _rasterTri(p0, p1, p2, color, objectId, lighting, vertexColors = null, uvTri = null, texPixels = null, texSize = null) {
    const minX = Math.max(0, Math.floor(Math.min(p0[0], p1[0], p2[0])));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(p0[0], p1[0], p2[0])));
    const minY = Math.max(0, Math.floor(Math.min(p0[1], p1[1], p2[1])));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(p0[1], p1[1], p2[1])));

    const area = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
    if (Math.abs(area) < 1e-4) return;
    const invArea = 1 / area;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((p1[0] - px) * (p2[1] - py) - (p1[1] - py) * (p2[0] - px)) * invArea;
        const w1 = ((p2[0] - px) * (p0[1] - py) - (p2[1] - py) * (p0[0] - px)) * invArea;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;

        const z = w0 * p0[2] + w1 * p1[2] + w2 * p2[2];
        const idx = y * this.width + x;
        if (z < this.zBuffer[idx]) {
          this.zBuffer[idx] = z;
          const shade = lighting && (w0*lighting[3]+w1*lighting[4]+w2*lighting[5]);
          if (texPixels && uvTri) {
            // Текстура: UV интерполируются по грани, рисунок читается из
            // пикселей текстуры. Так на модели видно кирпич, а не заливку.
            const u = w0 * uvTri[0] + w1 * uvTri[2] + w2 * uvTri[4];
            const v = w0 * uvTri[1] + w1 * uvTri[3] + w2 * uvTri[5];
            const tw = texSize[0], th = texSize[1];
            const tx = Math.min(tw - 1, Math.max(0, Math.floor((u - Math.floor(u)) * tw)));
            const ty = Math.min(th - 1, Math.max(0, Math.floor((v - Math.floor(v)) * th)));
            const packed = texPixels[ty * tw + tx] >>> 0;
            const s2 = shade != null ? shade : 1;
            this.surface.pixels[idx] = packRGBA(
              (packed & 255) * s2, ((packed >> 8) & 255) * s2, ((packed >> 16) & 255) * s2, 255);
          } else if (vertexColors) {
            const s2 = shade != null ? shade : 1;
            this.surface.pixels[idx] = packRGBA(
              (w0 * vertexColors[0] + w1 * vertexColors[3] + w2 * vertexColors[6]) * s2,
              (w0 * vertexColors[1] + w1 * vertexColors[4] + w2 * vertexColors[7]) * s2,
              (w0 * vertexColors[2] + w1 * vertexColors[5] + w2 * vertexColors[8]) * s2, 255);
          } else {
            this.surface.pixels[idx] = lighting ? packRGBA(lighting[0]*shade,lighting[1]*shade,lighting[2]*shade,255) : color;
          }
          this.objectIdBuffer[idx] = objectId;
        }
      }
    }
  }
}
