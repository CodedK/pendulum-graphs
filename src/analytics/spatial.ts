import type { Config } from '../model/config'
import { Model, coordinates, wrap } from '../physics/engine'
export type Point = [number, number]
export function tips(c: Config, s: Float64Array) {
  const p = coordinates(c, s)
  return Array.from({ length: c.count }, (_, i): Point => [p[4 * i + 2], p[4 * i + 3]])
}
const cross = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
export const length = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export function convexHull(p: Point[]): Point[] {
  const sorted = [...p]
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .filter((a, i, s) => !i || a[0] !== s[i - 1][0] || a[1] !== s[i - 1][1])
  if (sorted.length < 3) return sorted
  function chain(points: Point[]) {
    const h: Point[] = []
    for (const x of points) {
      while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], x) <= 0) h.pop()
      h.push(x)
    }
    h.pop()
    return h
  }
  return [...chain(sorted), ...chain(sorted.reverse())]
}
function box(h: Point[]) {
  if (h.length < 2) return { width: 0, height: 0, angle: 0, area: 0, corners: h }
  let best = { width: 0, height: 0, angle: 0, area: Infinity, corners: [] as Point[] }
  for (let i = 0; i < h.length; i++) {
    const a = h[i],
      b = h[(i + 1) % h.length],
      angle = Math.atan2(b[1] - a[1], b[0] - a[0]),
      u = Math.cos(angle),
      v = Math.sin(angle)
    let xmin = Infinity,
      xmax = -Infinity,
      ymin = Infinity,
      ymax = -Infinity
    for (const [x, y] of h) {
      const xx = (x - a[0]) * u + (y - a[1]) * v,
        yy = -(x - a[0]) * v + (y - a[1]) * u
      xmin = Math.min(xmin, xx)
      xmax = Math.max(xmax, xx)
      ymin = Math.min(ymin, yy)
      ymax = Math.max(ymax, yy)
    }
    const width = xmax - xmin,
      height = ymax - ymin,
      area = width * height
    if (area < best.area)
      best = {
        width,
        height,
        angle,
        area,
        corners: [
          [xmin, ymin],
          [xmax, ymin],
          [xmax, ymax],
          [xmin, ymax],
        ].map(([x, y]) => [a[0] + x * u - y * v, a[1] + x * v + y * u]),
      }
  }
  return best
}
export function spatial(p: Point[], bound: number, ref = 0) {
  const n = p.length,
    pairs = (n * (n - 1)) / 2,
    dists = new Float64Array(pairs)
  let max = 0,
    min = Infinity,
    sum = 0,
    sum2 = 0,
    index = 0,
    farthest: [number, number] | null = n > 1 ? [0, 1] : null
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const d = length(p[i], p[j])
      dists[index++] = d
      sum += d
      sum2 += d * d
      min = Math.min(min, d)
      if (d > max) {
        max = d
        farthest = [i, j]
      }
    }
  dists.sort()
  function quantile(q: number) {
    if (!pairs) return null
    const pos = q * (pairs - 1),
      lo = Math.floor(pos)
    return dists[lo] + (dists[Math.ceil(pos)] - dists[lo]) * (pos - lo)
  }
  let dx = 0,
    dy = 0
  for (const q of p) {
    dx += (q[0] - p[0][0]) / n
    dy += (q[1] - p[0][1]) / n
  }
  const centroid: Point = [p[0][0] + dx, p[0][1] + dy]
  let xx = 0,
    xy = 0,
    yy = 0,
    refMax = 0,
    refSum = 0
  for (const q of p) {
    const x = q[0] - p[0][0] - dx,
      y = q[1] - p[0][1] - dy
    xx += (x * x) / n
    xy += (x * y) / n
    yy += (y * y) / n
    const d = length(q, p[ref])
    refSum += d
    refMax = Math.max(refMax, d)
  }
  const gap = Math.hypot(xx - yy, 2 * xy),
    hull = convexHull(p)
  let area = 0,
    perimeter = 0
  hull.forEach((v, i) => {
    const u = hull[(i + 1) % hull.length]
    area += cross(hull[0], v, u) / 2
    perimeter += length(v, u)
  })
  const hist = Array<number>(24).fill(0)
  for (const d of dists) hist[max ? Math.min(23, Math.floor((d / max) * 24)) : 0]++
  const mean = pairs ? sum / pairs : null
  let variance = 0
  if (mean !== null) for (const d of dists) variance += (d - mean) ** 2 / pairs
  return {
    max: pairs ? max : null,
    min: pairs ? min : null,
    mean,
    median: quantile(0.5),
    p05: quantile(0.05),
    p95: quantile(0.95),
    rms: pairs ? Math.sqrt(sum2 / pairs) : null,
    sd: pairs ? Math.sqrt(variance) : null,
    farthest,
    pairs,
    centroid,
    radius: Math.sqrt(xx + yy),
    refMax: n > 1 ? refMax : null,
    refMean: n > 1 ? refSum / (n - 1) : null,
    hull,
    area,
    perimeter,
    box: box(hull),
    covariance: [xx, xy, yy],
    eigenvalues: [(xx + yy + gap) / 2, Math.max(0, (xx + yy - gap) / 2)],
    fraction: pairs ? max / bound : null,
    hist,
  }
}
export function observe(c: Config, state: Float64Array, start: Float64Array, time: number, ref = 0) {
  const points = tips(c, state),
    s = spatial(points, 2 * (c.l1 + c.l2), ref),
    model = new Model(c)
  const other = ref === c.count - 1 ? 0 : c.count - 1,
    scale = Math.sqrt(c.g / ((c.l1 + c.l2) / 2))
  const divergence = (v: Float64Array) => {
    const a = wrap(v[4 * other] - v[4 * ref]),
      b = wrap(v[4 * other + 1] - v[4 * ref + 1]),
      dv = Math.hypot(v[4 * other + 2] - v[4 * ref + 2], v[4 * other + 3] - v[4 * ref + 3])
    return { angular: Math.hypot(a, b), velocity: dv, phase: Math.hypot(a, b, dv / scale) }
  }
  const initial = divergence(start),
    now = divergence(state)
  let drift = 0
  for (let i = 0; i < state.length; i += 4)
    drift = Math.max(drift, Math.abs(model.energy(state, i) - model.energy(start, i)))
  return {
    ...s,
    time,
    points,
    drift,
    initialAngular: c.count > 1 ? initial.angular : null,
    angular: c.count > 1 ? now.angular : null,
    velocity: c.count > 1 ? now.velocity : null,
    phase: c.count > 1 ? now.phase : null,
    logGrowth:
      time > 0 && initial.phase > 0 && now.phase > 0 ? Math.log(now.phase / initial.phase) / time : null,
    endpoint: c.count > 1 ? length(points[other], points[ref]) : null,
    theta1: state[ref * 4],
    theta2: state[ref * 4 + 1],
    omega1: state[ref * 4 + 2],
    omega2: state[ref * 4 + 3],
  }
}
export type Observation = ReturnType<typeof observe>
