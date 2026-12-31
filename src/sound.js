// Every sound is synthesised, so there are no audio files to load.
let ctx
let out
let noise
let muted = false

export function unlock() {
  if (ctx) return ctx.resume()
  ctx = new (window.AudioContext || window.webkitAudioContext)()
  out = ctx.createGain()
  out.gain.value = muted ? 0 : 0.5
  const comp = ctx.createDynamicsCompressor()
  out.connect(comp).connect(ctx.destination)
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
}

export function setMuted(m) {
  muted = m
  if (out) out.gain.value = m ? 0 : 0.5
}

function env(peak, attack, length) {
  const g = ctx.createGain()
  const t = ctx.currentTime
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + length)
  g.connect(out)
  return g
}

function tone(type, f0, f1, length, peak, attack = 0.01) {
  if (!ctx) return
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, ctx.currentTime)
  o.frequency.exponentialRampToValueAtTime(f1, ctx.currentTime + length)
  o.connect(env(peak, attack, length))
  o.start()
  o.stop(ctx.currentTime + length)
}

function hiss(f0, f1, length, peak, q = 1, attack = 0.005) {
  if (!ctx) return
  const s = ctx.createBufferSource()
  s.buffer = noise
  s.loop = true
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = q
  f.frequency.setValueAtTime(f0, ctx.currentTime)
  f.frequency.exponentialRampToValueAtTime(f1, ctx.currentTime + length)
  s.connect(f).connect(env(peak, attack, length))
  s.start()
  s.stop(ctx.currentTime + length)
}

export const beep = () => tone('sine', 1250, 1250, 0.12, 0.2)
export const clunk = () => {
  tone('triangle', 150, 48, 0.24, 0.7)
  hiss(2400, 500, 0.09, 0.45, 1.5)
}
export const servo = (up = true) => {
  const f = 90 + Math.random() * 60
  tone('sawtooth', f, f * (up ? 2.1 : 0.55), 0.6, 0.07, 0.08)
  hiss(700, up ? 2400 : 400, 0.6, 0.12, 5, 0.1)
}
export const stomp = () => {
  tone('sine', 95, 34, 0.32, 0.9)
  hiss(320, 90, 0.2, 0.5, 0.8)
}
export const shoot = () => {
  hiss(900, 4200, 0.16, 0.5, 0.9)
  tone('square', 320, 90, 0.08, 0.1)
}
export const power = () => {
  tone('sine', 110, 660, 0.9, 0.22, 0.2)
  tone('sine', 165, 990, 0.9, 0.14, 0.3)
}
export const note = (f) => tone('triangle', f, f, 0.22, 0.28)
