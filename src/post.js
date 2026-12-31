import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { AOPass } from './ao.js'

// The picture is drawn in high dynamic range first, so that lamps can be many
// times brighter than white plastic. Whatever is brighter than white then
// spills a soft glow around itself, and only at the end are the colours
// squeezed into what a screen can show. Before the glow, corners and gaps are
// darkened a little (see ao.js).
export function makePost(renderer, scene, camera) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, target)
  const ao = new AOPass(scene, camera)
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.36, 0.45, 1.2)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(ao)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  return {
    ao,
    bloom,
    resize(w, h, pixelRatio) {
      composer.setPixelRatio(pixelRatio)
      composer.setSize(w, h)
    },
    render() {
      composer.render()
    },
  }
}
