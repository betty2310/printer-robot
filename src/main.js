import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import '@fontsource/istok-web/400.css'
import '@fontsource/istok-web/700.css'
import './style.css'
import { Builder } from './builder.js'
import { buildModel } from './model.js'
import { M } from './materials.js'
import { Rig, poseAt, stability, CENTER, CLUNKS } from './rig.js'
import { Walker } from './walker.js'
import { Paper } from './paper.js'
import { Face } from './face.js'
import { buildRoom } from './room.js'
import * as sound from './sound.js'
import { worstOverlaps } from './clearance.js'

const $ = (id) => document.getElementById(id)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const DURATION = 13 // seconds

await Promise.all([document.fonts.load('400 20px "Istok Web"'), document.fonts.load('700 20px "Istok Web"')])

// ------------------------------------------------------------------ stage
const renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.NeutralToneMapping
const scene = new THREE.Scene()
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40)
const controls = new OrbitControls(camera, renderer.domElement)
Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, enablePan: false, minPolarAngle: 0.5, maxPolarAngle: 1.54, minDistance: 1.6, maxDistance: 9, rotateSpeed: 0.7 })
const room = buildRoom(scene)

// ------------------------------------------------------------------ robot
const root = new THREE.Group()
root.scale.setScalar(0.001) // model is in millimetres
scene.add(root)
const face = new Face()
const { parts, screen, drumGlow } = buildModel(new Builder(root), face.texture)
const rig = new Rig(parts)
let shake = 0
const walker = new Walker(rig, () => {
  sound.stomp()
  shake = 0.6
})
const paper = new Paper(scene)
const chestLight = new THREE.PointLight('#4fd8ff', 0, 0.42, 1.2)
parts.drum.inner.add(chestLight)
chestLight.position.set(0, 836, -270)

// ------------------------------------------------------------------ state
let t = 0 // 0 printer, 1 robot
let dir = 0 // which way it is folding
let speed = 1
let act = null
let pose = poseAt(0)
let time = 0
let foldWhenHome = false

const STAGES = [
  [0, 'Waking up', 'The touchscreen turns on'],
  [0.03, 'Bypass tray 5 swings back', 'One hinge, three quarters of a turn'],
  [0.15, 'Trays 1 and 2 unfold', 'Tray 1 is the thigh, tray 2 is the shin'],
  [0.27, 'Document feeder splits', 'Each half lifts up to become an arm'],
  [0.43, 'Cabinet closes into boots', 'The door half slides over the back half'],
  [0.52, 'Side column crosses over', 'Now the chest has a pillar on each side'],
  [0.62, 'Body slides shut', 'The front moves back 25 cm over the rear'],
  [0.72, 'Waist pulls in', 'Side covers slide 6 cm toward the middle'],
  [0.76, 'Head swings up', 'The touchscreen becomes the face'],
  [0.87, 'Hands and power core', 'The imaging drum lights up'],
]

function start() {
  sound.unlock()
  sound.beep()
  drift = true
  if (dir) dir = -dir
  else if (t < 0.5) dir = 1
  else if (walker.busy || act) {
    foldWhenHome = true
    act = null
    walker.stop()
  } else dir = -1
}

function doAct(name) {
  sound.unlock()
  if (t < 1) return
  if (name === 'walk') {
    if (walker.goals.length) return walker.stop()
    act = null
    const loop = []
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI * 2
      loop.push({ x: 720 * Math.sin(a), z: -150 + 640 * (1 - Math.cos(a)) })
    }
    walker.go([...loop, { face: 0 }])
  } else act = { name, t: 0, shots: 0 }
}

const pulse = (x, len, edge) => clamp(Math.min(x, len - x) / edge, 0, 1) ** 2 * (3 - 2 * clamp(Math.min(x, len - x) / edge, 0, 1))
const LENGTH = { wave: 3.4, blast: 4.2, dance: 6.4 }
const TUNE = [262, 330, 392, 523, 392, 330, 440, 523, 349, 440, 523, 698, 392, 494, 587, 784]

