import * as THREE from 'three'
import { J, SLOPE } from './model.js'

const { PI } = Math
const clamp01 = (x) => Math.min(1, Math.max(0, x))
// Quintic ease: zero speed and zero acceleration at both ends, like a real servo.
const ease = (t) => t * t * t * (t * (6 * t - 15) + 10)
// Bias the clock before easing. Covers clear early; heavy rails take longer
// to accelerate. Both still come to rest exactly at the latch time.
const quick = (u) => ease(u + 0.55 * u * (1 - u))
const heavy = (u) => ease(u - 0.4 * u * (1 - u))

export const SOLE = { half: 147, back: -100, front: 278 } // boot sole around the ankle
export const CENTER = new THREE.Vector3(0, 0, -150) // turning point of the standing robot, in printer coordinates
const SPREAD = 60
const L1 = Math.hypot(J.knee.y - J.ankle.y, J.knee.z - J.ankle.z)
const L2 = Math.hypot(J.knee.y - J.hip.y, J.knee.z - J.hip.z)
const D1 = Math.atan2(J.knee.y - J.ankle.y, J.knee.z - J.ankle.z)
const D2 = Math.atan2(J.knee.y - J.hip.y, J.knee.z - J.hip.z)

// ------------------------------------------------------------------ sequence
// The whole transformation as data: one row per mechanism, with the moments it
// starts and stops moving (0 = printer, 1 = robot). The pose, the text on the
// LCD and the servo and latch sounds are all read from this one table, so they
// cannot drift apart.
//   whirr: a servo is heard when the move starts
//   lock:  something heavy reaches its stop when the move ends
//   lag:   the right arm follows the left arm this much later
const ARM_LAG = 0.05
const whirr = true
const lock = true
const lag = true
export const SEQUENCE = [
  { title: 'Waking up', detail: 'The touchscreen turns on', moves: {
    wake: [0, 0.05],
  } },
  { title: 'Bypass tray 5 swings back', detail: 'One hinge, three quarters of a turn', moves: {
    pack: [0.03, 0.16, { whirr, lock, profile: heavy }],
  } },
  { title: 'Trays 1 and 2 unfold', detail: 'Tray 1 is the thigh, tray 2 is the shin', moves: {
    spread: [0.12, 0.19, { whirr, lock }],
    back: [0.17, 0.42, { whirr, lock }], // the legs push the body up and 2 cm back
    guard: [0.19, 0.23, { profile: quick }],
    stand: [0.4, 0.52], // the last 6 cm, once the ankles are free
    muscle: [0.4, 0.5],
  } },
  { title: 'Document feeder splits', detail: 'Each half lifts up to become an arm', moves: {
    'arm.up': [0.25, 0.37, { whirr, lag }],
    'arm.twist': [0.37, 0.46, { lag }],
    'arm.down': [0.46, 0.6, { whirr, lock, lag }],
    'arm.out': [0.5, 0.62, { lag }],
  } },
  { title: 'Cabinet closes into boots', detail: 'The door half slides over the back half', moves: {
    ankle: [0.36, 0.5, { whirr }],
    shelf: [0.44, 0.49],
    toe: [0.47, 0.55, { lock }],
  } },
  { title: 'Side column crosses over', detail: 'Now the chest has a pillar on each side', moves: {
    column: [0.5, 0.6, { whirr, lock }],
  } },
  { title: 'Body slides shut', detail: 'The front moves back 25 cm over the rear', moves: {
    close: [0.62, 0.72, { whirr, lock, profile: heavy, after: 'column' }],
    packIn: [0.62, 0.68],
    shield: [0.64, 0.7],
    columnIn: [0.7, 0.75],
  } },
  { title: 'Waist pulls in', detail: 'Side covers slide 6 cm toward the middle', moves: {
    waist: [0.72, 0.78, { whirr, lock }],
  } },
  { title: 'Head swings up', detail: 'The touchscreen becomes the face', moves: {
    neck: [0.74, 0.8, { profile: quick }],
    head: [0.76, 0.86, { whirr, lock, profile: heavy }],
    flaps: [0.75, 0.8, { profile: quick }],
  } },
  { title: 'Hands and power core', detail: 'The imaging drum lights up', moves: {
    drum: [0.805, 0.875, { whirr, lock, after: 'flaps' }],
    'arm.hand': [0.79, 0.86, { whirr, lag }],
    power: [0.82, 0.92],
    'arm.fore': [0.84, 0.94],
    'arm.elbow': [0.86, 0.96],
    brow: [0.86, 0.9, { whirr, lock }],
    ears: [0.86, 0.91],
    'arm.curl': [0.865, 0.935, { lag, after: 'arm.hand' }],
    fins: [0.89, 0.95, { profile: quick, after: 'head' }],
    dip: [0.9, 0.94], // the knees take the weight, then push back up
    recover: [0.94, 1],
  } },
]

