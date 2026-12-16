import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Config, GraphSettings } from '../model/config'
import { Experiment, type Snapshot } from '../simulation/client'
import type { Tape } from '../simulation/tape'
import type { Row } from '../analytics/series'
import { clock } from '../simulation/clock'
export const useClock = () => useSyncExternalStore(clock.subscribe, clock.get)
export function physicsSignature(config: Config | null): string | null {
  if (!config) return null
  return JSON.stringify({
    count: config.count,
    l1: config.l1,
    l2: config.l2,
    m1: config.m1,
    m2: config.m2,
    g: config.g,
    damping: config.damping,
    theta1: config.theta1,
    theta2: config.theta2,
    omega1: config.omega1,
    omega2: config.omega2,
    spread: config.spread,
    velocitySpread: config.velocitySpread,
    target: config.target,
    distribution: config.distribution,
    seed: config.seed,
    custom: config.custom,
    duration: config.duration,
    hz: config.hz,
    sampleHz: config.sampleHz,
    analysisHz: config.analysisHz,
  })
}
export function useRun(config: Config | null, ref: number) {
  const key = physicsSignature(config),
    latestConfig = useRef(config)
  latestConfig.current = config
  const [run, setRun] = useState<{ key: string; client: Experiment; tape: Tape } | null>(null),
    [rows, setRows] = useState<Row[]>([]),
    [error, setError] = useState('')
  useEffect(() => {
    setRun(null)
    setRows([])
    setError('')
    const activeConfig = latestConfig.current
    if (!key || !activeConfig) return
    let alive = true
    const client = new Experiment(activeConfig)
    client.tape
      .then((tape) => {
        if (alive) setRun({ key, client, tape })
      })
      .catch((e) => {
        if (alive) setError(e.message)
      })
    return () => {
      alive = false
      client.dispose()
    }
  }, [key])
  useEffect(() => {
    if (!run) return
    let live = true
    const abort = new AbortController()
    setRows([])
    run.client
      .series(ref, undefined, abort.signal)
      .then((v) => {
        if (live) setRows(v)
      })
      .catch((e) => {
        if (live) setError(e.message)
      })
    return () => {
      live = false
      abort.abort()
    }
  }, [run, ref])
  return {
    run: run && run.key === key ? run : null,
    rows,
    error,
  }
}
export function useSnapshot(
  client: Experiment | undefined,
  ref: number,
  graph: GraphSettings | undefined,
  target: number,
) {
  const [snap, setSnap] = useState<Snapshot | null>(null),
    [error, setError] = useState('')
  const gen = useRef(0)
  useEffect(() => {
    const generation = ++gen.current
    setSnap(null)
    setError('')
    if (!client) return
    let busy = false,
      pending = false,
      last = -Infinity,
      previous = -1
    const update = () => {
      const { playing, time } = clock.get(),
        now = performance.now()
      if (time === previous && !pending) return
      if (playing && now - last < (graph ? 900 : 230)) return
      if (busy) {
        pending = true
        return
      }
      busy = true
      pending = false
      previous = time
      last = now
      client
        .snapshot(time, ref, graph, target)
        .then((s) => {
          if (gen.current === generation && (clock.playing || Math.abs(clock.time - time) < 1e-10)) {
            setError('')
            setSnap(s)
          }
        })
        .catch((e) => {
          if (gen.current === generation) setError(e.message)
        })
        .finally(() => {
          busy = false
          if (gen.current === generation && pending) update()
        })
    }
    update()
    const off = clock.subscribe(update)
    return () => {
      off()
      gen.current++
      client.cancelSnapshot()
    }
  }, [client, ref, graph, target])
  return { snap, error }
}
