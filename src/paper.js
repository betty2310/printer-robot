import * as THREE from 'three'

const W = 0.21
const H = 0.297
const MASS = 0.005 // kg, one 80 g/m² A4 sheet
const AREA = W * H
const RHO = 1.2
const G = 9.81
const MAX = 90

// A4 sheets as thin rigid plates in air. Drag is about 60 times stronger
// face-on than edge-on and the pressure centre sits ahead of the middle,
// which is what makes real paper glide, stall and flutter.
export class Paper {
  constructor(scene) {
    const geo = new THREE.PlaneGeometry(W, H, 6, 8).rotateX(-Math.PI / 2)
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, 0.006 * Math.cos((p.getX(i) / W) * 3) + 0.004 * Math.sin((p.getZ(i) / H) * 4))
    geo.computeVertexNormals()
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#fbfaf6', roughness: 0.85, side: THREE.DoubleSide }), MAX)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    scene.add(this.mesh)
    this.sheets = []
  }

  fire(pos, quat, vel) {
    if (this.sheets.length >= MAX) this.sheets.shift()
    const r = () => Math.random() - 0.5
    this.sheets.push({ p: pos.clone(), q: quat.clone(), v: vel.clone(), w: new THREE.Vector3(r() * 2, r() * 2, r() * 2), y: 0.004 + Math.random() * 0.004 })
  }

  clear() {
    this.sheets = []
  }

  update(dt) {
    const n = Math.min(8, Math.ceil(dt / 0.003))
    const h = Math.min(dt, 0.033) / n
    const N = new THREE.Vector3()
    const F = new THREE.Vector3()
    const T = new THREE.Vector3()
    const vt = new THREE.Vector3()
    const dq = new THREE.Quaternion()
    const m = new THREE.Matrix4()
    const one = new THREE.Vector3(1, 1, 1)
    this.sheets.forEach((s, idx) => {
      if (!s.rest) {
        for (let i = 0; i < n; i++) {
          N.set(0, 1, 0).applyQuaternion(s.q)
          const vn = s.v.dot(N)
          vt.copy(s.v).addScaledVector(N, -vn)
          const speed = s.v.length()
          const st = vt.length()
          // Normal pressure, solved implicitly so fast sheets stay stable.
          const c = (0.5 * RHO * AREA * 1.9 * speed) / MASS
          const an = (-vn * c) / (1 + c * h)
          F.copy(N).multiplyScalar(an)
          F.addScaledVector(vt, (-0.5 * RHO * AREA * 0.035 * speed) / MASS)
          F.y -= G
          // Pressure centre moves toward the leading edge when the sheet flies edge-on.
          if (st > 1e-4) {
            const arm = 0.2 * H * (st / speed) ** 2
            T.copy(vt).multiplyScalar(arm / st).cross(N).multiplyScalar(an)
            s.w.addScaledVector(T, (h * 12) / (W * W + H * H) * 0.55)
          }
          s.w.multiplyScalar(1 / (1 + h * (2.2 + 3.2 * s.w.length() * 0.25)))
          s.v.addScaledVector(F, h)
          s.p.addScaledVector(s.v, h)
          const a = s.w.length()
          if (a > 1e-5) s.q.premultiply(dq.setFromAxisAngle(T.copy(s.w).divideScalar(a), a * h)).normalize()
          // Floor: the lowest corner touches first, then the sheet lies down and slides to rest.
          const ny = N.y
          const reach = Math.sqrt(Math.max(0, 1 - ny * ny)) * H * 0.42
          if (s.p.y < s.y + reach) {
            s.p.y = s.y + reach
            s.v.y = Math.max(0, s.v.y * -0.05)
            s.v.x *= 1 - 7 * h
            s.v.z *= 1 - 7 * h
            T.copy(N).cross(new THREE.Vector3(0, Math.sign(ny) || 1, 0))
            s.w.multiplyScalar(1 - 9 * h).addScaledVector(T, 60 * h)
            if (reach < 0.004 && s.v.length() < 0.06 && s.w.length() < 0.4) s.rest = true
          }
          if (s.p.z < -2.2) {
            s.p.z = -2.2
            s.v.z *= -0.2
          }
        }
      }
      this.mesh.setMatrixAt(idx, m.compose(s.p, s.q, one))
    })
    this.mesh.count = this.sheets.length
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
