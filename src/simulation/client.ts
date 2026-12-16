import type { Config, GraphSettings } from '../model/config'
import type { Tape } from './tape'
import type { Network } from '../analytics/network'
import type { Observation } from '../analytics/spatial'
import type { Row } from '../analytics/series'
import type { AnalysisJob } from '../workers/analysis.worker'
export interface Snapshot {
  observation: Observation
  network: Network | null
  state: Float64Array
}
class Channel {
  private id = 0
  private stopped: Error | null = null
  private calls = new Map<number, { ok: (v: unknown) => void; fail: (e: Error) => void }>()
  constructor(readonly worker: Worker) {
    worker.onmessage = (e) => {
      const { id, error, data } = e.data,
        call = this.calls.get(id)
      if (!call) return
      this.calls.delete(id)
      if (error) call.fail(Error(error))
      else call.ok(data)
    }
    worker.onerror = (e) => this.reject(Error(e.message || 'Worker failed.'))
  }
  send<T>(payload: object, transfer: Transferable[] = []) {
    return new Promise<T>((ok, fail) => {
      if (this.stopped) {
        fail(this.stopped)
        return
      }
      const id = ++this.id
      this.calls.set(id, { ok: (v) => ok(v as T), fail })
      try {
        this.worker.postMessage({ id, ...payload }, transfer)
      } catch (err) {
        this.calls.delete(id)
        fail(err instanceof Error ? err : Error(String(err)))
      }
    })
  }
  private reject(e: Error) {
    this.stopped = e
    for (const c of this.calls.values()) c.fail(e)
    this.calls.clear()
  }
  dispose() {
    this.worker.terminate()
    this.reject(new DOMException('Cancelled', 'AbortError'))
  }
}
const analytics = () =>
  new Channel(new Worker(new URL('../workers/analysis.worker.ts', import.meta.url), { type: 'module' }))
export class Experiment {
  private physics = new Channel(
    new Worker(new URL('../workers/physics.worker.ts', import.meta.url), { type: 'module' }),
  )
  private live = analytics()
  private sampled = analytics()
  private active = new Set<Channel>()
  private disposed = false
  readonly tape: Promise<Tape>
  constructor(readonly config: Config) {
    this.tape = this.physics.send<Tape>({ config })
  }
  async snapshot(time: number, ref = 0, graph?: GraphSettings, target?: number, signal?: AbortSignal) {
    const liveChannel = this.live
    const tape = await this.tape
    const states = await this.physics.send<Float64Array>({ time })
    const job: AnalysisJob = {
      config: this.config,
      time,
      states,
      start: tape.sampleStates.slice(0, this.config.count * 4),
      ref,
      graph,
      target,
    }
    if (this.disposed) throw new DOMException('Cancelled', 'AbortError')
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
    const channel = signal ? analytics() : liveChannel,
      stop = () => channel.dispose()
    if (signal) this.active.add(channel)
    signal?.addEventListener('abort', stop, { once: true })
    try {
      return await channel.send<Snapshot>({ job }, [states.buffer])
    } finally {
      signal?.removeEventListener('abort', stop)
      if (signal) {
        this.active.delete(channel)
        channel.dispose()
      }
    }
  }
  cancelSnapshot() {
    if (this.disposed) return
    this.live.dispose()
    this.live = analytics()
  }
  async series(ref = 0, graph?: GraphSettings, signal?: AbortSignal) {
    const t = await this.tape
    if (this.disposed) throw new DOMException('Cancelled', 'AbortError')
    const states = t.sampleStates.slice()
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
    const channel = signal ? analytics() : this.sampled
    const stop = () => channel.dispose()
    if (signal) this.active.add(channel)
    signal?.addEventListener('abort', stop, { once: true })
    try {
      return await channel.send<Row[]>(
        { job: { config: this.config, states, count: t.sampleCount, ref, graph } },
        [states.buffer],
      )
    } finally {
      signal?.removeEventListener('abort', stop)
      if (signal) {
        this.active.delete(channel)
        channel.dispose()
      }
    }
  }
  dispose() {
    this.disposed = true
    this.physics.dispose()
    this.live.dispose()
    this.sampled.dispose()
    for (const channel of this.active) channel.dispose()
    this.active.clear()
  }
}