const TRACKS = Object.assign({}, ...SEQUENCE.map((s) => s.moves))
for (const [key, [from, to, options]] of Object.entries(TRACKS)) {
  if (!(from >= 0 && to + (options?.lag ? ARM_LAG : 0) <= 1 && from < to)) throw new Error('Bad timing for ' + key)
  const before = options?.after
  if (before && !(TRACKS[before]?.[1] <= from)) throw new Error(`${before} must finish before ${key}`)
}
const starts = (key, [from, , o = {}]) => (o.lag && key.startsWith('arm.') ? [from, from + ARM_LAG] : [from])
const ends = (key, [, to, o = {}]) => (o.lag && key.startsWith('arm.') ? [to, to + ARM_LAG] : [to])
const moments = (flag, at) =>
  [...new Set(Object.entries(TRACKS).filter(([, m]) => m[2]?.[flag]).flatMap(([k, m]) => at(k, m)))].sort((a, b) => a - b)

// [start, title, detail] of each stage, in the order they begin.
export const STAGES = SEQUENCE.map((s) => [Math.min(...Object.values(s.moves).map((m) => m[0])), s.title, s.detail]).sort((a, b) => a[0] - b[0])
export const SERVOS = moments('whirr', starts)
// Times at which something heavy locks into place, used for sound and shake.
export const CLUNKS = moments('lock', ends)
export const POWER_ON = TRACKS.power[0] + 0.6 * (TRACKS.power[1] - TRACKS.power[0])

// How far the big mechanisms travel, in mm.
const TRAVEL = { rise: 560, stand: 62, dip: 34, ankle: 192 }

// Every joint value of the machine at transformation time t (0 = printer, 1 = robot).
export function poseAt(t) {
  const at = (key, late = 0) => {
    const [from, to, o] = TRACKS[key]
    const d = o?.lag ? late : 0
    const profile = o?.profile ?? ease
    return profile(clamp01((t - (from + d)) / (to - from)))
  }
  const arm = (late) => {
    const up = at('arm.up', late)
    const down = at('arm.down', late)
    return {
      crank: up * 90 + down * 90, // about the deck edge
      drop: down * 90, // shoulder: straight up → hanging
      twist: at('arm.twist', late) * 180,
      out: at('arm.out', late) * 13,
      flex: 0,
      elbow: at('arm.elbow') * 24,
      fore: at('arm.fore') * -28,
      hand: at('arm.hand', late),
      curl: at('arm.curl', late) * 0.75,
    }
  }
  const P = {}
  for (const key of Object.keys(TRACKS)) if (!key.startsWith('arm.')) P[key] = at(key)
  const settle = P.dip * (1 - P.recover)
  return Object.assign(P, {
    rise: P.back * TRAVEL.rise + P.stand * TRAVEL.stand - settle * TRAVEL.dip,
    ankle: P.ankle * TRAVEL.ankle,
    // Offsets that walking, acting and the springs add on top of the standing pose.
    look: 0,
    nod: 0,
    lean: 0,
    sway: 0,
    shift: 0,
    turn: 0,
    wobble: 0,
    armL: arm(0),
    armR: arm(ARM_LAG),
  })
}

