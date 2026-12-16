import { DEFAULT, envelope, validate, type Config, type Saved } from './config'
import { LOOK, channels, colorModes, type Look } from '../rendering/options'
export interface Script {
  times: number[]
  hold: number
  intro: string
  zoom: number
  yaw?: number
  pitch?: number
  release?: string
}
export const DEFAULT_SCRIPT: Script = {
  times: [4, 5, 7],
  hold: 2.5,
  intro: 'A single motion, shared by an entire ensemble.',
  zoom: 1,
}
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const validSaved = (raw: unknown): Saved | null => {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id.trim() || typeof raw.created !== 'string')
    return null
  try {
    return envelope(validate(raw.config), raw.id, raw.created)
  } catch {
    return null
  }
}
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('chaos-lab/' + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function write(key: string, data: unknown) {
  localStorage.setItem('chaos-lab/' + key, JSON.stringify(data))
}
export function readActive(fallback: Config = DEFAULT): Saved {
  const active = validSaved(read<unknown>('active', null))
  if (active) return active
  try {
    return envelope(validate(read<unknown>('config', fallback)))
  } catch {
    return envelope(validate(fallback))
  }
}
export function readBookmarks(fallback: number[]): number[] {
  const raw = read<unknown>('bookmarks', null)
  if (!Array.isArray(raw)) return [...fallback]
  const valid = raw.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
  return [...new Set(valid)].sort((a, b) => a - b)
}
const lookBounds: Record<
  | 'bloomResolution'
  | 'trail'
  | 'thickness'
  | 'opacity'
  | 'rods'
  | 'rodWidth'
  | 'glow'
  | 'timeScale'
  | 'quality',
  [number, number]
> = {
  bloomResolution: [0.125, 1],
  trail: [0.1, 15],
  thickness: [0.4, 5],
  opacity: [0.01, 1],
  rods: [0, 1],
  rodWidth: [0.4, 4],
  glow: [0, 2],
  timeScale: [0.03, 2],
  quality: [0.75, 2],
}
export function readAppearance(fallback: Look = LOOK): Look {
  const raw = read<unknown>('appearance', null)
  if (!isRecord(raw)) return { ...fallback }
  const out: Look = { ...fallback }
  if (
    raw.layers === 'Rods and trails' ||
    raw.layers === 'Trails only' ||
    raw.layers === 'Endpoints only'
  )
    out.layers = raw.layers
  if (typeof raw.color === 'string' && colorModes.includes(raw.color)) out.color = raw.color
  if (
    raw.fan === 'Trails' ||
    raw.fan === 'Endpoint fan' ||
    raw.fan === 'Ribbon' ||
    raw.fan === 'Combined'
  )
    out.fan = raw.fan
  for (const key of ['phaseX', 'phaseY', 'phaseZ'] as const) {
    const v = raw[key]
    if (typeof v === 'string' && (channels as string[]).includes(v)) out[key] = v as Look[typeof key]
  }
  for (const key of [
    'metallic',
    'fade',
    'jointTrails',
    'grid',
    'measure',
    'markers',
    'hull',
    'edges',
    'rotate',
    'perspective',
    'slice',
    'wrapped',
    'all',
  ] as const) {
    if (typeof raw[key] === 'boolean') out[key] = raw[key]
  }
  for (const [key, [lo, hi]] of Object.entries(lookBounds) as [
    keyof typeof lookBounds,
    [number, number],
  ][]) {
    const v = raw[key]
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = Math.max(lo, Math.min(hi, v))
  }
  return out
}
export function readDirector(fallback: Script = DEFAULT_SCRIPT): Script {
  const raw = read<unknown>('director', null)
  if (!isRecord(raw)) return { ...fallback, times: [...fallback.times] }
  const times = Array.isArray(raw.times)
    ? [
        ...new Set(
          raw.times.filter((t): t is number => typeof t === 'number' && Number.isFinite(t) && t > 0),
        ),
      ].sort((a, b) => a - b)
    : [...fallback.times]
  const out: Script = {
    times,
    hold:
      typeof raw.hold === 'number' && Number.isFinite(raw.hold)
        ? Math.max(0.5, Math.min(20, raw.hold))
        : fallback.hold,
    intro: typeof raw.intro === 'string' ? raw.intro : fallback.intro,
    zoom:
      typeof raw.zoom === 'number' && Number.isFinite(raw.zoom)
        ? Math.max(1, Math.min(12, raw.zoom))
        : fallback.zoom,
  }
  if (typeof raw.yaw === 'number' && Number.isFinite(raw.yaw))
    out.yaw = Math.max(-180, Math.min(180, raw.yaw))
  if (typeof raw.pitch === 'number' && Number.isFinite(raw.pitch))
    out.pitch = Math.max(-89, Math.min(89, raw.pitch))
  if (typeof raw.release === 'string') out.release = raw.release
  return out
}
export function library(): Saved[] {
  const items = read<unknown>('experiments', [])
  if (!Array.isArray(items)) return []
  const out: Saved[] = []
  for (const item of items) {
    const valid = validSaved(item)
    if (valid) out.push(valid)
  }
  return out
}
export function download(name: string, data: Blob | string, type = 'application/json') {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export function csv(rows: Record<string, string | number | null>[], keys = Object.keys(rows[0] ?? {})) {
  const cell = (v: unknown) => '"' + String(v ?? '').replaceAll('"', '""') + '"'
  return [keys.map(cell).join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join(
    '\r\n',
  )
}
