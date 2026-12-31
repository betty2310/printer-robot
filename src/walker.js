import { CENTER, SOLE } from './rig.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

const STRIDE = 150 // mm the body travels per step
const MARGIN = 62 // mm the balance point stays inside the planted sole
const COM_AHEAD = 12 // mm from the turning point forward to the robot's balance point
const TIME = 0.78 // seconds per step

// Heavy, slow walking: the weight always moves over one boot before the other
// boot leaves the floor, and a planted boot never slides.
export class Walker {
  constructor(rig, onStomp) {
    this.rig = rig
    this.onStomp = onStomp
    this.goals = []
    this.step = null
    this.sway = { x: 0, z: 0 } // world offset of the body from its path
    this.swing = 'R'
    this.phase = 0
  }

  get busy() {
    return !!(this.step || this.goals.length || this.rig.feet)
  }

  go(goals) {
    this.goals = goals
  }

  stop() {
    this.goals = []
  }

  home(side, place) {
    return this.rig.footHome(side === 'L' ? -1 : 1, 60, place)
  }

  plan() {
    const { rig } = this
    const from = { ...rig.place }
    const to = { ...from }
    let ahead = 0
    if (this.goals.length) {
      const g = this.goals[0]
      const dx = g.x - (CENTER.x + from.x)
      const dz = g.z - (CENTER.z + from.z)
      const dist = Math.hypot(dx, dz)
      if (g.face !== undefined) {
        const turn = clamp(wrap(g.face - from.yaw), -0.36, 0.36)
        if (Math.abs(turn) < 0.01) {
          this.goals.shift()
          return this.plan()
        }
        to.yaw += turn
        return this.swingTo(from, to, 0)
      }
      if (dist < 40) {
        this.goals.shift()
        return this.plan()
      }
      const turn = clamp(wrap(Math.atan2(dx, dz) - from.yaw), -0.36, 0.36)
      const off = Math.abs(wrap(Math.atan2(dx, dz) - from.yaw - turn))
      const len = off > 0.5 ? 0 : Math.min(STRIDE * (1 - off), dist)
      to.yaw += turn
      to.x += Math.sin(to.yaw) * len
      to.z += Math.cos(to.yaw) * len
      ahead = dist - len > 60 ? len * 0.35 : 0
    } else {
      const off = (side) => {
        const h = this.home(side, from)
        const f = rig.feet[side]
        return Math.hypot(h.x - f.x, h.z - f.z) + Math.abs(wrap(h.yaw - f.yaw)) * 200
      }
      if (off(this.swing) < 3) this.swing = this.swing === 'L' ? 'R' : 'L'
      if (off(this.swing) < 3) return { settle: true, t: 0, sway0: { ...this.sway }, from, to }
    }
    return this.swingTo(from, to, ahead)
  }

  swingTo(from, to, ahead) {
    const land = { ...to, x: to.x + Math.sin(to.yaw) * ahead, z: to.z + Math.cos(to.yaw) * ahead }
    const side = this.swing
    return { t: 0, from, to, sway0: { ...this.sway }, side, foot0: { ...this.rig.feet[side] }, foot1: this.home(side, land) }
  }

  // How far to lean so the balance point is over the planted sole.
  leanOver(foot, place) {
    const x = CENTER.x + place.x + Math.sin(place.yaw) * COM_AHEAD - foot.x
    const z = CENTER.z + place.z + Math.cos(place.yaw) * COM_AHEAD - foot.z
    const c = Math.cos(foot.yaw)
    const k = Math.sin(foot.yaw)
    const u = x * c - z * k
    const w = x * k + z * c
    const du = clamp(u, MARGIN - SOLE.half, SOLE.half - MARGIN) - u
    const dw = clamp(w, SOLE.back + MARGIN, SOLE.front - MARGIN) - w
    return { x: du * c + dw * k, z: dw * c - du * k }
  }

  // Advance and write the walking offsets into pose P.
  update(dt, P) {
    const { rig } = this
    if (!this.step) {
      if (!this.goals.length && !rig.feet) return
      rig.feet ??= { L: this.home('L', rig.place), R: this.home('R', rig.place) }
      this.step = this.plan()
    }
    const s = this.step
    s.t += dt / (s.settle ? 0.45 : TIME)
    const t = Math.min(1, s.t)
    if (s.settle) {
      for (const a of ['x', 'z']) this.sway[a] = lerp(s.sway0[a], 0, smooth(t))
      if (t === 1) {
        this.step = null
        rig.feet = null
        rig.place.yaw = wrap(rig.place.yaw)
        this.phase = 0
      }
    } else {
      const stance = s.side === 'L' ? 1 : -1
      const k = lerp(t, smooth(t), 0.6)
      for (const a of ['x', 'z', 'yaw']) rig.place[a] = lerp(s.from[a], s.to[a], k)
      const over = this.leanOver(rig.feet[s.side === 'L' ? 'R' : 'L'], rig.place)
      for (const a of ['x', 'z']) this.sway[a] = lerp(s.sway0[a], over[a], smooth(t / 0.35))
      const u = clamp((t - 0.36) / 0.56, 0, 1)
      const f = rig.feet[s.side]
      const m = smooth(u)
      for (const a of ['x', 'z']) f[a] = lerp(s.foot0[a], s.foot1[a], m)
      f.yaw = s.foot0.yaw + wrap(s.foot1.yaw - s.foot0.yaw) * m
      const was = f.lift
      f.lift = u > 0 && u < 1 ? 62 * Math.sin(Math.PI * u) ** 1.2 : 0
      if (was > 0 && f.lift === 0) this.onStomp?.()
      this.phase = stance * Math.sin(Math.PI * smooth(t))
      P.rise -= 8
      if (t === 1) {
        this.step = null
        this.swing = s.side === 'L' ? 'R' : 'L'
      }
    }
    const c = Math.cos(rig.place.yaw)
    const k = Math.sin(rig.place.yaw)
    P.sway += this.sway.x * c - this.sway.z * k
    P.shift += this.sway.x * k + this.sway.z * c
    P.armL.flex += this.phase * 16
    P.armR.flex -= this.phase * 16
  }
}
