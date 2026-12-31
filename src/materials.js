import * as THREE from 'three'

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

const std = (color, roughness = 0.55, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })

// Colours sampled by eye from the video of the real machine.
export const M = {
  beige: std('#d3ccbe', 0.6),
  beigeDark: std('#bdb6a8', 0.66),
  blue: std('#233c66', 0.45),
  navy: std('#16294a', 0.55),
  bezel: std('#1a1f2a', 0.35),
  grey: std('#a9a9a6', 0.5),
  cabinet: std('#dfe0dd', 0.5),
  edge: std('#b9b4ab', 0.7),
  knob: std('#5d2f1f', 0.35),
  steel: std('#8d949c', 0.32, 0.85),
  dark: std('#2a2e35', 0.5, 0.55),
  rubber: std('#17191d', 0.85),
  key: std('#2b3a57', 0.45),
  keyLight: std('#e4dfd4', 0.55),
  start: std('#1fa48c', 0.35, 0, { emissive: '#0f8f78', emissiveIntensity: 0.25 }),
  stop: std('#c8483c', 0.4),
  clear: std('#e2a233', 0.4),
  glass: std('#1d2a2c', 0.06, 0.2),
  led: std('#0a1a10', 0.4, 0, { emissive: '#3dff8a', emissiveIntensity: 1.6 }),
  glow: std('#0b1c22', 0.35, 0, { emissive: '#35d6ff', emissiveIntensity: 0 }),
  drum: std('#0d2a30', 0.25, 0.2, { emissive: '#27c8ff', emissiveIntensity: 0 }),
  scan: std('#0c1a14', 0.4, 0, { emissive: '#9dffcf', emissiveIntensity: 0 }),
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
  return L
}
