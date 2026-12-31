import * as THREE from 'three'

// Development check: do any two rigid parts cut through each other?
// Uses the separating-axis test between every pair of solid boxes.
export function worstOverlaps(parts, root, tolerance = 4) {
  root.updateMatrixWorld(true)
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert()
  const bodies = Object.values(parts).filter((p) => p.boxes.length).map((p) => ({
    name: p.name,
    boxes: p.boxes.map(({ m, h }) => {
      const w = new THREE.Matrix4().multiplyMatrices(inv, p.inner.matrixWorld).multiply(m)
      const axes = [0, 1, 2].map((i) => new THREE.Vector3().setFromMatrixColumn(w, i).normalize())
      return { c: new THREE.Vector3().setFromMatrixPosition(w), axes, h: [h.x, h.y, h.z], r: h.length() }
    }),
  }))
  const hits = []
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      let worst = 0
      let where = null
      for (const a of bodies[i].boxes) for (const b of bodies[j].boxes) {
        const d = penetration(a, b)
        if (d > worst) {
          worst = d
          where = a.c.toArray().map(Math.round) + ' / ' + b.c.toArray().map(Math.round)
        }
      }
      // Lift plates sit inside their hollow trays by design.
      if (/^(shin|thigh)(.)\+(calf|ham)\2$/.test(bodies[i].name + '+' + bodies[j].name)) continue
      if (worst > tolerance) hits.push({ pair: bodies[i].name + '+' + bodies[j].name, depth: +worst.toFixed(1), where })
    }
  }
  return hits
}

function penetration(a, b) {
  const t = b.c.clone().sub(a.c)
  if (t.length() > a.r + b.r) return 0
  const axes = [...a.axes, ...b.axes]
  for (const x of a.axes) for (const y of b.axes) {
    const c = x.clone().cross(y)
    if (c.lengthSq() > 1e-4) axes.push(c.normalize())
  }
  let min = Infinity
  for (const n of axes) {
    const ra = a.axes.reduce((s, x, i) => s + Math.abs(x.dot(n)) * a.h[i], 0)
    const rb = b.axes.reduce((s, x, i) => s + Math.abs(x.dot(n)) * b.h[i], 0)
    const o = ra + rb - Math.abs(t.dot(n))
    if (o <= 0) return 0
    min = Math.min(min, o)
  }
  return min
}