const v = () => new THREE.Vector3()
const EX = new THREE.Vector3(1, 0, 0)
const EY = new THREE.Vector3(0, 1, 0)
const EZ = new THREE.Vector3(0, 0, 1)
const q1 = new THREE.Quaternion()
const q2 = new THREE.Quaternion()
const q3 = new THREE.Quaternion()
const SCREEN_AXIS = new THREE.Vector3(0, Math.cos(SLOPE), Math.sin(SLOPE)) // straight out of the touchscreen
const FIN_RAISE = 1.02 // radians

// Independent drives, in the parent's coordinate system. Keep signed travel
// (especially the tray's long turn) rather than interpolating orientations.
const rail = (part, axis, travel, track) => ({ part, axis, travel, track, unit: 'mm' })
const hinge = (part, axis, travel, track) => ({ part, axis, travel, track, unit: '°' })
export const JOINTS = [
  hinge('pack', 'y', -270, 'pack'), rail('pack', 'x', 30, 'packIn'),
  rail('bodyF', 'z', -246, 'close'),
  rail('columnR', 'x', 498, 'column'), rail('columnR', 'z', 70, 'columnIn'),
  rail('shelfR', 'y', 78, 'shelf'), rail('shelfF', 'y', 78, 'shelf'),
  hinge('flapT', 'x', -90, 'flaps'), hinge('flapB', 'x', 90, 'flaps'),
  rail('drum', 'z', 165, 'drum'),
  rail('neck0', 'y', 34, 'neck'), rail('neck1', 'y', 24, 'neck'), rail('neck2', 'y', 24, 'neck'),
  hinge('brow', 'x', THREE.MathUtils.radToDeg(0.42), 'brow'),
  ...['L', 'R'].flatMap((side) => {
    const sign = side === 'L' ? 1 : -1
    return [
      rail('waist' + side + 'F', 'x', sign * 60, 'waist'), rail('waist' + side + 'R', 'x', sign * 60, 'waist'),
      rail('toe' + side, 'z', -240, 'toe'), rail('calf' + side, 'y', 52, 'muscle'), rail('ham' + side, 'y', -46, 'muscle'),
      hinge('ear' + side, 'z', sign * THREE.MathUtils.radToDeg(0.5), 'ears'),
      hinge('crank' + side, 'z', sign * 180, (p) => p['arm' + side].crank / 180),
      rail('hand' + side, 'x', sign * 158, (p) => p['arm' + side].hand),
    ]
  }),
]

export function jointValue(joint, pose) {
  const { track, travel } = joint
  return travel * clamp01(typeof track === 'function' ? track(pose) : pose[track])
}

export class Rig {
  constructor(parts) {
    this.p = parts
    this.place = { x: 0, z: 0, yaw: 0 } // where the machine's centre stands
    this.feet = null // world foot placement while walking
    this.com = v()
    this.hip = { L: v(), R: v() }
    this.soleYaw = { L: 0, R: 0 }
  }

  move(name, x = 0, y = 0, z = 0) {
    const { g, pivot } = this.p[name]
    g.position.set(pivot.x + x, pivot.y + y, pivot.z + z)
    return g
  }

  footHome(s, spread, place = this.place) {
    const local = new THREE.Vector3(s * (J.ankle.x + spread), 0, J.ankle.z).sub(CENTER).applyAxisAngle(EY, place.yaw)
    return { x: local.x + CENTER.x + place.x, z: local.z + CENTER.z + place.z, yaw: place.yaw, lift: 0 }
  }