// Layers an action over the standing pose.
function applyAct(P, dt) {
  if (!act) return
  act.t += dt
  const { name } = act
  const x = act.t
  const w = pulse(x, LENGTH[name], name === 'dance' ? 0.5 : 0.7)
  if (name === 'wave') {
    P.armR.out += w * (128 + 13 * Math.sin(x * 9))
    P.armR.elbow += w * 6
    P.armR.fore += w * -50
    P.armR.curl *= 1 - w
    P.look = -0.25 * w
    P.sway += 18 * w
  } else if (name === 'blast') {
    const n = 9
    const next = 0.95 + act.shots * 0.26
    if (act.shots < n && x > next) {
      act.shots++
      act.kick = 1
      fire()
    }
    act.kick = (act.kick ?? 0) * Math.exp(-dt * 11)
    P.armR.flex += w * (90 - act.kick * 5)
    P.armR.elbow += w * (-P.armR.elbow + act.kick * 6)
    P.armR.out -= w * 9
    P.armR.fore += w * 28
    P.armL.flex += w * 26
    P.armL.elbow += w * 46
    P.lean += w * 0.03
    P.rise -= w * 26
    P.nod += w * 0.06
  } else {
    const beat = x * Math.PI * 2 * 1.25
    if (Math.floor(x * 5) !== act.beat && x < LENGTH.dance - 0.4) {
      act.beat = Math.floor(x * 5)
      sound.note(TUNE[act.beat % TUNE.length])
    }
    P.rise -= w * (17 + 17 * Math.cos(beat * 2))
    P.sway += w * 55 * Math.sin(beat)
    P.turn += w * 0.13 * Math.sin(beat)
    P.look = -0.3 * w * Math.sin(beat)
    P.nod += w * 0.08 * Math.cos(beat * 2)
    for (const [k, s] of [['armL', -1], ['armR', 1]]) {
      P[k].out += w * (62 + 48 * s * Math.sin(beat))
      P[k].elbow += w * 34
      P[k].flex += w * 18
    }
  }
  if (x >= LENGTH[name]) act = null
}

function fire() {
  root.updateMatrixWorld(true)
  const inner = parts.foreR.inner.matrixWorld
  const pos = new THREE.Vector3(-300, 1122, -123).applyMatrix4(inner)
  const vx = new THREE.Vector3(-1, 0, 0).transformDirection(inner)
  const vy = new THREE.Vector3(0, 1, 0).transformDirection(inner)
  const spin = (Math.random() - 0.5) * 0.16
  vx.y += 0.13 + Math.random() * 0.1
  vx.addScaledVector(new THREE.Vector3(1, 0, 0), spin).normalize()
  const x = vy.clone().cross(vx).normalize()
  const y = vx.clone().cross(x)
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, vx))
  paper.fire(pos, q, vx.multiplyScalar(7.5 + Math.random() * 2))
  sound.shoot()
}

// ------------------------------------------------------------------ console
const ui = { status: $('status'), detail: $('detail'), fold: $('fold'), start: $('start'), plan: $('plan').getContext('2d') }
let scrubbing = false
$('start').onclick = start
document.querySelectorAll('[data-act]').forEach((el) => (el.onclick = () => doAct(el.dataset.act)))
$('slow').onclick = (e) => {
  speed = speed === 1 ? 0.25 : 1
  e.currentTarget.setAttribute('aria-pressed', speed !== 1)
}
$('mute').onclick = (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'
  e.currentTarget.setAttribute('aria-pressed', on)
  sound.unlock()
  sound.setMuted(on)
}
ui.fold.oninput = () => {
  sound.unlock()
  act = null
  dir = 0
  if (walker.busy) {
    // Let it bring its boots together before folding.
    walker.stop()
    ui.fold.value = t * 1000
    return
  }
  crossed(t, ui.fold.value / 1000)
  t = ui.fold.value / 1000
}

function setText(el, s) {
  if (el.textContent !== s) el.textContent = s
}

function updateConsole() {
  const robot = t === 1
  let status = 'Ready to copy'
  let detail = 'Press Start to transform, or drag the slider'
  if (robot) {
    status = walker.goals.length ? 'Walking' : act ? { wave: 'Hello!', blast: 'Paper jam? Not today', dance: 'Dancing' }[act.name] : 'Robot ready'
    detail = 'Tap the floor to send it there. Tap a part to learn what it is'
  } else if (t > 0) {
    const s = STAGES.findLast(([at]) => t >= at)
    ;[, status, detail] = s
  }
  if (foldWhenHome) [status, detail] = ['Coming to a stop', 'Then it folds back into a printer']
  setText(ui.status, status)
  setText(ui.detail, detail)
  ui.fold.value = t * 1000
  ui.fold.style.setProperty('--at', t * 100 + '%')
  setText(ui.start.querySelector('span'), t < 0.5 && dir <= 0 ? 'Start' : dir > 0 ? 'Reverse' : dir < 0 ? 'Reverse' : 'Fold up')
  document.querySelectorAll('[data-act]').forEach((el) => {
    el.disabled = !robot
    el.setAttribute('aria-pressed', robot && (act?.name === el.dataset.act || (el.dataset.act === 'walk' && walker.goals.length > 0)))
  })
}

