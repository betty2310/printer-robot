// Checks the mechanism without a browser: `npm run check`.
// At every moment of the transformation, and while the robot walks, waves,
// shoots and dances, no rigid part may cut into another and the balance point
// must stay inside the outline of the boots that are on the floor.
import * as THREE from 'three'

// The model only needs a canvas to paint its labels on, which this check never looks at.
const ink = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : ink), apply: () => ink, set: () => true })
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) }

const { Builder } = await import('../src/builder.js')
const { buildModel } = await import('../src/model.js')
const { Rig, poseAt, stability, STAGES, SERVOS, CLUNKS } = await import('../src/rig.js')
const { Walker } = await import('../src/walker.js')
const { ACT_LENGTH, applyAct } = await import('../src/acts.js')
const { worstOverlaps } = await import('../src/clearance.js')

const TOLERANCE = 4 // mm of overlap that counts as a collision
const MARGIN = 100 // mm the balance point must keep from the edge of the boots when both are down
const STEP_MARGIN = 25 // the same while it stands on one boot
const root = new THREE.Group()
root.scale.setScalar(0.001)
const { parts } = buildModel(new Builder(root), null)
const rig = new Rig(parts)
const verbose = process.argv.includes('-v')

const problems = []
function test(name, poses, need = MARGIN) {
  const hits = new Map()
  let margin = Infinity
  let worstAt = ''
  let n = 0
  for (const [label, P] of poses) {
    rig.apply(P)
    root.updateMatrixWorld(true)
    const com = rig.balance(root)
    const m = stability(rig.soles(P), com.x, com.z).margin
    if (m < margin) [margin, worstAt] = [m, label]
    for (const h of worstOverlaps(parts, root, TOLERANCE)) {
      const was = hits.get(h.pair)
      if (!was || h.depth > was.depth) hits.set(h.pair, { ...h, at: label, from: was?.from ?? label })
    }
    n++
  }
  if (margin < need) problems.push(`${name}: balance point only ${margin.toFixed(0)} mm inside the boots at ${worstAt}, need ${need}`)
  for (const h of hits.values()) problems.push(`${name}: ${h.pair} overlap by ${h.depth} mm at ${h.at} (first at ${h.from}), near ${h.where}`)
  console.log(`${hits.size ? '✗' : '✓'} ${name.padEnd(10)} ${String(n).padStart(4)} poses, ${hits.size} collisions, balance margin at least ${margin.toFixed(0)} mm`)
}

function* transformation(steps = 400) {
  for (let i = 0; i <= steps; i++) yield ['t=' + (i / steps).toFixed(4), poseAt(i / steps)]
}

function* acting(name) {
  const act = { name, t: 0, shots: 0 }
  const dt = 1 / 30
  for (let on = true; on; ) {
    const P = poseAt(1)
    on = applyAct(act, P, dt)
    yield [act.t.toFixed(2) + ' s', P]
  }
}

function* walking(goals, seconds = 60) {
  const walker = new Walker(rig)
  walker.go(goals)
  const dt = 1 / 30
  for (let time = 0; time < seconds; time += dt) {
    const P = poseAt(1)
    walker.update(dt, P, time ? rig.com : null) // the balance point of the pose before
    yield [time.toFixed(2) + ' s', P]
    if (!walker.busy) return
  }
  problems.push('walking: did not arrive within ' + seconds + ' s')
}

test('transform', transformation())
for (const name of Object.keys(ACT_LENGTH)) test(name, acting(name))
const loop = []
for (let i = 0; i < 9; i++) loop.push({ x: 720 * Math.sin((i / 8) * Math.PI * 2), z: -150 + 640 * (1 - Math.cos((i / 8) * Math.PI * 2)) })
test('walk loop', walking([...loop, { face: 0 }], 240), STEP_MARGIN)
test('walk turn', walking([{ x: -900, z: -700 }, { face: 0 }], 120), STEP_MARGIN)

if (verbose) {
  console.log('\nStages:')
  for (const [at, title] of STAGES) console.log('  ' + at.toFixed(2), title)
  console.log('Servos:', SERVOS.join(' '))
  console.log('Locks: ', CLUNKS.join(' '))
}
if (problems.length) {
  console.error('\n' + problems.join('\n'))
  process.exit(1)
}
