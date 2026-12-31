import * as THREE from 'three'
import { J } from './model.js'

const { PI } = Math
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const lerp = (a, b, t) => a + (b - a) * t
// Quintic ease: zero speed and zero acceleration at both ends, like a real servo.
const ease = (t) => t * t * t * (t * (6 * t - 15) + 10)
const seg = (t, a, b) => ease(clamp01((t - a) / (b - a)))

export const SOLE = { half: 147, back: -100, front: 278 } // boot sole around the ankle
export const CENTER = new THREE.Vector3(0, 0, -150) // turning point of the standing robot, in printer coordinates
const SPREAD = 60
const L1 = Math.hypot(J.knee.y - J.ankle.y, J.knee.z - J.ankle.z)
const L2 = Math.hypot(J.knee.y - J.hip.y, J.knee.z - J.hip.z)
const D1 = Math.atan2(J.knee.y - J.ankle.y, J.knee.z - J.ankle.z)
const D2 = Math.atan2(J.knee.y - J.hip.y, J.knee.z - J.hip.z)

// Times at which something heavy locks into place, used for sound and shake.
export const CLUNKS = [0.16, 0.2, 0.42, 0.55, 0.6, 0.72, 0.78, 0.86, 0.9]

// Every joint value of the machine at transformation time t (0 = printer, 1 = robot).
export function poseAt(t) {
  const arm = (d) => {
    const up = seg(t, 0.25 + d, 0.37 + d)
    const down = seg(t, 0.46 + d, 0.6 + d)
    return {
      crank: up * 90 + down * 90, // about the deck edge
      drop: down * 90, // shoulder: straight up → hanging
      twist: seg(t, 0.37 + d, 0.46 + d) * 180,
      out: seg(t, 0.5 + d, 0.62 + d) * 13,
      flex: 0,
      elbow: seg(t, 0.86, 0.96) * 24,
      fore: seg(t, 0.84, 0.94) * -28,
      hand: seg(t, 0.8, 0.87),
      curl: seg(t, 0.88, 0.94) * 0.75,
    }
  }
  const settle = seg(t, 0.9, 0.94) * (1 - seg(t, 0.94, 1))
  return {
    wake: seg(t, 0, 0.05),
    pack: seg(t, 0.03, 0.16),
    packIn: seg(t, 0.62, 0.68),
    spread: seg(t, 0.12, 0.19),
    guard: seg(t, 0.19, 0.23),
    muscle: seg(t, 0.4, 0.5),
    rise: seg(t, 0.17, 0.42) * 560 + seg(t, 0.4, 0.52) * 62 - settle * 34,
    back: seg(t, 0.17, 0.42),
    ankle: seg(t, 0.36, 0.5) * 192,
    toe: seg(t, 0.47, 0.55),
    shelf: seg(t, 0.44, 0.49),
    column: seg(t, 0.5, 0.6),
    columnIn: seg(t, 0.7, 0.75),
    close: seg(t, 0.62, 0.72),
    waist: seg(t, 0.72, 0.78),
    flaps: seg(t, 0.75, 0.8),
    drum: seg(t, 0.79, 0.86),
    power: seg(t, 0.82, 0.92),
    neck: seg(t, 0.74, 0.8),
    head: seg(t, 0.75, 0.86),
    brow: seg(t, 0.86, 0.9),
    ears: seg(t, 0.86, 0.91),
    shield: seg(t, 0.64, 0.7),
    look: 0,
    nod: 0,
    lean: 0,
    sway: 0,
    shift: 0,
    turn: 0,
    armL: arm(0),
    armR: arm(0.05),
  }
}

const v = () => new THREE.Vector3()
const EX = new THREE.Vector3(1, 0, 0)
const EY = new THREE.Vector3(0, 1, 0)
const EZ = new THREE.Vector3(0, 0, 1)
const q1 = new THREE.Quaternion()
const q2 = new THREE.Quaternion()
const q3 = new THREE.Quaternion()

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

  apply(P) {
    const { p, place } = this
    const D = PI / 180
    const spread = P.spread * SPREAD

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
      this.move('toe' + side, 0, 0, -240 * P.toe)
      this.move('guard' + side, s * 5 * P.guard)
      this.move('calf' + side, 0, 52 * P.muscle)
      this.move('ham' + side, 0, -46 * P.muscle)
      this.leg(side, s, spread, P, foot, body, f.yaw)
      this.arm(side, s, P['arm' + side], D)
    }

    this.move('bodyF', 0, 0, -246 * P.close)
    this.move('pack', 30 * P.packIn, 0, 0).rotation.y = -1.5 * PI * P.pack
    this.move('columnR', 498 * P.column, 0, 70 * P.columnIn)
    this.move('shelfR', 0, 78 * P.shelf)
    this.move('shelfF', 0, 78 * P.shelf)
    for (const e of ['F', 'R']) {
      this.move('waistL' + e, 60 * P.waist)
      this.move('waistR' + e, -60 * P.waist)
    }
    p.flapT.g.rotation.x = -PI / 2 * P.flaps
    p.flapB.g.rotation.x = PI / 2 * P.flaps
    this.move('drum', 0, 0, 165 * P.drum)
    for (let i = 0; i < 3; i++) this.move('neck' + i, 0, (i ? 24 : 34) * P.neck)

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
    p.brow.g.rotation.x = 0.42 * P.brow
    p.earL.g.rotation.z = 0.5 * P.ears
    p.earR.g.rotation.z = -0.5 * P.ears
    this.move('shield', 58 * P.shield, 0, 123 * P.shield)
  }

  arm(side, s, A, D) {
    const { p } = this
    p['crank' + side].g.quaternion.setFromAxisAngle(EZ, -s * A.crank * D)
    const upper = p['upper' + side].g
    upper.quaternion
      .setFromAxisAngle(EX, A.flex * D)
      .multiply(q1.setFromAxisAngle(EZ, -s * (A.drop - A.out) * D))
      .multiply(q2.setFromAxisAngle(EX, -s * A.twist * D))
    p['elbow' + side].g.quaternion.setFromAxisAngle(EY, -s * A.elbow * D)
    p['fore' + side].g.quaternion.setFromAxisAngle(EX, A.fore * D)
    this.move('hand' + side, -s * 158 * A.hand)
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
    u.normalize()
    // The boot shaft holds the shin straight, so turning happens at the hip.
    const f = new THREE.Vector3(Math.sin(footYaw), 0, Math.cos(footYaw))
    f.addScaledVector(u, -f.dot(u)).normalize()
    const cosA = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))
    const K = A.clone().addScaledVector(u, L1 * cosA).addScaledVector(f, L1 * sinA)
    const X = u.clone().cross(f).normalize()
    const shin = K.clone().sub(A)
    // Sprung ankle guards open further when the leg leans out over them.
    const lean = Math.atan2(shin.x * Math.cos(footYaw) - shin.z * Math.sin(footYaw), shin.y)
    this.p['guard' + side].g.rotation.z = -s * P.guard * (0.48 + Math.max(0, s * lean) * 1.7)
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
  soles(P) {
    const out = []
    const front = lerp(518, SOLE.front, P.toe)
    for (const side of ['L', 'R']) {
      const g = this.p['foot' + side].g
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