  apply(P, override) {
    const { p, place } = this
    const D = PI / 180
    const spread = P.spread * SPREAD
    for (const joint of JOINTS) {
      const { part, axis, travel, unit } = joint
      const { g, pivot } = p[part]
      const value = override?.joint === joint ? travel * clamp01(override.value / travel) : jointValue(joint, P)
      if (unit === '°') g.rotation[axis] = value * D
      else g.position[axis] = pivot[axis] + value
    }

    // Body: planted feet carry it, so it only moves as far as the legs can push it.
    const body = p.bodyR.g
    const yaw = place.yaw + P.turn
    q1.setFromAxisAngle(EY, yaw)
    body.quaternion.copy(q1).multiply(q2.setFromAxisAngle(EX, P.lean))
    const off = new THREE.Vector3(P.sway, J.hip.y + P.rise, J.hip.z - 20 * P.back - CENTER.z + P.shift).applyQuaternion(q1)
    body.position.set(off.x + CENTER.x + place.x, off.y, off.z + CENTER.z + place.z)

    for (const [side, s] of [['L', -1], ['R', 1]]) {
      const f = this.feet?.[side] ?? this.footHome(s, spread)
      const foot = p['foot' + side].g
      foot.position.set(f.x, f.lift, f.z)
      foot.quaternion.setFromAxisAngle(EY, f.yaw)
      this.soleYaw[side] = f.yaw
      this.leg(side, s, spread, P, foot, body, f.yaw)
      this.arm(side, s, P['arm' + side], D)
    }

    // Head: two side links swing it up while it turns level to look forward.
    const link = p.headLink
    const a = 83.8 * D * P.head
    this.move('headLink', 35 * P.head).rotation.x = -a
    const e = new THREE.Vector3(0, J.headEar.y - J.headLink.y, J.headEar.z - J.headLink.z).applyAxisAngle(EX, -a)
    const head = p.head.g
    head.position.copy(link.g.position).add(e)
    q1.setFromAxisAngle(EY, P.look * P.head)
    q2.setFromAxisAngle(EX, 67.9 * D * P.head + P.nod)
    head.quaternion.copy(q1).multiply(q2)
    // Fins turn about the line through the screen, and keep quivering after a jolt.
    p.finL.g.quaternion.setFromAxisAngle(SCREEN_AXIS, -(FIN_RAISE * P.fins + P.wobble))
    p.finR.g.quaternion.setFromAxisAngle(SCREEN_AXIS, FIN_RAISE * P.fins - P.wobble)
    this.move('shield', 58 * P.shield, 0, 123 * P.shield)
  }

  arm(side, s, A, D) {
    const { p } = this
    const upper = p['upper' + side].g
    upper.quaternion
      .setFromAxisAngle(EX, A.flex * D)
      .multiply(q1.setFromAxisAngle(EZ, -s * (A.drop - A.out) * D))
      .multiply(q2.setFromAxisAngle(EX, -s * A.twist * D))
    p['elbow' + side].g.quaternion.setFromAxisAngle(EY, -s * A.elbow * D)
    p['fore' + side].g.quaternion.setFromAxisAngle(EX, A.fore * D)
    p['fingerA' + side].g.quaternion.setFromAxisAngle(EZ, s * A.curl * 1.5)
    p['fingerB' + side].g.quaternion.setFromAxisAngle(EZ, s * A.curl * 1.8)
    p['thumb' + side].g.quaternion.setFromAxisAngle(EZ, s * A.curl * 0.9)
  }

