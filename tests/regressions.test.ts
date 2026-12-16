import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT, envelope, parseTimestamps, randomId, validate } from '../src/model/config'
import {
  DEFAULT_SCRIPT,
  library,
  readActive,
  readAppearance,
  readBookmarks,
  readDirector,
} from '../src/model/storage'
import { LOOK } from '../src/rendering/options'
import { Clock } from '../src/simulation/clock'
import { Experiment } from '../src/simulation/client'
import { physicsSignature } from '../src/app/hooks'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v)
    },
    removeItem: (k: string) => {
      store.delete(k)
    },
    clear: () => store.clear(),
    get length() {
      return store.size
    },
    key: (i: number) => [...store.keys()][i] ?? null,
  } satisfies Storage
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('non-secure context UUID generation (#5)', () => {
  it('generates valid RFC 4122 v4 UUIDs with and without crypto.randomUUID', () => {
    expect(randomId()).toMatch(UUID_V4)
    const realCrypto = globalThis.crypto
    vi.stubGlobal('crypto', {
      getRandomValues: (arr: Uint8Array) => realCrypto.getRandomValues(arr),
    })
    const a = randomId()
    const b = randomId()
    expect(a).toMatch(UUID_V4)
    expect(b).toMatch(UUID_V4)
    expect(a).not.toBe(b)
    expect(envelope(DEFAULT).id).toMatch(UUID_V4)
  })
})

describe('storage and configuration sanitization (#6)', () => {
  it('strips unknown properties during configuration validation', () => {
    const raw = { ...DEFAULT, extraProp: 'unexpected', nested: { bad: true } }
    const cleaned = validate(raw)
    expect(cleaned).toEqual(DEFAULT)
    expect('extraProp' in cleaned).toBe(false)
    expect('nested' in cleaned).toBe(false)
  })

  it('recovers cleanly from corrupted localStorage entries', () => {
    const storage = createMemoryStorage()
    vi.stubGlobal('localStorage', storage)

    storage.setItem('chaos-lab/bookmarks', '{"corrupt":true}')
    expect(readBookmarks([0, 4, 5])).toEqual([0, 4, 5])

    storage.setItem('chaos-lab/bookmarks', JSON.stringify([5, -1, 'bad', 5, 2, null, Infinity]))
    expect(readBookmarks([0])).toEqual([2, 5])

    storage.setItem(
      'chaos-lab/appearance',
      JSON.stringify({
        trail: 'bad',
        glow: -5,
        opacity: 42,
        layers: 'Unknown',
        color: 'NotAMode',
        phaseX: 'bad',
        grid: 'yes',
        fade: false,
      }),
    )
    const look = readAppearance(LOOK)
    expect(look.trail).toBe(LOOK.trail)
    expect(look.glow).toBe(0)
    expect(look.opacity).toBe(1)
    expect(look.layers).toBe(LOOK.layers)
    expect(look.color).toBe(LOOK.color)
    expect(look.phaseX).toBe(LOOK.phaseX)
    expect(look.grid).toBe(LOOK.grid)
    expect(look.fade).toBe(false)

    storage.setItem('chaos-lab/director', JSON.stringify({ times: 'not-an-array', hold: 999, zoom: 0 }))
    const script = readDirector(DEFAULT_SCRIPT)
    expect(script.times).toEqual(DEFAULT_SCRIPT.times)
    expect(script.hold).toBe(20)
    expect(script.zoom).toBe(1)

    storage.setItem('chaos-lab/active', JSON.stringify({ id: 123, created: null, config: DEFAULT }))
    const active = readActive(DEFAULT)
    expect(typeof active.id).toBe('string')
    expect(active.id).toMatch(UUID_V4)
    expect(active.config).toEqual(DEFAULT)

    storage.setItem(
      'chaos-lab/experiments',
      JSON.stringify([
        null,
        { id: '', created: '2026-01-01T00:00:00.000Z', config: DEFAULT },
        { id: 'valid-1', created: '2026-01-01T00:00:00.000Z', config: { ...DEFAULT, junk: 1 } },
      ]),
    )
    const saved = library()
    expect(saved).toHaveLength(1)
    expect(saved[0].id).toBe('valid-1')
    expect('junk' in saved[0].config).toBe(false)
  })
})

