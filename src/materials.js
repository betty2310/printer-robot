import * as THREE from 'three'
import { surface } from './surface.js'

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// Every material is physically based: `look` is the detail from surface.js,
// the rest are MeshPhysicalMaterial settings such as a clear top coat.
const mat = (color, roughness, look = {}, extra = {}) =>
  surface(new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0, ...extra }), look)
const light = (color, emissive, emissiveIntensity = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.35, emissive, emissiveIntensity, ...extra })

// Colours sampled by eye from the video of the real machine.
export const M = {
  // Textured ABS covers: matt, with the fine moulded grain you can feel.
  beige: mat('#d5cebf', 0.62, { grain: 1.5, bump: 0.13, smudge: 0.05, tint: 0.035 }),
  beigeDark: mat('#bdb6a7', 0.68, { grain: 1.5, bump: 0.13, smudge: 0.05, tint: 0.035 }),
  recess: mat('#7c766a', 0.8, { grain: 1.5, bump: 0.13 }), // the shadowed inside of a hand grip
  grey: mat('#a9a9a6', 0.55, { grain: 1.5, bump: 0.13 }),
  // Blue covers are smoother and glossier, so they show the room and fingermarks.
  blue: mat('#1f3a6c', 0.36, { grain: 1.4, bump: 0.06, smudge: 0.13, tint: 0.05 }, { clearcoat: 0.55, clearcoatRoughness: 0.28 }),
  navy: mat('#152848', 0.5, { grain: 1.5, bump: 0.1, smudge: 0.08, tint: 0.04 }),
  bezel: mat('#12161f', 0.2, { bump: 0, smudge: 0.1, tint: 0 }, { clearcoat: 1, clearcoatRoughness: 0.08 }),
  // White laminate cabinet, smooth and slightly glossy.
  cabinet: mat('#e1e2de', 0.4, { grain: 3, bump: 0.05, smudge: 0.08, tint: 0.02 }, { clearcoat: 0.3, clearcoatRoughness: 0.35 }),
  edge: mat('#b9b4ab', 0.7, { grain: 1.5, bump: 0.13 }),
  knob: mat('#62311f', 0.34, { grain: 5, bump: 0.15, smudge: 0.05, tint: 0.3, stretch: [5, 0.6, 5] }, { clearcoat: 0.8, clearcoatRoughness: 0.15 }),
  // Brushed steel shafts and dark coated metal frames.
  steel: mat('#a3a9b1', 0.38, { grain: 0.9, bump: 0.1, smudge: 0.1, tint: 0.05, stretch: [0.12, 1, 1] }, { metalness: 1 }),
  brass: mat('#cb9450', 0.34, { grain: 0.8, bump: 0.06, smudge: 0.08 }, { metalness: 0.88 }),
  dark: mat('#2b2f36', 0.52, { grain: 1.3, bump: 0.12, smudge: 0.08, tint: 0.05 }, { metalness: 0.55 }),
  rubber: mat('#16181c', 0.9, { grain: 2.4, bump: 0.3, smudge: 0.03, tint: 0.08 }),
  // Console keys.
  key: mat('#2b3a57', 0.45, { bump: 0, smudge: 0.08 }),
  keyLight: mat('#e4dfd4', 0.55, { bump: 0, smudge: 0.06 }),
  start: mat('#1fa48c', 0.3, { bump: 0, smudge: 0.05 }, { emissive: '#0f8f78', emissiveIntensity: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.15 }),
  stop: mat('#c8483c', 0.32, { bump: 0, smudge: 0.05 }, { clearcoat: 0.7, clearcoatRoughness: 0.15 }),
  clear: mat('#e2a233', 0.32, { bump: 0, smudge: 0.05 }, { clearcoat: 0.7, clearcoatRoughness: 0.15 }),
  // Scanner glass: black underneath, mirror-smooth on top.
  glass: mat('#0b1213', 0.05, { bump: 0, smudge: 0.035, tint: 0 }, { clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5 }),
  // Yellow and black markings that only show once the machine has unfolded.
  warn: mat('#e3a81c', 0.5, { grain: 1.5, bump: 0.13, smudge: 0.06, tint: 0.05 }),
  // The pane over the touchscreen. It adds its reflections on top of the picture.
  screenGlass: new THREE.MeshPhysicalMaterial({ color: '#000', roughness: 0.08, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }),
  // Lamps. Their brightness is driven from main.js as the robot powers up.
  led: light('#0a1a10', '#3dff8a', 1.6),
  glow: light('#0b1c22', '#35d6ff'),
  drum: light('#0d2a30', '#27c8ff', 0, { roughness: 0.25, metalness: 0.2 }),
  scan: light('#0c1a14', '#9dffcf'),
}

