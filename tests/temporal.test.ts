import { afterEach, it, expect, vi } from 'vitest'
import { Clock } from '../src/simulation/clock'
import { Replay } from '../src/physics/engine'
import { record } from '../src/simulation/tape'
import { DEFAULT, validate } from '../src/model/config'
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
it('delivers the same physical time under different refresh rates and playback speeds', () => {
  let paint: FrameRequestCallback = () => {}
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    paint = cb
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.spyOn(performance, 'now').mockReturnValue(0)
  for (const hz of [30, 60, 144])
    for (const speed of [0.25, 1, 5]) {
      const clock = new Clock()
      clock.setSpeed(speed)
      clock.play()
      for (let i = 1; i <= hz; i++) paint((i * 1000) / (hz * speed))
      expect(clock.time).toBeCloseTo(1, 14)
      clock.pause()
      clock.seek(0)
      expect(clock.time).toBe(0)
    }
})
it('compares synchronized canonical states across sampling rates and arbitrary observations', () => {
  const c = { ...DEFAULT, count: 5, duration: 1.1 },
    r = new Replay(c),
    s = new Replay({ ...c, sampleHz: 17, analysisHz: 13 })
  const t = record(r)
  record(s)
  for (const time of [0, 0.0271, 0.61, 1.1, 0.250003]) expect(s.at(time)).toEqual(r.at(time))
  expect(t.sampleStates.subarray(-20)).toEqual(r.at(c.duration))
  expect(t.frames.length).toBe(t.frameCount * 40)
})
it('pauses exactly on a bookmark in forward and reverse playback', () => {
  let cb: FrameRequestCallback = () => {}
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
    cb = f
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.spyOn(performance, 'now').mockReturnValue(0)
  const c = new Clock()
  c.stops = [0.37]
  c.play()
  cb(700)
  expect(c.time).toBe(0.37)
  expect(c.playing).toBe(false)
  c.seek(1)
  c.play(-1)
  cb(900)
  expect(c.time).toBe(0.37)
})
it('rejects malformed, unbounded and inconsistent configuration imports', () => {
  for (const cfg of [
    { ...DEFAULT, g: NaN },
    { ...DEFAULT, count: 1001 },
    { ...DEFAULT, count: 2.5 },
    { ...DEFAULT, distribution: 'custom', custom: [[0, 1, 2, 3]] },
    { ...DEFAULT, graph: { ...DEFAULT.graph, radius: -1 } },
  ])
    expect(() => validate(cfg)).toThrow()
  expect(validate(JSON.parse(JSON.stringify(DEFAULT)))).toEqual(DEFAULT)
})
