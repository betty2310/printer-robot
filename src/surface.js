import * as THREE from 'three'

// Surface detail without image files or UV maps. Every material gets a solid
// 3D noise that is read at the part's own coordinates (millimetres), so the
// pattern is fixed to the part and moves with it:
//   grain  - the moulded texture of the plastic, as fine bumps, seen close up
//   smudge - soft patches where the surface is a little shinier or duller
//   tint   - very slight unevenness of the colour
// `stretch` squeezes the noise along an axis, for brushed metal or wood.
const HEAD_VERTEX = /* glsl */ `
varying vec3 vSurfacePos;
`
const HEAD_FRAGMENT = /* glsl */ `
varying vec3 vSurfacePos;
uniform mat3 normalMatrix;
uniform vec4 uSurface; // cells per mm, bump height, smudge, tint
uniform vec3 uStretch;
float surfaceHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float surfaceNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(surfaceHash(i), surfaceHash(i + vec3(1, 0, 0)), f.x), mix(surfaceHash(i + vec3(0, 1, 0)), surfaceHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(surfaceHash(i + vec3(0, 0, 1)), surfaceHash(i + vec3(1, 0, 1)), f.x), mix(surfaceHash(i + vec3(0, 1, 1)), surfaceHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float surfaceHeight(vec3 p) {
  return surfaceNoise(p) + 0.5 * surfaceNoise(p * 2.17 + 5.3);
}
`
const COLOR = /* glsl */ `
vec3 surfaceWide = vSurfacePos * uStretch;
float surfacePatch = 0.6 * surfaceNoise(surfaceWide * 0.012) + 0.4 * surfaceNoise(surfaceWide * 0.041 + 7.0) - 0.5;
diffuseColor.rgb *= 1.0 + 2.0 * uSurface.w * surfacePatch;
`
const ROUGHNESS = /* glsl */ `
roughnessFactor = clamp(roughnessFactor + 2.0 * uSurface.z * surfacePatch, 0.03, 1.0);
`
// The grain is finer than a pixel from across the room, where it would only
// shimmer, so it fades out with distance.
const NORMAL = /* glsl */ `
vec3 surfaceFine = surfaceWide * uSurface.x;
float surfaceNear = 1.0 - smoothstep(0.3, 0.8, length(fwidth(surfaceFine)));
if (surfaceNear > 0.0 && uSurface.y > 0.0) {
  const float e = 0.12;
  float h = surfaceHeight(surfaceFine);
  vec3 slope = vec3(surfaceHeight(surfaceFine + vec3(e, 0, 0)), surfaceHeight(surfaceFine + vec3(0, e, 0)), surfaceHeight(surfaceFine + vec3(0, 0, e))) - h;
  vec3 push = normalMatrix * (slope * uStretch) / length(normalMatrix[0]);
  push -= normal * dot(normal, push);
  normal = normalize(normal - push * (uSurface.y * surfaceNear / e));
}
`

function inject(shader) {
  shader.uniforms.uSurface = { value: this.userData.surface }
  shader.uniforms.uStretch = { value: this.userData.stretch }
  shader.vertexShader = HEAD_VERTEX + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurfacePos = position;')
  shader.fragmentShader = HEAD_FRAGMENT + shader.fragmentShader
    .replace('#include <color_fragment>', '#include <color_fragment>' + COLOR)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + ROUGHNESS)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + NORMAL)
}

export function surface(material, { grain = 2.4, bump = 0.35, smudge = 0.06, tint = 0.03, stretch = [1, 1, 1] } = {}) {
  material.userData.surface = new THREE.Vector4(1 / grain, bump, smudge, tint)
  material.userData.stretch = new THREE.Vector3(...stretch)
  material.onBeforeCompile = inject
  material.customProgramCacheKey = () => 'surface'
  return material
}

// A copy that keeps the surface detail, which Material.clone() alone would drop.
export function cloneSurface(material) {
  const copy = material.clone()
  if (material.userData.surface) {
    copy.userData.surface = material.userData.surface
    copy.userData.stretch = material.userData.stretch
    copy.onBeforeCompile = inject
    copy.customProgramCacheKey = material.customProgramCacheKey
  }
  return copy
}
