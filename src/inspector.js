import * as THREE from 'three'
import { JOINTS, jointValue, stability } from './rig.js'
import { worstOverlaps } from './clearance.js'
import './inspector.css'

export function inspect({ parts, root, rig, renderer, scene, camera, screen, unlight, hold }) {
  const panel = document.createElement('details')
  panel.id = 'inspect'
  panel.innerHTML = `
    <summary>Mechanical inspector</summary>
    <section>
      <select id="part" aria-label="Robot part"></select>
      <small id="origin"></small>
      <select id="drive" aria-label="Joint"></select>
      <div id="adjust">
        <div><output id="reading"></output><button id="reset">Reset joint</button></div>
        <input id="travel" type="range" aria-label="Joint travel" step="any">
        <div><small id="low"></small><small id="high"></small></div>
      </div>
      <div><label><input id="axes" type="checkbox" checked> Axes</label>
      <label><input id="boxes" type="checkbox"> All boxes</label>
      <label><input id="balance3d" type="checkbox"> Balance</label></div>
      <div><select id="viewMode" aria-label="Robot display"><option>Solid</option><option>Wireframe</option><option>Transparent</option></select>
      <label>Light <input id="light" type="range" min="0" max="3" step="0.05" value="1"></label></div>
      <p id="clearance" role="status"></p>
      <small id="metrics"></small>
    </section>`
  document.body.append(panel)
  const $ = (id) => panel.querySelector('#' + id)
  const part = $('part'), drive = $('drive'), travel = $('travel')
  for (const p of Object.values(parts)) part.add(new Option(`${p.label} · ${p.name}`, p.name))

  // Draw helpers after the final colour pass. They never cast shadows, affect
  // ambient occlusion, or intercept a click on the model.
  const overlay = new THREE.Scene()
  const axes = new THREE.AxesHelper(155)
  axes.matrixAutoUpdate = false
  axes.add(new THREE.Mesh(new THREE.SphereGeometry(10), new THREE.MeshBasicMaterial({ color: 0xffab31 })))
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.018), new THREE.MeshBasicMaterial({ color: 0x00ffbc }))
  const support = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x00ffbc }))
  support.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(8 * 3), 3))
  support.frustumCulled = false
  overlay.add(axes, center, support)
  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 2, 2))
  const boxes = Object.values(parts).flatMap((p) => p.boxes.map(({ h, m }) => {
    const wire = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ transparent: true, depthTest: false }))
    wire.matrixAutoUpdate = false
    overlay.add(wire)
    return { p, wire, local: m.clone().scale(h) }
  }))

  const meshes = []
  // The face updates its own material on every frame, including in X-ray views.
  root.traverse((o) => { if (o.isMesh && o !== screen) meshes.push([o, o.material]) })
  const modes = {
    Wireframe: new THREE.MeshBasicMaterial({ wireframe: true, color: 0x17324c }),
    Transparent: new THREE.MeshNormalMaterial({ transparent: true, opacity: 0.24, depthWrite: false }),
  }
  $('viewMode').onchange = () => {
    for (const [mesh, original] of meshes) mesh.material = modes[$('viewMode').value] ?? original
  }
  const light = scene.environmentIntensity
  $('light').oninput = () => { scene.environmentIntensity = light * $('light').valueAsNumber }

  let override, joint
  const reset = () => { override = null; $('reset').disabled = true }
  $('reset').onclick = reset
  drive.onchange = () => {
    reset()
    joint = JOINTS[drive.value]
    $('adjust').hidden = !joint
    if (!joint) return
    travel.min = Math.min(0, joint.travel)
    travel.max = Math.max(0, joint.travel)
    $('low').textContent = `${+Number(travel.min).toFixed(2)} ${joint.unit}`
    $('high').textContent = `${+Number(travel.max).toFixed(2)} ${joint.unit}`
  }
  function select(name) {
    part.value = name
    drive.replaceChildren()
    JOINTS.forEach((j, i) => {
      if (j.part === name) drive.add(new Option(`${j.unit === '°' ? 'Hinge' : 'Rail'} · ${j.axis.toUpperCase()} axis`, i))
    })
    drive.disabled = !drive.length
    if (drive.disabled) drive.add(new Option('Linked motion · read only', ''))
    drive.onchange()
  }
  part.onchange = () => select(part.value)
  select('pack')
  travel.oninput = () => {
    hold()
    override = { joint, value: travel.valueAsNumber }
    $('reset').disabled = false
  }
  let last = 0, frames = 0
  panel.ontoggle = () => {
    renderer.info.autoReset = !panel.open
    renderer.info.reset()
    last = performance.now()
    frames = 0
    if (panel.open) return unlight()
    reset()
    $('viewMode').value = 'Solid'
    $('viewMode').onchange()
    $('light').value = 1
    $('light').oninput()
  }

  function update(pose, t, busy) {
    const selected = parts[part.value]
    axes.visible = $('axes').checked
    axes.matrix.copy(selected.g.matrixWorld)
    axes.matrixWorldNeedsUpdate = true
    const xyz = selected.g.position.toArray().map(Math.round).join(', ')
    $('origin').textContent = `Local pivot (${xyz}) mm · ${(100 * t).toFixed(1)}%`
    if (joint) {
      travel.disabled = !!busy
      if (!override) travel.value = jointValue(joint, pose)
      $('reading').value = `${travel.valueAsNumber.toFixed(1)} ${joint.unit}${override ? ' · Manual' : ''}`
    }
    const hits = worstOverlaps(parts, root)
    const red = new Set(hits.flatMap((h) => h.pair.split('+')))
    for (const { p, wire, local } of boxes) {
      const hit = red.has(p.name)
      wire.visible = hit || p === selected || $('boxes').checked
      if (!wire.visible) continue
      wire.matrix.multiplyMatrices(p.inner.matrixWorld, local)
      wire.matrixWorldNeedsUpdate = true
      wire.material.color.set(hit ? 0xff2036 : p === selected ? 0xffad19 : 0x0b546b)
      wire.material.opacity = hit || p === selected ? 1 : 0.25
    }
    const com = rig.balance(root)
    const { hull, margin } = stability(rig.soles(), com.x, com.z)
    center.visible = support.visible = $('balance3d').checked
    center.position.copy(com).multiplyScalar(0.001)
    const points = support.geometry.attributes.position
    hull.forEach(([x, z], i) => points.setXYZ(i, x / 1000, 0, z / 1000))
    points.needsUpdate = true
    support.geometry.setDrawRange(0, hull.length)
    $('clearance').classList.toggle('warning', !!hits.length || margin < 0)
    $('clearance').textContent = (hits.map((h) => `${h.pair}: ${h.depth} mm`).join(' · ') || 'No overlap > 4 mm') + ` · ${Math.round(margin)} mm balance margin`
    const now = performance.now()
    frames++
    if (now - last > 500) {
      const { calls, triangles } = renderer.info.render
      $('metrics').textContent = `${(frames * 1000 / (now - last)).toFixed(1)} fps · ${calls} draws · ${Math.round(triangles / 1000)}k triangles`
      frames = 0
      last = now
    }
    const clear = renderer.autoClear
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(overlay, camera)
    renderer.autoClear = clear
    renderer.info.reset()
  }
  return { select, reset, update, get open() { return panel.open }, get override() { return override } }
}
