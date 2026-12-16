import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowsOut,
  Atom,
  BracketsAngle,
  ChartLine,
  Check,
  CaretDown,
  CirclesThree,
  Cube,
  DownloadSimple,
  FilmSlate,
  FolderOpen,
  GitBranch,
  Info,
  Keyboard,
  Notebook,
  Pause,
  Play,
  Presentation,
  SidebarSimple,
  SlidersHorizontal,
  SquaresFour,
  VideoCamera,
  X,
} from '@phosphor-icons/react'
import {
  DEFAULT,
  PRESETS,
  validate,
  distanceText,
  envelope,
  type Config,
  type Saved,
} from '../model/config'
import {
  DEFAULT_SCRIPT,
  library,
  readActive,
  readAppearance,
  readBookmarks,
  readDirector,
  write,
  download,
} from '../model/storage'
import { recordingStream } from '../rendering/capture'
import { defaultCamera } from '../rendering/scene'
import { LOOK, type Look, type View } from '../rendering/options'
import { clock } from '../simulation/clock'
import { physicsSignature, useClock, useRun, useSnapshot } from './hooks'
import { Action, Choice, Modal, Notice, Toggle, Num, type ChoiceOption } from '../components/Inputs'
import { Viewport } from '../components/Viewport'
import { Timeline, standardTimes } from '../components/Timeline'
import { Parameters } from '../components/Parameters'
import { Inspector, Appearance } from '../components/Inspector'
import { Analytics, GraphPanel } from '../components/Analysis'
import { OverlayPicker, type OverlaySeries } from '../components/OverlayPicker'
import { Experiments } from '../components/Experiments'
import { Exports, graphML } from '../components/Exports'
import { DirectorSettings, useDirector, type Script } from '../components/Director'
import { Chart } from '../charts/Chart'
const spaces = ['Studio', 'Analytics', 'Graph Lab', 'Compare', 'Phase Space', 'Experiments'] as const
type Workspace = (typeof spaces)[number]
const icons = [SquaresFour, ChartLine, GitBranch, CirclesThree, Cube, FolderOpen]
const workspaceTitles: Record<Workspace, string> = {
  Studio: 'The Butterfly Effect',
  Analytics: 'Divergence analytics',
  'Graph Lab': 'Spatial graph laboratory',
  Compare: 'Experiment comparison',
  'Phase Space': 'Phase-space explorer',
  Experiments: 'Experiment library',
}
const DEFAULT_B = '1,000× smaller spread'
function App() {
  const [initialActive] = useState(() => readActive(DEFAULT))
  const [c, setConfig] = useState<Config>(() => initialActive.config),
    [space, setSpace] = useState<Workspace>('Studio'),
    [view, setView] = useState<View>('XY plane'),
    [look, setLook] = useState<Look>(() => readAppearance(LOOK)),
    [graph, setGraph] = useState(c.graph)
  const [selected, setSelected] = useState(0),
    [target, setTarget] = useState(c.count - 1),
    [params, setParams] = useState(false),
    [inspector, setInspector] = useState(true),
    [dialog, setDialog] = useState(''),
    [notice, setNotice] = useState(''),
    [present, setPresent] = useState(false),
    [portrait, setPortrait] = useState(false),
    [items, setItems] = useState<Saved[]>(library)
  const [marks, setMarks] = useState<number[]>(() => readBookmarks(standardTimes)),
    [auto, setAuto] = useState(false),
    [director, setDirector] = useState(false),
    [script, setScript] = useState<Script>(() => readDirector(DEFAULT_SCRIPT)),
    [cameraZoom, setCameraZoom] = useState(1)
  const [otherB, setOtherB] = useState<{ id: string | null; config: Config } | null>(null),
    [overlay, setOverlay] = useState(false),
    [bParams, setBParams] = useState(false),
    [recording, setRecording] = useState(false),
    rec = useRef<MediaRecorder | null>(null),
    stopCapture = useRef<() => void>(() => {}),
    noticeTimer = useRef(0)
  const cFull = useMemo(() => ({ ...c, graph }), [c, graph])
  const [identity, setIdentity] = useState<Saved>(() => initialActive)
  const experiment = useMemo(() => envelope(cFull, identity.id, identity.created), [identity, cFull])
  useEffect(() => {
    try {
      write('active', experiment)
    } catch {
      /* The current experiment remains exportable. */
    }
  }, [experiment])
  const [comparisonThreshold, setComparisonThreshold] = useState(0.1)
  const [overlays, setOverlays] = useState<OverlaySeries[]>([])
  const linkedCamera = useRef(defaultCamera())
  const current = useClock(),
    a = useRun(c, selected),
    bConfig = useMemo(
      () => otherB?.config ?? { ...c, spread: c.spread / 1000, name: 'A thousand times more precise' },
      [otherB, c],
    ),
    // Compare and Analytics share one identity-keyed B selector so duplicate names and unsaved edits never collide.
    bValue = !otherB
      ? 'default'
      : otherB.id && items.some((x) => x.id === otherB.id)
        ? 'saved:' + otherB.id
        : 'custom',
    bOptions = useMemo<ChoiceOption<string>[]>(() => {
      const counts = new Map<string, number>()
      for (const x of items) counts.set(x.config.name, (counts.get(x.config.name) ?? 0) + 1)
      const opts: ChoiceOption<string>[] = [
        { value: 'default', label: DEFAULT_B },
        ...items.map((x) => ({
          value: 'saved:' + x.id,
          label:
            (counts.get(x.config.name) ?? 0) > 1
              ? x.config.name + ' · ' + x.id.slice(0, 4)
              : x.config.name,
        })),
      ]
      if (otherB && bValue === 'custom') {
        const collides =
          otherB.config.name === DEFAULT_B || items.some((x) => x.config.name === otherB.config.name)
        opts.push({
          value: 'custom',
          label: collides ? otherB.config.name + ' (edited)' : otherB.config.name,
        })
      }
      return opts
    }, [items, otherB, bValue]),
    chooseB = (val: string) => {
      if (val === 'default') setOtherB(null)
      else if (val.startsWith('saved:')) {
        const hit = items.find((v) => v.id === val.slice(6))
        if (hit) setOtherB({ id: hit.id, config: hit.config })
      }
    },
    needsB = space === 'Compare' || (space === 'Analytics' && overlay),
    b = useRun(needsB ? bConfig : null, Math.min(selected, bConfig.count - 1))
  const graphMode = space === 'Graph Lab',
    aState = useSnapshot(a.run?.client, selected, graphMode ? graph : undefined, target),
    bState = useSnapshot(
      b.run?.client,
      Math.min(bConfig.count - 1, selected),
      undefined,
      bConfig.count - 1,
    )
  const snap = aState.snap,
    notify = (s: string) => {
      clearTimeout(noticeTimer.current)
      setNotice(s)
      noticeTimer.current = window.setTimeout(() => setNotice(''), 4200)
    }
  const patch = (v: Partial<Look>) => setLook((old) => ({ ...old, ...v }))
  const switchTo = (s: Workspace) => {
    stopCapture.current()
    clock.pause()
    setSpace(s)
    setParams(false)
    setBParams(false)
    if (s === 'Phase Space') setView('Phase plane')
    else if (s === 'Graph Lab' || s === 'Compare' || view.startsWith('Phase')) setView('XY plane')
  }
  const apply = (config: Config, source?: Saved) => {
    const v = validate(config)
    clock.duration = v.duration
    clock.seek(0)
    setSelected(0)
    setTarget(v.count - 1)
    setGraph(v.graph)
    setIdentity(source ?? envelope(v))
    setConfig(v)
    setOtherB(null)
    setParams(false)
    setDirector(false)
    setBParams(false)
    setDialog('')
  }
  useEffect(() => {
    clock.duration = c.duration
  }, [c.duration])
  useEffect(() => {
    clock.seek(Math.min(6.6, c.duration), true)
    return () => {
      clock.pause()
      stopCapture.current()
      clearTimeout(noticeTimer.current)
    }
  }, []) // Initial view is an actual paused observation. Restart begins at release.
  useEffect(() => {
    try {
      write('appearance', look)
    } catch {
      /* Rendering preferences also work in memory. */
    }
  }, [look])
  useEffect(() => {
    if (!director) clock.stops = auto ? marks : []
  }, [auto, marks, director])
  useEffect(() => {
    if (!needsB) return
    clock.duration = Math.min(c.duration, bConfig.duration)
    if (clock.time > clock.duration) clock.seek(clock.duration)
    return () => {
      clock.duration = c.duration
    }
  }, [needsB, bConfig.duration, c.duration])
  const finishPresentation = () => {
    setPresent(false)
    setDirector(false)
    setPortrait(false)
    setCameraZoom(1)
  }
  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      notify('Fullscreen is unavailable in this browser window.')
    }
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        (e.target instanceof Element &&
          e.target.matches('input,textarea,select,[contenteditable=true]')) ||
        document.querySelector('dialog[open]')
      )
        return
      if (e.key === 'Escape') {
        finishPresentation()
        setParams(false)
        setBParams(false)
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Space') {
        e.preventDefault()
        if (a.run && (!needsB || b.run)) {
          if (clock.playing) clock.pause()
          else clock.play(1)
        }
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        clock.seek(clock.time + (e.key === 'ArrowRight' ? 1 : -1) / c.sampleHz)
      }
      if (e.key.toLowerCase() === 'r') clock.seek(0)
      if (e.key.toLowerCase() === 'f') void toggleFull()
      if (e.key.toLowerCase() === 'p') {
        if (present) finishPresentation()
        else setPresent(true)
      }
      if (e.key === '?') setDialog('help')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [a.run, b.run, needsB, c, present])
  const caption = useDirector(director, script, c, snap, (s, v, measure, z) => {
    setSpace(s)
    setView(v)
    patch({ measure })
    setCameraZoom(z)
  })
  const save = (data: Saved[]) => {
    try {
      write('experiments', data)
      setItems(data)
      return true
    } catch {
      notify('Local storage is full or unavailable. Export the configuration as JSON.')
      return false
    }
  }
  const record = () => {
    if (rec.current?.state === 'recording') {
      rec.current.stop()
      return
    }
    const el = document.querySelector<HTMLCanvasElement>('.gl-canvas')
    if (!el) return
    let release: (() => void) | undefined
    try {
      const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) =>
        MediaRecorder.isTypeSupported(t),
      )
      if (!type) throw Error('WebM recording unavailable.')
      const captured = recordingStream(el)
      release = captured.release
      const media = new MediaRecorder(captured.stream, { mimeType: type })
      rec.current = media
      const parts: Blob[] = []
      const finish = () => {
        release?.()
        release = undefined
        if (rec.current === media) rec.current = null
        setRecording(false)
      }
      media.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data)
      }
      media.onerror = () => {
        finish()
        notify('Viewport recording failed.')
      }
      media.onstop = () => {
        if (parts.length) download('chaos-lab-realtime.webm', new Blob(parts, { type }))
        finish()
      }
      stopCapture.current = () => {
        if (media.state === 'recording') media.stop()
      }
      media.start(500)
      setRecording(true)
      notify('Real-time viewport recording started.')
    } catch (e) {
      release?.()
      rec.current = null
      setRecording(false)
      notify(String(e))
    }
  }
  const id = useMemo(
      () =>
        PRESETS.findIndex(
          (p) =>
            p.name === c.name &&
            Object.keys(p).every(
              (k) =>
                k === 'graph' ||
                JSON.stringify(p[k as keyof Config]) === JSON.stringify(c[k as keyof Config]),
            ),
        ),
      [c],
    ),
    title = c.name.includes(' — ') ? c.name.split(' — ').slice(1).join(' — ') : c.name
  const comparisonLines = useMemo(
    () => [
      { name: 'Experiment A', color: '#bc91f4', data: a.rows.map((r) => [r.time, r.max]) },
      { name: 'Experiment B', color: '#78d6cb', data: b.rows.map((r) => [r.time, r.max]) },
    ],
    [a.rows, b.rows],
  )
  const graphExport = () => {
    if (snap) graphML(cFull, snap)
  }
  const effectiveLook = useMemo(
    () => (!graphMode && look.color === 'Graph component' ? { ...look, color: 'Initial offset' } : look),
    [graphMode, look],
  )
  const canvasProps = {
    directorOrbit: director
      ? ([((script.yaw ?? -41) * Math.PI) / 180, ((script.pitch ?? 21) * Math.PI) / 180] as [
          number,
          number,
        ])
      : undefined,
    showClean: present,
    sharedCamera: space === 'Compare' ? linkedCamera : undefined,
    worldSpan: space === 'Compare' ? Math.max(c.l1 + c.l2, bConfig.l1 + bConfig.l2) : undefined,
    tape: a.run?.tape ?? null,
    snap,
    look: effectiveLook,
    view,
    selected,
    setSelected,
    setView,
    change: patch,
    expand: () => setPresent(!present),
    portrait,
    director: caption,
    cameraZoom,
  }
  const showCanvas = ['Studio', 'Compare', 'Graph Lab', 'Phase Space'].includes(space)
  const mA = snap?.observation,
    mB = bState.snap?.observation,
    compareReady = mA && mB && mA.time === mB.time
  const crossingA = a.rows.find((r) => r.max !== null && r.max >= comparisonThreshold)?.time,
    crossingB = b.rows.find((r) => r.max !== null && r.max >= comparisonThreshold)?.time
  const inspectorPane = inspector && space !== 'Compare' && showCanvas
  return (
    <div
      className={
        'app ' +
        (present ? 'presentation ' : '') +
        (portrait ? 'vertical ' : '') +
        (params ? 'has-params' : '')
      }
    >
      <header className="top">
        <div className="brand">
          <Atom weight="duotone" />
          <div>
            <strong>
              CHAOS<span>LAB</span>
            </strong>
            <small>The Geometry of Chaos</small>
          </div>
        </div>
        <i className="nav-rule" />
        <nav aria-label="Workspaces">
          {spaces.map((s, i) => {
            const Icon = icons[i]
            return (
              <button
                key={s}
                onClick={() => switchTo(s)}
                className={space === s ? 'selected' : ''}
                aria-current={space === s ? 'page' : undefined}
              >
                <Icon />
                {s}
              </button>
            )
          })}
        </nav>
        <div className="top-utilities">
          <Action label="Keyboard shortcuts and methods" onClick={() => setDialog('help')}>
            <Keyboard />
          </Action>
          <Action label="Fullscreen" onClick={toggleFull}>
            <ArrowsOut />
          </Action>
        </div>
      </header>
      <main>
        <div className="title-row">
          <div>
            <div className="eyeline">
              <i /> {space === 'Studio' ? 'SIMULATION STUDIO' : space.toUpperCase()}
              <span>/</span>
              {id >= 0 ? 'EXP. ' + String(id + 1).padStart(3, '0') : 'CUSTOM EXP.'}
            </div>
            <h1>
              {space === 'Studio' ? title : workspaceTitles[space]}
              {space === 'Studio' && (
                <button
                  className="preset-trigger"
                  aria-label="Choose experiment preset"
                  onClick={() => setDialog('presets')}
                >
                  <CaretDown />
                </button>
              )}
            </h1>
            <div className="metadata">
              <span>
                <CirclesThree />
                {c.count} pendulums
              </span>
              <i />
              <span>
                Δθ <b>{c.spread}°</b>
              </span>
              <i />
              <span>{c.damping ? 'Damped' : 'Frictionless'}</span>
            </div>
          </div>
          <div className="title-actions">
            <span className={'run-state ' + (current.playing ? 'running' : '')}>
              <i />
              {a.run
                ? current.playing
                  ? 'Running'
                  : clock.preview
                    ? 'Preview'
                    : 'Paused'
                : 'Computing'}
            </span>
            <button className={params ? 'selected' : ''} onClick={() => setParams(!params)}>
              <SlidersHorizontal />
              Parameters
            </button>
            <button className="accent" onClick={() => setDialog('export')}>
              <DownloadSimple />
              Export
            </button>
          </div>
        </div>
        {(a.error || aState.error || b.error || bState.error) && (
          <p role="alert">{a.error || aState.error || b.error || bState.error}</p>
        )}
        {a.run?.tape.precision && (
          <p role="alert">
            Some angular offsets round to identical Float64 starting angles. Increase the spread or
            reduce the ensemble count.
          </p>
        )}
        <div className={'work-area ' + (params ? 'with-params' : '')}>
          {params && (
            <Parameters key={identity.id} config={cFull} apply={apply} close={() => setParams(false)} />
          )}
          <div className="workspace">
            {space === 'Compare' && (
              <section className="compare-controls panel">
                <span>
                  <Check />
                  Linked time & scale
                </span>
                <button onClick={() => setBParams(!bParams)}>
                  <SlidersHorizontal />
                  Edit experiment B
                </button>
                <Choice label="Comparison" value={bValue} options={bOptions} onChange={chooseB} />
              </section>
            )}
            {bParams && space === 'Compare' && (
              <Parameters
                key={bValue + ':' + (physicsSignature(bConfig) ?? '')}
                config={bConfig}
                apply={(v) => {
                  setOtherB({ id: null, config: v })
                  setBParams(false)
                  clock.pause()
                }}
                close={() => setBParams(false)}
              />
            )}
            {showCanvas && (
              <div
                className={
                  'stage-layout ' +
                  (inspectorPane ? 'with-inspector ' : '') +
                  (space === 'Compare' ? 'compare-stage' : '')
                }
              >
                <Viewport
                  {...canvasProps}
                  name={
                    space === 'Compare'
                      ? 'Experiment A'
                      : space === 'Phase Space'
                        ? 'Phase portrait'
                        : undefined
                  }
                />
                {space === 'Compare' && (
                  <Viewport
                    {...canvasProps}
                    name="Experiment B"
                    tape={b.run?.tape ?? null}
                    snap={bState.snap}
                    selected={Math.min(selected, bConfig.count - 1)}
                    setSelected={(v) => setSelected(Math.min(v, c.count - 1))}
                  />
                )}
                {inspectorPane && (
                  <Inspector
                    snap={snap}
                    c={c}
                    rows={a.rows}
                    look={effectiveLook}
                    patch={(v) => {
                      if (v.measure) clock.pause()
                      patch(v)
                    }}
                    view={view}
                    graph={graphMode}
                    selected={selected}
                    onSelect={setSelected}
                    hide={() => setInspector(false)}
                    openAnalysis={() => switchTo('Analytics')}
                    playing={current.playing}
                  />
                )}
              </div>
            )}
            {showCanvas && !inspector && space !== 'Compare' && (
              <button className="restore-inspector" onClick={() => setInspector(true)}>
                <SidebarSimple />
                Inspector
              </button>
            )}
            {(space === 'Studio' || space === 'Phase Space' || graphMode || space === 'Compare') && (
              <Timeline
                c={{ ...c, duration: clock.duration }}
                ready={!!a.run && (!needsB || !!b.run)}
                marks={marks}
                setMarks={(v) => {
                  setMarks(v)
                  try {
                    write('bookmarks', v)
                  } catch {
                    notify(
                      'Bookmarks are available for this session. Browser storage is full or unavailable.',
                    )
                  }
                }}
                auto={auto}
                setAuto={setAuto}
              />
            )}
            {space === 'Studio' && (
              <div className="studio-foot">
                <span>
                  <BracketsAngle />
                  Fixed-step RK4 <i /> Float64 precision
                </span>
                <div>
                  <button onClick={() => setDialog('director')}>
                    <FilmSlate />
                    Director mode
                  </button>
                  <button
                    onClick={() => {
                      setPresent(true)
                      setPortrait(true)
                    }}
                  >
                    <Presentation />
                    9:16
                  </button>
                  <button onClick={() => setDialog('help')}>
                    <Info />
                    Methods
                  </button>
                </div>
              </div>
            )}
            {space === 'Analytics' && (
              <>
                <div className="compare-controls panel">
                  <Num
                    label="Analysis member ID"
                    min={1}
                    max={c.count}
                    step={1}
                    value={selected + 1}
                    onChange={(n) => setSelected(n - 1)}
                  />
                  <Toggle label="Overlay comparison" checked={overlay} onChange={setOverlay} />
                  {overlay && (
                    <Choice
                      label="Overlay experiment"
                      value={bValue}
                      options={bOptions}
                      onChange={chooseB}
                    />
                  )}
                  <OverlayPicker items={items} member={selected} onChange={setOverlays} />
                </div>
                <Analytics
                  overlays={overlays}
                  c={cFull}
                  client={a.run?.client}
                  rows={a.rows}
                  other={overlay ? b.rows : undefined}
                  overlayName={bConfig.name}
                  snap={snap}
                  refId={selected}
                  graph={graph}
                  onInspect={(t) => {
                    switchTo('Graph Lab')
                    clock.duration = c.duration
                    clock.seek(t)
                    patch({ measure: true })
                  }}
                />
              </>
            )}
            {graphMode && (
              <GraphPanel
                snap={snap}
                g={graph}
                patch={(v) => {
                  clock.pause()
                  setGraph(v)
                }}
                refId={selected}
                target={target}
                setSource={setSelected}
                setTarget={setTarget}
                showEdges={look.edges}
                toggle={() => patch({ edges: !look.edges })}
                exportGraph={graphExport}
              />
            )}
            {space === 'Compare' && (
              <>
                <section className="panel padded">
                  <h2>
                    <CirclesThree />
                    Synchronized measurements
                  </h2>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Experiment</th>
                          <th>Total spread</th>
                          <th>Time</th>
                          <th>Maximum</th>
                          <th>Mean</th>
                          <th>Growth / initial</th>
                          <th>First ≥ {distanceText(comparisonThreshold)}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          [c, mA, a.rows],
                          [bConfig, mB, b.rows],
                        ].map((_, i) => {
                          const cfg = i ? bConfig : c,
                            o = i ? mB : mA,
                            r = i ? b.rows : a.rows
                          return (
                            <tr key={i}>
                              <td>
                                {i ? 'B' : 'A'} · {cfg.name}
                              </td>
                              <td>{cfg.spread}°</td>
                              <td>{o?.time.toFixed(3) ?? '…'} s</td>
                              <td>{distanceText(o?.max ?? null)}</td>
                              <td>{distanceText(o?.mean ?? null)}</td>
                              <td>
                                {o?.max != null && r[0]?.max
                                  ? Number((o.max / r[0].max).toPrecision(5)) + '×'
                                  : '—'}
                              </td>
                              <td>
                                {r
                                  .find((p) => p.max !== null && p.max >= comparisonThreshold)
                                  ?.time.toFixed(3) ?? '—'}{' '}
                                s
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className="hint">
                    B − A sampled crossing time{' '}
                    {crossingA !== undefined && crossingB !== undefined
                      ? (crossingB - crossingA).toFixed(3) + ' s'
                      : '—'}{' '}
                    · A − B maximum separation{' '}
                    {compareReady && mA.max !== null && mB.max !== null
                      ? distanceText(mA.max - mB.max)
                      : '…'}{' '}
                    · A/B ratio{' '}
                    {compareReady && mA.max !== null && mB.max
                      ? Number((mA.max / mB.max).toPrecision(5))
                      : '—'}
                    .
                  </p>
                  <Num
                    label="Comparison threshold"
                    min={0.000001}
                    max={40}
                    value={comparisonThreshold}
                    onChange={setComparisonThreshold}
                    unit="m"
                  />
                  <Chart
                    lines={comparisonLines}
                    cursor={current.time}
                    label="Comparative maximum separation"
                    unit="m"
                  />
                </section>
              </>
            )}
            {(view === 'Space-time' || space === 'Phase Space') && showCanvas && (
              <section className="panel padded projection">
                <h2>
                  <Cube />
                  Projection controls
                </h2>
                <p className="hint">
                  {view === 'Space-time'
                    ? 'Depth is elapsed simulation time scaled in metres per second. Drag to orbit, Shift-drag to pan and scroll to zoom.'
                    : 'Angles in radians. Angular velocities are divided by √(g/L̄) before display. The axes show the chosen components, with normalized units of π.'}
                </p>
                <Appearance look={effectiveLook} patch={patch} view={view} graph={graphMode} />
              </section>
            )}
            {space === 'Experiments' && (
              <Experiments
                experiment={experiment}
                c={cFull}
                items={items}
                load={(config, source) => {
                  apply(config, source)
                  switchTo('Studio')
                }}
                save={save}
                renameActive={(name) => setConfig((old) => ({ ...old, name }))}
                notify={notify}
              />
            )}
          </div>
        </div>
      </main>
      {present && (
        <div className="presentation-controls">
          <button
            disabled={!a.run || (needsB && !b.run)}
            aria-label={current.playing ? 'Pause presentation' : 'Play presentation'}
            onClick={() => (current.playing ? clock.pause() : clock.play(1))}
          >
            {current.playing ? <Pause /> : <Play />}
          </button>
          <button onClick={finishPresentation}>
            <X />
            Exit presentation
          </button>
        </div>
      )}
      {recording && (
        <button className="recording" onClick={record}>
          <VideoCamera />
          Stop recording
        </button>
      )}
      {dialog === 'export' && (
        <Exports
          experiment={experiment}
          c={cFull}
          rows={a.rows}
          snap={snap}
          tape={a.run?.tape ?? null}
          selected={selected}
          close={() => setDialog('')}
          record={record}
          recording={recording}
        />
      )}
      {dialog === 'presets' && (
        <Modal title="Choose experiment" onClose={() => setDialog('')}>
          <div className="preset-list">
            {PRESETS.map((v, i) => (
              <button onClick={() => apply(v)} key={v.name}>
                <small>{String(i + 1).padStart(2, '0')}</small>
                {v.name}
                {i === id && <Check />}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {dialog === 'director' && (
        <DirectorSettings
          script={script}
          duration={c.duration}
          close={() => setDialog('')}
          start={(v) => {
            setScript(v)
            try {
              write('director', v)
            } catch {
              notify(
                'Director settings are available for this session. Browser storage is full or unavailable.',
              )
            }
            setOtherB(null)
            setDialog('')
            setPresent(true)
            setDirector(true)
          }}
        />
      )}
      {dialog === 'help' && (
        <Modal title="Instrument guide" onClose={() => setDialog('')}>
          <h3>
            <Keyboard />
            Keyboard
          </h3>
          <div className="shortcuts">
            {[
              ['Space', 'Play / pause'],
              ['← →', 'Step one display frame'],
              ['R', 'Restart at release'],
              ['P / Esc', 'Enter / leave presentation'],
              ['F', 'Toggle fullscreen'],
              ['?', 'Instrument guide'],
            ].map(([k, v]) => (
              <div key={k}>
                <kbd>{k}</kbd>
                {v}
              </div>
            ))}
          </div>
          <h3>
            <Notebook />
            Numerical methods
          </h3>
          <p>
            Each independent double pendulum follows the coupled Lagrangian equations. Angles start from
            the downward vertical. RK4 advances a fixed Float64 integration lattice.
          </p>
          <p>
            Exact-time observations use a fractional step from the preceding canonical state. The studio
            opens on a computed observation at {Math.min(6.6, c.duration)} s. The first Play starts at
            release. Seeking first starts playback at the chosen time.
          </p>
          <p>
            Energy drift reports the largest absolute change in mechanical energy across members. Damping
            adds angular drag torque −cω to each absolute angle. A finite-time divergence ratio measures
            observed growth over the selected interval.
          </p>
        </Modal>
      )}
      <Notice text={notice} />
    </div>
  )
}
export default App
