import * as THREE from 'three'
import { M, makeLabels } from './materials.js'

const D2R = Math.PI / 180
export const SLOPE = Math.atan(61 / 150) // tilt of the control console

// Joint positions, in printer coordinates (mm).
export const J = {
  ankle: { x: 150, y: 342, z: -200 },
  knee: { y: 385, z: 320 }, // the seam between drawer 1 and drawer 2
  hip: { x: 150, y: 428, z: -100 },
  crank: { x: 290, y: 1040, z: 123 },
  shoulder: { x: 215, y: 1095, z: 123 },
  headLink: { x: -35, y: 1001, z: 163 },
  headEar: { x: -35, y: 978, z: 296 },
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
// The blue front cover rises from left to right like a wave.
const hump = (x) => 630 + 94 * smooth(-175, 40, x)

const slopeFrame = (x) =>
  new THREE.Matrix4().makeTranslation(x, 1040, 236).multiply(new THREE.Matrix4().makeRotationX(SLOPE))

// Three millimetres of pitch diameter per tooth. The relieved roots leave
// space for the opposite tooth tips, and the drilled web exposes the backing.
function spur(teeth) {
  const radius = teeth * 1.5
  const points = []
  for (let i = 0; i < teeth; i++) {
    for (const [offset, r] of [[-0.28, radius - 4.1], [-0.1, radius + 2.6], [0.1, radius + 2.6], [0.28, radius - 4.1]]) {
      const a = (i + offset) * 2 * Math.PI / teeth
      points.push(new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)))
    }
  }
  const outline = new THREE.Shape(points)
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3
    const hole = new THREE.Path()
    hole.absarc(radius * 0.58 * Math.cos(a), radius * 0.58 * Math.sin(a), radius * 0.14, 0, 2 * Math.PI, true)
    outline.holes.push(hole)
  }
  return new THREE.ExtrudeGeometry(outline, { depth: 5, bevelSegments: 1, bevelSize: 0.35, bevelThickness: 0.45, curveSegments: 5 })
}

