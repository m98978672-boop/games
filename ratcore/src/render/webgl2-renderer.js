// RatCore Stage 4 — Аппаратный WebGL2 рендерер поверх ToolGuard + Object-ID проход + Upload-and-Drop (A-77) + Async Shader Pre-Warm (A-114, F-172)
// Работает на живом WebGL2RenderingContext в браузере и на виртуальном GL-контексте в headless тестах.

import { worldToScene } from '../world/coords.js';
import { clamp } from '../core/math.js';
import { unpackRGBA } from '../assets/raster.js';

export const WEBGL2_VERT_MAIN = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec4 a_color;
layout(location = 3) in vec2 a_uv;

uniform mat4 u_mvp;
uniform mat3 u_normalMat;
out vec4 v_color;
out vec2 v_uv;
out vec3 v_normal;
out float v_depth;
out highp vec3 v_local;

void main() {
  gl_Position = u_mvp * vec4(a_pos, 1.0);
  v_normal = u_normalMat * a_normal;
  v_depth = gl_Position.w;
  v_local = a_pos;
  v_color = a_color;
  v_uv = a_uv;
}
`;

export const WEBGL2_FRAG_MAIN = `#version 300 es
precision mediump float;
in vec4 v_color;
in vec2 v_uv;
in vec3 v_normal;
in float v_depth;
in highp vec3 v_local;
uniform sampler2D u_texture;
uniform bool u_hasTexture;
uniform highp vec3 u_gridRoad; // spacing, road half-width, top height
uniform bool u_paving;
uniform int u_structure;
uniform highp vec2 u_materialLight;
uniform int u_shadowCount;
uniform highp vec3 u_roadShadows[8]; // local X, local north, long axis (1 = north)
uniform vec3 u_sunDir;
uniform vec3 u_fogColor;
uniform vec2 u_fogRange;
uniform bool u_twoSided;
uniform vec3 u_lightTint;
uniform int u_styleMode; // 0=none, 1=ps1, 2=crt, 3=thermal, 4=nightvision, 5=cel
out vec4 outColor;

// Filter world-aligned micro detail out before it is smaller than a screen pixel.
highp float grain(highp vec2 p, highp float cell) {
  highp vec2 q = floor(p / cell);
  highp float hash = fract(sin(dot(q, vec2(41.37, 97.19))) * 1737.53);
  return (hash - 0.5) * (1.0 - smoothstep(cell * 0.4, cell * 1.4, max(fwidth(p.x), fwidth(p.y))));
}


// Smooth low-frequency weathering rather than conspicuous square patches.
highp float weather(highp vec2 p) {
  highp vec2 cell = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  highp float a = fract(sin(dot(cell,vec2(41.37,97.19)))*1737.53);
  highp float b = fract(sin(dot(cell+vec2(1.0,0.0),vec2(41.37,97.19)))*1737.53);
  highp float c = fract(sin(dot(cell+vec2(0.0,1.0),vec2(41.37,97.19)))*1737.53);
  highp float d = fract(sin(dot(cell+vec2(1.0,1.0),vec2(41.37,97.19)))*1737.53);
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y)-0.5;
}