// Floor plan of the boots with the balance point: the robot stands as long as
// the dot stays inside the outline.
function drawPlan(soles, com) {
  const g = ui.plan
  const { hull, margin } = stability(soles, com.x, com.z)
  const cx = rig.place.x
  const cz = rig.place.z - 20
  const S = 0.13
  const px = ([x, z]) => [88 + (x - cx) * S, 62 + (z - cz) * S]
  g.clearRect(0, 0, 176, 128)
  const path = (pts) => {
    g.beginPath()
    pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...px(p)))
    g.closePath()
  }
  g.lineWidth = 2
  g.setLineDash([5, 5])
  g.strokeStyle = '#5b6975'
  path(hull)
  g.stroke()
  g.setLineDash([])
  g.fillStyle = '#8b97a1'
  for (const s of soles) {
    path(s)
    g.fill()
  }
  const [x, y] = px([com.x, com.z])
  g.fillStyle = margin > 0 ? '#0d7d68' : '#c8483c'
  g.beginPath()
  g.arc(x, y, 8, 0, 7)
  g.fill()
  g.strokeStyle = '#fff'
  g.stroke()
}

// ------------------------------------------------------------------ pointing
const ray = new THREE.Raycaster()
let down = null
let tagUntil = 0
const lit = []
renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]))
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera)
  const hit = ray.intersectObjects([root, room.floor], true)[0]
  if (!hit) return
  if (hit.object === room.floor) {
    if (t === 1 && !foldWhenHome) {
      act = null
      sound.unlock()
      walker.go([{ x: clamp(hit.point.x * 1000, -1500, 1500), z: clamp(hit.point.z * 1000, -900, 1900) }, { face: 0 }])
      room.ping(hit.point)
    }
    return
  }
  const part = parts[hit.object.userData.part]
  const local = part.inner.worldToLocal(hit.point.clone())
  if (part.name === 'bodyF' && Math.hypot(local.x - 230, local.y - 1002, local.z - 330) < 34) return start()
  showTag(part, e.clientX, e.clientY)
})

function showTag(part, x, y) {
  const tag = $('tag')
  tag.textContent = `${part.label} ${t < 0.5 ? 'becomes' : 'is now'} the ${part.role}`
  tag.hidden = false
  const half = tag.offsetWidth / 2 + 8
  tag.style.left = clamp(x, half, innerWidth - half) + 'px'
  tag.style.top = Math.max(60, y) + 'px'
  tagUntil = time + 2.2
  unlight()
  for (const p of Object.values(parts)) if (p.role === part.role) {
    p.inner.children.forEach((m) => {
      if (!m.isMesh || !m.material.emissive || m.material.transparent) return
      lit.push([m, m.material])
      m.material = m.material.clone()
      m.material.emissive.set('#ff9d1f')
      m.material.emissiveIntensity = 0.32
    })
  }
}
function unlight() {
  while (lit.length) {
    const [m, mat] = lit.pop()
    m.material.dispose()
    m.material = mat
  }
}

// ------------------------------------------------------------------ camera
let sharpness = 2
let view = { h: 1.55 }
const goal = new THREE.Vector3()
function fit() {
  const w = innerWidth
  const h = innerHeight
  const dock = $('console').offsetHeight + 24
  renderer.setPixelRatio(Math.min(devicePixelRatio, sharpness))
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.setViewOffset(w, h, 0, dock / 2, w, h)
  camera.updateProjectionMatrix()
  view.free = (h - dock) / h
}
const distanceFor = (h) => {
  const tan = Math.tan((camera.fov * Math.PI) / 360)
  return Math.max(h / (2 * tan * view.free), (h * 0.86) / (2 * tan * camera.aspect))
}
addEventListener('resize', () => {
  const before = distanceFor(view.h)
  fit()
  camera.position.sub(controls.target).multiplyScalar(distanceFor(view.h) / before).add(controls.target)
})

