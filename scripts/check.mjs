// Checks the mechanism without a browser: `npm run check`.
// Sample the solid proxies and projected balance point, not every mesh vertex.
import assert from 'node:assert/strict'
import * as THREE from 'three'

// The model only needs a canvas to paint its labels on, which this check never looks at.
const ink = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : ink), apply: () => ink, set: () => true })
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ink }) }

const { Builder } = await import('../src/builder.js')
const { buildModel } = await import('../src/model.js')
const { Rig, poseAt, stability, JOINTS, STAGES, SERVOS, CLUNKS } = await import('../src/rig.js')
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

for (const part of Object.values(parts)) {
  assert(part.boxes.length, `${part.name} has no collision shape`)
  for (const { h } of part.boxes) assert(h.toArray().every((x) => x > 0), `Invalid box on ${part.name}`)
}
console.log(`✓ ${Object.keys(parts).length} parts covered by ${Object.values(parts).flatMap(p => p.boxes).length} boxes`)

// Try to overdrive each stop in both directions, including negative travel.
for (const joint of JOINTS) {
  const { g, pivot } = parts[joint.part]
  for (const end of [0, 1]) {
    rig.apply(poseAt(1 - end), { joint, value: (end ? 2 : -1) * joint.travel })
    const actual = joint.unit === '°' ? THREE.MathUtils.radToDeg(g.rotation[joint.axis]) : g.position[joint.axis] - pivot[joint.axis]
    assert(Math.abs(actual - joint.travel * end) < 1e-8, `${joint.part} missed stop ${end}`)
  }
}
console.log(`✓ ${JOINTS.length} drives held both stops`)

// Negative control: force the drum through its closed doors, then release it.
rig.apply(poseAt(0))
parts.drum.g.position.z += 55
const forced = worstOverlaps(parts, root, TOLERANCE)
for (const flap of ['flapT', 'flapB']) assert(forced.some(h => h.pair.split('+').includes(flap) && h.pair.split('+').includes('drum')))
console.log('✓ Forced drum +55 mm:', forced.map(h => `${h.pair} ${h.depth} mm`).join(', '))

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
    const m = stability(rig.soles(), com.x, com.z).margin
    assert(Number.isFinite(m), `Invalid balance at ${label}`)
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

function* transformation(reverse = false) {
  // 200 samples per second, with both endpoints and all latch times.
  const steps = 2600
  let previous = reverse ? -270 : 0
  for (let i = 0; i <= steps; i++) {
    const t = (reverse ? steps - i : i) / steps
    const pose = poseAt(t)
    yield ['t=' + t.toFixed(5), pose]
    const angle = THREE.MathUtils.radToDeg(parts.pack.g.rotation.y)
    assert((reverse ? angle >= previous : angle <= previous) && Math.abs(angle - previous) < 2, `Tray reversed or jumped at ${t}`)
    previous = angle
    if (parts.drum.g.position.z > -270) {
      assert.equal(parts.flapT.g.rotation.x, -Math.PI / 2)
      assert.equal(parts.flapB.g.rotation.x, Math.PI / 2)
    }
    for (const arm of [pose.armL, pose.armR]) if (arm.curl > 0) assert.equal(arm.hand, 1)
  }
  assert(previous === (reverse ? 0 : -270), 'Tray did not reach its stop')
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
test('fold', transformation(true))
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
