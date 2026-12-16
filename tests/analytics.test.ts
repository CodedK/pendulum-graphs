import { describe, it, expect } from 'vitest'
import { spatial, type Point } from '../src/analytics/spatial'
import { buildEdges, graphMetrics, mst } from '../src/analytics/network'
import { DEFAULT } from '../src/model/config'
const graph = DEFAULT.graph
const square: Point[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]
describe('spatial statistics', () => {
  it('excludes self pairs and retains coincident distinct members', () => {
    const s = spatial([[2, 2]], 4)
    expect(s.max).toBeNull()
    expect(s.farthest).toBeNull()
    expect(s.radius).toBe(0)
    const v = spatial(
      [
        [1, 1],
        [1, 1],
        [1, 1],
      ],
      4,
    )
    expect(v.farthest).toEqual([0, 1])
    expect(v.min).toBe(0)
    expect(v.area).toBe(0)
    expect(v.pairs).toBe(3)
  })
  it('computes a 3–4–5 distance, centroid and two-sided segment perimeter', () => {
    const s = spatial(
      [
        [0, 0],
        [3, 4],
      ],
      10,
    )
    expect(s.max).toBe(5)
    expect(s.centroid).toEqual([1.5, 2])
    expect(s.radius).toBe(2.5)
    expect(s.perimeter).toBe(10)
    expect(s.box.area).toBeCloseTo(0)
    expect(s.fraction).toBe(0.5)
  })
  it('uses the unit square hull, percentiles and covariance eigenvalues', () => {
    const s = spatial(square, 4)
    expect(s.area).toBe(1)
    expect(s.mean).toBeCloseTo((4 + 2 * Math.SQRT2) / 6)
    expect(s.median).toBe(1)
    expect(s.rms).toBeCloseTo(Math.sqrt(8 / 6))
    expect(s.eigenvalues).toEqual([0.25, 0.25])
    expect(s.perimeter).toBe(4)
    expect(s.farthest).toEqual([0, 2])
    expect(s.box.area).toBe(1)
    expect(s.hist.reduce((a, b) => a + b, 0)).toBe(6)
  })
  it('supports collinearity, equilateral triangles and duplicate coordinates', () => {
    expect(
      spatial(
        [
          [2, 0],
          [0, 0],
          [1, 0],
          [1, 0],
        ],
        4,
      ).hull,
    ).toEqual([
      [0, 0],
      [2, 0],
    ])
    const o = spatial(
      [
        [0, 0],
        [1, 0],
        [0.5, Math.sqrt(3) / 2],
      ],
      4,
    )
    expect(o.area).toBeCloseTo(Math.sqrt(3) / 4, 13)
    expect(o.sd).toBeCloseTo(0)
  })
  it('finds an oriented minimum rectangle', () => {
    const p = square.map(([x, y]): Point => [(x - y) / Math.SQRT2, (x + y) / Math.SQRT2])
    expect(spatial(p, 4).box.area).toBeCloseTo(1, 13)
  })
})
describe('spatial graph definitions', () => {
  it('finds path metrics and normalized centrality', () => {
    const g = graphMetrics(
      [
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0],
      ],
      { ...graph, radius: 1 },
    )
    expect(g.diameter).toBe(3)
    expect(g.average).toBeCloseTo(5 / 3)
    expect(g.betweenness?.[1]).toBeCloseTo(2 / 3)
    expect(g.clustering).toBe(0)
    expect(g.path).toEqual([0, 1, 2, 3])
    expect(g.closeness[0]).toBe(0.5)
  })
  it('serializes every result array, including component labels, as a JSON array', () => {
    const g = graphMetrics(
      [
        [0, 0],
        [0.5, 0],
        [3, 0],
      ],
      { ...graph, radius: 1 },
    )
    const json = JSON.parse(JSON.stringify(g))
    expect(json.labels).toEqual([0, 0, 1])
    for (const [key, value] of Object.entries(json))
      if (value !== null && typeof value === 'object') expect(Array.isArray(value), key).toBe(true)
  })
  it('measures a cycle and a star', () => {
    const c = graphMetrics(square, { ...graph, radius: 1 })
    expect(c.diameter).toBe(2)
    expect(c.edges).toHaveLength(4)
    expect(c.clustering).toBe(0)
    const g = graphMetrics(
      [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ],
      { ...graph, radius: 1 },
    )
    expect(g.diameter).toBe(2)
    expect(g.betweenness?.[0]).toBe(1)
    expect(g.degrees).toEqual([4, 1, 1, 1, 1])
  })
  it('finds complete graph triangles, density and spanning weight', () => {
    const c = graphMetrics(square, { ...graph, kind: 'complete' })
    expect(c.density).toBe(1)
    expect(c.diameter).toBe(1)
    expect(c.clustering).toBe(1)
    expect(c.transitivity).toBe(1)
    expect(c.mstWeight).toBe(3)
    expect(mst(square)).toHaveLength(3)
  })
  it('handles disconnected and empty-edge graphs', () => {
    const g = graphMetrics(
      [
        [0, 0],
        [1, 0],
        [9, 0],
      ],
      { ...graph, radius: 1 },
    )
    expect(g.diameter).toBeNull()
    expect(g.average).toBeNull()
    expect(g.largestDiameter).toBe(1)
    expect(g.largestAverage).toBe(1)
    expect(g.components).toBe(2)
    expect(g.isolated).toBe(1)
    expect(g.pathLength).toBeNull()
    expect(g.efficiency).toBeCloseTo(1 / 3)
    expect(graphMetrics(square, { ...graph, radius: 0 }).isolated).toBe(4)
  })
  it('retains zero-weight edges and interprets weighted shortest paths in metres', () => {
    const g = graphMetrics(
      [
        [0, 0],
        [0, 0],
        [0.8, 0],
        [2, 0],
      ],
      { ...graph, weighted: true, radius: 1.21 },
    )
    expect(g.pathLength).toBe(2)
    expect(g.betweenness).toBeNull()
    expect(g.efficiency).toBeNull()
    expect(g.mstWeight).toBe(2)
    expect(g.diameter).toBe(2)
  })
  it('distinguishes directed, union and mutual nearest neighbors with deterministic ties', () => {
    const p: Point[] = [
        [0, 0],
        [1, 0],
        [2, 0],
      ],
      d = graphMetrics(p, { ...graph, kind: 'directed', k: 1 })
    expect(d.strong).toBe(2)
    expect(d.components).toBe(1)
    expect(d.diameter).toBeNull()
    expect(buildEdges(p, { ...graph, kind: 'union', k: 1 })).toHaveLength(2)
    expect(buildEdges(p, { ...graph, kind: 'mutual', k: 1 })).toEqual([[0, 1, 1]])
  })
  it('counts connectivity changes at coincident MST thresholds', () => {
    const g = graphMetrics(square, { ...graph, kind: 'mst' })
    expect(g.sweep[0]).toEqual([0, 4])
    expect(g.sweep.at(-1)).toEqual([1, 1])
    expect(g.edges.length).toBe(3)
  })
})
