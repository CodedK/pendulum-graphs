export class Clock {
  time = 0
  speed = 1
  direction = 1
  playing = false
  preview = false
  duration = 20
  stops: number[] = []
  private anchor = 0
  private since = 0
  private listeners = new Set<() => void>()
  private value = { time: 0, playing: false, speed: 1, direction: 1 }
  private raf = 0
  private lastEmit = 0
  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }
  get = () => this.value
  private emit() {
    this.value = { time: this.time, playing: this.playing, speed: this.speed, direction: this.direction }
    this.listeners.forEach((cb) => cb())
  }
  seek(t: number, preview = false) {
    this.preview = preview
    cancelAnimationFrame(this.raf)
    this.playing = false
    this.time = Math.max(0, Math.min(this.duration, t))
    this.anchor = this.time
    this.emit()
  }
  pause() {
    cancelAnimationFrame(this.raf)
    this.playing = false
    this.emit()
  }
  play(direction = this.direction) {
    if (this.playing) this.pause()
    if (this.preview && direction > 0) this.time = 0
    this.preview = false
    this.direction = direction
    if (this.time >= this.duration && direction > 0) this.time = 0
    if (this.time <= 0 && direction < 0) this.time = this.duration
    this.anchor = this.time
    this.since = performance.now()
    this.playing = true
    this.emit()
    this.raf = requestAnimationFrame(this.tick)
  }
  setSpeed(v: number) {
    this.speed = v
    if (this.playing) this.play()
    else this.emit()
  }
  private tick = (now: number) => {
    if (!this.playing) return
    const elapsed = Math.max(0, now - this.since)
    const next = this.anchor + (elapsed / 1000) * this.speed * this.direction
    const crossed = this.stops
      .filter((t) => (this.direction > 0 ? t > this.time && t <= next : t < this.time && t >= next))
      .sort((a, b) => (a - b) * this.direction)[0]
    if (crossed !== undefined) {
      this.seek(crossed)
      return
    }
    if ((this.direction > 0 && next >= this.duration) || (this.direction < 0 && next <= 0)) {
      this.seek(next)
      return
    }
    this.time = next
    if (now - this.lastEmit >= 50) {
      this.lastEmit = now
      this.emit()
    }
    this.raf = requestAnimationFrame(this.tick)
  }
}
export const clock = new Clock()
