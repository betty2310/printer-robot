import * as THREE from 'three'
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// Ambient occlusion: corners, gaps and the floor under the boots get less light
// from the room than open surfaces do. For every pixel this looks at the depth
// of the pixels around it and darkens it by how much nearby geometry rises
// above its own surface. Worked out at half size, smoothed, then multiplied in.
const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`
const READ = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uProjInv;
varying vec2 vUv;
vec3 viewAt(vec2 uv) {
  vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).x * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
`
const AO = /* glsl */ `
#define SAMPLES 12
const float ORDER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
uniform sampler2D tNormal;
uniform float uRadius;
uniform float uScale; // radius of one metre at one metre away, as a fraction of the picture height
uniform float uAspect;
void main() {
  float depth = texture2D(tDepth, vUv).x;
  if (depth >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewAt(vUv);
  vec3 N = normalize(texture2D(tNormal, vUv).xyz * 2.0 - 1.0);
  float reach = min(uRadius * uScale / -P.z, 0.2);
  // Each pixel of a 4 x 4 block turns the sampling pattern by a different
  // angle. The blur that follows averages exactly such blocks, so the grain
  // cancels and it is as if every pixel had taken sixteen times the samples.
  ivec2 cell = ivec2(mod(gl_FragCoord.xy, 4.0));
  float turn = 6.2831853 * (ORDER[cell.x + 4 * cell.y] + 0.5) / 16.0;
  float nudge = ORDER[cell.y + 4 * cell.x] / 16.0;
  float r2 = uRadius * uRadius;
  float sum = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float k = (float(i) + nudge) / float(SAMPLES);
    float a = turn + float(i) * 2.3999632;
    vec2 uv = vUv + vec2(cos(a) / uAspect, sin(a)) * reach * sqrt(k);
    vec3 v = viewAt(uv) - P;
    float vv = dot(v, v);
    float f = max(r2 - vv, 0.0);
    sum += f * f * f * max((dot(v, N) - 0.003 - 0.0025 * -P.z) / (vv + 0.0002), 0.0);
  }
  float ao = max(0.0, 1.0 - sum * 5.0 / (r2 * r2 * r2 * float(SAMPLES)));
  gl_FragColor = vec4(ao, 0.0, 0.0, 1.0);
}
`
// Smooths the grainy result along one direction without bleeding over edges.
const BLUR = /* glsl */ `
uniform sampler2D tAO;
uniform vec2 uStep;
void main() {
  float z = viewAt(vUv).z;
  float sum = 0.0;
  float weight = 0.0;
  for (int i = -3; i <= 3; i++) {
    vec2 uv = vUv + uStep * float(i);
    float w = (4.0 - abs(float(i))) * max(0.0, 1.0 - abs(viewAt(uv).z - z) * 25.0);
    sum += texture2D(tAO, uv).r * w;
    weight += w;
  }
  gl_FragColor = vec4(weight > 0.0 ? sum / weight : texture2D(tAO, vUv).r, 0.0, 0.0, 1.0);
}
`
// Lamps are not darkened: they make their own light.
const MIX = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tAO;
uniform float uStrength;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tColor, vUv);
  float ao = mix(1.0, texture2D(tAO, vUv).r, uStrength);
  float lamp = smoothstep(0.9, 1.8, max(c.r, max(c.g, c.b)));
  gl_FragColor = vec4(c.rgb * mix(ao, 1.0, lamp), c.a);
}
`

export class AOPass extends Pass {
  constructor(scene, camera, { radius = 0.085, strength = 0.5 } = {}) {
    super()
    this.scene = scene
    this.camera = camera
    this.normals = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1) })
    const half = () => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
    this.a = half()
    this.b = half()
    this.normalMaterial = new THREE.MeshNormalMaterial()
    const shared = { tDepth: { value: this.normals.depthTexture }, uProjInv: { value: camera.projectionMatrixInverse } }
    const shader = (fragment, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: fragment, uniforms: { ...shared, ...uniforms }, depthTest: false, depthWrite: false })
    this.ao = shader(READ + AO, { tNormal: { value: this.normals.texture }, uRadius: { value: radius }, uScale: { value: 1 }, uAspect: { value: 1 } })
    this.blur = shader(READ + BLUR, { tAO: { value: null }, uStep: { value: new THREE.Vector2() } })
    this.mix = shader(MIX, { tColor: { value: null }, tAO: { value: this.a.texture }, uStrength: { value: strength } })
    this.quad = new FullScreenQuad()
    this.black = new THREE.Color(0, 0, 0)
    this.was = new THREE.Color()
  }

  setSize(w, h) {
    this.normals.setSize(w, h)
    this.a.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    this.b.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
  }

  draw(renderer, material, target) {
    this.quad.material = material
    renderer.setRenderTarget(target)
    this.quad.render(renderer)
  }

  render(renderer, writeBuffer, readBuffer) {
    const { scene, camera } = this
    // Normals and depth of everything, without redoing the shadows.
    const { background, overrideMaterial } = scene
    const shadows = renderer.shadowMap.autoUpdate
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(this.was)
    scene.background = null
    scene.overrideMaterial = this.normalMaterial
    renderer.shadowMap.autoUpdate = false
    renderer.setClearColor(this.black, 0)
    renderer.setRenderTarget(this.normals)
    renderer.clear()
    renderer.render(scene, camera)
    scene.background = background
    scene.overrideMaterial = overrideMaterial
    renderer.shadowMap.autoUpdate = shadows
    renderer.setClearColor(this.was, alpha)

    this.ao.uniforms.uScale.value = camera.projectionMatrix.elements[5] / 2
    this.ao.uniforms.uAspect.value = this.a.width / this.a.height
    this.draw(renderer, this.ao, this.a)
    this.blur.uniforms.tAO.value = this.a.texture
    this.blur.uniforms.uStep.value.set(1 / this.a.width, 0)
    this.draw(renderer, this.blur, this.b)
    this.blur.uniforms.tAO.value = this.b.texture
    this.blur.uniforms.uStep.value.set(0, 1 / this.a.height)
    this.draw(renderer, this.blur, this.a)
    this.mix.uniforms.tColor.value = readBuffer.texture
    this.draw(renderer, this.mix, this.renderToScreen ? null : writeBuffer)
  }

  dispose() {
    for (const x of [this.normals, this.a, this.b, this.normalMaterial, this.ao, this.blur, this.mix, this.quad]) x.dispose()
  }
}
