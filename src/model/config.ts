export const VERSION = '1.0.2'
export type Distribution = 'linear' | 'uniform' | 'gaussian' | 'groups' | 'custom'
export type GraphKind = 'radius' | 'directed' | 'union' | 'mutual' | 'complete' | 'mst'
export interface GraphSettings {
  kind: GraphKind
  radius: number
  k: number
  weighted: boolean
}
export interface Config {
  name: string
  count: number
  l1: number
  l2: number
  m1: number
  m2: number
  g: number
  damping: number
  theta1: number
  theta2: number
  omega1: number
  omega2: number
  spread: number
  velocitySpread: number
  target: 'theta1' | 'theta2' | 'both'
  distribution: Distribution
  seed: number
  custom: number[][]
  duration: number
  hz: number
  sampleHz: number
  analysisHz: number
  graph: GraphSettings
}
export const DEFAULT: Config = {
  name: '300 Pendulums — The Butterfly Effect',
  count: 300,
  l1: 1,
  l2: 1,
  m1: 1,
  m2: 1,
  g: 9.81,
  damping: 0,
  theta1: 120,
  theta2: 160,
  omega1: 0,
  omega2: 0,
  spread: 0.001,
  velocitySpread: 0,
  target: 'theta2',
  distribution: 'linear',
  seed: 42,
  custom: [],
  duration: 20,
  hz: 960,
  sampleHz: 60,
  analysisHz: 5,
  graph: { kind: 'radius', radius: 0.12, k: 4, weighted: false },
}
const alternatives: [string, Partial<Config>][] = [
  ['One Thousand Pendulums', { count: 1000 }],
  ['Microscopic Differences', { spread: 1e-9 }],
  ['Identical Initial Conditions', { spread: 0 }],
  ['Near-Equilibrium Motion', { theta1: 4, theta2: 2 }],
  ['High-Energy Motion', { theta1: 165, theta2: 175, omega1: 60 }],
  ['Chaotic Divergence', { theta1: 135, theta2: 150, spread: 0.02 }],
  ['Extreme Mass Ratio', { m2: 0.1 }],
  ['Unequal Rod Lengths', { l1: 1.4, l2: 0.6 }],
  ['Moon Gravity', { g: 1.62 }],
  ['Mars Gravity', { g: 3.71 }],
  ['Low-Damping System', { damping: 0.025 }],
  ['Phase-Space Explorer', { count: 48, theta1: 80, theta2: -75, spread: 1 }],
  ['Graph Fragmentation', { count: 150, spread: 0.1 }],
  ['A Thousand Times More Precise', { spread: 1e-6 }],
]
export const PRESETS = [DEFAULT, ...alternatives.map(([name, rest]) => ({ ...DEFAULT, ...rest, name }))]
export const bounds = {
  count: [1, 1000],
  l1: [0.1, 10],
  l2: [0.1, 10],
  m1: [0.05, 20],
  m2: [0.05, 20],
  g: [0.01, 30],
  damping: [0, 1],
  theta1: [-3600, 3600],
  theta2: [-3600, 3600],
  omega1: [-720, 720],
  omega2: [-720, 720],
  spread: [0, 360],
  velocitySpread: [0, 360],
  seed: [0, 4294967295],
  duration: [0.1, 60],
  hz: [120, 3840],
  sampleHz: [1, 120],
  analysisHz: [0.1, 20],
} satisfies Record<string, [number, number]>
export function validate(raw: unknown): Config {
  if (!raw || typeof raw !== 'object') throw Error('Choose a configuration JSON file.')
  const c = raw as Config
  for (const [key, [lo, hi]] of Object.entries(bounds)) {
    const v = c[key as keyof typeof bounds]
    if (!Number.isFinite(v) || v < lo || v > hi)
      throw Error(key + ' must be between ' + lo + ' and ' + hi + '.')
  }
  for (const k of ['count', 'hz', 'seed', 'sampleHz'] as const)
    if (!Number.isInteger(c[k])) throw Error(k + ' must be an integer.')
  if (
    typeof c.name !== 'string' ||
    !c.name.trim() ||
    c.name.length > 150 ||
    !['theta1', 'theta2', 'both'].includes(c.target) ||
    !['linear', 'groups', 'uniform', 'gaussian', 'custom'].includes(c.distribution)
  )
    throw Error('Invalid experiment definition.')
  if (
    !Array.isArray(c.custom) ||
    c.custom.length > 1000 ||
    c.custom.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== 4 ||
        row.some((v, i) => !Number.isFinite(v) || Math.abs(v) > (i < 2 ? 3600 : 720)),
    )
  )
    throw Error('Custom states need four finite values in degrees and degrees/s.')
  if (c.distribution === 'custom' && c.custom.length !== c.count)
    throw Error('Provide one custom state per pendulum.')
  const g = c.graph
  if (
    !g ||
    !['radius', 'directed', 'union', 'mutual', 'complete', 'mst'].includes(g.kind) ||
    !Number.isFinite(g.radius) ||
    g.radius < 0 ||
    g.radius > 40 ||
    !Number.isInteger(g.k) ||
    g.k < 1 ||
    g.k > 999 ||
    typeof g.weighted !== 'boolean'
  )
    throw Error('Invalid graph settings.')
  return {
    name: c.name,
    count: c.count,
    l1: c.l1,
    l2: c.l2,
    m1: c.m1,
    m2: c.m2,
    g: c.g,
    damping: c.damping,
    theta1: c.theta1,
    theta2: c.theta2,
    omega1: c.omega1,
    omega2: c.omega2,
    spread: c.spread,
    velocitySpread: c.velocitySpread,
    target: c.target,
    distribution: c.distribution,
    seed: c.seed,
    custom: c.custom.map((row) => [row[0], row[1], row[2], row[3]]),
    duration: c.duration,
    hz: c.hz,
    sampleHz: c.sampleHz,
    analysisHz: c.analysisHz,
    graph: { kind: g.kind, radius: g.radius, k: g.k, weighted: g.weighted },
  }
}
export function randomId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
  const bytes = new Uint8Array(16)
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
export function parseTimestamps(input: string, min: number, max: number, inclusive = true): number[] {
  const parts = input
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
  const values = parts.map(Number)
  if (values.some((t) => !Number.isFinite(t) || (inclusive ? t < min || t > max : t <= min || t >= max)))
    throw Error('Invalid timestamps.')
  return [...new Set(values)]
}
export const DEG = Math.PI / 180
export function distanceText(m: number | null, places = 2) {
  if (m === null || !Number.isFinite(m)) return '—'
  const [scale, unit] =
    m === 0 || Math.abs(m) >= 1
      ? [1, 'm']
      : Math.abs(m) >= 0.01
        ? [100, 'cm']
        : Math.abs(m) >= 0.001
          ? [1000, 'mm']
          : [1e6, 'µm']
  const value = m * Number(scale)
  return (
    (value !== 0 && Math.abs(value) < 0.5 * 10 ** -places
      ? value.toExponential(places)
      : value.toFixed(places)) +
    ' ' +
    unit
  )
}
export function envelope(config: Config, id = randomId(), created = new Date().toISOString()) {
  return {
    id,
    created,
    version: VERSION,
    method: 'classical RK4',
    units: 'SI; input angles and rates in degrees and degrees/s',
    conventions:
      'absolute downward angles; pairwise population statistics; weak graph projection for clustering',
    config,
  }
}
export type Saved = ReturnType<typeof envelope>
