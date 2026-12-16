import fs from 'node:fs/promises'
import os from 'node:os'
import { createServer } from 'vite'
const server = await createServer({
  configLoader: 'runner',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true },
})
try {
  const { Replay } = await server.ssrLoadModule('/src/physics/engine.ts'),
    { DEFAULT, PRESETS } = await server.ssrLoadModule('/src/model/config.ts'),
    { observe } = await server.ssrLoadModule('/src/analytics/spatial.ts'),
    { record } = await server.ssrLoadModule('/src/simulation/tape.ts'),
    { graphMetrics } = await server.ssrLoadModule('/src/analytics/network.ts')
  const results = []
  for (const count of [1, 300, 1000]) {
    const c = { ...DEFAULT, count },
      r = new Replay(c),
      t = record(r)
    const times = []
    let snap
    for (let i = 0; i < 5; i++) {
      const now = performance.now()
      snap = observe(c, r.at(7), r.start, 7)
      times.push(performance.now() - now)
    }
    const start = performance.now(),
      g = graphMetrics(snap.points, c.graph),
      end = performance.now()
    results.push({
      count,
      integrationAndRecordingMs: t.computeMs,
      trajectoryMiB: t.frames.byteLength / 1048576,
      sampledMetricsMedianMs: times.sort((a, b) => a - b)[2],
      graphAt7sMs: end - start,
      components: g.components,
      edges: g.edges.length,
    })
  }
  const presets = []
  for (const c of PRESETS) {
    const r = new Replay(c),
      at = [0, 4, 5, 7, c.duration].map((t) => {
        const o = observe(c, r.at(t), r.start, t)
        return { t, max_m: o.max, maxEnergyChange_J: o.drift }
      })
    presets.push({ name: c.name, at })
  }
  const report = {
    date: new Date().toISOString(),
    cpu: os.cpus()[0].model,
    runtime: process.version,
    platform: os.platform(),
    results,
    presets,
  }
  await fs.writeFile('docs/numerical-benchmark.json', JSON.stringify(report, null, 2) + '\n')
  console.table(results)
} finally {
  await server.close()
}
