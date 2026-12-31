import * as THREE from 'three'

const W = 664
const H = 400
const FONT = '"Istok Web", "Open Sans", sans-serif'

// The touchscreen: copier menu when it is a printer, a face when it is a robot.
export class Face {
  constructor() {
    this.canvas = document.createElement('canvas')
    this.canvas.width = W
    this.canvas.height = H
    this.g = this.canvas.getContext('2d')
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.key = ''
    this.nextBlink = 2
  }

  draw(time, power, mood, scanning) {
    if (time > this.nextBlink + 0.16) this.nextBlink = time + 1.6 + Math.random() * 3
    const blink = time > this.nextBlink ? 0.08 : 1
    const key = [power.toFixed(2), mood, blink, scanning, power > 0 ? Math.round(time * 12) : 0].join()
    if (key === this.key) return
    this.key = key
    power > 0.02 ? this.eyes(time, power, mood, blink) : this.menu(scanning)
    this.texture.needsUpdate = true
  }

  menu(scanning) {
    const { g } = this
    g.fillStyle = '#c3cbd2'
    g.fillRect(0, 0, W, H)
    g.fillStyle = '#27426f'
    g.fillRect(0, 0, W, 58)
    g.fillStyle = '#fff'
    g.font = `700 32px ${FONT}`
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    g.fillText(scanning ? 'Starting…' : 'Ready to copy', 20, 31)
    g.textAlign = 'right'
    g.fillText('1', W - 24, 31)
    g.textAlign = 'left'
    const cols = [['Reduce / Enlarge', '100%', 'Auto %', '70%'], ['Paper supply', 'Auto', '1   A4', '2   A3'], ['2 sided', '1 → 1', '1 → 2', '2 → 2'], ['Output', 'Collated', 'Uncollated', 'Fold out']]
    cols.forEach((c, i) => {
      const x = 14 + i * 161
      g.fillStyle = '#e8ecef'
      g.beginPath()
      g.roundRect(x, 76, 152, 308, 8)
      g.fill()
      g.fillStyle = '#26303c'
      g.font = `700 18px ${FONT}`
      g.fillText(c[0], x + 9, 98)
      c.slice(1).forEach((t, j) => {
        g.fillStyle = j ? '#cfd6dc' : '#f4c95d'
        g.beginPath()
        g.roundRect(x + 9, 120 + j * 86, 134, 74, 7)
        g.fill()
        g.fillStyle = '#26303c'
        g.font = `400 24px ${FONT}`
        g.fillText(t, x + 20, 158 + j * 86)
      })
    })
  }

  eyes(time, power, mood, blink) {
    const { g } = this
    g.fillStyle = '#04090f'
    g.fillRect(0, 0, W, H)
    g.fillStyle = 'rgba(70,190,255,.05)'
    for (let y = 0; y < H; y += 8) g.fillRect(0, y, W, 3)
    if (power < 0.45) {
      // boot bar
      g.fillStyle = '#7fe6ff'
      g.fillRect(W / 2 - 200, H / 2 - 5, 400 * (power / 0.45), 10)
      return
    }
    const open = Math.min(1, (power - 0.45) / 0.4) * blink
    const angry = mood === 'blast'
    const happy = mood === 'wave' || mood === 'dance'
    g.save()
    g.shadowColor = '#2fc4ff'
    g.shadowBlur = 34
    g.fillStyle = '#a9f0ff'
    g.strokeStyle = '#a9f0ff'
    g.lineWidth = 26
    g.lineCap = 'round'
    for (const s of [-1, 1]) {
      const x = W / 2 + s * 150
      const y = 172
      if (happy && blink === 1) {
        g.beginPath()
        g.arc(x, y + 34, 68, Math.PI * 1.12, Math.PI * 1.88)
        g.stroke()
        continue
      }
      const h = 62 * open
      g.beginPath()
      // Angled at the top inner corner: determined, not sleepy.
      g.moveTo(x - s * 84, y - h + (angry ? 40 : 18) * open)
      g.lineTo(x + s * 84, y - h - 6 * open)
      g.lineTo(x + s * 72, y + h * 0.72)
      g.lineTo(x - s * 60, y + h * 0.72)
      g.closePath()
      g.fill()
    }
    // mouth: a level meter that moves when it acts
    const n = 11
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2
      const talk = mood ? Math.abs(Math.sin(time * 9 + i * 1.7)) : 0.12
      const lift = happy ? k * k * -1.7 : 0
      const h = 8 + 34 * talk * (1 - Math.abs(k) / 7)
      g.globalAlpha = Math.min(1, (power - 0.45) * 2)
      g.fillRect(W / 2 + k * 26 - 8, 322 + lift - h / 2, 16, h)
    }
    g.restore()
  }
}
