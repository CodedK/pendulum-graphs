import type { Config } from '../model/config'
import { Replay, coordinates } from '../physics/engine'
export interface Tape {
  config: Config
  frames: Float32Array
  frameCount: number
  rate: number
  sampleStates: Float64Array
  sampleCount: number
  analysisRate: number
  offsets: Float64Array
  precision: boolean
  computeMs: number
}
export function record(r: Replay): Tape {
  const c = r.c,
    n = c.count,
    begin = performance.now()
  const last = Math.max(
    1,
    Math.min(Math.ceil(c.duration * c.sampleHz), Math.floor((96 * 1024 ** 2) / (n * 32)) - 1),
  )
  const end = Math.max(
    1,
    Math.min(Math.ceil(c.duration * c.analysisHz), Math.floor((24 * 1024 ** 2) / (n * 32)) - 1),
  )
  const frames = new Float32Array((last + 1) * n * 8),
    sampleStates = new Float64Array((end + 1) * n * 4),
    xy = new Float64Array(n * 4)
  let i = 0,
    j = 0
  while (i <= last || j <= end) {
    const t = i <= last ? (i * c.duration) / last : Infinity,
      u = j <= end ? (j * c.duration) / end : Infinity,
      s = r.at(Math.min(t, u))
    if (t <= u) {
      coordinates(c, s, xy)
      for (let p = 0; p < n; p++) {
        const k = (i * n + p) * 8
        for (let a = 0; a < 4; a++) {
          frames[k + a] = xy[4 * p + a]
          frames[k + a + 4] = s[4 * p + a]
        }
      }
      i++
    }
    if (u <= t) {
      sampleStates.set(s, j * n * 4)
      j++
    }
  }
  return {
    config: c,
    frames,
    frameCount: last + 1,
    rate: last / c.duration,
    sampleStates,
    sampleCount: end + 1,
    analysisRate: end / c.duration,
    offsets: r.offsets,
    precision: r.precision,
    computeMs: performance.now() - begin,
  }
}
export const frameIndex = (t: Tape, time: number) =>
  Math.max(0, Math.min(t.frameCount - 1, Math.floor(time * t.rate + 1e-10)))
