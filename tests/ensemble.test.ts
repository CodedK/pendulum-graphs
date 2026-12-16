import { it, expect } from 'vitest'
import { DEFAULT, DEG } from '../src/model/config'
import { Replay } from '../src/physics/engine'
import { observe } from '../src/analytics/spatial'
it('conserves energy across every member of the default 300-pendulum ensemble', () => {
  const r = new Replay(DEFAULT),
    baseline = Array.from({ length: 300 }, (_, i) => r.model.energy(r.start, i * 4))
  let worst = 0
  for (let i = 1; i <= 100; i++) {
    const state = r.at(i / 5)
    for (let j = 0; j < 300; j++)
      worst = Math.max(worst, Math.abs(r.model.energy(state, j * 4) - baseline[j]))
  }
  expect(worst).toBeLessThan(3e-6)
})
it('uses a dissipation torque with negative mechanical work', () => {
  const r = new Replay({ ...DEFAULT, count: 1, damping: 0.05 })
  let last = r.model.energy(r.start)
  for (let i = 1; i < 30; i++) {
    const e = r.model.energy(r.at(i / 10))
    expect(e).toBeLessThan(last)
    last = e
  }
})
it('keeps wrapped separations continuous across the branch cut and logs defined', () => {
  const c = {
      ...DEFAULT,
      count: 2,
      distribution: 'custom' as const,
      custom: [
        [179, 0, 0, 0],
        [-179, 0, 0, 0],
      ],
    },
    r = new Replay(c),
    o = observe(c, r.start, r.start, 0)
  expect(o.angular).toBeCloseTo(2 * DEG, 13)
  expect(o.logGrowth).toBeNull()
  const z = new Replay({ ...DEFAULT, count: 2, spread: 0 })
  expect(observe(z.c, z.at(2), z.start, 2).logGrowth).toBeNull()
  const one = new Replay({ ...DEFAULT, count: 1 })
  expect(observe(one.c, one.start, one.start, 0).phase).toBeNull()
})
