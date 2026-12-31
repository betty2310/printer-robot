// Things the standing robot can do. Each one is layered over the standing pose,
// so it fades in and out and can never leave a joint somewhere odd.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

// 0 → 1 → 0 over `len` seconds, with soft edges `edge` seconds long.
export const pulse = (x, len, edge) => {
  const k = clamp(Math.min(x, len - x) / edge, 0, 1)
  return k * k * (3 - 2 * k)
}

export const ACT_LENGTH = { wave: 3.4, blast: 4.2, dance: 6.4 } // seconds
const SHOTS = 9
const TUNE = [262, 330, 392, 523, 392, 330, 440, 523, 349, 440, 523, 698, 392, 494, 587, 784]

// Advances `act` by dt and adds its offsets to pose P. Returns false when it is over.
// `on.fire()` launches a sheet of paper, `on.note(hz)` plays one note of the dance.
export function applyAct(act, P, dt, on = {}) {
  act.t += dt
  const { name } = act
  const x = act.t
  const w = pulse(x, ACT_LENGTH[name], name === 'dance' ? 0.5 : 0.7)
  if (name === 'wave') {
    P.armR.out += w * (128 + 13 * Math.sin(x * 9))
    P.armR.elbow += w * 6
    P.armR.fore += w * -50
    P.armR.curl *= 1 - w
    P.look = -0.25 * w
    P.sway += 18 * w
  } else if (name === 'blast') {
    const next = 0.95 + act.shots * 0.26
    if (act.shots < SHOTS && x > next) {
      act.shots++
      act.kick = 1
      on.fire?.()
    }
    act.kick = (act.kick ?? 0) * Math.exp(-dt * 11)
    P.armR.flex += w * (90 - act.kick * 5)
    P.armR.elbow += w * (-P.armR.elbow + act.kick * 6)
    P.armR.out -= w * 9
    P.armR.fore += w * 28
    P.armL.flex += w * 26
    P.armL.elbow += w * 46
    P.lean += w * 0.03
    P.rise -= w * 26
    P.nod += w * 0.06
  } else {
    const beat = x * Math.PI * 2 * 1.25
    if (Math.floor(x * 5) !== act.beat && x < ACT_LENGTH.dance - 0.4) {
      act.beat = Math.floor(x * 5)
      on.note?.(TUNE[act.beat % TUNE.length])
    }
    P.rise -= w * (17 + 17 * Math.cos(beat * 2))
    P.sway += w * 55 * Math.sin(beat)
    P.turn += w * 0.13 * Math.sin(beat)
    P.look = -0.3 * w * Math.sin(beat)
    P.nod += w * 0.08 * Math.cos(beat * 2)
    for (const [k, s] of [['armL', -1], ['armR', 1]]) {
      P[k].out += w * (62 + 48 * s * Math.sin(beat))
      P[k].elbow += w * 34
      P[k].flex += w * 18
    }
  }
  return x < ACT_LENGTH[name]
}
