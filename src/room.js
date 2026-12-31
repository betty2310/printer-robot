import * as THREE from 'three'
import { canvasTexture } from './materials.js'

// The office corner from the video: grey carpet, white wall, frosted glass, paper boxes.
export function buildRoom(scene) {
  const wall = new THREE.Color('#d4d3ce')
  scene.background = wall.clone()
  scene.fog = new THREE.Fog(wall.clone(), 9, 17)

  // Carpet tiles, 50 cm each. Neighbours are laid a quarter turn apart, as
  // fitters do, so the pile runs the other way and catches the light differently.
  const TILES = 4
  const pile = (g, w, h, shade) => {
    const t = w / TILES
    for (let i = 0; i < TILES; i++) for (let j = 0; j < TILES; j++) {
      const turned = (i + j) % 2
      g.fillStyle = shade(turned ? 0.455 : 0.44)
      g.fillRect(i * t, j * t, t, t)
      for (let n = 0; n < 9000; n++) {
        const long = 2 + Math.random() * 4
        g.fillStyle = shade(0.27 + Math.random() * 0.36, 0.55)
        g.fillRect(i * t + Math.random() * (t - 5), j * t + Math.random() * (t - 5), turned ? long : 2.2, turned ? 2.2 : long)
      }
      g.strokeStyle = shade(0.3, 0.3)
      g.lineWidth = 1
      g.strokeRect(i * t, j * t, t, t)
    }
  }
  const carpet = canvasTexture(1024, 1024, (g, w, h) => pile(g, w, h, (k, a = 1) => `rgba(${k * 250},${k * 255},${k * 262},${a})`))
  const carpetBump = canvasTexture(1024, 1024, (g, w, h) => pile(g, w, h, (k, a = 1) => `rgba(${k * 400},${k * 400},${k * 400},${a})`))
  carpetBump.colorSpace = THREE.NoColorSpace
  for (const t of [carpet, carpetBump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(12, 12)
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: carpet, bumpMap: carpetBump, bumpScale: 2.5, roughness: 1 }))
  floor.receiveShadow = true
  scene.add(floor)

  const paint = []
  const flat = (color, roughness = 0.9) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness })
    paint.push(m)
    return m
  }
  const walls = new THREE.Group()
  scene.add(walls)
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    walls.add(m)
    return m
  }
  const back = -2.35
  add(new THREE.BoxGeometry(24, 6, 0.1), flat('#dcdbd6'), 0, 3, back - 0.05).castShadow = false
  add(new THREE.BoxGeometry(24, 0.11, 0.03), flat('#c5c3bd'), 0, 0.055, back + 0.015).castShadow = false

  // frosted glass partition with clear stripes
  const frost = canvasTexture(64, 512, (g, w, h) => {
    g.fillStyle = '#c3d0cf'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#9fb0b0'
    for (const y of [250, 262, 292, 304]) g.fillRect(0, y, w, 5)
  })
  const glass = new THREE.MeshStandardMaterial({ map: frost, roughness: 0.28 })
  const frame = flat('#2c3135', 0.5)
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(1.28, 2.7, 0.02), glass, -1.95 - i * 1.32, 1.35, back + 0.09).castShadow = false
  for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.04, 2.76, 0.07), frame, -1.29 - i * 1.32, 1.38, back + 0.09)

  // A4 paper boxes
  const label = canvasTexture(420, 300, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, w, h)
    sky.addColorStop(0, '#1b9ec4')
    sky.addColorStop(1, '#1d3f9c')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#fff'
    g.font = '700 190px "Istok Web", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('A4', w / 2, h / 2 + 6)
    g.fillStyle = 'rgba(255,255,255,.85)'
    g.font = '400 27px "Istok Web", sans-serif'
    g.fillText('robot food, 80 g/m²', w / 2, h - 28)
  })
  const wrap = new THREE.MeshStandardMaterial({ map: label, roughness: 0.4 })
  const plain = flat('#2088b4', 0.45)
  const ream = new THREE.BoxGeometry(0.297, 0.21, 0.24)
  for (const [x, y, z, r] of [[1.3, 0.105, -1.75, 0.35], [1.66, 0.105, -1.85, -0.12], [1.46, 0.315, -1.82, 0.1]]) {
    const m = add(ream, [plain, plain, plain, plain, wrap, plain], x, y, z)
    m.rotation.y = r
  }

  const sun = new THREE.DirectionalLight('#fff1dc', 2.5)
  sun.position.set(-3.2, 5.2, 4.2)
  sun.target.position.set(0, 0.6, 0)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.8, bottom: -2.4, near: 1, far: 13 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.012
  sun.shadow.radius = 6
  scene.add(sun, sun.target)
  const rim = new THREE.DirectionalLight('#d5e3ff', 0.8)
  rim.position.set(3, 3, -2)
  scene.add(rim)

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#35d6ff', transparent: true, opacity: 0, depthWrite: false }))
  ring.position.y = 0.006
  scene.add(ring)

  // When the robot wakes, only the room gets darker, so its lights stand out.
  const backdrop = [floor.material, glass, ...paint]
  for (const m of backdrop) m.userData.base = m.color.clone()

  const base = wall.clone()
  const dark = new THREE.Color('#6d747c')
  return {
    floor,
    dim(k) {
      sun.intensity = 2.15 - 0.25 * k
      rim.intensity = 0.8 + 1.6 * k
      for (const m of backdrop) m.color.setScalar(1 - 0.42 * k).multiply(m.userData.base)
      scene.environmentIntensity = 0.5 - 0.1 * k
      scene.background.copy(base).lerp(dark, k)
      scene.fog.color.copy(scene.background)
    },
    ping(p) {
      ring.position.set(p.x, 0.006, p.z)
      ring.material.opacity = 1
      ring.scale.setScalar(1)
    },
    update(dt, camera) {
      walls.visible = camera.position.z > back + 0.2 // never block the view from behind

      if (ring.material.opacity <= 0) return
      ring.material.opacity = Math.max(0, ring.material.opacity - dt * 0.9)
      ring.scale.multiplyScalar(1 + dt * 1.2)
    },
  }
}