describe('clock boundary playback stability (#8)', () => {
  it('does not abort forward playback at t = 0 or reverse playback at t = duration when rAF now <= since', () => {
    let tick: FrameRequestCallback = () => {}
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      tick = cb
      return 1
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})
    vi.spyOn(performance, 'now').mockReturnValue(100)

    const c = new Clock()
    c.duration = 20
    c.play(1)
    tick(99.5)
    expect(c.playing).toBe(true)
    expect(c.time).toBe(0)
    tick(100)
    expect(c.playing).toBe(true)
    expect(c.time).toBe(0)
    tick(350)
    expect(c.playing).toBe(true)
    expect(c.time).toBeCloseTo(0.25, 12)

    c.seek(5)
    c.play(1)
    tick(98)
    expect(c.playing).toBe(true)
    expect(c.time).toBe(5)

    c.seek(20)
    c.play(-1)
    tick(99.2)
    expect(c.playing).toBe(true)
    expect(c.time).toBe(20)
    tick(350)
    expect(c.playing).toBe(true)
    expect(c.time).toBeCloseTo(19.75, 12)

    tick(25000)
    expect(c.playing).toBe(false)
    expect(c.time).toBe(0)
  })
})

describe('timestamp parsing (#11)', () => {
  it('ignores leading and trailing commas instead of coercing empty tokens to zero', () => {
    expect(parseTimestamps('4, 5,', 0, 20, true)).toEqual([4, 5])
    expect(parseTimestamps(', 3, , 7, 4, 4 ', 0, 20, true)).toEqual([3, 7, 4])
    expect(parseTimestamps('0.35,', 0, 20, false)).toEqual([0.35])
    expect(() => parseTimestamps('0, 5', 0, 20, false)).toThrow()
    expect(() => parseTimestamps('4, 21', 0, 20, true)).toThrow()
    expect(() => parseTimestamps('4, abc', 0, 20, true)).toThrow()
  })
})

describe('physics run signature (#3)', () => {
  it('keeps identical signature across name and graph-only updates while changing on physics edits', () => {
    const base = physicsSignature(DEFAULT)
    expect(base).toBe(physicsSignature({ ...DEFAULT, name: 'Renamed experiment' }))
    expect(base).toBe(
      physicsSignature({ ...DEFAULT, graph: { ...DEFAULT.graph, radius: 0.5, weighted: true } }),
    )
    expect(base).not.toBe(physicsSignature({ ...DEFAULT, count: 100 }))
    expect(base).not.toBe(physicsSignature({ ...DEFAULT, spread: 0.002 }))
    expect(physicsSignature(null)).toBeNull()
  })
})

describe('worker lifecycle disposal (#13)', () => {
  it('terminates signal-scoped analytics workers on Experiment.dispose and rejects postMessage errors', async () => {
    const workers: MockWorker[] = []
    class MockWorker {
      onmessage: ((e: MessageEvent) => void) | null = null
      onerror: ((e: ErrorEvent) => void) | null = null
      terminated = false
      postMessage = vi.fn((msg: { id: number; config?: unknown; time?: number }) => {
        if (msg.config) {
          queueMicrotask(() =>
            this.onmessage?.({
              data: {
                id: msg.id,
                data: {
                  config: DEFAULT,
                  frames: new Float32Array(8),
                  frameCount: 1,
                  rate: 60,
                  sampleStates: new Float64Array(4 * DEFAULT.count),
                  sampleCount: 1,
                  analysisRate: 5,
                  offsets: new Float64Array(DEFAULT.count),
                  precision: false,
                  computeMs: 1,
                },
              },
            } as MessageEvent),
          )
        } else if (typeof msg.time === 'number') {
          queueMicrotask(() =>
            this.onmessage?.({
              data: { id: msg.id, data: new Float64Array(4 * DEFAULT.count) },
            } as MessageEvent),
          )
        }
      })
      terminate = vi.fn(() => {
        this.terminated = true
      })
      constructor() {
        workers.push(this)
      }
    }
    vi.stubGlobal('Worker', MockWorker)

    const exp = new Experiment(DEFAULT)
    await exp.tape
    const controller = new AbortController()
    const pending = exp.series(0, undefined, controller.signal)
    await new Promise((r) => setTimeout(r, 0))
    expect(workers.length).toBe(4)
    exp.dispose()
    await expect(pending).rejects.toThrow()
    expect(workers.every((w) => w.terminated)).toBe(true)

    class ThrowingWorker extends MockWorker {
      override postMessage = vi.fn(() => {
        throw new Error('clone failure')
      })
    }
    vi.stubGlobal('Worker', ThrowingWorker)
    const broken = new Experiment(DEFAULT)
    await expect(broken.tape).rejects.toThrow('clone failure')
    broken.dispose()
  })
})
