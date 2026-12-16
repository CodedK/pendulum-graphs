import { observe, type Observation } from './spatial'
import type { Config, GraphSettings } from '../model/config'
import { graphMetrics } from './network'
export const seriesKeys = [
  'max',
  'min',
  'mean',
  'median',
  'p05',
  'p95',
  'refMax',
  'radius',
  'area',
  'drift',
  'theta1',
  'theta2',
  'omega1',
  'omega2',
  'phase',
  'endpoint',
  'logGrowth',
  'angular',
  'velocity',
] as const
export type SeriesKey = (typeof seriesKeys)[number] | 'components' | 'largest' | 'density' | 'clustering'
export type Row = Record<(typeof seriesKeys)[number], number | null> & { time: number } & Partial<
    Record<'components' | 'largest' | 'density' | 'clustering', number>
  >
export function summarize(o: Observation): Row {
  return Object.fromEntries([['time', o.time], ...seriesKeys.map((k) => [k, o[k]])]) as Row
}
export function sampleSeries(
  c: Config,
  states: Float64Array,
  count: number,
  ref: number,
  graph?: GraphSettings,
) {
  const rows: Row[] = [],
    size = c.count * 4,
    start = states.subarray(0, size)
  for (let i = 0; i < count; i++) {
    const o = observe(
        c,
        states.subarray(i * size, (i + 1) * size),
        start,
        (i * c.duration) / (count - 1),
        ref,
      ),
      row = summarize(o)
    if (graph) {
      const g = graphMetrics(o.points, graph, 0, c.count - 1, false)
      Object.assign(row, {
        components: g.components,
        largest: g.largest,
        density: g.density,
        clustering: g.clustering,
      })
    }
    rows.push(row)
  }
  return rows
}