const FONT = '"Istok Web", "Open Sans", sans-serif'

function label(w, h, draw, { transparent = true, ...extra } = {}) {
  return new THREE.MeshStandardMaterial({
    map: canvasTexture(w, h, draw),
    transparent,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    ...extra,
  })
}

const text = (str, size, color, weight = 400, align = 'left') => (g, w, h) => {
  g.fillStyle = color
  g.font = `${weight} ${size}px ${FONT}`
  g.textAlign = align
  g.textBaseline = 'middle'
  g.fillText(str, align === 'left' ? 4 : w / 2, h / 2 + size * 0.04)
}

export function makeLabels() {
  const L = {}
  L.model = label(640, 80, text('DocuCentre-IV 2060', 58, '#d9e0ea'))
  L.brand = label(512, 140, (g, w, h) => {
    g.strokeStyle = '#dfe5ee'
    g.lineWidth = 6
    g.beginPath()
    g.roundRect(8, 14, w - 16, h - 28, (h - 28) / 2)
    g.stroke()
    text('FUJI xerox', 64, '#e9edf3', 700)(g.translate(38, 0) ?? g, w, h)
    g.beginPath()
    g.arc(388, h / 2, 32, 0, 7)
    g.fill()
    g.strokeStyle = '#1d3a6b'
    g.lineWidth = 5
    g.beginPath()
    g.arc(370, h / 2 - 34, 40, 0.5, 1.9)
    g.arc(408, h / 2 + 34, 40, 3.6, 5)
    g.stroke()
  })
  const tray = (n) =>
    label(256, 88, (g, w, h) => {
      g.fillStyle = 'rgba(255,255,255,.25)'
      g.strokeStyle = 'rgba(90,85,75,.45)'
      g.lineWidth = 3
      g.fillRect(4, 4, w - 8, h - 8)
      g.strokeRect(4, 4, w - 8, h - 8)
      g.translate(18, 0)
      text(n, 56, '#3a3833')(g, w, h)
    })
  L.t1 = tray('1')
  L.t2 = tray('2')
  L.t5 = tray('5')
  L.max = label(128, 64, text('↓MAX↓', 30, '#23272e', 700, 'center'))
  // Air vents: rows of slots, as on the right side of the machine.
  const vent = (cols, rows, slot, back) =>
    label(1024, 1024 * (rows / cols) * 0.62, (g, w, h) => {
      if (back) {
        g.fillStyle = back
        g.fillRect(0, 0, w, h)
      }
      const cw = w / cols
      const rh = h / rows
      g.fillStyle = slot
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) g.fillRect(c * cw + cw * 0.12, r * rh + rh * 0.24, cw * 0.76, rh * 0.52)
    })
  L.vent = vent(34, 9, '#4a4640')
  L.ventBlue = vent(26, 12, '#0a1730')
  L.ventTop = vent(40, 7, '#6d675c')
  L.leds = label(420, 60, (g, w, h) => {
    g.fillStyle = '#c8d2e2'
    g.font = `400 26px ${FONT}`
    g.textBaseline = 'middle'
    g.fillText('Data', 24, 34)
    g.fillText('Error', 160, 34)
    g.fillText('Power', 310, 34)
  })
  L.reactor = label(256, 256, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 6, w / 2, w / 2, w / 2)
    r.addColorStop(0, '#fff')
    r.addColorStop(0.3, '#7fe8ff')
    r.addColorStop(1, 'rgba(20,120,200,0)')
    g.fillStyle = r
    g.fillRect(0, 0, w, w)
  })
  L.drumBands = label(512, 256, (g, w, h) => {
    g.fillStyle = '#04161c'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 12; i++) {
      g.fillStyle = i % 3 ? '#1fb9ea' : '#c9f7ff'
      g.fillRect(0, i * (h / 12), w, 7)
    }
  }, { transparent: false })
  // Yellow and black stripes for the faces that only show on the robot.
  L.hazard = label(512, 64, (g, w, h) => {
    g.fillStyle = '#e2a71d'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#16181c'
    for (let x = -h; x < w + h; x += 64) {
      g.beginPath()
      g.moveTo(x, h)
      g.lineTo(x + 32, h)
      g.lineTo(x + 32 + h, 0)
      g.lineTo(x + h, 0)
      g.fill()
    }
  }, { transparent: false })
  const stencil = (str) => label(512, 160, text(str, 120, 'rgba(236,240,246,.92)', 700, 'center'))
  L.unitL = stencil('DC-IV')
  L.unitR = stencil('2060')
  // Stickers every office copier collects.
  L.plate = label(512, 300, (g, w, h) => {
    g.fillStyle = '#c9ccd0'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#3a3f46'
    g.lineWidth = 4
    g.strokeRect(10, 10, w - 20, h - 20)
    g.fillStyle = '#23272e'
    g.font = `700 40px ${FONT}`
    g.textBaseline = 'middle'
    g.fillText('DocuCentre-IV 2060', 28, 50)
    g.font = `400 26px ${FONT}`
    ;['220-240 V ~ 50/60 Hz 8 A', 'Mass 65.1 kg', '596 × 640 mm', 'Robot mode: at your own risk'].forEach((s, i) => g.fillText(s, 28, 106 + i * 40))
    for (let i = 0; i < 46; i++) g.fillRect(300 + i * 4, 236, i % 3 ? 2 : 3, 40) // barcode
  }, { transparent: false, metalness: 0.6, roughness: 0.4 })
  L.caution = label(256, 256, (g, w) => {
    g.fillStyle = '#f0c421'
    g.beginPath()
    g.roundRect(4, 4, w - 8, w - 8, 18)
    g.fill()
    g.strokeStyle = g.fillStyle = '#17191d'
    g.lineWidth = 12
    g.lineJoin = 'round'
    g.beginPath()
    g.moveTo(w / 2, 42)
    g.lineTo(w - 44, 196)
    g.lineTo(44, 196)
    g.closePath()
    g.stroke()
    g.fillRect(w / 2 - 8, 92, 16, 56)
    g.fillRect(w / 2 - 8, 160, 16, 16)
  })
  L.service = label(360, 240, (g, w, h) => {
    g.fillStyle = '#f3f1ea'
    g.beginPath()
    g.roundRect(2, 2, w - 4, h - 4, 10)
    g.fill()
    g.fillStyle = '#1f3a6c'
    g.fillRect(2, 2, w - 4, 52)
    g.fillStyle = '#fff'
    g.font = `700 30px ${FONT}`
    g.textBaseline = 'middle'
    g.fillText('Service', 18, 29)
    g.fillStyle = '#5a5f66'
    for (let i = 0; i < 4; i++) g.fillRect(18, 78 + i * 38, i === 3 ? 120 : 190, 10)
    g.fillStyle = '#23272e'
    for (let i = 0; i < 49; i++) if ((i * 7 + (i >> 2) * 5) % 3) g.fillRect(232 + (i % 7) * 16, 76 + Math.floor(i / 7) * 16, 14, 14) // square code
  })
  L.paperSize = label(160, 100, (g, w, h) => {
    g.fillStyle = '#f3f1ea'
    g.beginPath()
    g.roundRect(2, 2, w - 4, h - 4, 8)
    g.fill()
    g.strokeStyle = '#3a3833'
    g.lineWidth = 4
    g.strokeRect(16, 22, 40, 56)
    text('A4', 50, '#3a3833', 700)(g.translate(66, 0) ?? g, w, h)
  })
  return L
}
