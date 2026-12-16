import { DEG, type Config } from '../model/config'
export function randomGenerator(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let v = Math.imul(s ^ (s >>> 15), 1 | s)
    v ^= v + Math.imul(v ^ (v >>> 7), 61 | v)
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296
  }
}
export function initial(c: Config) {
  const state = new Float64Array(4 * c.count),
    offsets = new Float64Array(c.count),
    rng = randomGenerator(c.seed)
  for (let i = 0; i < c.count; i++) {
    let u = c.count === 1 ? 0 : i / (c.count - 1) - 0.5
    if (c.count > 1) {
      if (c.distribution === 'uniform') u = rng() - 0.5
      if (c.distribution === 'groups') u = i < c.count / 2 ? -0.5 : 0.5
      if (c.distribution === 'gaussian')
        u = (Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())) / 6
    }
    const a = u * c.spread,
      w = u * c.velocitySpread
    offsets[i] = a
    const first = c.target !== 'theta2',
      second = c.target !== 'theta1'
    const row =
      c.distribution === 'custom'
        ? c.custom[i]
        : [
            c.theta1 + (first ? a : 0),
            c.theta2 + (second ? a : 0),
            c.omega1 + (first ? w : 0),
            c.omega2 + (second ? w : 0),
          ]
    if (c.distribution === 'custom') offsets[i] = row[second ? 1 : 0] - (second ? c.theta2 : c.theta1)
    for (let j = 0; j < 4; j++) state[4 * i + j] = row[j] * DEG
  }
  const keys = new Set<string>()
  let precision = false
  const sorted = Array.from(offsets.keys()).sort((a, b) => offsets[a] - offsets[b])
  for (let j = 1; j < sorted.length; j++) {
    const a = sorted[j - 1],
      b = sorted[j]
    if (
      offsets[a] !== offsets[b] &&
      state[4 * a] === state[4 * b] &&
      state[4 * a + 1] === state[4 * b + 1]
    )
      precision = true
  }
  for (let i = 0; i < c.count; i++) keys.add(state[4 * i] + '/' + state[4 * i + 1])
  if (c.spread > 0 && c.count > 1 && c.distribution !== 'custom' && keys.size === 1) precision = true
  return { state, offsets, precision }
}
export class Model {
  readonly A: number
  readonly C: number
  readonly coupling: number
  readonly G1: number
  readonly G2: number
  private readonly work = new Float64Array(16)
  constructor(readonly c: Config) {
    this.A = (c.m1 + c.m2) * c.l1 * c.l1
    this.C = c.m2 * c.l2 * c.l2
    this.coupling = c.m2 * c.l1 * c.l2
    this.G1 = (c.m1 + c.m2) * c.g * c.l1
    this.G2 = c.m2 * c.g * c.l2
  }
  derivative(a: number, b: number, u: number, v: number, out: Float64Array, at = 0) {
    const s = this.coupling * Math.sin(a - b),
      B = this.coupling * Math.cos(a - b),
      det = this.A * this.C - B * B
    const rhs1 = -s * v * v - this.G1 * Math.sin(a) - this.c.damping * u,
      rhs2 = s * u * u - this.G2 * Math.sin(b) - this.c.damping * v
    out[at] = u
    out[at + 1] = v
    out[at + 2] = (this.C * rhs1 - B * rhs2) / det
    out[at + 3] = (this.A * rhs2 - B * rhs1) / det
  }
  advance(state: Float64Array, h: number) {
    const k = this.work,
      half = h * 0.5
    for (let i = 0; i < state.length; i += 4) {
      const a = state[i],
        b = state[i + 1],
        u = state[i + 2],
        v = state[i + 3]
      this.derivative(a, b, u, v, k, 0)
      this.derivative(a + half * k[0], b + half * k[1], u + half * k[2], v + half * k[3], k, 4)
      this.derivative(a + half * k[4], b + half * k[5], u + half * k[6], v + half * k[7], k, 8)
      this.derivative(a + h * k[8], b + h * k[9], u + h * k[10], v + h * k[11], k, 12)
      for (let j = 0; j < 4; j++)
        state[i + j] += (h / 6) * (k[j] + 2 * k[4 + j] + 2 * k[8 + j] + k[12 + j])
    }
  }
  energy(s: Float64Array, i = 0) {
    const [a, b, u, v] = [s[i], s[i + 1], s[i + 2], s[i + 3]]
    return (
      0.5 * this.A * u * u +
      0.5 * this.C * v * v +
      this.coupling * u * v * Math.cos(a - b) -
      this.G1 * Math.cos(a) -
      this.G2 * Math.cos(b)
    )
  }
}
export function coordinates(c: Config, s: Float64Array, out = new Float64Array(s.length)) {
  for (let i = 0; i < s.length; i += 4) {
    out[i] = c.l1 * Math.sin(s[i])
    out[i + 1] = -c.l1 * Math.cos(s[i])
    out[i + 2] = out[i] + c.l2 * Math.sin(s[i + 1])
    out[i + 3] = out[i + 1] - c.l2 * Math.cos(s[i + 1])
  }
  return out
}
export const wrap = (v: number) => Math.atan2(Math.sin(v), Math.cos(v))
/** Checkpoints always lie on the integer integration lattice. Observation steps operate on a copy. */
export class Replay {
  readonly model: Model
  readonly start: Float64Array
  readonly offsets: Float64Array
  readonly precision: boolean
  readonly stride: number
  private readonly checkpoints: Float64Array[]
  private tip: Float64Array
  private step = 0
  constructor(readonly c: Config) {
    this.model = new Model(c)
    const init = initial(c)
    this.start = init.state
    this.offsets = init.offsets
    this.precision = init.precision
    this.tip = this.start.slice()
    this.checkpoints = [this.start]
    this.stride = Math.max(
      Math.round(c.hz / 8),
      Math.ceil((c.duration * c.hz * this.start.byteLength) / (24 * 1024 ** 2)),
    )
  }
  at(t: number) {
    if (!Number.isFinite(t) || t < 0 || t > this.c.duration + 1e-12)
      throw Error('Time outside experiment.')
    const h = 1 / this.c.hz,
      scaled = t * this.c.hz,
      step = Math.floor(scaled),
      remaining = t - step * h
    while (this.step < step) {
      this.model.advance(this.tip, h)
      this.step++
      if (this.step % this.stride === 0) this.checkpoints.push(this.tip.slice())
    }
    let result: Float64Array
    if (step === this.step) result = this.tip.slice()
    else {
      const base = Math.floor(step / this.stride)
      result = this.checkpoints[base].slice()
      for (let i = base * this.stride; i < step; i++) this.model.advance(result, h)
    }
    if (remaining > 0) this.model.advance(result, remaining)
    if (!result.every(Number.isFinite))
      throw Error(
        'Integration became unstable. Increase integration frequency or reduce speeds and mass ratio.',
      )
    return result
  }
}
