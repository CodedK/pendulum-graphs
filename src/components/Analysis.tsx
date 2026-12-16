import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ChartLine, DownloadSimple, Flask, Table, X } from '@phosphor-icons/react'
import type { Row, SeriesKey } from '../analytics/series'
import type { Config, GraphSettings } from '../model/config'
import { distanceText, parseTimestamps } from '../model/config'
import type { Experiment, Snapshot } from '../simulation/client'
import { csv, download } from '../model/storage'
import type { OverlaySeries } from './OverlayPicker'
import { Chart, chartDownload } from '../charts/Chart'
import { Action, Choice, Num, Toggle } from './Inputs'
import { useClock } from '../app/hooks'
export const quantities: Record<SeriesKey, [string, string]> = {
  max: ['Maximum separation', 'm'],
  min: ['Minimum separation', 'm'],
  mean: ['Mean pairwise distance', 'm'],
  median: ['Median & percentile envelope', 'm'],
  p05: ['5th percentile', 'm'],
  p95: ['95th percentile', 'm'],
  refMax: ['Maximum reference distance', 'm'],
  radius: ['RMS ensemble radius', 'm'],
  area: ['Convex hull area', 'm²'],
  drift: ['Maximum energy change', 'J'],
  theta1: ['First angle', 'rad'],
  theta2: ['Second angle', 'rad'],
  omega1: ['First angular rate', 'rad/s'],
  omega2: ['Second angular rate', 'rad/s'],
  phase: ['Normalized phase divergence', '1'],
  endpoint: ['Reference-to-last separation', 'm'],
  logGrowth: ['Finite-time log growth', 's⁻¹'],
  angular: ['Wrapped angular difference', 'rad'],
  velocity: ['Angular velocity divergence', 'rad/s'],
  components: ['Component count', 'components'],
  largest: ['Largest component', 'nodes'],
  density: ['Graph density', '1'],
  clustering: ['Mean local clustering', '1'],
}
const emptyRows: Row[] = []
export function Analytics({
  rows,
  other = emptyRows,
  overlays,
  snap,
  c,
  client,
  refId,
  graph,
  overlayName = 'Experiment B',
  onInspect,
}: {
  overlays: OverlaySeries[]
  rows: Row[]
  other?: Row[]
  snap: Snapshot | null
  c: Config
  client?: Experiment
  refId: number
  graph: GraphSettings
  overlayName?: string
  onInspect: (time: number) => void
}) {
  const [metric, setMetric] = useState<SeriesKey>('max'),
    [log, setLog] = useState(false),
    [networkRows, setNetworkRows] = useState<Row[] | null>(null),
    [graphError, setGraphError] = useState(''),
    [threshold, setThreshold] = useState(0.1),
    ref = useRef<HTMLDivElement>(null),
    { time } = useClock()
  const graphMetric = ['components', 'largest', 'density', 'clustering'].includes(metric)
  useEffect(() => {
    setNetworkRows(null)
    setGraphError('')
    if (!graphMetric || !client) return
    let active = true
    const abort = new AbortController()
    client
      .series(refId, graph, abort.signal)
      .then((v) => {
        if (active) setNetworkRows(v)
      })
      .catch((e) => {
        if (active) setGraphError(e.message)
      })
    return () => {
      active = false
      abort.abort()
    }
  }, [client, refId, graph, graphMetric])
  const base = graphMetric ? (networkRows ?? []) : rows
  const lines = useMemo(() => {
    const l = [
      {
        name: quantities[metric][0],
        data: base.map((r) => [r.time, r[metric] ?? null]),
        color: '#78d6c9',
      },
    ]
    if (metric === 'median')
      for (const [key, color] of [
        ['p05', '#8589dc'],
        ['p95', '#e1abcf'],
      ] as const)
        l.push({ name: quantities[key][0], color, data: base.map((r) => [r.time, r[key]]) })
    if (other.length && !graphMetric)
      l.push({
        name: overlayName,
        data: other.map((r) => [r.time, r[metric] ?? null]),
        color: '#ff9c76',
      })
    if (!graphMetric)
      overlays.forEach((s, i) =>
        l.push({
          name: s.name + ' · ' + s.id.slice(0, 4),
          color: ['#c6a4ef', '#82b2ff', '#ffbf70', '#ff96c2'][i % 4],
          data: s.rows.map((r) => [r.time, r[metric] ?? null]),
        }),
      )
    return l
  }, [base, metric, other, overlayName, graphMetric, overlays])
  const hist = useMemo(
    () => [
      {
        name: 'Pairs',
        color: '#b199e8',
        data:
          snap?.observation.hist.map((v, i) => [((i + 0.5) / 24) * (snap.observation.max ?? 0), v]) ??
          [],
      },
    ],
    [snap],
  )
  const crossing = rows.find((r) => r.max !== null && r.max >= threshold),
    otherCross = other.find((r) => r.max !== null && r.max >= threshold)
  const o = snap?.observation
  return (
    <>
      <div className="analysis-grid">
        <section className="panel chart-panel" ref={ref}>
          <div className="panel-title">
            <h2>
              <ChartLine />
              Time series
            </h2>
            <Action
              label="Export chart PNG"
              onClick={() => {
                const el = ref.current?.querySelector<HTMLElement>('[data-chart]')
                if (el) chartDownload(el)
              }}
            >
              <DownloadSimple />
            </Action>
          </div>
          <div className="chart-options">
            <select
              aria-label="Scientific quantity"
              value={metric}
              onChange={(e) => setMetric(e.target.value as SeriesKey)}
            >
              {Object.entries(quantities).map(([k, [label]]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <Toggle label="Log scale" checked={log} onChange={setLog} />
          </div>
          {base.length ? (
            <Chart
              lines={lines}
              label={quantities[metric][0]}
              unit={quantities[metric][1]}
              log={log}
              percentileBand={metric === 'median'}
              cursor={time}
            />
          ) : (
            <p className="empty">{graphError || 'Computing sampled statistics…'}</p>
          )}
        </section>
        <section className="panel padded">
          <h2>
            <Flask />
            Sensitivity
          </h2>
          <Num
            label="Threshold"
            value={threshold}
            onChange={setThreshold}
            min={0.000001}
            max={40}
            unit="m"
          />
          <div className="metric-row">
            <span>First sampled crossing</span>
            <strong>{crossing ? crossing.time.toFixed(3) + ' s' : 'Not observed'}</strong>
          </div>
          {other.length > 0 && (
            <div className="metric-row">
              <span>B − A crossing time</span>
              <strong>
                {crossing && otherCross ? (otherCross.time - crossing.time).toFixed(3) + ' s' : '—'}
              </strong>
            </div>
          )}
          <div className="metric-row">
            <span>Sampling interval</span>
            <strong>{rows.length > 1 ? rows[1].time.toFixed(3) + ' s' : '—'}</strong>
          </div>
          <div className="metric-row">
            <span>Initial angular distance</span>
            <strong>{o?.initialAngular?.toExponential(3) ?? '—'} rad</strong>
          </div>
          <div className="metric-row">
            <span>Phase distance</span>
            <strong>{o?.phase?.toExponential(3) ?? '—'}</strong>
          </div>
          <div className="metric-row">
            <span>Finite-time log growth</span>
            <strong>{o?.logGrowth?.toFixed(4) ?? '—'} s⁻¹</strong>
          </div>
          <p className="hint">
            Reference and last distinct member. Wrapped angular differences and rates scaled by √(g/L̄).
            Log growth is a finite-time distance ratio.
          </p>
        </section>
      </div>
      {o && (
        <details className="panel padded">
          <summary>Spatial statistics at {o.time.toFixed(5)} s</summary>
          <div className="data-grid">
            {Object.entries({
              'Minimum separation': distanceText(o.min),
              'Median separation': distanceText(o.median),
              'RMS distance': distanceText(o.rms),
              'Distance standard deviation': distanceText(o.sd),
              '5th / 95th percentile': distanceText(o.p05) + ' / ' + distanceText(o.p95),
              'Centroid (m)': o.centroid.map((x) => x.toPrecision(5)).join(', '),
              'Reference mean': distanceText(o.refMean),
              'Reference maximum': distanceText(o.refMax),
              'Hull area': o.area.toPrecision(5) + ' m²',
              'Hull perimeter': distanceText(o.perimeter),
              'Oriented bounding rectangle':
                distanceText(o.box.width) + ' × ' + distanceText(o.box.height),
              'Covariance xx, xy, yy (m²)': o.covariance.map((x) => x.toPrecision(4)).join(', '),
              'Covariance eigenvalues (m²)': o.eigenvalues.map((x) => x.toPrecision(4)).join(', '),
              'Normalized diameter': o.fraction?.toPrecision(5) ?? '—',
              'Geometric bound': distanceText(2 * (c.l1 + c.l2)),
            }).map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
          </div>
        </details>
      )}
      <Snapshots c={c} client={client} graph={graph} refId={refId} inspect={onInspect} />
      <section className="panel chart-panel">
        <div className="panel-title">
          <h2>Pairwise distance histogram</h2>
          <small>{o?.pairs.toLocaleString()} distinct pairs</small>
        </div>
        <Chart
          label="Pairwise distance histogram"
          xLabel="Endpoint separation (m)"
          unit="pairs"
          lines={hist}
          bars
          seek={false}
        />
      </section>
    </>
  )
}
export function Snapshots({
  c,
  client,
  graph,
  refId,
  inspect,
}: {
  c: Config
  client?: Experiment
  graph: GraphSettings
  refId: number
  inspect: (time: number) => void
}) {
  const [input, setInput] = useState('3, 4, 5, 7, 10'),
    [data, setData] = useState<Snapshot[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [extra, setExtra] = useState(false),
    generation = useRef(0),
    pending = useRef<AbortController | null>(null)
  useEffect(() => {
    generation.current++
    setData([])
    setBusy(false)
    setError('')
    return () => {
      generation.current++
      pending.current?.abort()
    }
  }, [client, graph, refId])
  const run = async () => {
    if (!client) return
    const id = ++generation.current
    const controller = new AbortController()
    pending.current = controller
    try {
      let times: number[]
      try {
        times = parseTimestamps(input, 0, c.duration, true)
      } catch {
        throw Error('Enter up to 60 timestamps between zero and the experiment duration.')
      }
      if (!times.length || times.length > 60)
        throw Error('Enter up to 60 timestamps between zero and the experiment duration.')
      setBusy(true)
      setError('')
      const rows: Snapshot[] = []
      for (const t of times) {
        rows.push(await client.snapshot(t, refId, graph, undefined, controller.signal))
        if (id !== generation.current) return
      }
      setData(rows)
    } catch (e) {
      if (id === generation.current) setError(String(e))
    } finally {
      if (id === generation.current) setBusy(false)
    }
  }
  const records = data.map(({ observation: o, network: g }) => ({
    time_s: o.time,
    max_m: o.max,
    mean_m: o.mean,
    median_m: o.median,
    rms_radius_m: o.radius,
    hull_m2: o.area,
    components: g?.components ?? null,
    largest: g?.largest ?? null,
    diameter: g?.diameter ?? null,
    clustering: g?.clustering ?? null,
    energy_change_J: o.drift,
    ...(extra ? { min_m: o.min, p95_m: o.p95, hull_perimeter_m: o.perimeter, ref_max_m: o.refMax } : {}),
  }))
  return (
    <section className="panel padded snapshots">
      <div className="panel-title">
        <h2>
          <Table />
          Exact-time inspector
        </h2>
        <small>Fractional RK4 observation</small>
      </div>
      <div className="snapshot-form">
        <label>
          Timestamps (s)
          <input value={input} onChange={(e) => setInput(e.target.value)} />
        </label>
        <button className="accent" disabled={busy || !client} onClick={run}>
          {busy ? 'Measuring…' : 'Measure snapshots'}
        </button>
        {busy && (
          <button
            onClick={() => {
              generation.current++
              pending.current?.abort()
              setBusy(false)
            }}
          >
            Cancel measurements
          </button>
        )}
        <Toggle label="More metrics" checked={extra} onChange={setExtra} />
      </div>
      {error && <p role="alert">{error}</p>}
      {data.length > 0 && (
        <>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {Object.keys(records[0]).map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {records.map((row) => (
                  <tr key={row.time_s}>
                    {Object.entries(row).map(([k, v]) => (
                      <td key={k}>
                        {k === 'time_s' ? (
                          <button onClick={() => inspect(row.time_s)}>{v} s</button>
                        ) : v === null ? (
                          '—'
                        ) : (
                          Number(v.toPrecision(5))
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="inline">
            <button onClick={() => download('exact-snapshots.csv', csv(records), 'text/csv')}>
              <ArrowDown />
              CSV
            </button>
            <button
              onClick={() =>
                download(
                  'exact-snapshots.json',
                  JSON.stringify(
                    { config: c, graph, referenceId: refId + 1, snapshots: records },
                    null,
                    2,
                  ),
                )
              }
            >
              <ArrowDown />
              JSON
            </button>
          </div>
        </>
      )}
    </section>
  )
}
export function GraphPanel({
  snap,
  g,
  patch,
  refId,
  target,
  setSource,
  setTarget,
  showEdges,
  toggle,
  exportGraph,
}: {
  snap: Snapshot | null
  g: GraphSettings
  patch: (g: GraphSettings) => void
  refId: number
  target: number
  setSource: (n: number) => void
  setTarget: (n: number) => void
  showEdges: boolean
  toggle: () => void
  exportGraph: () => void
}) {
  const net = snap?.network,
    n = snap?.observation.points.length ?? 1,
    [heat, setHeat] = useState(false),
    [rowStart, setRowStart] = useState(1),
    [colStart, setColStart] = useState(1)
  const degree = useMemo(() => {
    const counts = new Map<number, number>()
    net?.degrees.forEach((d) => counts.set(d, (counts.get(d) ?? 0) + 1))
    return [{ name: 'Nodes', color: '#b19ee8', data: [...counts].sort((a, b) => a[0] - b[0]) }]
  }, [net])
  const sweep = useMemo(() => [{ name: 'Components', color: '#74d7ce', data: net?.sweep ?? [] }], [net])
  const matrix = useMemo(() => {
    if (!heat || !snap) return undefined
    const p = snap.observation.points
    const r = Math.min(n - 1, rowStart - 1),
      c = Math.min(n - 1, colStart - 1)
    return p
      .slice(r, r + 128)
      .flatMap(([x, y], i) => p.slice(c, c + 128).map(([X, Y], j) => [j, i, Math.hypot(X - x, Y - y)]))
  }, [heat, snap, n, rowStart, colStart])
  const unit = g.weighted ? 'm' : 'hops'
  // Significant figures keep hop counts and micrometre-scale weighted lengths readable alike.
  const pathText = (v: number | null) => (v === null ? 'Undefined' : String(Number(v.toPrecision(5))))
  return (
    <>
      <section className="panel padded graph-config">
        <div className="panel-title">
          <h2>Spatial graph</h2>
          <button onClick={exportGraph} disabled={!net}>
            <DownloadSimple />
            GraphML
          </button>
        </div>
        <div className="graph-fields">
          <Choice
            label="Construction"
            value={g.kind}
            options={['radius', 'directed', 'union', 'mutual', 'complete', 'mst']}
            onChange={(kind) => patch({ ...g, kind })}
          />
          {g.kind === 'radius' ? (
            <Num
              label="Connection radius"
              value={g.radius}
              min={0}
              max={40}
              unit="m"
              onChange={(radius) => patch({ ...g, radius })}
            />
          ) : (
            ['directed', 'union', 'mutual'].includes(g.kind) && (
              <Num
                label="Nearest neighbors"
                value={g.k}
                min={1}
                max={999}
                step={1}
                onChange={(k) => patch({ ...g, k })}
              />
            )
          )}
          <Toggle
            label="Weighted paths"
            checked={g.weighted}
            onChange={(weighted) => patch({ ...g, weighted })}
          />
          <Toggle label="Show graph edges" checked={showEdges} onChange={toggle} />
          <Num
            label="Path source"
            value={refId + 1}
            min={1}
            max={n}
            step={1}
            onChange={(v) => setSource(v - 1)}
          />
          <Num
            label="Path destination"
            value={target + 1}
            min={1}
            max={n}
            step={1}
            onChange={(v) => setTarget(v - 1)}
          />
        </div>
        {net ? (
          <>
            <div className="data-grid">
              {Object.entries({
                Nodes: n,
                Edges: net.edges.length,
                'Weak components': net.components,
                'Strong components': net.strong,
                'Largest component': net.largest,
                Density: net.density.toFixed(4),
                'Degree min / mean / max': [
                  net.minDegree,
                  net.meanDegree.toFixed(2),
                  net.maxDegree,
                ].join(' / '),
                Isolates: net.isolated,
                'Mean local clustering': net.clustering.toFixed(4),
                'Global transitivity': net.transitivity.toFixed(4),
                ['Diameter (' + unit + ')']: pathText(net.diameter),
                ['Mean path (' + unit + ')']: pathText(net.average),
                ['Largest component diameter (' + unit + ')']: pathText(net.largestDiameter),
                ['Largest component mean path (' + unit + ')']: pathText(net.largestAverage),
                'Global efficiency': net.efficiency?.toFixed(4) ?? 'Undefined',
                'MST weight': distanceText(net.mstWeight),
                'Selected path':
                  net.pathLength === null ? 'Unreachable' : pathText(net.pathLength) + ' ' + unit,
                'Source betweenness': net.betweenness?.[refId]?.toFixed(5) ?? 'Undefined',
                'Source closeness': net.closeness[refId]?.toFixed(5) ?? 'Undefined',
                'Source degree': net.degrees[refId],
              }).map(([k, v]) => (
                <div key={k}>
                  <span>{k}</span>
                  <b>{v}</b>
                </div>
              ))}
            </div>
            <p className="hint">
              Drawing{' '}
              {Math.min(
                net.edges.length,
                Math.ceil(net.edges.length / Math.max(1, Math.ceil(net.edges.length / 25000))),
              ).toLocaleString()}{' '}
              of {net.edges.length.toLocaleString()} edges. Component sizes {net.sizes.join(', ')}. Edges
              connect measured positions. Directed degrees count outgoing arcs. Clustering uses the weak
              undirected projection.
            </p>
          </>
        ) : (
          <p className="empty">Constructing the selected graph…</p>
        )}
      </section>
      <div className="analysis-grid equal">
        <section className="panel padded">
          <h2>Connectivity threshold sweep</h2>
          <Chart
            label="Radius threshold sweep"
            lines={sweep}
            xLabel="Radius ε (m)"
            unit="components"
            seek={false}
          />
        </section>
        <section className="panel padded">
          <h2>Degree distribution</h2>
          <Chart
            label="Degree distribution"
            lines={degree}
            bars
            xLabel="Degree"
            unit="nodes"
            seek={false}
          />
        </section>
      </div>
      <section className="panel padded">
        <button onClick={() => setHeat(!heat)}>
          {heat ? <X /> : <Table />}
          {heat ? 'Close' : 'Inspect'} distance matrix
        </button>
        {matrix && (
          <>
            <div className="inline">
              <Num
                label="First row ID"
                min={1}
                max={n}
                step={1}
                value={rowStart}
                onChange={setRowStart}
              />
              <Num
                label="First column ID"
                min={1}
                max={n}
                step={1}
                value={colStart}
                onChange={setColStart}
              />
            </div>
            <p className="hint">
              Exact distances in metres. Inspect up to 128 × 128 entries per window.
            </p>
            <Chart
              lines={[]}
              label="Distance matrix in metres"
              heat={matrix}
              xOffset={Math.min(n, colStart)}
              yOffset={Math.min(n, rowStart)}
              xLabel="Pendulum ID"
              unit="ID"
              seek={false}
            />
          </>
        )}
      </section>
    </>
  )
}