  // Two-link inverse kinematics from hip to ankle, knee always bending forward.
  leg(side, s, spread, P, foot, body, footYaw) {
    const ankle = J.ankle.y - P.ankle
    const A = new THREE.Vector3(0, ankle, 0).add(foot.position)
    const H = new THREE.Vector3(s * (J.hip.x + spread), 0, 0).applyQuaternion(body.quaternion).add(body.position)
    this.hip[side].copy(H)
    const u = H.clone().sub(A)
    const d = Math.min(u.length(), (L1 + L2) * 0.9995)
    // Drive the 24:16 pair from the included knee angle, even when scrubbing.
    const bend = Math.acos(THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1))
    const [wheel, pinion] = this.p['shin' + side].gears
    wheel.rotation.z = s * bend
    pinion.rotation.z = PI / 16 - wheel.rotation.z * 24 / 16
    u.normalize()
    // The boot shaft holds the shin straight, so turning happens at the hip.
    const f = new THREE.Vector3(Math.sin(footYaw), 0, Math.cos(footYaw))
    f.addScaledVector(u, -f.dot(u)).normalize()
    const cosA = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))
    const K = A.clone().addScaledVector(u, L1 * cosA).addScaledVector(f, L1 * sinA)
    const X = u.clone().cross(f).normalize()
    const shin = K.clone().sub(A)
    // Sprung ankle guards: when the leg leans out over one, it opens further and
    // its hinge slides outward on a short rail to make room.
    const lean = Math.atan2(shin.x * Math.cos(footYaw) - shin.z * Math.sin(footYaw), shin.y)
    const over = Math.min(0.3, Math.max(0, s * lean))
    const guard = this.move('guard' + side, s * P.guard * (5 + 170 * over))
    guard.rotation.z = -s * P.guard * (0.48 + 1.7 * over)
    if (foot.position.y > 0) {
      // A boot in the air hangs from its ankle and tips along with the shin.
      const free = Math.min(1, foot.position.y / 30)
      const fwd = new THREE.Vector3(Math.sin(footYaw), 0, Math.cos(footYaw))
      const right = new THREE.Vector3(fwd.z, 0, -fwd.x)
      const pitch = Math.atan2(shin.dot(fwd), shin.y) - D1
      const roll = Math.atan2(shin.dot(right), shin.y)
      foot.quaternion
        .multiply(q1.setFromAxisAngle(EX, free * (pitch - THREE.MathUtils.clamp(pitch, 0.18, 0.36))))
        .multiply(q2.setFromAxisAngle(EZ, -free * roll * 0.8))
      foot.position.copy(A).sub(new THREE.Vector3(0, ankle, 0).applyQuaternion(foot.quaternion))
    }
    this.bone('shin' + side, A, shin, X, D1)
    this.bone('thigh' + side, H, K.sub(H), X, D2)
  }

  bone(name, at, dir, X, delta) {
    const k = dir.normalize()
    const n = k.clone().cross(X)
    const Z = k.clone().multiplyScalar(Math.cos(delta)).addScaledVector(n, -Math.sin(delta))
    const Y = n.multiplyScalar(Math.cos(delta)).addScaledVector(k, Math.sin(delta))
    const { g } = this.p[name]
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z))
    g.position.copy(at)
  }

  // Centre of mass from every part's weight. Call after matrices are updated.
  balance(root) {
    let total = 0
    const c = this.com.set(0, 0, 0)
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
    const t = v()
    for (const part of Object.values(this.p)) {
      if (!part.mass) continue
      if (part.com) t.set(...part.com)
      else t.copy(part.pivot)
      t.applyMatrix4(part.inner.matrixWorld)
      c.addScaledVector(t, part.mass)
      total += part.mass
    }
    c.divideScalar(total).applyMatrix4(inv)
    this.total = total
    return c
  }

  // Corners of each boot sole that is on the floor, in world mm.
  soles() {
    const out = []
    for (const side of ['L', 'R']) {
      const g = this.p['foot' + side].g
      const toe = this.p['toe' + side]
      const front = 518 + toe.g.position.z - toe.pivot.z
      if ((this.feet?.[side].lift ?? 0) > 0) continue
      out.push([[-SOLE.half, SOLE.back], [SOLE.half, SOLE.back], [SOLE.half, front], [-SOLE.half, front]].map(([x, z]) => {
        const c = Math.cos(this.soleYaw[side])
        const k = Math.sin(this.soleYaw[side])
        return [g.position.x + x * c + z * k, g.position.z - x * k + z * c]
      }))
    }
    return out
  }
}

// Smallest distance from the balance point to the edge of the area the soles enclose.
// Positive means the machine stands without falling.
export function stability(soles, x, z) {
  const pts = soles.flat().sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list) => {
    const h = []
    for (const q of list) {
      while (h.length > 1 && cross(h.at(-2), h.at(-1), q) <= 0) h.pop()
      h.push(q)
    }
    h.pop()
    return h
  }
  const hull = [...half(pts), ...half(pts.reverse())]
  let min = Infinity
  hull.forEach((a, i) => {
    const b = hull[(i + 1) % hull.length]
    min = Math.min(min, cross(a, b, [x, z]) / Math.hypot(b[0] - a[0], b[1] - a[1]))
  })
  return { margin: min, hull }
}