void main() {
  vec3 normal = normalize(v_normal) * (u_twoSided && !gl_FrontFacing ? -1.0 : 1.0);
  float ambient = u_twoSided ? 0.56 : 0.28;
  float light = ambient + (1.0 - ambient) * max(dot(normal, normalize(u_sunDir)), 0.0);
  vec3 base = u_hasTexture ? texture(u_texture, v_uv).rgb * v_color.rgb : v_color.rgb;
  if (u_gridRoad.x > 0.0 && normal.y > 0.95 && abs(v_local.y - u_gridRoad.z) < 0.001) {
    highp vec2 p = mod(vec2(v_local.x, -v_local.z) + u_gridRoad.x * 0.5, u_gridRoad.x) - u_gridRoad.x * 0.5;
    highp float w = u_gridRoad.y;
    highp vec2 stripe = abs(mod(p + w, 1.30) - 0.65);
    bool zebra = (abs(p.x) < w && stripe.x < 0.26 && abs(p.y + w + 0.9) < 0.75) ||
                 (abs(p.y) < w && stripe.y < 0.26 && abs(p.x + w + 0.9) < 0.75);
    highp vec2 dash = abs(mod(p, 5.4) - 2.7);
    bool line = (abs(p.x) < 0.055 && abs(p.y) > w + 2.0 && dash.y < 1.3) ||
                (abs(p.y) < 0.055 && abs(p.x) > w + 2.0 && dash.x < 1.3);
    highp vec2 world = vec2(v_local.x, -v_local.z);
    highp float roughRepair = weather(world * 0.37) * 0.14 + grain(world, 0.12) * 0.10;
    highp float shoulder = smoothstep(w - 0.85, w, min(abs(p.x), abs(p.y)));
    highp float ruts = 1.0 - smoothstep(.18,.55,abs(min(abs(p.x),abs(p.y))-2.12));
    base *= 1.0 + roughRepair - shoulder * 0.11 - ruts*.065;
    if (zebra) base = vec3(0.62, 0.63, 0.59) * (0.93 + weather(world * 1.9) * 0.14);
    else if (line) base = vec3(0.66, 0.60, 0.42) * (0.94 + weather(world * 2.0) * 0.12);
    float shade = 0.0;
    for (int i = 0; i < 8; i++) {
      if (i >= u_shadowCount) break;
      highp vec3 car = u_roadShadows[i];
      highp vec2 delta = world - car.xy;
      highp vec2 axis = car.z > 0.5 ? vec2(1.18, 2.25) : vec2(2.25, 1.18);
      highp vec2 scaled = delta / axis;
      shade = max(shade, 1.0 - smoothstep(0.37, 1.1, dot(scaled, scaled)));
    }
    base *= 1.0 - shade * 0.29;
  }
  if (u_paving && normal.y > 0.95 && abs(v_local.y - 0.25) < 0.002 && abs(base.r - base.g) < 0.06) {
    highp vec2 p = v_local.xz;
    highp float row = floor(p.y / 0.75);
    highp vec2 tile = vec2(p.x + mod(row, 2.0) * 0.45, p.y);
    highp vec2 edge = abs(fract(tile / vec2(0.9, 0.75)) - 0.5);
    highp float visible = 1.0 - smoothstep(0.024, 0.18, max(fwidth(p.x), fwidth(p.y)));
    base *= 1.0 - (max(edge.x, edge.y) > 0.47 ? 0.12 * visible : 0.0);
    base *= 1.0 + grain(p, 0.22) * 0.06;
  }
  vec3 emission = vec3(0.0);
  if (u_structure == 4) {
    emission = base * 0.72;
  } else if (u_structure == 3) {
    highp vec2 detail = abs(normal.x) > 0.6 ? v_local.zy : v_local.xy;
    float paint = grain(detail,0.10) * 0.07;
    float rim = pow(max(normal.y,0.0),3.0) * 0.07;
    highp float grime = 1.0-smoothstep(.19,.69,v_local.y);
    paint -= grime*(.10 + grain(detail,.38)*.10);
    base *= 1.0 + paint + rim;
  } else if (u_structure > 0) {
    highp vec2 wall = abs(normal.x) > 0.6 ? v_local.zy : v_local.xy;
    if (abs(normal.y) < 0.25) {
      // Neutral concrete gains a narrow mortar pattern and base occlusion.
      bool litWindow = distance(base, vec3(173.0,187.0,178.0) / 255.0) < 0.004;
      bool windowGlass = litWindow || distance(base, vec3(112.0,138.0,145.0) / 255.0) < 0.004;
      if (windowGlass) {
        highp float strip = smoothstep(0.32,0.67,fract(wall.x*0.53 + wall.y*.79));
        base *= 0.84 + strip*.22 + grain(wall, 0.23) * 0.08;
        if (litWindow && u_structure == 1) emission = vec3(0.48,0.33,0.14) * u_materialLight.x;
      } else {
        highp float course = fract(wall.y * 2.0);
        highp float fade = 1.0 - smoothstep(0.02,0.20,fwidth(wall.y));
        float material = u_structure == 1 ? 1.0 : 0.0;
        bool brick = material > 0.0 && base.r > base.g * 1.24 && base.r > base.b * 1.22;
        highp float row = floor(wall.y * 4.6);
        highp vec2 brickUV = vec2(wall.x * 2.05 + mod(row, 2.0) * 0.5, wall.y * 4.6);
        highp vec2 joint = fract(brickUV);
        highp float aa = clamp(max(fwidth(brickUV.x),fwidth(brickUV.y)),0.014,0.30);
        float mortar = 1.0 - smoothstep(0.018,0.018+aa,min(joint.x,joint.y));
        float masonry = brick ? -mortar*.22 + grain(vec2(brickUV.x,row+.1),1.0)*.19
                              : -(course < 0.06 ? fade * 0.065 : 0.0);
        float stains = material * (weather(vec2(wall.x*.26, wall.y*.15))*.18 + weather(wall*.9)*.10);
        bool oiledWood = distance(base, vec3(130.0,99.0,70.0)/255.0)<0.006;
        bool paintedSteel = distance(base, vec3(87.0,107.0,99.0)/255.0)<0.006;
        float grainFinish = 0.0;
        if (oiledWood) {
          grainFinish = grain(wall*vec2(.43,6.0),.21)*.24 + grain(wall*vec2(.32,2.6),.33)*.12;
          masonry = 0.0;
        } else if (paintedSteel) {
          highp float chips = grain(wall,.079);
          grainFinish = grain(wall,.28)*.13;
          if (chips > .30) base = mix(base, vec3(.52,.43,.31),smoothstep(.30,.50,chips)*.7);
          masonry = 0.0;
        }
        base *= 1.0 + stains + grain(wall, 0.08) * 0.07 + masonry + grainFinish;
        base *= mix(0.82, 1.0, smoothstep(0.14,0.70,v_local.y));
      }
    }
    if (u_structure == 2 && normal.y > 0.95 && abs(v_local.y - 0.14) < 0.003) {
      highp vec2 p = v_local.xz;
      highp vec2 seam = fract(p * vec2(1.75,0.78));
      highp float visible = 1.0 - smoothstep(0.022,0.13,max(fwidth(p.x),fwidth(p.y)));
      base *= 1.0 + grain(p,0.28) * 0.10 - (min(seam.x,seam.y) < 0.042 ? visible * 0.15 : 0.0);
    }
  }
  vec3 rgb = base * light * u_lightTint + emission;
  if (u_styleMode == 1) {
    rgb = floor(rgb * 5.0 + 0.5) / 5.0;
  } else if (u_styleMode == 3) {
    float l = dot(rgb, vec3(0.299, 0.587, 0.114));
    rgb = vec3(clamp((l - 0.25) * 1.8, 0.0, 1.0), clamp((l - 0.55) * 2.2, 0.0, 1.0), l < 0.5 ? 0.35 + l * 1.2 : max(0.0, (1.0 - l) * 1.6));
  } else if (u_styleMode == 4) {
    float l = clamp(dot(rgb, vec3(0.299, 0.587, 0.114)) * 1.35, 0.0, 1.0);
    rgb = vec3(l * 0.18, l, l * 0.24);
  } else if (u_styleMode == 5) {
    rgb = floor(rgb * 4.0 + 0.5) / 4.0;
  }
  if (u_fogRange.y > u_fogRange.x) rgb = mix(rgb, u_fogColor, smoothstep(u_fogRange.x, u_fogRange.y, v_depth));
  outColor = vec4(rgb, v_color.a);
}
`;

export const WEBGL2_VERT_OBJECT_ID = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
uniform mat4 u_mvp;
void main() {
  gl_Position = u_mvp * vec4(a_pos, 1.0);
}
`;

