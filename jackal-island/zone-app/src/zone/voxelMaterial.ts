import * as THREE from "three";
import { TEX_NAMES, textureData } from "./blockTextures";

export interface VoxelUniforms {
  uTex: { value: THREE.DataArrayTexture };
  uTime: { value: number };
  /** colour × strength of baked lamp light */
  uLamp: { value: THREE.Color };
  /** brightness of self-lit blocks */
  uGlow: { value: number };
  /** ambient light that still reaches completely dark interiors */
  uDark: { value: number };
  [name: string]: THREE.IUniform;
}

type Mode = "solid" | "cutout" | "water";

const VERTEX = /* glsl */ `
#include <common>
attribute vec4 uvl;
attribute vec4 lum;
varying vec3 vUvl;
varying vec4 vLum;
uniform float uTime;`;

const VERTEX_BODY = (mode: Mode) => /* glsl */ `
#include <begin_vertex>
vUvl = vec3( uvl.xy / 16.0, uvl.z );
vLum = lum;
${mode === "water" ? "vUvl.xy = position.xz;" : ""}
${
  mode === "cutout"
    ? `if ( uvl.w > 0.5 ) {
  float gust = 0.55 + 0.45 * sin( uTime * 0.5 + position.x * 0.05 );
  transformed.x += sin( uTime * 1.9 + position.x * 0.8 + position.z * 0.6 ) * 0.09 * vUvl.y * gust;
  transformed.z += cos( uTime * 1.5 + position.z * 0.7 ) * 0.06 * vUvl.y * gust;
}`
    : ""
}`;

const FRAGMENT = /* glsl */ `
#include <common>
uniform sampler2DArray uTex;
uniform float uTime;
varying vec3 vUvl;
varying vec4 vLum;
// crisp texels up close, properly filtered ones far away
vec4 voxelTexel() {
  vec2 t = vUvl.xy * 16.0;
  vec2 w = max( fwidth( t ), vec2( 1e-4 ) );
  vec2 seam = floor( t + 0.5 );
  vec2 s = seam + clamp( ( t - seam ) / w, -0.5, 0.5 );
  return textureGrad( uTex, vec3( s / 16.0, vUvl.z ), dFdx( vUvl.xy ), dFdy( vUvl.xy ) );
}`;

const TEXEL: Record<Mode, string> = {
  solid: /* glsl */ `diffuseColor.rgb *= voxelTexel().rgb;`,
  cutout: /* glsl */ `
vec4 texel = voxelTexel();
if ( texel.a < 0.1 ) discard;
diffuseColor.rgb *= texel.rgb;
diffuseColor.a = texel.a;`,
  water: /* glsl */ `
vec2 drift = vUvl.xy + vec2( uTime * 0.05, uTime * 0.03 );
vec3 a = texture( uTex, vec3( floor( drift * 8.0 ) / 8.0 + 0.03, vUvl.z ) ).rgb;
vec3 b = texture( uTex, vec3( vUvl.xy * 0.25 - vec2( uTime * 0.012, uTime * 0.02 ), vUvl.z ) ).rgb;
float glint = smoothstep( 0.93, 1.0, sin( floor( drift.x * 2.0 ) * 1.7 + uTime ) * sin( floor( drift.y * 2.0 ) * 2.3 - uTime * 0.7 ) );
diffuseColor.rgb *= mix( a, b, 0.5 ) * 1.1 + glint * 0.12;`,
};

function patch(m: THREE.Material, mode: Mode, uniforms: VoxelUniforms) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", VERTEX).replace("#include <begin_vertex>", VERTEX_BODY(mode));
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `${FRAGMENT}\nuniform vec3 uLamp;\nuniform float uGlow;\nuniform float uDark;`)
      .replace("#include <map_fragment>", TEXEL[mode])
      .replace(
        "#include <aomap_fragment>",
        /* glsl */ `
float cornerAo = mix( 0.42, 1.0, vLum.x );
reflectedLight.directDiffuse *= smoothstep( 0.2, 0.75, vLum.y ) * mix( 0.72, 1.0, vLum.x );
reflectedLight.indirectDiffuse *= cornerAo * mix( uDark, 1.0, vLum.y * vLum.y );
totalEmissiveRadiance += diffuseColor.rgb * ( uLamp * vLum.z * vLum.z * cornerAo + vLum.w * uGlow );`,
      );
  };
  m.customProgramCacheKey = () => `voxel-${mode}`;
  return m;
}

/** One texture array shared by three materials: opaque blocks, cut-outs and water. */
export function createVoxelMaterials() {
  const tex = new THREE.DataArrayTexture(textureData().data, 16, 16, TEX_NAMES.length);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  const uniforms: VoxelUniforms = {
    uTex: { value: tex },
    uTime: { value: 0 },
    uLamp: { value: new THREE.Color(1, 0.7, 0.4) },
    uGlow: { value: 1 },
    uDark: { value: 0.12 },
  };

  const solid = patch(new THREE.MeshLambertMaterial(), "solid", uniforms);
  // alpha-to-coverage keeps distant trusses and fences half transparent instead of flickering
  const cutout = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true }), "cutout", uniforms);
  const water = patch(new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.82 }), "water", uniforms);

  // cut-outs throw shadows with holes
  const cutoutDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  cutoutDepth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", VERTEX).replace("#include <begin_vertex>", VERTEX_BODY("solid"));
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", FRAGMENT)
      .replace("#include <map_fragment>", "if ( texture( uTex, vUvl ).a < 0.3 ) discard;");
  };
  cutoutDepth.customProgramCacheKey = () => "voxel-depth";

  return {
    solid,
    cutout,
    water,
    cutoutDepth,
    uniforms,
    dispose() {
      tex.dispose();
      [solid, cutout, water, cutoutDepth].forEach((m) => m.dispose());
    },
  };
}
