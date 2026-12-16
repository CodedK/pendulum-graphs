import { observe } from '../analytics/spatial'
import { graphMetrics } from '../analytics/network'
import { sampleSeries } from '../analytics/series'
import type { Config, GraphSettings } from '../model/config'
export interface AnalysisJob {
  config: Config
  states: Float64Array
  start?: Float64Array
  time?: number
  count?: number
  ref: number
  target?: number
  graph?: GraphSettings
}
self.onmessage = ({ data: { id, job } }: MessageEvent<{ id: number; job: AnalysisJob }>) => {
  try {
    const { config: c, states, time = 0, count, ref, graph, start, target } = job
    if (count) {
      postMessage({ id, data: sampleSeries(c, states, count, ref, graph) })
      return
    }
    const observation = observe(c, states, start!, time, ref),
      network = graph ? graphMetrics(observation.points, graph, ref, target) : null
    postMessage({ id, data: { observation, network, state: states } })
  } catch (e) {
    postMessage({ id, error: String(e) })
  }
}