export const WEBGL2_FRAG_OBJECT_ID = `#version 300 es
precision mediump float;
uniform vec3 u_objectIdRgb;
out vec4 outColor;
void main() {
  outColor = vec4(u_objectIdRgb, 1.0);
}
`;

const STYLE_TO_ID = Object.freeze({ none: 0, ps1: 1, crt: 2, thermal: 3, nightvision: 4, cel: 5 });

// Умножение 4x4 матриц (column-major для WebGL)
function mulMat4(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function makePerspective(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

function makeLookAt([ex, ey, ez], [tx, ty, tz]) {
  let zx = ex - tx, zy = ey - ty, zz = ez - tz;
  const zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;
  let xx = 1 * zz - 0 * zy; // up=(0,1,0) x z
  let xy = 0 * zx - 0 * zz;
  let xz = 0 * zy - 1 * zx;
  // up=(0,1,0): cross(up, z) = (z.z, 0, -z.x)
  xx = zz; xy = 0; xz = -zx;
  const xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  const m = new Float32Array(16);
  m[0] = xx; m[4] = xy; m[8] = xz; m[12] = -(xx * ex + xy * ey + xz * ez);
  m[1] = yx; m[5] = yy; m[9] = yz; m[13] = -(yx * ex + yy * ey + yz * ez);
  m[2] = zx; m[6] = zy; m[10] = zz; m[14] = -(zx * ex + zy * ey + zz * ez);
  m[15] = 1;
  return m;
}

function makeModelMatrix(tx, ty, tz, yawRad, scale, pitchRad = 0) {
  const c = Math.cos(yawRad) * scale;
  const s = Math.sin(yawRad) * scale;
  const m = new Float32Array(16);
  m[0] = c; m[2] = -s;
  const cp = Math.cos(pitchRad), sp = Math.sin(pitchRad);
  m[4] = s * sp; m[5] = scale * cp; m[6] = c * sp;
  m[8] = s * cp; m[9] = -scale * sp; m[10] = c * cp;
  m[12] = tx; m[13] = ty; m[14] = tz;
  m[15] = 1;
  return m;
}

function makeNormalMat3(yawRad, pitchRad = 0) {
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  const cp = Math.cos(pitchRad), sp = Math.sin(pitchRad);
  return new Float32Array([c, 0, -s, s * sp, cp, c * sp, s * cp, -sp, c * cp]);
}

// Преобразование неиндексированного или индексированного запечатанного меша в плотный интерлив буфер (pos3 + norm3 + rgba4)
function buildInterleavedVertexBuffer(buffers) {
  const { positions, indices, colors, uvs } = buffers;
  const triCount = Math.floor(indices.length / 3);
  // 10 float32 на вершину (pos3 + norm3 + color4), 3 вершины на треугольник
  const interleaved = new Float32Array(triCount * 3 * 12);
  let ptr = 0;

  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3] * 3;
    const i1 = indices[t * 3 + 1] * 3;
    const i2 = indices[t * 3 + 2] * 3;
    const ax = positions[i0], ay = positions[i0 + 1], az = positions[i0 + 2];
    const bx = positions[i1], by = positions[i1 + 1], bz = positions[i1 + 2];
    const cx = positions[i2], cy = positions[i2 + 1], cz = positions[i2 + 2];

    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;

    const vIdx = indices[t * 3];
    let r = 0.72, g = 0.80, b = 0.90, a = 1.0;
    if (colors instanceof Uint32Array && colors.length > vIdx) {
      const [cr, cg, cb, ca] = unpackRGBA(colors[vIdx]);
      r = cr / 255; g = cg / 255; b = cb / 255; a = ca / 255;
    } else if (colors && colors.length > vIdx * 4 + 3) {
      const cIdx = vIdx * 4;
      r = colors[cIdx] / 255; g = colors[cIdx + 1] / 255; b = colors[cIdx + 2] / 255; a = colors[cIdx + 3] / 255;
    }

    const verts = [[ax, ay, az], [bx, by, bz], [cx, cy, cz]];
    for (let k = 0; k < 3; k++) {
      const v=verts[k], vi=indices[t*3+k];
      interleaved[ptr++] = v[0];
      interleaved[ptr++] = v[1];
      interleaved[ptr++] = v[2];
      interleaved[ptr++] = nx;
      interleaved[ptr++] = ny;
      interleaved[ptr++] = nz;
      interleaved[ptr++] = r;
      interleaved[ptr++] = g;
      interleaved[ptr++] = b;
      interleaved[ptr++] = a;
      interleaved[ptr++] = uvs?.[vi*2] ?? 0;
      interleaved[ptr++] = uvs?.[vi*2+1] ?? 0;
    }
  }
  return { interleaved, vertexCount: triCount * 3, triCount };
}

