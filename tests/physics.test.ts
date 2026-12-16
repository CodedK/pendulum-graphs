import { describe, it, expect } from 'vitest'
import { DEFAULT, DEG } from '../src/model/config'
import { Replay, Model, initial, coordinates } from '../src/physics/engine'
import reference from './reference.json'
const c = { ...DEFAULT, count: 1 },
  model = new Model(c)
describe('coupled double pendulum', () => {
  it('has a stationary equilibrium and correct restoring signs', () => {
    const r = new Replay({ ...c, theta1: 0, theta2: 0 })
    expect([...r.at(2)]).toEqual([0, 0, 0, 0])
    const a = new Float64Array(4)
    model.derivative(0.1, 0, 0, 0, a)
    expect(a[2]).toBeLessThan(0)
    expect(a[3]).toBeGreaterThan(0)
  })
  it('uses physical upward Y and preserves both rod lengths', () => {
    const p = coordinates(c, new Float64Array([Math.PI / 2, 0, 0, 0]))
    expect(p[0]).toBeCloseTo(1)
    expect(p[3]).toBeCloseTo(-1)
    for (const t of [0.2, 1, 2.4]) {
      const [x, y, X, Y] = coordinates(c, new Replay(c).at(t))
      expect(Math.hypot(x, y)).toBeCloseTo(1, 13)
      expect(Math.hypot(X - x, Y - y)).toBeCloseTo(1, 13)
    }
  })
  it('preserves mirror symmetry', () => {
    const a = new Replay(c).at(2.2),
      b = new Replay({ ...c, theta1: -120, theta2: -160 }).at(2.2)
    a.forEach((v, i) => expect(v).toBeCloseTo(-b[i], 12))
  })
  it('agrees with an independent DOP853 solution and has order-four convergence', () => {
    const r = new Replay(c)
    ;[0.25, 0.5, 1].forEach((t, i) =>
      r.at(t).forEach((v, j) => expect(Math.abs(v - reference[i][j])).toBeLessThan(2e-8)),
    )
    const error = (hz: number) =>
      Math.hypot(...new Replay({ ...c, hz }).at(0.5).map((v, j) => v - reference[1][j]))
    expect(error(120) / error(240)).toBeGreaterThan(13)
  })
  it('bounds energy drift for the default 20-second experiment', () => {
    const r = new Replay(c),
      e = model.energy(r.start)
    let max = 0
    for (let i = 0; i <= 200; i++) max = Math.max(max, Math.abs(model.energy(r.at(i / 10)) - e))
    expect(max).toBeLessThan(2e-6)
  })
  it('keeps canonical checkpoints independent of observations, step order and replay direction', () => {
    const r = new Replay(c)
    r.at(5)
    for (const t of [4, 1.123456, 0, 1 / 960, 4.995, 5.00001])
      expect([...r.at(t)]).toEqual([...new Replay(c).at(t)])
    const s = new Replay(c).at(0.5)
    model.advance(s, 0.00037)
    r.at(0.50037).forEach((value, i) => expect(value).toBeCloseTo(s[i], 12))
  })
  it('preserves identical states and detects lost perturbations', () => {
    const r = new Replay({ ...c, count: 3, spread: 0 })
    const s = r.at(2)
    expect([...s.slice(0, 4)]).toEqual([...s.slice(4, 8)])
    expect(initial({ ...c, count: 300, spread: 1e-20 }).precision).toBe(true)
    expect(initial({ ...c, count: 300, spread: 1e-9 }).precision).toBe(false)
  })
  it('applies total spread across extrema and reproduces seeded draws', () => {
    const s = initial(DEFAULT).state
    expect((s.at(-3)! - s[1]) / DEG).toBeCloseTo(0.001, 12)
    for (const distribution of ['uniform', 'gaussian'] as const) {
      const p = { ...DEFAULT, distribution }
      expect(initial(p).state).toEqual(initial(p).state)
    }
  })
})
