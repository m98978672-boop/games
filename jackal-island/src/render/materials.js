// Шейдеры: блоки из текстурного массива, персонажи с цветом вершин.
import { buildTextureArray, TILE } from './textures.js';

const THREE = window.THREE;

export function createTextureArray() {
  const { data, layers } = buildTextureArray();
  const tex = new THREE.DataArrayTexture(data, TILE, TILE, layers);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Общие для всех материалов параметры освещения и тумана.
export function createUniforms() {
  return {
    uDay: { value: 1 },
    uSkyTint: { value: new THREE.Color(1, 1, 1) },
    uFogColor: { value: new THREE.Color(0.6, 0.75, 0.95) },
    uFogNear: { value: 80 },
    uFogFar: { value: 140 },
    uTime: { value: 0 },
    uBrightness: { value: 0 },
  };
}

const LIGHT_CHUNK = /* glsl */`
  uniform float uDay;
  uniform vec3 uSkyTint;
  uniform float uBrightness;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  float lightCurve(float l) { return l / (3.2 - 2.2 * l); }
  vec3 lightColor(float sky, float block) {
    vec3 s = uSkyTint * lightCurve(sky) * uDay;
    vec3 b = vec3(1.0, 0.84, 0.62) * lightCurve(block);
    vec3 l = max(s, b) + 0.06 + uBrightness;
    return min(l, vec3(1.08));
  }
`;

const CHUNK_VERT = /* glsl */`
  attribute vec3 aUv;
  attribute vec3 aLight;
  uniform float uTime;
  varying vec3 vUv;
  varying vec3 vLight;
  varying float vDist;
  varying float vPhase;
  void main() {
    vUv = aUv;
    vLight = aLight;
    vec4 world = modelMatrix * vec4(position, 1.0);
    // Фаза анимации у каждой клетки своя, чтобы костры не мигали хором.
    vPhase = floor(world.x + 0.001) * 1.7 + floor(world.z + 0.001) * 2.9;
    #ifdef WATER
      if (fract(world.y + 0.001) > 0.5) world.y += sin(uTime * 1.7 + world.x * 0.9 + world.z * 0.7) * 0.045 - 0.03;
    #endif
    vec4 mv = viewMatrix * world;
    vDist = length(world.xyz - cameraPosition);
    gl_Position = projectionMatrix * mv;
  }
`;

const CHUNK_FRAG = /* glsl */`
  precision highp sampler2DArray;
  uniform sampler2DArray map;
  uniform float uTime;
  uniform float uOpacity;
  varying vec3 vUv;
  varying vec3 vLight;
  varying float vDist;
  varying float vPhase;
  ${LIGHT_CHUNK}
  void main() {
    float layer = floor(vUv.z + 0.5);
    // Слои от 1000 — анимированные: четыре кадра подряд.
    if (layer > 999.0) layer = layer - 1000.0 + floor(mod(uTime * 9.0 + floor(vPhase + 0.5), 4.0));
    #ifdef WATER
      vec2 p = vUv.xy + vec2(uTime * 0.035, uTime * 0.02);
      vec4 tex = textureGrad(map, vec3(fract(p), layer), dFdx(p), dFdy(p));
      tex.a = 0.72;
    #else
      vec4 tex = texture(map, vec3(vUv.xy, layer));
      #ifdef OVERLAY
        // Трещины при добыче остаются полупрозрачными.
        if (tex.a < 0.05) discard;
      #else
        if (tex.a < 0.45) discard;
        tex.a = 1.0;
      #endif
    #endif
    vec3 color = tex.rgb * lightColor(vLight.x, vLight.y) * vLight.z;
    float fog = smoothstep(uFogNear, uFogFar, vDist);
    gl_FragColor = vec4(mix(color, uFogColor, fog), tex.a * uOpacity);
  }
`;

export function chunkMaterials(map, shared) {
  const solid = new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: map }, uOpacity: { value: 1 } },
    vertexShader: CHUNK_VERT,
    fragmentShader: CHUNK_FRAG,
  });
  const water = new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: map }, uOpacity: { value: 1 } },
    vertexShader: CHUNK_VERT,
    fragmentShader: CHUNK_FRAG,
    defines: { WATER: 1 },
    transparent: true,
    side: THREE.DoubleSide,
  });
  return { solid, water };
}

const MODEL_VERT = /* glsl */`
  attribute vec3 color;
  varying vec3 vColor;
  varying float vDist;
  void main() {
    vColor = color;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vDist = length(world.xyz - cameraPosition);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const MODEL_FRAG = /* glsl */`
  uniform float uSky;
  uniform float uGlow;
  uniform float uFlash;
  uniform float uGlowing;
  uniform float uAlpha;
  varying vec3 vColor;
  varying float vDist;
  ${LIGHT_CHUNK}
  void main() {
    vec3 color = vColor * mix(lightColor(uSky, uGlow), vec3(1.0), uGlowing);
    color = mix(color, vec3(1.0, 0.15, 0.1), uFlash);
    float fog = smoothstep(uFogNear, uFogFar, vDist);
    gl_FragColor = vec4(mix(color, uFogColor, fog), uAlpha);
  }
`;

export function modelMaterial(shared, { fog = true, alpha = 1 } = {}) {
  const uniforms = { ...shared, uSky: { value: 1 }, uGlow: { value: 0 }, uFlash: { value: 0 }, uGlowing: { value: 0 }, uAlpha: { value: alpha } };
  if (!fog) {
    uniforms.uFogNear = { value: 1e4 };
    uniforms.uFogFar = { value: 2e4 };
  }
  return new THREE.ShaderMaterial({ uniforms, vertexShader: MODEL_VERT, fragmentShader: MODEL_FRAG, transparent: alpha < 1, depthWrite: alpha >= 1 });
}
