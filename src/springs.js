// Heavy and loose things keep moving after the servos have stopped: the body
// sinks on its knees when a latch closes or a boot lands, and the antenna fins
// quiver. Each is a weight on a spring that events give a push.
export class Spring {
  // hz: how fast it swings. damping: 0 swings forever, 1 returns without overshoot.
  constructor(hz, damping) {
    const w = 2 * Math.PI * hz
    this.k = w * w
    this.c = 2 * damping * w
    this.x = 0
    this.v = 0
  }

  kick(speed) {
    this.v += speed
  }

  step(dt) {
    const n = Math.max(1, Math.ceil(dt * 240))
    const h = dt / n
    for (let i = 0; i < n; i++) {
      this.v += (-this.k * this.x - this.c * this.v) * h
      this.x += this.v * h
    }
    if (Math.abs(this.x) < 1e-5 && Math.abs(this.v) < 1e-4) this.x = this.v = 0
    return this.x
  }
}
