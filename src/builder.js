import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// All geometry is written in the printer's own coordinates, in millimetres:
// x to the viewer's right, y up from the floor, z toward the viewer.
// A part is a rigid body with one pivot. Animation only ever moves or turns a
// part; nothing in this file or the rig scales one.
export class Builder {
  constructor(root) {
    this.root = root
    this.parts = {}
    this.matrix = null
  }

  part(name, parent, pivot, { label = '', role = '', mass = 0, com = null } = {}) {
    const g = new THREE.Group()
    const inner = new THREE.Group()
    const p = new THREE.Vector3(...pivot)
    g.position.copy(p)
    inner.position.copy(p).negate()
    g.add(inner)
    ;(parent ? this.parts[parent].inner : this.root).add(g)
    const part = { name, g, inner, pivot: p, label, role, mass, com, boxes: [], pending: new Map() }
    this.parts[name] = part
    this.cur = part
    return part
  }

  on(name) {
    this.cur = this.parts[name]
    return this
  }

  // Build inside a tilted frame, used for the sloped control console.
  within(matrix, fn) {
    this.matrix = matrix
    fn()
    this.matrix = null
  }

  add(mat, geo) {
    if (geo.index) geo = geo.toNonIndexed()
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k)
    if (this.matrix) geo.applyMatrix4(this.matrix)
    const { pending } = this.cur
    if (!pending.has(mat)) pending.set(mat, [])
    pending.get(mat).push(geo)
  }

  // Box by extents. `solid: false` marks trim that the clearance check skips.
  box(mat, [x0, x1], [y0, y1], [z0, z1], r = 3, solid = true) {
    if (x0 > x1) [x0, x1] = [x1, x0]
    const s = [x1 - x0, y1 - y0, z1 - z0]
    const rad = Math.min(r, Math.min(...s) * 0.49)
    const geo = rad > 0.4 ? new RoundedBoxGeometry(...s, rad > 6 ? 3 : 2, rad) : new THREE.BoxGeometry(...s)
    const c = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    geo.translate(c.x, c.y, c.z)
    this.add(mat, geo)
    if (solid) this.proxy(c, s)
    return this
  }

  proxy(center, size) {
    const m = new THREE.Matrix4().setPosition(center)
    if (this.matrix) m.premultiply(this.matrix)
    // Mirrored feeder pieces have descending z extents, but SAT needs positive radii.
    this.cur.boxes.push({ m, h: new THREE.Vector3(...size.map(Math.abs)).multiplyScalar(0.5) })
  }

  // Only this proxy receives the named inserts, not the rest of the part.
  mates(...names) {
    this.cur.boxes.at(-1).mates = names
    return this
  }

  cyl(mat, [x, y, z], r, len, axis = 'x', { r2 = r, seg = 28, solid = false } = {}) {
    const geo = new THREE.CylinderGeometry(r2, r, len, seg)
    if (axis === 'x') geo.rotateZ(-Math.PI / 2)
    if (axis === 'z') geo.rotateX(Math.PI / 2)
    geo.translate(x, y, z)
    this.add(mat, geo)
    if (solid) {
      const diameter = 2 * Math.max(r, r2)
      this.proxy(new THREE.Vector3(x, y, z), ['x', 'y', 'z'].map((a) => a === axis ? len : diameter))
    }
    return this
  }

  // Extrude a front-view outline (x, y) between two depths.
  extrudeZ(mat, pts, z0, z1, bevel = 0) {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), {
      depth: z1 - z0 - bevel,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel * 0.6,
      bevelOffset: -bevel * 0.6,
      bevelSegments: 3,
    })
    geo.translate(0, 0, z0)
    this.add(mat, geo)
    return this
  }

  // Extrude a side-view outline (z, y) between two x positions.
  extrudeX(mat, pts, x0, x1, bevel = 0) {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), {
      depth: x1 - x0 - 2 * bevel,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 3,
    })
    geo.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, x1 - bevel, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1))
    this.add(mat, geo)
    return this
  }

  // Printed label. `face` is the direction it looks toward.
  decal(mat, [x, y, z], w, h, face = 'z', opts = {}) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
    const m = new THREE.Matrix4()
    if (face === 'x') m.makeRotationY(Math.PI / 2)
    if (face === '-x') m.makeRotationY(-Math.PI / 2)
    if (face === 'y') m.makeRotationX(-Math.PI / 2)
    if (face === '-y') m.makeRotationX(Math.PI / 2)
    if (face === '-z') m.makeRotationY(Math.PI)
    if (opts.spin) m.multiply(new THREE.Matrix4().makeRotationZ(opts.spin))
    m.setPosition(x, y, z)
    if (this.matrix) m.premultiply(this.matrix)
    m.decompose(mesh.position, mesh.quaternion, mesh.scale)
    mesh.receiveShadow = true
    this.cur.inner.add(mesh)
    return mesh
  }

  // Merge each part's pieces per material so the whole robot stays cheap to draw.
  finish() {
    for (const part of Object.values(this.parts)) {
      for (const [mat, geos] of part.pending) {
        const mesh = new THREE.Mesh(mergeGeometries(geos), mat)
        mesh.castShadow = !mat.transparent
        mesh.receiveShadow = true
        part.inner.add(mesh)
      }
      part.pending.clear()
    }
    // Children were created after their parents, so tag them first.
    for (const part of Object.values(this.parts).reverse()) {
      part.inner.traverse((o) => (o.userData.part ??= part.name))
    }
    return this.parts
  }
}