export function buildModel(b, faceTexture) {
  const L = makeLabels()
  const { box, cyl } = { box: b.box.bind(b), cyl: b.cyl.bind(b) }
  const wheel = spur(24), pinion = spur(16)

  // ---------------------------------------------------------------- cabinet → boots
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    const X = (a, c) => [s * a, s * c]
    const boot = { label: 'Shoe cabinet', role: 'boots' }

    b.part('foot' + side, null, [s * J.ankle.x, 0, J.ankle.z], { ...boot, mass: 5.5, com: [s * 150, 150, -150] })
    box(M.cabinet, X(13, 289), [30, 44], [-300, 4], 2)
    box(M.cabinet, X(277, 289), [30, 283], [-300, 4], 2)
    box(M.cabinet, X(277, 289), [278, 302], [-300, -66], 2)
    box(M.cabinet, X(13, 25), [30, 283], [-300, 4], 2)
    box(M.cabinet, X(13, 25), [278, 302], [-300, -66], 2)
    box(M.cabinet, X(13, 289), [30, 302], [-300, -284], 2)
    box(M.edge, X(13, 26), [288, 302], [-300, -66], 2, false)
    box(M.edge, X(276, 289), [288, 302], [-300, -66], 2, false)
    // Ankle rails
    box(M.dark, X(27, 33), [46, 280], [-232, -168], 2, false)
    box(M.dark, X(268, 274), [46, 280], [-232, -168], 2, false)
    for (const x of [45, 255]) caster(x * s, -265)

    // Rear side skin of the tray unit stays with the boot as an ankle guard.
    b.part('guard' + side, 'foot' + side, [s * 298, 303, -150], { label: 'Side panel', role: 'boots', mass: 0.4, com: [s * 290, 380, -150] })
    b.extrudeX(M.beige, [[-300, 303], [24, 303], [-88, 469], [-300, 469]], ...X(284, 298).sort((a, c) => a - c), 2)
    b.cur.boxes.push(solid(...X(284, 298).sort((a, c) => a - c), 303, 469, -300, -108))

    b.part('toe' + side, 'foot' + side, [s * 150, 0, 0], { ...boot, mass: 5.5, com: [s * 150, 150, 170] })
    box(M.cabinet, X(36, 264), [45, 51], [0, 302], 2)
    box(M.cabinet, X(291, 301), [30, 284], [0, 302], 2)
    box(M.cabinet, X(3, 11), [30, 284], [0, 302], 2)
    box(M.cabinet, X(3, 299), [32, 282], [302, 318], 3) // door
    box(M.rubber, X(4, 298), [30, 40], [315, 320.5], 2, false) // bumper
    if (s > 0) {
      cyl(M.steel, [22, 258, 318.5], 7, 3, 'z')
      box(M.dark, [20.6, 23.4], [254, 262], [319.6, 320.4], 0, false)
    }
    b.decal(L.hazard, [s * 156, 300.5, 268], 280, 34, 'y')
    box(M.edge, X(3, 310), [284, 300], [214, 330], 2)
    box(M.edge, X(3, 11), [284, 300], [-66, 216], 2)
    box(M.edge, X(291, 310), [284, 300], [-66, 216], 2)
    cyl(M.knob, [s * 34, 196, 326], 7, 18, 'z')
    b.add(M.knob, new THREE.SphereGeometry(14, 24, 16).scale(1, 1, 0.72).translate(s * 34, 196, 342))
    for (const x of [45, 255]) caster(x * s, 262)
  }
  function caster(x, z) {
    cyl(M.rubber, [x, 15, z], 15, 18, 'x')
    cyl(M.steel, [x, 15, z], 7, 22, 'x')
    box(M.dark, [x - 13, x + 13], [22, 32], [z - 12, z + 12], 2, false)
  }

  // ---------------------------------------------------------------- drawers → legs
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    const X = (a, c) => [s * a, s * c]
    // The two halves of a tray share one handle, which splits down the middle.
    const drawer = (mat, y0, y1) => {
      box(mat, X(2, 298), [y0, y1], [298, 320], 5)
      box(M.recess, X(1, 82), [y1 - 27, y1 - 13], [319.4, 320.5], 0, false) // grip recess
      box(mat, X(1, 86), [y1 - 14, y1 - 9], [318, 323.5], 1.6, false) // lip above it
      box(M.beigeDark, X(100, 292), [y0 + 9, y0 + 11.5], [319.6, 320.5], 0, false)
      if (s > 0) {
        // paper level window
        box(M.bezel, X(262, 278), [y0 + 22, y0 + 60], [319.4, 320.7], 1, false)
        box(M.keyLight, X(265, 275), [y0 + 25, y0 + 44], [320.4, 321.1], 0, false)
        b.decal(L.paperSize, [s * 226, y0 + 41, 320.9], 40, 25)
      }
    }

    b.part('shin' + side, null, [s * J.ankle.x, J.ankle.y, J.ankle.z], { label: 'Paper tray 2', role: 'shins', mass: 4.1 })
    drawer(M.beige, 303, 382)
    box(M.beige, X(8, 280), [306, 382], [20, 298], 4).mates('calf' + side) // hollow lift-plate tray
    box(M.dark, X(62, 238), [306, 380], [-268, 20], 4) // narrow enough to lean inside the boot
    // Side skin, cut on a slant so that it becomes calf armour.
    // It is thinner than the guard behind it, to slip past the rim of the boot.
    b.extrudeX(M.beige, [[28, 303], [296, 303], [296, 469], [-84, 469]], ...X(290, 298).sort((a, c) => a - c), 2)
    b.cur.boxes.push(solid(...X(290, 298).sort((a, c) => a - c), 303, 469, 28, 296))
    // Underside of the drawer, which becomes the front of the shin.
    box(M.blue, X(42, 246), [282, 308], [28, 184], 9)
    // The enclosed drive faces down into the cabinet when the drawer is shut.
    box(M.dark, X(60, 228), [279, 290], [44, 166], 6, false)
    b.cur.boxes.push(solid(...X(60, 228).sort((a, c) => a - c), 268, 290, 44, 166))
    box(M.glow, X(93, 195), [276, 280], [151, 156], 1, false)
    const gears = []
    for (const [x, geo, material] of [[116, wheel, M.steel], [176, pinion, M.brass]]) {
      const mesh = new THREE.Mesh(geo, material)
      mesh.position.set(s * x, 278, 100)
      mesh.rotation.x = Math.PI / 2
      mesh.castShadow = mesh.receiveShadow = true
      b.cur.inner.add(mesh)
      gears.push(mesh)
      cyl(M.dark, [s * x, 273, 100], 10, 10, 'y', { seg: 20 })
      cyl(M.steel, [s * x, 269, 100], 7, 4, 'y', { seg: 6 })
      cyl(M.rubber, [s * x, 267, 100], 3, 1, 'y', { seg: 6 })
    }
    b.cur.gears = gears
    for (const x of [70, 218]) for (const z of [55, 155]) cyl(M.steel, [s * x, 279, z], 4, 3, 'y', { seg: 6 })
    box(M.blue, X(26, 262), [301.5, 308], [196, 286], 4, false)
    b.decal(L.hazard, [s * 144, 301.2, 241], 200, 25, '-y')
    for (const x of [40, 248]) cyl(M.steel, [s * x, 300.6, 241], 5, 3, 'y')
    for (const x of [72, 228]) {
      cyl(M.steel, [s * x, 343, -140], 13, 230, 'z')
      cyl(M.steel, [s * x, 298, -100], 7, 180, 'z')
    }
    cyl(M.steel, [s * 150, J.ankle.y, J.ankle.z], 24, 216, 'x')
    cyl(M.steel, [s * 150, J.knee.y, J.knee.z], 6, 260, 'x')
    for (const x of [62, 238]) {
      cyl(M.dark, [s * x, J.knee.y, J.knee.z], 11, 56, 'x')
      for (const d of [-21, 21]) cyl(M.steel, [s * (x + d), J.knee.y, J.knee.z], 12, 6, 'x')
    }
    // Paper-size guides behind the tray, seen as calf pistons.
    for (const x of [90, 200]) cyl(M.dark, [s * x, 378, 60], 12, 190, 'z')
    if (s < 0) b.decal(L.t2, [-205, 352, 320.8], 74, 25)

    // Paper lift plate: rises out of the tray and fills out the calf.
    b.part('calf' + side, 'shin' + side, [0, 0, 0], { label: 'Paper tray 2', role: 'shins', mass: 0.8, com: [s * 150, 350, 120] })
    box(M.dark, X(34, 256), [318, 376], [20, 250], 8)
    for (let i = 0; i < 4; i++) box(M.steel, X(52, 238), [372, 379], [44 + i * 50, 66 + i * 50], 3, false)

    b.part('thigh' + side, null, [s * J.hip.x, J.hip.y, J.hip.z], { label: 'Paper tray 1', role: 'thighs', mass: 3.1 })
    drawer(M.beige, 387, 467)
    box(M.beige, X(8, 280), [389, 466], [-52, 298], 4).mates('ham' + side) // hollow lift-plate tray
    box(M.dark, X(62, 130), [392, 464], [-168, -52], 6)
    cyl(M.steel, [s * 66, J.hip.y, J.hip.z], 26, 130, 'x')
    for (const x of [100, 200]) cyl(M.dark, [s * x, J.knee.y, J.knee.z], 11, 18, 'x')
    // Top of the drawer, which becomes the front of the thigh.
    box(M.blue, X(54, 228), [460, 478], [20, 250], 8)
    box(M.beigeDark, X(58, 204), [472, 484], [44, 190], 5)
    box(M.glow, X(76, 84), [482, 485.6], [60, 174], 1.5, false)
    box(M.glow, X(178, 186), [482, 485.6], [60, 174], 1.5, false)
    b.decal(L.hazard, [s * 141, 478.5, 224], 150, 21, 'y')
    b.decal(s < 0 ? L.unitL : L.unitR, [s * 131, 484.5, 117], 78, 24, 'y')
    for (const x of [66, 216]) for (const z of [34, 236]) cyl(M.steel, [s * x, 478.4, z], 5, 3, 'y')
    // Twin harness fastened to the tray, with crimped ends and a saddle clamp.
    for (const [x, mat] of [[21, M.rubber], [35, M.warn]]) {
      const path = new THREE.CatmullRomCurve3([[x, 474, 49], [x, 474, 76], [x + 5, 475, 122], [x + 5, 475, 168], [x, 474, 220]]
        .map(([u, y, z]) => new THREE.Vector3(s * u, y, z)))
      b.add(mat, new THREE.TubeGeometry(path, 18, 5, 8))
      for (const z of [52, 217]) cyl(M.steel, [s * x, 474, z], 6.5, 12, 'z', { seg: 10 })
    }
    for (const z of [38, 231]) box(M.dark, X(12, 44), [463, 483], [z - 9, z + 9], 2, false)
    box(M.steel, X(13, 53), [480, 483], [139, 148], 1, false)
    for (const x of [16, 50]) cyl(M.steel, [s * x, 475, 144], 3, 19, 'y', { seg: 6 })
    b.cur.boxes.push(solid(...X(12, 53).sort((a, c) => a - c), 466, 485, 29, 240))
    for (const x of [70, 216]) cyl(M.steel, [s * x, 392, 90], 9, 240, 'z')
    if (s < 0) b.decal(L.t1, [-205, 437, 320.8], 74, 25)
  }

  for (const [side, s] of [['L', -1], ['R', 1]]) {
    b.part('ham' + side, 'thigh' + side, [0, 0, 0], { label: 'Paper tray 1', role: 'thighs', mass: 0.8, com: [s * 140, 420, 120] })
    box(M.dark, [s * 34, s * 250], [394, 452], [10, 240], 8)
    for (let i = 0; i < 4; i++) box(M.steel, [s * 52, s * 232], [390.5, 397], [34 + i * 50, 56 + i * 50], 3, false)
  }

  // ---------------------------------------------------------------- main body, rear half
  const engine = { label: 'Print engine', role: 'waist' }
  const cavity = { label: 'Output bay', role: 'chest' }
  b.part('bodyR', null, [0, J.hip.y, J.hip.z], { label: 'Main body', role: 'torso', mass: 9.5, com: [0, 740, -170] })
  box(M.beigeDark, [-280, 280], [388, 466], [-300, -206], 4) // drive motor block
  // Its front is hidden behind the trays until the legs unfold. Then it is the pelvis.
  box(M.dark, [-112, 112], [396, 458], [-206.4, -203], 3, false)
  for (let i = 0; i < 6; i++) box(M.steel, [-92 + i * 34, -78 + i * 34], [402, 452], [-204, -201.4], 2, false)
  b.decal(L.hazard, [-196, 427, -205.4], 150, 19)
  b.decal(L.hazard, [196, 427, -205.4], 150, 19)
  // Back of the machine: mains inlet, rating plate, cover screws.
  box(M.rubber, [196, 252], [406, 450], [-302, -299], 3, false)
  box(M.dark, [208, 240], [416, 440], [-303.4, -301], 2, false)
  for (const x of [-268, 268]) for (const y of [400, 454]) cyl(M.steel, [x, y, -300.6], 5, 2.4, 'z')
  box(M.beigeDark, [-280, 280], [304, 392], [-300, -290], 3) // rear cover of tray 2
  box(M.dark, [-46, 46], [430, 560], [-150, -52], 8) // hip carriage
  box(M.dark, [-118, 118], [552, 630], [-160, -40], 8)
  // engine core shell
  box(M.navy, [-190, 196], [700, 706], [-306, 0], 1, false)
  box(M.beigeDark, [-190, 196], [470, 700], [-306, -300], 1, false)
  // back wall with the drum hidden inside
  box(M.navy, [-200, 286], [737, 765], [-318, -220], 2)
  box(M.navy, [-200, 286], [908, 939], [-318, -220], 2)
  box(M.navy, [-200, -178], [765, 908], [-318, -220], 2)
  box(M.navy, [178, 286], [765, 908], [-318, -220], 2)
  box(M.beigeDark, [-288, 288], [640, 946], [-320, -312], 2)
  for (const x of [-274, 0, 274]) for (const y of [656, 930]) cyl(M.steel, [x, y, -320.6], 5, 2.4, 'z')
  b.decal(L.plate, [186, 690, -320.9], 118, 69, '-z')
  b.decal(L.caution, [246, 900, -320.9], 34, 34, '-z')
  b.decal(L.vent, [-60, 900, -320.9], 300, 54, '-z')
  box(M.beige, [-286, -208], [736, 939], [-311, -218], 3)
  box(M.navy, [-210, -200], [736, 939], [-311, -218], 1, false)
  box(M.navy, [270, 288], [735, 939], [-318, -216], 3)
  box(M.beige, [-288, -282], [641, 735], [-312, -8], 2)
  box(M.navy, [-288, -206], [728, 735], [-312, -8], 2, false)
  box(M.navy, [-210, -206], [640, 735], [-312, -8], 1, false)
  // scanner deck, rear shell
  box(M.navy, [-290, 290], [948, 953], [-320, -16], 1)
  box(M.beige, [-290, -285], [948, 1032], [-320, -16], 2)
  box(M.blue, [285, 290], [948, 1032], [-320, -16], 2)
  box(M.beigeDark, [-290, 290], [948, 1032], [-320, -314], 2)
  box(M.beige, [-290, 290], [1026, 1032], [-320, -100], 2)
  box(M.glass, [-215, 215], [1031, 1033], [-290, -104], 1, false)
  hinge(290, -123)

  b.part('columnR', 'bodyR', [0, 0, 0], { label: 'Side column', role: 'right chest pillar', mass: 1.5, com: [-250, 820, -110] })
  box(M.beige, [-286, -212], [738, 911], [-10, -4], 2)
  box(M.beige, [-286, -280], [738, 911], [-212, -4], 2)
  box(M.navy, [-218, -212], [738, 911], [-212, -4], 2)
  box(M.navy, [-286, -212], [738, 744], [-212, -4], 1, false)
  box(M.navy, [-286, -212], [905, 911], [-212, -4], 1, false)
  box(M.beige, [-272, -226], [752, 896], [-6, -1.5], 6, false)
  box(M.glow, [-253, -245], [770, 878], [-2.5, 0.4], 1, false)

  b.part('shelfR', 'bodyR', [0, 0, 0], { ...cavity, mass: 0.4, com: [40, 845, -100] })
  box(M.blue, [-164, 262], [838, 842], [-206, 0], 1)
  for (let i = 0; i < 5; i++) box(M.navy, [-60 + i * 64, -56 + i * 64], [841, 844], [-200, 0], 1, false)

  const flap = { ...cavity, mass: 0.2 }
  b.part('flapT', 'bodyR', [0, 905, -218], { ...flap, com: [0, 870, -218] })
  box(M.navy, [-176, 176], [838, 905], [-219, -214], 1.5)
  b.part('flapB', 'bodyR', [0, 768, -218], { ...flap, com: [0, 800, -218] })
  box(M.navy, [-176, 176], [768, 836], [-219, -214], 1.5)
  b.part('drum', 'bodyR', [0, 836, -270], { label: 'Imaging drum', role: 'power core', mass: 2 })
  cyl(M.drum, [0, 836, -270], 34, 300, 'x', { seg: 40, solid: true })
  for (const s of [-1, 1]) {
    cyl(M.steel, [s * 160, 836, -270], 42, 14, 'x', { seg: 40, solid: true })
    cyl(M.brass, [s * 150, 836, -270], 40, 6, 'x', { seg: 40 })
    cyl(M.dark, [s * 162, 836, -270], 42.5, 3, 'x', { seg: 40 })
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6
      cyl(M.dark, [s * 167, 836 + 33 * Math.sin(a), -270 + 33 * Math.cos(a)], 3, 2, 'x', { seg: 6 })
    }
  }
  for (const x of [-100, -50, 0, 50, 100]) cyl(M.dark, [x, 836, -270], 37, 6, 'x', { seg: 40 })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    cyl(M.steel, [0, 836 + 38 * Math.sin(a), -270 + 38 * Math.cos(a)], 2.4, 320, 'x', { seg: 8 })
  }

  // side skins of the engine that slide inward to make the waist
  b.part('waistLR', 'bodyR', [0, 0, 0], { ...engine, mass: 1, com: [-250, 550, -160] })
  box(M.beige, [-286, -281], [470, 639], [-318, 0], 2)
  box(M.beige, [-286, -200], [634, 639], [-318, 0], 2, false)
  box(M.beigeDark, [-286, -196], [470, 639], [-312, -307], 2, false)
  b.part('waistRR', 'bodyR', [0, 0, 0], { ...engine, mass: 1, com: [250, 590, -160] })
  box(M.beige, [281, 286], [470, 566], [-318, 0], 2)
  box(M.blue, [281, 286], [567, 718], [-311.5, 0], 2)
  box(M.navy, [205, 286], [713, 718], [-311.5, 0], 2, false)
  box(M.beigeDark, [200, 286], [470, 718], [-312, -307], 2, false)
  b.decal(L.vent, [286.8, 520, -150], 240, 44, 'x')
  b.decal(L.ventBlue, [286.8, 650, -150], 220, 60, 'x')

  // bypass feeder "5" → backpack
  b.part('pack', 'bodyR', [-364, 0, -334], { label: 'Bypass tray 5', role: 'jet pack', mass: 4, com: [-330, 660, 0] })
  box(M.beige, [-358, -310], [560, 840], [-200, 200], 12)
  box(M.beige, [-354, -310], [486, 556], [-190, 200], 8)
  box(M.dark, [-314, -303], [506, 826], [-180, 180], 4)
  box(M.beigeDark, [-361, -350], [600, 790], [-170, 90], 5, false)
  box(M.grey, [-366, -350], [752, 800], [110, 160], 5, false)
  box(M.dark, [-364, -350], [640, 660], [-334, -196], 3, false)
  box(M.dark, [-364, -350], [740, 760], [-334, -196], 3, false)
  b.decal(L.ventTop, [-334, 840.8, 0], 40, 330, 'y')
  b.decal(L.t5, [-336, 520, 200.8], 32, 14)
  for (const z of [-84, 84]) {
    cyl(M.steel, [-306, 690, z], 62, 14, 'x', { seg: 40 })
    cyl(M.rubber, [-302, 690, z], 52, 9, 'x', { seg: 40 })
    cyl(M.glow, [-298.6, 690, z], 18, 5, 'x')
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI
      const g = new THREE.BoxGeometry(4, 96, 9)
      g.rotateX(a).translate(-299, 690, z)
      b.add(M.steel, g)
    }
  }

  // ---------------------------------------------------------------- main body, front half
  b.part('bodyF', 'bodyR', [0, 0, 0], { label: 'Front cover', role: 'torso', mass: 7, com: [0, 760, 190] })
  box(M.beige, [-206, 212], [470, 560], [306, 314], 3)
  const top = []
  for (let x = -200; x <= 206; x += 14) top.push([x, hump(x)])
  const r = 46
  b.extrudeZ(
    M.blue,
    [[206, 562], [-200 + r, 562], [-200 + r * 0.3, 562 + r * 0.25], [-200, 562 + r], ...top],
    306, 322, 6,
  )
  b.extrudeZ(M.blue, [...top, ...top.slice().reverse().map(([x, y]) => [x, y - 6])], 0, 312)
  b.cur.boxes.push(...[[-200, -60, 628], [-60, 206, 690]].map(([x0, x1, y1]) => solid(x0, x1, 566, y1, 306, 322)))
  // the raised wave line across the cover
  const wave = (x) => 600 + 58 * smooth(-170, 0, x) - 40 * smooth(20, 205, x)
  const crest = []
  for (let x = -168; x <= 200; x += 12) crest.push([x, wave(x)])
  b.extrudeZ(M.blue, [...crest, ...crest.slice().reverse().map(([x, y], i, a) => [x, y - 5 * Math.sin((Math.PI * i) / (a.length - 1)) - 0.5])], 320, 325.5)
  // output tray ribs
  for (let i = 0; i < 4; i++) box(M.navy, [40 + i * 38, 44 + i * 38], [722, 729], [40, 250], 1, false)
  // left column
  box(M.beige, [-298, -200], [641, 940], [314, 322], 3)
  box(M.beige, [-298, -292], [641, 940], [0, 318], 2)
  box(M.navy, [-205, -200], [641, 940], [0, 314], 1)
  b.decal(L.service, [-249, 716, 322.8], 60, 40)
  b.decal(L.caution, [-249, 668, 322.8], 22, 22)
  // scanner deck, front shell
  // Ear strips seat in the floor of the screen bay. The links and telescoping
  // post pass through the lid; the other walls still check against them.
  const post = ['neck0', 'neck1', 'neck2']
  box(M.navy, [-298, 298], [940, 945], [-16, 300], 1).mates('earL', 'earR')
  box(M.beige, [-298, -293], [940, 1040], [-16, 250], 2)
  box(M.blue, [293, 298], [940, 1032], [-16, 250], 2)
  box(M.beige, [-298, 298], [1034, 1040], [0, 204], 2).mates('headLink', ...post)
  box(M.beige, [-298, -142], [1034, 1040], [202, 236], 2)
  box(M.beige, [106, 298], [1034, 1040], [202, 236], 2)
  box(M.glass, [-215, 215], [1039, 1041], [0, 150], 1, false)
  for (const x of [-143, 73]) box(M.rubber, [x - 9, x + 9], [1038, 1041], [146, 236], 0.5, false)
  hinge(-290, 123)
  // console: left pad, blue panel with a bay where the screen sits
  const wedge = [[232, 930], [382, 930], [391, 938], [394, 964], [386, 979], [236, 1040], [232, 1040]]
  const lip = [[376, 930], [382, 930], [391, 938], [394, 964], [386, 979], [376, 983]]
  b.extrudeX(M.beige, wedge, -298, -202, 3)
  b.extrudeX(M.blue, wedge, -201, -138, 2)
  b.extrudeX(M.blue, lip, -138.5, 68.5)
  b.extrudeX(M.blue, wedge, 68, 298, 3)
  box(M.dark, [-138, 68], [930, 935], [232, 378], 1, false)
  // The links fold into the two channels along the screen bay.
  for (const [x0, x1] of [[-298, -140], [70, 298]]) {
    b.cur.boxes.push(solid(x0, x1, 930, 975, 236, 386))
    b.mates('headLink')
  }
  b.decal(L.model, [-108, 957, 394.6], 164, 20.5)
  b.within(slopeFrame(0), () => {
    box(M.beigeDark, [-284, -216], [-1, 1.5], [24, 128], 2, false)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) box(M.keyLight, [-280 + i * 16, -268 + i * 16], [0, 6], [30 + j * 13.4, 40 + j * 13.4], 2, false)
    box(M.navy, [-190, -148], [-1, 1.2], [26, 76], 2, false)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) cyl(M.key, [104 + i * 27, 1.5, 40 + j * 22], 9, 7, 'y')
    for (let i = 0; i < 3; i++) cyl(M.key, [104 + i * 27, 1, 130], 6, 5, 'y')
    cyl(M.key, [202, 1.5, 78], 8, 6, 'y')
    cyl(M.clear, [232, 1.5, 62], 9, 7, 'y')
    cyl(M.stop, [262, 1.5, 78], 9, 7, 'y')
    cyl(M.bezel, [230, 1, 102], 25, 4, 'y')
    cyl(M.start, [230, 3, 102], 21, 8, 'y')
    box(M.led, [190, 214], [0, 2.2], [140, 144], 0.8, false)
    box(M.bezel, [224, 248], [0, 2.2], [140, 144], 0.8, false)
    box(M.led, [262, 278], [0, 2.2], [140, 144], 0.8, false)
    b.decal(L.leds, [236, 0.9, 151], 100, 12, 'y')
  })

  b.part('shelfF', 'bodyF', [0, 0, 0], { ...cavity, mass: 0.4, com: [40, 850, 100] })
  box(M.blue, [-170, 268], [844, 849], [28, 205], 2)
  for (let i = 0; i < 5; i++) box(M.navy, [-60 + i * 64, -56 + i * 64], [848, 853], [32, 196], 1, false)

  b.part('waistLF', 'bodyF', [0, 0, 0], { ...engine, mass: 1, com: [-250, 550, 160] })
  box(M.beige, [-298, -200], [470, 639], [324, 331], 3)
  box(M.beige, [-298, -293], [470, 639], [0, 328], 2)
  box(M.beige, [-298, -200], [634, 639], [0, 328], 2, false)
  b.part('waistRF', 'bodyF', [0, 0, 0], { ...engine, mass: 1, com: [250, 590, 160] })
  box(M.beige, [207, 298], [470, 563], [324, 331], 3)
  box(M.blue, [207, 298], [564, 730], [324, 333], 4)
  box(M.beige, [293, 298], [470, 563], [0, 328], 2)
  box(M.blue, [293, 298], [564, 730], [0, 328], 2)
  box(M.blue, [207, 298], [725, 730], [0, 328], 2, false)
  b.decal(L.brand, [251, 592, 333.8], 76, 21)
  b.decal(L.vent, [298.8, 518, 150], 250, 50, 'x')
  b.decal(L.ventBlue, [298.8, 640, 150], 250, 70, 'x')

  function hinge(x, z) {
    cyl(M.steel, [x, 1040, z], 9, 200, 'z')
    for (const d of [-90, 0, 90]) cyl(M.dark, [x, 1040, z + d], 12, 30, 'z')
    for (const s of [-1, 1]) {
      cyl(M.brass, [x, 1040, z + s * 73], 12, 4, 'z')
      cyl(M.steel, [x, 1040, z + s * 106], 10, 3, 'z')
      cyl(M.rubber, [x, 1040, z + s * 108], 5, 2, 'z', { seg: 6 })
    }
  }
  function solid(x0, x1, y0, y1, z0, z1) {
    return {
      m: new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
      h: new THREE.Vector3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2),
    }
  }

  // ---------------------------------------------------------------- touchscreen → head
  const neck = { label: 'Touchscreen', role: 'head' }
  for (let i = 0; i < 3; i++) {
    b.part('neck' + i, i ? 'neck' + (i - 1) : 'bodyF', [0, 0, 0], { ...neck, mass: 0.2, com: [0, 1000, 205] })
    // Concentric sleeves nest in one another and in the screen housing.
    cyl(i === 1 ? M.steel : M.dark, [0, 1002, 205], 46 - i * 6, 50, 'y', { seg: 40, solid: true })
      .mates(...post.slice(i + 1), 'head', 'brow')
  }
  const link = J.headLink
  b.part('headLink', 'bodyF', [link.x, link.y, link.z], { ...neck, mass: 0.3 })
  for (const s of [-1, 1]) {
    const e = J.headEar
    const len = Math.hypot(e.y - link.y, e.z - link.z)
    const angle = -Math.atan2(e.y - link.y, e.z - link.z)
    const center = new THREE.Vector3(link.x + s * 108, (e.y + link.y) / 2, (e.z + link.z) / 2)
    const g = new THREE.BoxGeometry(9, 20, len + 14)
    g.rotateX(angle).translate(center.x, center.y, center.z)
    b.add(M.steel, g)
    // Check the span between bearings, not the tabs embedded in the pins.
    const frame = new THREE.Matrix4().makeRotationX(angle).setPosition(center)
    b.within(frame, () => b.proxy(new THREE.Vector3(), [9, 20, len - 26]))
    cyl(M.dark, [link.x + s * 108, link.y, link.z], 13, 12, 'x')
  }
  b.part('head', 'bodyF', [J.headEar.x, J.headEar.y, J.headEar.z], { ...neck, mass: 1.6 })
  let screen
  b.within(slopeFrame(-35), () => {
    box(M.bezel, [-101, 101], [-14, 1.5], [12, 138], 5)
    box(M.navy, [-99, 99], [-72, -12], [14, 80], 9).mates('earL', 'earR') // ear hinges
    box(M.navy, [-86, 86], [-48, -12], [70, 134], 9)
    box(M.dark, [-60, 60], [-56, -40], [80, 128], 6)
    for (const s of [-1, 1]) {
      cyl(M.steel, [s * 103, -35, 79], 17, 10, 'x')
      cyl(M.glow, [s * 108, -35, 79], 9, 3, 'x')
    }
    for (let i = 0; i < 4; i++) cyl(M.key, [-89, 2, 34 + i * 22], 6, 4, 'y')
    screen = b.decal(
      new THREE.MeshBasicMaterial({ map: faceTexture, toneMapped: false }),
      [11, 2.2, 75], 166, 100, 'y',
    )
    b.decal(M.screenGlass, [11, 2.5, 75], 166, 100, 'y')
  })
  b.on('head')
  b.within(slopeFrame(-35), () => {
    box(M.dark, [-15, 15], [-80, -71], [14, 34], 3, false)
    cyl(M.steel, [0, -80, 24], 7, 6, 'y')
  })
  // Antenna fins: folded flat across the back of the screen, they swing up into a V.
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    b.part('fin' + side, 'head', slopePoint(-35 + s * 9, -82.5, 24), { ...neck, role: 'antenna', mass: 0.05 })
    b.within(slopeFrame(-35), () => {
      // Folded roots pass through the post recess as the screen lifts.
      box(M.warn, [s * 5, s * 58], [-86, -79.4], [16, 32], 2.5).mates(...post)
      box(M.warn, [s * 52, s * 88], [-85.4, -80], [18, 29], 2.5)
      if (s > 0) b.mates(...post) // the stowed screen is offset to the left
      box(M.glow, [s * 86, s * 95], [-85, -80.4], [20, 27], 1.5)
    })
  }
  b.part('brow', 'head', slopePoint(-35, -6, 12), { ...neck, mass: 0.2 })
  b.within(slopeFrame(-35), () => {
    box(M.blue, [-101, 101], [-16, -1], [4, 11.5], 2)
    box(M.blue, [-60, 60], [-60, -14], [5, 12], 2)
  })
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    b.part('ear' + side, 'head', slopePoint(-35 + s * 90, -60, 74), { ...neck, mass: 0.1 })
    b.within(slopeFrame(-35), () => {
      box(M.blue, [s * 82, s * 98], [-76, -70], [16, 80], 2)
      box(M.steel, [s * 86, s * 94], [-79, -75], [20, 70], 1.5)
    })
  }

  // ---------------------------------------------------------------- document feeder → arms
  arm('L', -1)
  arm('R', 1)
  function arm(side, s) {
    const X = (a, c) => [s * a, s * c] // a grows from the feeder's middle to the shoulder end
    const Z = (a, c) => [-s * a, -s * c] // front half on the left arm, rear half on the right arm
    const z = -s * 123
    const feeder = { label: 'Document feeder', role: s < 0 ? 'left arm and shield' : 'right arm and paper blaster' }
    const outer = [-s * 1, -s * 246]

    b.part('crank' + side, s < 0 ? 'bodyF' : 'bodyR', [s * J.crank.x, J.crank.y, z], { ...feeder, mass: 0.6 })
    {
      const dx = s * (J.shoulder.x - J.crank.x)
      const dy = J.shoulder.y - J.crank.y
      for (const d of [-52, 52]) {
        cyl(M.steel, [s * J.crank.x, J.crank.y, z + d], 14, 16, 'z')
        for (const offset of [-10, 10]) cyl(M.dark, [s * J.crank.x, J.crank.y, z + d + offset], 13, 4, 'z')
        const angle = Math.atan2(dy, dx)
        const center = new THREE.Vector3(s * J.crank.x + dx / 2, J.crank.y + dy / 2, z + d)
        const len = Math.hypot(dx, dy)
        const g = new THREE.BoxGeometry(len + 26, 22, 12)
        g.rotateZ(angle).translate(center.x, center.y, center.z)
        b.add(M.beigeDark, g)
        // Check the exposed span between the deck hinge and shoulder hub.
        const hingeEnd = 17
        const hub = 34
        const frame = new THREE.Matrix4().makeRotationZ(angle).setPosition(center)
        b.within(frame, () => b.proxy(new THREE.Vector3((hingeEnd - hub) / 2, 0, 0), [len - hingeEnd - hub, 22, 12]))
      }
    }

    b.part('upper' + side, 'crank' + side, [s * J.shoulder.x, J.shoulder.y, z], { ...feeder, mass: 2.4, com: [s * 150, 1090, z] })
    cyl(M.beigeDark, [s * J.shoulder.x, J.shoulder.y, z], 34, 150, 'z', { seg: 32 })
    if (s < 0) {
      box(M.beige, X(78, 262), [1042, 1150], outer, 14).mates('crankL')
      box(M.beigeDark, X(92, 248), [1147, 1152], Z(30, 214), 4, false)
      box(M.blue, X(110, 236), [1150, 1154], Z(60, 184), 5, false)
      box(M.glow, X(150, 196), [1153, 1155.4], Z(116, 128), 1, false)
      box(M.beige, X(14, 80), [1042, 1086], outer, 5)
      box(M.beige, X(14, 80), [1084, 1108], Z(222, 246), 5)
    } else {
      box(M.beige, X(14, 262), [1042, 1086], outer, 5).mates('crankR')
      box(M.beige, X(14, 262), [1084, 1112], Z(218, 246), 5)
      box(M.beige, X(180, 262), [1084, 1124], Z(20, 214), 10).mates('crankR')
      box(M.blue, X(196, 254), [1122, 1127], Z(50, 184), 5, false)
      box(M.beigeDark, X(28, 176), [1080, 1092], Z(30, 206), 5)
      box(M.blue, X(50, 156), [1088, 1096], Z(76, 166), 4, false)
      box(M.glow, X(76, 130), [1095, 1097.4], Z(116, 128), 1, false)
    }

    // The elbow hinges on the face that ends up in front, like the knee.
    const elbowX = s * 10
    const elbowZ = s < 0 ? 12 : -234
    b.part('elbow' + side, 'upper' + side, [elbowX, 1066, elbowZ], { ...feeder, mass: 0.4 })
    // Only the pin is shared by the two covers, not the long elbow rail.
    cyl(M.steel, [elbowX, 1064, elbowZ], 9, 42, 'y', { solid: true }).mates('upper' + side, 'fore' + side)
    box(M.dark, [elbowX - 3, elbowX + 3], [1048, 1080], Z(20, 226), 2)

    b.part('fore' + side, 'elbow' + side, [s * 5, 1085, z], { ...feeder, mass: 2.6, com: [-s * 140, 1080, z] })
    if (s < 0) {
      box(M.beige, X(6, -270), [1042, 1086], outer, 5).mates('handL', 'fingerAL', 'fingerBL', 'thumbL')
      box(M.beige, X(6, -270), [1084, 1108], Z(222, 246), 5)
      box(M.beige, X(-252, -270), [1084, 1118], Z(150, 246), 5)
      box(M.beige, X(-252, -270), [1084, 1118], Z(2, 60), 5)
      cyl(M.dark, [90, 1098, 123], 16, 50, 'y')
    } else {
      // Feeder cover: rollers inside, long slot at the end. This is the blaster.
      // Only the outer barrel stows the hand. Split the inboard end around
      // the folded shield's seat and relieve the corner at the elbow pin.
      box(M.beige, [-270, -80], [1042, 1150], [-246, -1], 10).mates('handR', 'fingerAR', 'fingerBR', 'thumbR')
      box(M.beige, [-80, 6], [1042, 1116], [-242, -1], 5)
      box(M.beige, [-80, 2], [1116, 1150], [-246, -128], 5)
      box(M.beige, [-80, 2], [1042, 1116], [-246, -242], 2)
      box(M.beigeDark, [-256, -84], [1147, 1152], [-214, -30], 4, false)
      box(M.dark, [-230, -84], [1149, 1156], [-190, -54], 5, false)
      for (const d of [80, 123, 166]) cyl(M.grey, [-145, 1152, -d], 9, 150, 'x')
      box(M.rubber, X(-269, -271.5), [1118, 1126], Z(24, 222), 1, false)
      box(M.glow, X(-268, -271), [1130, 1134], Z(24, 222), 1, false)
    }
    box(M.rubber, X(-268.5, -270.8), [1046, 1083], Z(72, 174), 1, false)

    b.part('hand' + side, 'fore' + side, [-s * 270, 1065, z], { ...feeder, mass: 0.7, com: [-s * 170, 1065, z] })
    // Knuckles turn inside the palm and the next phalanx. Fingertips
    // still check against the palm, thumb, and opposite hand.
    box(M.dark, X(-105, -194), [1047, 1083], Z(78, 168), 6).mates('fingerA' + side)
    box(M.steel, X(-112, -180), [1082, 1085], Z(88, 158), 3)
    const finger = [84, 107, 130, 153]
    b.part('fingerA' + side, 'hand' + side, [-s * 194, 1062, z], { ...feeder, mass: 0.1 })
    for (const d of finger) box(M.steel, X(-194, -232), [1050, 1076], Z(d, d + 19), 4).mates('fingerB' + side)
    b.part('fingerB' + side, 'fingerA' + side, [-s * 232, 1062, z], { ...feeder, mass: 0.1 })
    for (const d of finger) box(M.dark, X(-233, -265), [1051, 1075], Z(d + 1, d + 18), 5)
    b.part('thumb' + side, 'hand' + side, [-s * 150, 1062, -s * 78], { ...feeder, mass: 0.1 })
    box(M.steel, X(-142, -196), [1050, 1074], Z(56, 77), 5)

    if (s < 0) {
      b.part('shield', 'foreL', [0, 0, 0], { label: 'Paper input tray', role: 'arm shield', mass: 0.8, com: [110, 1130, 0] })
      const tilt = new THREE.Matrix4().makeTranslation(-62, 1116, 0).multiply(new THREE.Matrix4().makeRotationZ(5 * D2R))
      b.within(tilt, () => {
        box(M.beigeDark, [0, 330], [0, 9], [-128, 128], 4)
        box(M.beige, [96, 326], [8, 14], [-122, 122], 5)
        box(M.glow, [140, 290], [13.4, 15], [-3, 3], 0.5, false)
        for (const d of [-1, 1]) {
          const g = new THREE.CylinderGeometry(46, 46, 7, 36, 1, false, 0, Math.PI)
          g.rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(50, 8, d * 96)
          b.add(M.grey, g)
          b.decal(L.max, [50, 34, d * 96 + 4], 40, 20)
        }
      })
      box(M.dark, [78, 102], [1106, 1130], [30, 90], 4, false)
    }
  }

  const parts = b.finish()
  const drumMesh = new THREE.Mesh(new THREE.CylinderGeometry(35, 35, 296, 40, 1, true).rotateZ(Math.PI / 2), L.drumBands)
  drumMesh.position.set(0, 836, -270)
  drumMesh.userData.part = 'drum'
  L.drumBands.emissiveMap = L.drumBands.map
  L.drumBands.emissive = new THREE.Color('#ffffff')
  L.drumBands.emissiveIntensity = 0
  parts.drum.inner.add(drumMesh)
  return { parts, screen, drumGlow: L.drumBands }
}

function slopePoint(x, up, along) {
  const v = new THREE.Vector3(0, up, along).applyMatrix4(slopeFrame(x))
  return [v.x, v.y, v.z]
}