function follow(dt) {
  // Arms swing overhead in the middle of the move, so step back a little further then.
  const k = clamp((t - 0.1) / 0.3, 0, 1)
  const reach = clamp(1.6 - Math.abs(t - 0.41) / 0.1, 0, 1)
  const arms = act && act.name !== 'blast' ? pulse(act.t, LENGTH[act.name], 0.6) : 0
  const h = 1.55 + k * 0.62 + reach * 0.6 + arms * 0.45
  const before = distanceFor(view.h)
  view.h += (h - view.h) * Math.min(1, dt * 2.8)
  goal.set(((CENTER.x + rig.place.x) / 1000) * 0.85, 0.57 + k * 0.36 + reach * 0.22 + arms * 0.14, ((CENTER.z + rig.place.z) / 1000) * 0.85)
  const step = goal.sub(controls.target).multiplyScalar(Math.min(1, dt * 2.8))
  controls.target.add(step)
  camera.position.add(step)
  camera.position.sub(controls.target).multiplyScalar(distanceFor(view.h) / before).add(controls.target)
  // Drift round to a hero angle while it transforms, unless someone is steering.
  if (dir && drift && !calm) {
    const v = camera.position.clone().sub(controls.target)
    const off = Math.atan2(v.x, v.z) - rig.place.yaw - (dir > 0 ? 0.3 : 0.56)
    v.applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 0.3 * speed))
    camera.position.copy(controls.target).add(v)
  }
  controls.update()
}
let drift = true
controls.addEventListener('start', () => (drift = false))

// ------------------------------------------------------------------ loop
const SERVOS = [0.03, 0.13, 0.17, 0.26, 0.31, 0.38, 0.46, 0.52, 0.62, 0.72, 0.76, 0.81, 0.87]
function crossed(a, b) {
  const [lo, hi] = a < b ? [a, b] : [b, a]
  if (SERVOS.some((x) => x > lo && x <= hi)) sound.servo(b > a)
  if (CLUNKS.some((x) => x > lo && x <= hi)) {
    sound.clunk()
    shake = Math.max(shake, 0.35)
  }
  if (lo < 0.88 && hi >= 0.88 && b > a) sound.power()
}

function frame(dt, draw = true) {
  time += dt
  if (foldWhenHome && !walker.busy) {
    foldWhenHome = false
    dir = -1
  }
  if (dir) {
    const next = clamp(t + (dir * dt * speed) / DURATION, 0, 1)
    crossed(t, next)
    t = next
    if (t === 0 || t === 1) dir = 0
  }
  pose = poseAt(t)
  if (t === 1) {
    pose.rise += 3 * Math.sin(time * 1.5)
    pose.look = 0.06 * Math.sin(time * 0.5)
    pose.armL.out += 0.8 * Math.sin(time * 1.5)
    pose.armR.out += 0.8 * Math.sin(time * 1.5 + 0.4)
  }
  const d = dt * speed
  if (t === 1) {
    walker.update(d, pose)
    applyAct(pose, d)
  }
  rig.apply(pose)
  spin += d * 7 * pose.power
  parts.drum.g.rotation.x = spin
  root.updateMatrixWorld(true)

  // light
  const p = pose.power * (0.92 + 0.08 * Math.sin(time * 5))
  M.glow.emissiveIntensity = 2.4 * p
  M.drum.emissiveIntensity = 0.9 * p
  drumGlow.emissiveIntensity = 1.9 * p
  chestLight.intensity = 0.55 * p
  room.dim(pose.power)
  face.draw(time, pose.power, act?.name ?? '', dir > 0 && t < 0.3)

  paper.update(d)
  room.update(dt, camera)
  if (tagUntil && time > tagUntil) {
    $('tag').hidden = true
    tagUntil = 0
    unlight()
  }
  follow(dt)
  shake *= Math.exp(-dt * 9)
  if (shake > 0.01 && !calm) camera.position.y += Math.sin(time * 70) * 0.006 * shake
  if (draw) renderer.render(scene, camera)
}
let spin = 0
let last = performance.now()
let slowTick = 0
let late = 0
let paused = false
function loop(now) {
  requestAnimationFrame(loop)
  if (paused) return
  const dt = Math.min(0.05, (now - last) / 1000)
  // Slow device: draw fewer pixels so the movement stays smooth.
  late = now - last > 30 ? late + 1 : Math.max(0, late - 1)
  if (late > 45 && sharpness > 0.75) {
    late = 0
    sharpness *= 0.75
    fit()
  }
  last = now
  frame(dt)
  if ((slowTick += dt) > 0.09) {
    slowTick = 0
    updateConsole()
    drawPlan(rig.soles(pose), rig.balance(root))
  }
}

fit()
controls.target.set(0, 0.57, -0.13)
camera.position.copy(controls.target).add(new THREE.Vector3(0.62, 0.36, 1).normalize().multiplyScalar(distanceFor(1.55)))
requestAnimationFrame(loop)

// Test hooks used by the clearance and balance checks.
window.robot = {
  parts, rig, root, camera, controls, walker, paper, poseAt, stability,
  pause: (v) => (paused = v),
  frame,
  get t() { return t },
  set t(v) { t = v; dir = 0 },
  overlaps: (tol) => worstOverlaps(parts, root, tol),
  act: doAct,
  get pose() { return pose },
  distanceFor,
  updateConsole,
}