export class WebGL2Renderer {
  constructor({ canvas = null, gl = null, width = 320, height = 180, uploadAndDrop = true } = {}) {
    this.width = width;
    this.height = height;
    this.uploadAndDrop = Boolean(uploadAndDrop);
    this.gl = gl || (canvas && typeof canvas.getContext === 'function' ? canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true }) : null);
    this.gpuTextures = new Map();
    this.gpuMeshes = new Map(); // mesh.id -> { vao, vbo, vertexCount, triCount, vramBytes }
    this.programs = new Map();
    this.prewarmQueue = [
      { id: 'main-lit', vert: WEBGL2_VERT_MAIN, frag: WEBGL2_FRAG_MAIN },
      { id: 'object-id', vert: WEBGL2_VERT_OBJECT_ID, frag: WEBGL2_FRAG_OBJECT_ID },
    ];
    this.prewarmIndex = 0;
    this.sunDir = [0.45, 0.78, 0.38];
    this.stats = {
      available: Boolean(this.gl),
      backend: this.gl ? 'webgl2' : 'unavailable',
      drawCalls: 0,
      drawnTris: 0,
      uploadedMeshes: 0,
      vramBytesEstimate: 0,
      droppedCpuCopies: 0,
      prewarmedShaders: 0,
      parallelCompileExt: Boolean(this.gl && typeof this.gl.getExtension === 'function' && this.gl.getExtension('KHR_parallel_shader_compile')),
    };
  }

  static probe(canvas = null) {
    if (canvas && typeof canvas.getContext === 'function') {
      const ctx = canvas.getContext('webgl2');
      return { supported: Boolean(ctx), glVersion: ctx ? 'WebGL 2.0 (GLSL ES 3.00)' : 'none' };
    }
    const hasGlobal = typeof globalThis.WebGL2RenderingContext !== 'undefined';
    return { supported: hasGlobal, glVersion: hasGlobal ? 'WebGL 2.0 (GLSL ES 3.00)' : 'headless-no-dom' };
  }

  _compileProgram(vertSrc, fragSrc) {
    const gl = this.gl;
    if (!gl) return null;
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, vertSrc);
    gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
      throw new Error(`WebGL2 VS error: ${gl.getShaderInfoLog(vs)}`);
    }
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fragSrc);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      throw new Error(`WebGL2 FS error: ${gl.getShaderInfoLog(fs)}`);
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`WebGL2 link error: ${gl.getProgramInfoLog(prog)}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return {
      program: prog,
      uniforms: {
        u_texture: gl.getUniformLocation(prog, 'u_texture'),
        u_hasTexture: gl.getUniformLocation(prog, 'u_hasTexture'),
        u_gridRoad: gl.getUniformLocation(prog, 'u_gridRoad'),
        u_paving: gl.getUniformLocation(prog, 'u_paving'),
        u_structure: gl.getUniformLocation(prog, 'u_structure'),
        u_materialLight: gl.getUniformLocation(prog, 'u_materialLight'),
        u_shadowCount: gl.getUniformLocation(prog, 'u_shadowCount'),
        u_roadShadows: gl.getUniformLocation(prog, 'u_roadShadows[0]'),
        u_mvp: gl.getUniformLocation(prog, 'u_mvp'),
        u_normalMat: gl.getUniformLocation(prog, 'u_normalMat'),
        u_sunDir: gl.getUniformLocation(prog, 'u_sunDir'),
        u_lightTint: gl.getUniformLocation(prog, 'u_lightTint'),
        u_twoSided: gl.getUniformLocation(prog, 'u_twoSided'),
        u_fogRange: gl.getUniformLocation(prog, 'u_fogRange'),
        u_fogColor: gl.getUniformLocation(prog, 'u_fogColor'),
        u_styleMode: gl.getUniformLocation(prog, 'u_styleMode'),
        u_objectIdRgb: gl.getUniformLocation(prog, 'u_objectIdRgb'),
      },
    };
  }

  // A-114 / F-172: Пошаговый Async Shader Pre-Warm — компилирует по 1 программе за шаг без фриза кадра
  stepShaderPrewarm() {
    if (!this.gl) {
      return { done: true, compiledNow: 0, totalCompiled: 0, available: false };
    }
    if (this.prewarmIndex >= this.prewarmQueue.length) {
      return { done: true, compiledNow: 0, totalCompiled: this.programs.size, available: true };
    }
    const item = this.prewarmQueue[this.prewarmIndex++];
    if (!this.programs.has(item.id)) {
      const compiled = this._compileProgram(item.vert, item.frag);
      this.programs.set(item.id, compiled);
      this.stats.prewarmedShaders = this.programs.size;
    }
    return {
      done: this.prewarmIndex >= this.prewarmQueue.length,
      compiledId: item.id,
      compiledNow: 1,
      totalCompiled: this.programs.size,
      available: true,
    };
  }

  prewarmAll() {
    while (this.prewarmIndex < this.prewarmQueue.length) {
      const step = this.stepShaderPrewarm();
      if (!step.available) break;
    }
    return { prewarmedShaders: this.programs.size, available: Boolean(this.gl) };
  }

  // Жёсткий Барьер 2 ToolGuard: WebGL2 забирает геометрию ТОЛЬКО через vault.readSealedMesh()!
  uploadSealedMesh(vault, meshHandle) {
    // Всегда проверяем печать ToolGuard ДО обращения к GPU (сырой меш -> мгновенный RC-101!)
    const sealed = vault.readSealedMesh(meshHandle, 'webgl2-renderer');
    const buffers = sealed.buffers || sealed;
    const cached = this.gpuMeshes.get(meshHandle.id);
    if (cached) return cached;

    const { interleaved, vertexCount, triCount } = buildInterleavedVertexBuffer(buffers);
    const vramBytes = interleaved.byteLength;
    let vao = null;
    let vbo = null;

    if (this.gl) {
      const gl = this.gl;
      vao = gl.createVertexArray();
      vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, interleaved, gl.STATIC_DRAW);
      const stride = 12 * 4;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 6 * 4);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 10 * 4);
      gl.bindVertexArray(null);
    }

    const entry = {
      meshId: meshHandle.id,
      vao,
      vbo,
      vertexCount,
      triCount,
      vramBytes,
      // A-77 Upload-and-Drop: CPU-копию не держим в кэше WebGL2
      cpuCopyDropped: this.uploadAndDrop,
    };
    this.gpuMeshes.set(meshHandle.id, entry);
    this.stats.uploadedMeshes = this.gpuMeshes.size;
    this.stats.vramBytesEstimate += vramBytes;
    if (this.uploadAndDrop) this.stats.droppedCpuCopies++;
    return entry;
  }

  uploadSealedTexture(vault, handle) {
    const data = vault.readSealedTexture(handle, 'webgl2-renderer');
    const cached = this.gpuTextures.get(handle.id);
    if (cached) return cached;
    const gl=this.gl, tex=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    const rgba=new Uint8Array(data.pixels.length*4);
    for(let i=0;i<data.pixels.length;i++){const p=data.pixels[i];rgba[i*4]=p&255;rgba[i*4+1]=(p>>>8)&255;rgba[i*4+2]=(p>>>16)&255;rgba[i*4+3]=(p>>>24)&255;}
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,data.width,data.height,0,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.gpuTextures.set(handle.id,tex);
    this.stats.vramBytesEstimate+=Math.ceil(rgba.length*4/3);
    return tex;
  }

  renderScene({ vault, entities = [], camera, bgRgb = [0.07, 0.11, 0.16], stylePreset = 'none', objectIdPass = false, twoSided = false, fog = [0, 0], gridRoad = null, roadShadows = [], night = 0, lightTint = [1, 1, 1], sunDir = this.sunDir, textureByTag = null } = {}) {
    if (!this.gl) {
      return { ok: false, backend: 'unavailable', drawCalls: 0, drawnTris: 0 };
    }
    this.prewarmAll();
    const gl = this.gl;
    const progKey = objectIdPass ? 'object-id' : 'main-lit';
    const progObj = this.programs.get(progKey);

    gl.viewport(0, 0, this.width, this.height);
    gl.enable(gl.DEPTH_TEST);
    if (twoSided) gl.disable(gl.CULL_FACE);
    else gl.enable(gl.CULL_FACE);
    if (objectIdPass) gl.clearColor(0, 0, 0, 1);
    else gl.clearColor(bgRgb[0], bgRgb[1], bgRgb[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(progObj.program);

    const camScene = worldToScene(camera.x, camera.y, camera.h);
    const tgtScene = worldToScene(camera.targetX, camera.targetY, camera.targetH);
    const proj = makePerspective((camera.fovDeg || 60) * Math.PI / 180, this.width / Math.max(1, this.height), 0.1, 500);
    const view = makeLookAt(camScene, tgtScene);
    const vp = mulMat4(proj, view);

    if (!objectIdPass) {
      gl.uniform3f(progObj.uniforms.u_sunDir, sunDir[0], sunDir[1], sunDir[2]);
      gl.uniform3f(progObj.uniforms.u_lightTint, ...lightTint);
      gl.uniform2f(progObj.uniforms.u_materialLight, clamp(night, 0, 1), 0);
      const shadowCount = Math.min(8, Math.floor(roadShadows.length / 3));
      gl.uniform1i(progObj.uniforms.u_shadowCount, shadowCount);
      if (shadowCount) gl.uniform3fv(progObj.uniforms.u_roadShadows, new Float32Array(roadShadows.slice(0, shadowCount * 3)));
      gl.uniform1i(progObj.uniforms.u_twoSided, Number(twoSided));
      gl.uniform3f(progObj.uniforms.u_fogColor, ...bgRgb);
      gl.uniform2f(progObj.uniforms.u_fogRange, ...fog);
      gl.uniform1i(progObj.uniforms.u_styleMode, STYLE_TO_ID[stylePreset] ?? 0);
      gl.uniform1i(progObj.uniforms.u_texture, 0);
    }

    let drawCalls = 0;
    let drawnTris = 0;
    let roadActive, pavingActive, structureActive;
    // Check each distinct seal once per frame, not once per entity sharing an atlas.
    const frameTextures = new Map();
    for (const ent of entities) {
      if (!ent || !ent.mesh) continue;
      // Каждая сущность обязана пройти через vault.readSealedMesh (Барьер 2!)
      const gpu = this.uploadSealedMesh(vault, ent.mesh);
      const pos = worldToScene(ent.x, ent.y, ent.h);
      const yaw = ((ent.yawDeg || 0) * Math.PI) / 180;
      const pitch = ((ent.pitchDeg || 0) * Math.PI) / 180;
      const model = makeModelMatrix(pos[0], pos[1], pos[2], yaw, ent.scale || 1, pitch);
      const mvp = mulMat4(vp, model);

      gl.uniformMatrix4fv(progObj.uniforms.u_mvp, false, mvp);
      if (objectIdPass) {
        const oid = ent.objectId || 1;
        gl.uniform3f(progObj.uniforms.u_objectIdRgb, ((oid & 255) / 255), (((oid >> 8) & 255) / 255), (((oid >> 16) & 255) / 255));
      } else {
        const texture=(textureByTag && Object.hasOwn(textureByTag, ent.tag) ? textureByTag[ent.tag] : ent.texture) || null;
        gl.uniform1i(progObj.uniforms.u_hasTexture, Number(Boolean(texture)));
        if(texture){
          if (!frameTextures.has(texture)) frameTextures.set(texture, this.uploadSealedTexture(vault,texture));
          gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,frameTextures.get(texture));
        }
        const structure = ent.tag === 'building-material' ? 1 : ent.tag === 'floor-material' ? 2 : ent.tag === 'vehicle-material' ? 3 : ent.tag === 'vehicle-lamps' ? 4 : 0;
        if (structure !== structureActive) {
          structureActive = structure;
          gl.uniform1i(progObj.uniforms.u_structure, structure);
        }
        const paving = ent.tag === 'pixel-paving';
        if (paving !== pavingActive) {
          pavingActive = paving;
          gl.uniform1i(progObj.uniforms.u_paving, Number(paving));
        }
        const paintRoad = Boolean(gridRoad && ent.tag === 'grid-road');
        if (paintRoad !== roadActive) {
          roadActive = paintRoad;
          gl.uniform3f(progObj.uniforms.u_gridRoad, ...(paintRoad ? gridRoad : [0, 0, 0]));
        }
        gl.uniformMatrix3fv(progObj.uniforms.u_normalMat, false, makeNormalMat3(yaw, pitch));
      }
      gl.bindVertexArray(gpu.vao);
      gl.drawArrays(gl.TRIANGLES, 0, gpu.vertexCount);
      drawCalls++;
      drawnTris += gpu.triCount;
    }

    gl.bindVertexArray(null);
    this.stats.drawCalls = drawCalls;
    this.stats.drawnTris = drawnTris;
    return {
      ok: true,
      backend: 'webgl2',
      pass: objectIdPass ? 'object-id' : 'main-lit',
      drawCalls,
      drawnTris,
      uploadedMeshes: this.stats.uploadedMeshes,
      vramBytesEstimate: this.stats.vramBytesEstimate,
    };
  }

  dispose() {
    if (this.gl) {
      for (const entry of this.gpuMeshes.values()) {
        if (entry.vbo) this.gl.deleteBuffer(entry.vbo);
        if (entry.vao) this.gl.deleteVertexArray(entry.vao);
      }
      for (const texture of this.gpuTextures.values()) this.gl.deleteTexture(texture);
      for (const p of this.programs.values()) {
        if (p && p.program) this.gl.deleteProgram(p.program);
      }
    }
    this.gpuTextures.clear();
    this.gpuMeshes.clear();
    this.programs.clear();
    this.stats.uploadedMeshes = 0;
    this.stats.vramBytesEstimate = 0;
  }

  getStats() {
    return { ...this.stats, width: this.width, height: this.height, shaderSources: ['WEBGL2_VERT_MAIN', 'WEBGL2_FRAG_MAIN', 'WEBGL2_VERT_OBJECT_ID', 'WEBGL2_FRAG_OBJECT_ID'] };
  }
}

// Фабрика легковесного тестового WebGL2-контекста для headless-верификации без DOM (проверяет порядок вызовов и GLSL 300 es!)
export function createHeadlessWebGL2Context() {
  let nextId = 1;
  const log = { shaders: 0, programs: 0, buffers: 0, vaos: 0, drawCalls: 0, uploadedBytes: 0, lastStyleMode: 0 };
  return {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    ARRAY_BUFFER: 0x8892,
    STATIC_DRAW: 0x88e4,
    FLOAT: 0x1406,
    TRIANGLES: 0x0004,
    TEXTURE0: 0x84c0, TEXTURE_2D: 0x0de1, RGBA: 0x1908, UNSIGNED_BYTE: 0x1401,
    TEXTURE_WRAP_S: 0x2802, TEXTURE_WRAP_T: 0x2803, CLAMP_TO_EDGE: 0x812f,
    TEXTURE_MAG_FILTER: 0x2800, TEXTURE_MIN_FILTER: 0x2801, LINEAR: 0x2601, LINEAR_MIPMAP_LINEAR: 0x2703, UNPACK_ALIGNMENT: 0x0cf5,
    DEPTH_TEST: 0x0b71,
    CULL_FACE: 0x0b44,
    COLOR_BUFFER_BIT: 0x4000,
    DEPTH_BUFFER_BIT: 0x0100,
    __log: log,
    getExtension: () => ({ COMPLETION_STATUS_KHR: 0x91b1 }),
    createShader: (type) => ({ id: nextId++, type, src: '' }),
    shaderSource: (sh, src) => { sh.src = src; },
    compileShader: (sh) => {
      if (!sh.src.startsWith('#version 300 es')) throw new Error('Shader must start with #version 300 es');
      log.shaders++;
    },
    getShaderParameter: () => true,
    getShaderInfoLog: () => '',
    createProgram: () => ({ id: nextId++, shaders: [] }),
    attachShader: (p, sh) => { p.shaders.push(sh); },
    linkProgram: () => { log.programs++; },
    getProgramParameter: () => true,
    getProgramInfoLog: () => '',
    deleteShader: () => {},
    deleteProgram: () => {},
    getUniformLocation: (_p, name) => ({ name }),
    createVertexArray: () => { log.vaos++; return { id: nextId++ }; },
    deleteVertexArray: () => {},
    bindVertexArray: () => {},
    createTexture: () => ({ id: nextId++ }), deleteTexture: () => {}, activeTexture: () => {}, bindTexture: () => {}, pixelStorei: () => {}, texImage2D: () => {}, texParameteri: () => {}, generateMipmap: () => {},
    createBuffer: () => { log.buffers++; return { id: nextId++ }; },
    deleteBuffer: () => {},
    bindBuffer: () => {},
    bufferData: (_t, data) => { log.uploadedBytes += data.byteLength || 0; },
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    viewport: () => {},
    disable: () => {},
    enable: () => {},
    clearColor: () => {},
    clear: () => {},
    useProgram: () => {},
    uniform2f: () => {},
    uniform3f: () => {},
    uniform3fv: () => {},
    uniform1i: (loc, v) => { if (loc && loc.name === 'u_styleMode') log.lastStyleMode = clamp(v | 0, 0, 5); },
    uniformMatrix4fv: () => {},
    uniformMatrix3fv: () => {},
    drawArrays: () => { log.drawCalls++; },
  };
}
