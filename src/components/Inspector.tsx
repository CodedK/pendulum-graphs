import { useMemo, useState } from 'react'
import {
  Pulse as Activity,
  ArrowsOutLineHorizontal,
  CaretRight,
  ChartLine,
  Eye,
  Intersect,
  SidebarSimple,
  SlidersHorizontal,
} from '@phosphor-icons/react'
import type { Snapshot } from '../simulation/client'
import type { Config } from '../model/config'
import { distanceText } from '../model/config'
import type { Row } from '../analytics/series'
import { Chart } from '../charts/Chart'
import { LOOK, channels, colorModes, type Look, type View } from '../rendering/options'
import { Action, Num, Choice, Toggle } from './Inputs'
export function Appearance({
  look: l,
  patch,
  view,
  graph,
}: {
  look: Look
  patch: (v: Partial<Look>) => void
  view: View
  graph: boolean
}) {
  const range = (
    key:
      | 'trail'
      | 'thickness'
      | 'opacity'
      | 'rods'
      | 'rodWidth'
      | 'glow'
      | 'timeScale'
      | 'quality'
      | 'bloomResolution',
    label: string,
    min: number,
    max: number,
    step: number,
  ) => (
    <label className="range">
      <span>
        {label}
        <b>{l[key].toFixed(2)}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={l[key]}
        onChange={(e) => patch({ [key]: +e.target.value })}
      />
    </label>
  )
  return (
    <div className="appearance">
      <Choice
        label="Visible layers"
        value={l.layers}
        options={['Rods and trails', 'Trails only', 'Endpoints only']}
        onChange={(layers) => patch({ layers })}
      />
      <Toggle label="Metallic rods" checked={l.metallic} onChange={(metallic) => patch({ metallic })} />
      <Choice
        label="Color mapping"
        value={l.color}
        options={colorModes.filter((x) => x !== 'Graph component' || graph)}
        onChange={(color) => patch({ color })}
      />
      <Choice
        label="Ensemble surface"
        value={l.fan}
        options={['Trails', 'Endpoint fan', 'Ribbon', 'Combined']}
        onChange={(fan) => patch({ fan })}
      />
      {l.fan !== 'Trails' && <p className="hint">Surfaces join neighbors in initial-offset order.</p>}
      {range('trail', 'Trail duration (s)', 0.1, 15, 0.05)}
      {range('thickness', 'Trail width (px)', 0.4, 5, 0.05)}
      {range('opacity', 'Trail opacity', 0.01, 1, 0.01)}
      {range('glow', 'Glow', 0, 2, 0.05)}
      {range('rods', 'Rod opacity', 0, 1, 0.01)}
      {range('rodWidth', 'Rod width (px)', 0.4, 4, 0.1)}
      {range('bloomResolution', 'Bloom resolution', 0.125, 1, 0.125)}
      {range('quality', 'Pixel ratio cap', 0.75, 2, 0.25)}
      <Toggle label="Temporal fading" checked={l.fade} onChange={(fade) => patch({ fade })} />
      <Toggle
        label="First-joint trails"
        checked={l.jointTrails}
        onChange={(jointTrails) => patch({ jointTrails })}
      />
      <Toggle label="Mass markers" checked={l.markers} onChange={(markers) => patch({ markers })} />
      <Toggle label="Convex hull" checked={l.hull} onChange={(hull) => patch({ hull })} />
      {view === 'Space-time' && (
        <>
          {range('timeScale', 'Time scale (m/s)', 0.03, 2, 0.01)}
          <Toggle label="Current-time plane" checked={l.slice} onChange={(slice) => patch({ slice })} />
        </>
      )}
      {(view === 'Space-time' || view === 'Phase volume') && (
        <>
          <Toggle
            label="Perspective camera"
            checked={l.perspective}
            onChange={(perspective) => patch({ perspective })}
          />
          <Toggle label="Rotate camera" checked={l.rotate} onChange={(rotate) => patch({ rotate })} />
        </>
      )}
      {view.startsWith('Phase') && (
        <>
          <Choice
            label="Horizontal axis"
            options={channels}
            value={l.phaseX}
            onChange={(phaseX) => patch({ phaseX })}
          />
          <Choice
            label="Vertical axis"
            options={channels}
            value={l.phaseY}
            onChange={(phaseY) => patch({ phaseY })}
          />
          {view === 'Phase volume' && (
            <Choice
              label="Depth axis"
              options={channels}
              value={l.phaseZ}
              onChange={(phaseZ) => patch({ phaseZ })}
            />
          )}
          <Toggle
            label="Wrapped angles"
            checked={l.wrapped}
            onChange={(wrapped) => patch({ wrapped })}
          />
          <Toggle label="Entire ensemble" checked={l.all} onChange={(all) => patch({ all })} />
        </>
      )}
      <button onClick={() => patch(LOOK)}>Restore appearance</button>
    </div>
  )
}
export function Inspector({
  snap,
  rows,
  c,
  look,
  patch,
  view,
  hide,
  openAnalysis,
  selected,
  onSelect,
  graph,
  playing,
}: {
  snap: Snapshot | null
  rows: Row[]
  c: Config
  look: Look
  patch: (v: Partial<Look>) => void
  view: View
  hide: () => void
  openAnalysis: () => void
  selected: number
  onSelect: (n: number) => void
  graph: boolean
  playing: boolean
}) {
  const [tab, setTab] = useState(false),
    o = snap?.observation,
    whole = distanceText(o?.max ?? null),
    [val, unit] = whole.split(' '),
    lines = useMemo(
      () => [
        { name: 'Maximum separation (m)', data: rows.map((r) => [r.time, r.max]), color: '#75d5c9' },
      ],
      [rows],
    )
  return (
    <aside className="inspector panel">
      <div className="panel-title">
        <h2>
          <Activity />
          Inspector
        </h2>
        <Action label="Collapse inspector" onClick={hide}>
          <SidebarSimple />
        </Action>
      </div>
      <div className="inspector-tabs">
        <button className={!tab ? 'on' : ''} onClick={() => setTab(false)}>
          <ChartLine />
          Measurements
        </button>
        <button className={tab ? 'on' : ''} onClick={() => setTab(true)}>
          <SlidersHorizontal />
          Appearance
        </button>
      </div>
      <div className="inspect-body">
        {tab ? (
          <Appearance look={look} patch={patch} view={view} graph={graph} />
        ) : (
          <>
            <section>
              <div className="section-label">
                <ArrowsOutLineHorizontal /> SPATIAL DIVERGENCE
              </div>
              <div className="metric-name">Maximum separation</div>
              <div className="big-number" data-testid="max-distance">
                {val} <small>{unit}</small>
              </div>
              <div className="subtle">
                {o?.fraction != null ? (o.fraction * 100).toFixed(2) + '%' : '—'} of geometric bound
              </div>
              <div className="progress-track">
                <b style={{ width: 100 * (o?.fraction ?? 0) + '%' }} />
              </div>
              <div className="metric-row">
                <span>Mean distance</span>
                <strong>{distanceText(o?.mean ?? null)}</strong>
              </div>
              <div className="metric-row">
                <span>RMS radius</span>
                <strong>{distanceText(o?.radius ?? null)}</strong>
              </div>
              <button
                className={'measure ' + (look.measure ? 'chosen' : '')}
                onClick={() => patch({ measure: !look.measure })}
              >
                <Intersect />
                {look.measure ? 'Hide measurement' : 'Show farthest pair'}
                <Eye />
              </button>
            </section>
            <section>
              <div className="section-label">
                <ChartLine /> DIVERGENCE TRACE
              </div>
              <div className="chart-caption">
                Maximum distance <small>m</small>
              </div>
              {rows.length ? (
                <Chart label="Maximum separation trace" compact lines={lines} cursor={o?.time} area />
              ) : (
                <p className="pending-trace">Sampling ensemble distances…</p>
              )}
              <div className="mini-axis">
                <span>0 s</span>
                <span>{c.duration} s</span>
              </div>
            </section>
            <section>
              <div className="section-label">
                <Activity /> SYSTEM STATE
              </div>
              <div className="metric-row">
                <span>Ensemble</span>
                <strong>{c.count} pendulums</strong>
              </div>
              <div className="metric-row">
                <span>Energy {c.damping ? 'change' : 'drift'}</span>
                <strong>{o ? o.drift.toExponential(2) + ' J' : '—'}</strong>
              </div>
              <div className="metric-row">
                <span>Solver</span>
                <strong>RK4 · {c.hz} Hz</strong>
              </div>
              <Num
                label="Reference ID"
                value={selected + 1}
                min={1}
                max={c.count}
                step={1}
                onChange={(n) => onSelect(n - 1)}
              />
            </section>
            <button className="open-analysis" onClick={openAnalysis}>
              Open analytics
              <CaretRight />
            </button>
          </>
        )}
      </div>
      <div className="inspector-status">
        <i className={'status-dot ' + (playing ? '' : 'still')} />
        {playing ? 'Tracking' : 'Snapshot'}
        {o ? ' at ' + o.time.toFixed(3) + ' s' : ' pending'}
      </div>
    </aside>
  )
}
