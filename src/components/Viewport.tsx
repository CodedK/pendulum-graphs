import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import {
  ArrowsOutSimple,
  BoundingBox,
  Crosshair,
  GridFour,
  Minus,
  Plus,
  VideoCamera,
  Waveform,
  Camera,
  ArrowsClockwise,
} from '@phosphor-icons/react'
import { frameIndex, type Tape } from '../simulation/tape'
import type { Snapshot } from '../simulation/client'
import { Stage, defaultCamera, type CameraState } from '../rendering/scene'
import type { Look, View } from '../rendering/options'
import { clock } from '../simulation/clock'
import { distanceText, randomId } from '../model/config'
import { Action } from './Inputs'
import { exportCanvas, highResolution } from '../rendering/capture'
interface Props {
  tape: Tape | null
  snap: Snapshot | null
  look: Look
  view: View
  selected: number
  setSelected: (v: number) => void
  setView: (v: View) => void
  change: (v: Partial<Look>) => void
  name?: string
  expand: () => void
  portrait?: boolean
  director?: string
  cameraZoom?: number
  showClean?: boolean
  directorOrbit?: [number, number]
  sharedCamera?: RefObject<CameraState>
  worldSpan?: number
}
export function Viewport(props: Props) {
  const { tape, look, view, name, change, setView, expand, portrait, director } = props,
    box = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    annotation = useRef<HTMLCanvasElement>(null),
    localCamera = useRef(defaultCamera()),
    camera = props.sharedCamera ?? localCamera,
    p = useRef(props)
  p.current = props
  const focus = useRef<number | null>(null)
  const [error, setError] = useState(''),
    [backend, setBackend] = useState(false),
    [zoom, setZoom] = useState(1),
    [retry, setRetry] = useState(0)
  const surfaceKey = useMemo(() => randomId(), [tape, retry])
  const changeZoom = (f: number) => {
    camera.current.zoom = Math.max(0.15, Math.min(20, camera.current.zoom * f))
    setZoom(camera.current.zoom)
  }
  useEffect(() => {
    camera.current = defaultCamera()
    focus.current = null
    setZoom(1)
  }, [view, tape])
  useEffect(() => {
    if (!props.cameraZoom) return
    const from = camera.current.zoom,
      to = props.cameraZoom,
      start = performance.now()
    let id = 0
    const tick = (now: number) => {
      const u = Math.min(1, (now - start) / 650)
      camera.current.zoom = from + (to - from) * u * u * (3 - 2 * u)
      setZoom(camera.current.zoom)
      if (u < 1) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [props.cameraZoom])
  useEffect(() => {
    if (props.directorOrbit && view === 'Space-time') camera.current.rotation = [...props.directorOrbit]
  }, [view, props.directorOrbit?.[0], props.directorOrbit?.[1]])
  useEffect(() => {
    const el = box.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).tagName !== 'CANVAS') return
      e.preventDefault()
      changeZoom(Math.exp(-e.deltaY * 0.001))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  useEffect(() => {
    if (!tape || !box.current || !canvas.current || !annotation.current) return
    const host = box.current,
      cnv = canvas.current,
      overlay = annotation.current,
      ctx = overlay.getContext('2d')!
    setError('')
    setBackend(false)
    let stage: Stage
    try {
      stage = new Stage(cnv, tape)
      setBackend(true)
    } catch (e) {
      setError('WebGL could not start. Enable hardware acceleration, then retry. ' + String(e))
      return
    }
    let raf = 0,
      lastPaint = -1,
      previous: unknown[] = [],
      detail = 1,
      slow = 0
    function render(now: number) {
      const { look, view, snap, selected } = p.current,
        { clientWidth: w, clientHeight: h } = host,
        cam = camera.current,
        time = Math.min(clock.time, tape!.config.duration),
        dpr = window.devicePixelRatio || 1
      const inputs = [
        w,
        h,
        look,
        view,
        time,
        snap,
        selected,
        focus.current,
        p.current.showClean,
        p.current.worldSpan,
        cam.zoom,
        ...cam.rotation,
        ...cam.pan,
      ]
      if (look.rotate && (view === 'Space-time' || view === 'Phase volume')) cam.rotation[0] += 0.002
      if (w > 0 && h > 0 && inputs.some((v, i) => v !== previous[i])) {
        previous = inputs
        if (lastPaint > 0 && clock.playing) {
          slow = now - lastPaint > 40 ? slow + 1 : Math.max(0, slow - 1)
          if (slow > 12) {
            detail = Math.min(6, detail + 1)
            slow = 0
          }
        }
        lastPaint = now
        if (view !== 'Tip close-up')
          stage.draw(w, h, time, look, view, cam, snap, selected, detail, p.current.worldSpan)
        cnv.dataset.frames = String(Number(cnv.dataset.frames ?? 0) + 1)
        cnv.dataset.geometries = String(stage.renderer.info.memory.geometries)
        cnv.dataset.textures = String(stage.renderer.info.memory.textures)
        cnv.dataset.computeMs = String(tape!.computeMs)
        if (overlay.width !== Math.round(w * dpr) || overlay.height !== Math.round(h * dpr)) {
          overlay.width = Math.round(w * dpr)
          overlay.height = Math.round(h * dpr)
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, w, h)
        const span = p.current.worldSpan ?? tape!.config.l1 + tape!.config.l2,
          s = ((Math.min(w, h) * 0.438) / span) * cam.zoom,
          cx = w / 2 + cam.pan[0],
          cy = h / 2 - cam.pan[1],
          xy = ([x, y]: number[]) => [cx + x * s, cy - y * s]
        const line = (a: number[], b: number[]) => {
          const [x, y] = xy(a),
            [X, Y] = xy(b)
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(X, Y)
          ctx.stroke()
        }
        if (view === 'XY plane') {
          if (look.grid && !p.current.showClean) {
            ctx.strokeStyle = 'rgba(155,180,212,.12)'
            ctx.setLineDash([2, 5])
            ctx.beginPath()
            ctx.moveTo(0, cy)
            ctx.lineTo(w, cy)
            ctx.moveTo(cx, 0)
            ctx.lineTo(cx, h)
            ctx.stroke()
            ctx.setLineDash([])
          }
          const obs = snap?.observation,
            exact = obs && Math.abs(obs.time - time) < 1e-8
          if ((exact || clock.playing) && obs) {
            if (look.edges && snap?.network) {
              ctx.strokeStyle = 'rgba(107,201,222,.32)'
              ctx.lineWidth = 0.8
              ctx.beginPath()
              const edges = snap.network.edges,
                stride = Math.max(1, Math.ceil(edges.length / 25000))
              for (let i = 0; i < edges.length; i += stride) {
                const [a, b] = edges[i],
                  A = xy(obs.points[a]),
                  B = xy(obs.points[b])
                ctx.moveTo(A[0], A[1])
                ctx.lineTo(B[0], B[1])
                if (snap.network.directed) {
                  const dx = B[0] - A[0],
                    dy = B[1] - A[1],
                    len = Math.hypot(dx, dy)
                  if (len > 8) {
                    const x = A[0] + 0.7 * dx,
                      y = A[1] + 0.7 * dy,
                      u = dx / len,
                      v = dy / len
                    ctx.moveTo(x - 3 * u + 2 * v, y - 3 * v - 2 * u)
                    ctx.lineTo(x, y)
                    ctx.lineTo(x - 3 * u - 2 * v, y - 3 * v + 2 * u)
                  }
                }
              }
              ctx.stroke()
              ctx.strokeStyle = '#ffae70'
              ctx.lineWidth = 2
              snap.network.path
                .slice(1)
                .forEach((v, i) => line(obs.points[snap.network!.path[i]], obs.points[v]))
            }
            if (look.hull && obs.hull.length) {
              ctx.strokeStyle = '#77d7bd'
              ctx.setLineDash([3, 5])
              obs.hull.forEach((v, i) => line(v, obs.hull[(i + 1) % obs.hull.length]))
              ctx.setLineDash([])
            }
            if (look.measure && obs.farthest) {
              const [i, j] = obs.farthest,
                A = xy(obs.points[i]),
                B = xy(obs.points[j])
              ctx.lineWidth = 1.2
              ctx.strokeStyle = '#ffd38c'
              ctx.setLineDash([4, 3])
              line(obs.points[i], obs.points[j])
              ctx.setLineDash([])
              ctx.font = '11px ui-monospace, monospace'
              for (const [pt, id] of [
                [A, i],
                [B, j],
              ] as const) {
                ctx.beginPath()
                ctx.arc(pt[0], pt[1], 5, 0, Math.PI * 2)
                ctx.stroke()
                ctx.fillStyle = '#ffe0a2'
                ctx.fillText('P' + String(id + 1).padStart(3, '0'), pt[0] + 8, pt[1] - 7)
              }
              const text = distanceText(obs.max) + (exact ? '' : ' @ ' + obs.time.toFixed(2) + ' s'),
                x = (A[0] + B[0]) / 2,
                y = (A[1] + B[1]) / 2,
                wide = ctx.measureText(text).width + 14
              ctx.fillStyle = '#262321'
              ctx.fillRect(x - wide / 2, y - 13, wide, 19)
              ctx.fillStyle = '#ffdc9b'
              ctx.fillText(text, x - wide / 2 + 7, y)
            }
          }
          if (look.markers && !p.current.showClean) {
            const at = frameIndex(tape!, time),
              n = tape!.config.count
            for (const id of new Set([selected, focus.current])) {
              if (id === null || id >= n) continue
              const k = (at * n + id) * 8,
                pt = exact && obs ? obs.points[id] : [tape!.frames[k + 2], tape!.frames[k + 3]],
                q = xy(pt)
              ctx.lineWidth = 1
              ctx.strokeStyle = id === selected ? '#97e4de' : '#f8e6d6'
              ctx.beginPath()
              ctx.arc(q[0], q[1], 4.5, 0, Math.PI * 2)
              ctx.stroke()
              if (id === focus.current) {
                ctx.font = '10px monospace'
                ctx.fillStyle = '#f8e7d4'
                ctx.fillText('P' + (id + 1), q[0] + 7, q[1] + 13)
              }
            }
          }
          ctx.fillStyle = '#a1adbf'
          ctx.strokeStyle = '#65738c'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.arc(cx, cy, 4, 0, Math.PI * 2)
          ctx.fill()
          ctx.beginPath()
          ctx.arc(cx, cy, 7, 0, Math.PI * 2)
          ctx.stroke()
          ctx.font = '9px monospace'
          ctx.fillStyle = '#8c99ac'
          if (!p.current.showClean) ctx.fillText('PIVOT', cx + 12, cy - 7)
          if (!p.current.showClean) {
            ctx.strokeStyle = '#8493a5'
            ctx.beginPath()
            const scaleLength = span / 4
            ctx.moveTo(w - 24 - s * scaleLength, h - 36)
            ctx.lineTo(w - 24 - s * scaleLength, h - 32)
            ctx.lineTo(w - 24, h - 32)
            ctx.lineTo(w - 24, h - 36)
            ctx.stroke()
            ctx.fillText(scaleLength + ' m', w - 24 - s * scaleLength, h - 40)
          }
        } else if (view === 'Tip close-up' && snap) {
          const o = snap.observation,
            points = o.points,
            C = o.centroid,
            bound = Math.max(...points.map((pt) => Math.hypot(pt[0] - C[0], pt[1] - C[1]))),
            unit = bound > 0 ? bound : 1e-6,
            factor = (Math.min(w, h) * 0.35 * cam.zoom) / unit
          const screen = ([x, y]: number[]) => [cx + (x - C[0]) * factor, cy - (y - C[1]) * factor]
          for (let i = 0; i < points.length; i++) {
            const [x, y] = screen(points[i])
            ctx.fillStyle = 'hsl(' + (190 + (150 * i) / Math.max(1, points.length - 1)) + ' 85% 72%)'
            ctx.beginPath()
            ctx.arc(x, y, 2.4, 0, Math.PI * 2)
            ctx.fill()
          }
          if (o.farthest) {
            const [a, b] = o.farthest,
              A = screen(points[a]),
              B = screen(points[b])
            ctx.strokeStyle = '#ffcb84'
            ctx.setLineDash([3, 5])
            ctx.beginPath()
            ctx.moveTo(A[0], A[1])
            ctx.lineTo(B[0], B[1])
            ctx.stroke()
            ctx.setLineDash([])
            ctx.fillStyle = '#ffcf91'
            ctx.font = '12px monospace'
            ctx.fillText('P' + (a + 1) + ' ↔ P' + (b + 1) + '   ' + distanceText(o.max, 4), 16, h - 49)
          }
          ctx.fillStyle = '#aabaCE'
          ctx.font = '10px monospace'
          ctx.fillText('Centroid-relative coordinates · t = ' + o.time.toFixed(4) + ' s', 16, 38)
        } else if (view === 'Space-time' && look.slice) {
          const angle = cam.rotation[0],
            tilt = cam.rotation[1],
            z = time * 0.5 * look.timeScale,
            extent = Math.max(1, (time * look.timeScale) / (span * 2.7))
          ctx.beginPath()
          ;[
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
            [-1, -1],
          ].forEach(([a, b], i) => {
            const x = a * span,
              y = b * span,
              zz = -Math.sin(angle) * x + Math.cos(angle) * z,
              Y = Math.cos(tilt) * y - Math.sin(tilt) * zz,
              Z = Math.sin(tilt) * y + Math.cos(tilt) * zz,
              k = look.perspective ? (3 * span) / Math.max(span, 3 * span - Z / extent) : 1
            const pt = xy([((Math.cos(angle) * x + Math.sin(angle) * z) / extent) * k, (Y / extent) * k])
            if (i === 0) ctx.moveTo(pt[0], pt[1])
            else ctx.lineTo(pt[0], pt[1])
          })
          ctx.strokeStyle = 'rgba(104,195,225,.35)'
          ctx.fillStyle = 'rgba(78,180,235,.035)'
          ctx.fill()
          ctx.stroke()
        }
        if ((view === 'Space-time' || view === 'Phase volume') && !p.current.showClean) {
          const [yaw, pitch] = cam.rotation,
            ox = 46,
            oy = h - 57
          ctx.font = '10px monospace'
          for (const [x, y, z, text, color] of [
            [1, 0, 0, view === 'Space-time' ? 'x' : look.phaseX, '#ec9cab'],
            [0, 1, 0, view === 'Space-time' ? 'y' : look.phaseY, '#8bdac8'],
            [0, 0, 1, view === 'Space-time' ? 't' : look.phaseZ, '#a9abf4'],
          ] as const) {
            const xx = Math.cos(yaw) * x + Math.sin(yaw) * z,
              zz = -Math.sin(yaw) * x + Math.cos(yaw) * z,
              yy = Math.cos(pitch) * y - Math.sin(pitch) * zz
            ctx.strokeStyle = color
            ctx.fillStyle = color
            ctx.beginPath()
            ctx.moveTo(ox, oy)
            ctx.lineTo(ox + 20 * xx, oy - 20 * yy)
            ctx.stroke()
            ctx.fillText(text, ox + 26 * xx - 3, oy - 26 * yy + 3)
          }
        }
      }
      raf = requestAnimationFrame(render)
    }
    highResolution.set(cnv, (scale) => {
      if (p.current.view === 'Tip close-up') return () => {}
      const draw = (ratio?: number) => {
        const a = p.current
        if (a.view === 'Tip close-up' || host.clientWidth <= 0 || host.clientHeight <= 0) return
        stage.draw(
          host.clientWidth,
          host.clientHeight,
          Math.min(clock.time, tape.config.duration),
          a.look,
          a.view,
          camera.current,
          a.snap,
          a.selected,
          detail,
          a.worldSpan,
          ratio,
        )
      }
      draw(Math.min(scale, 4096 / Math.max(1, host.clientWidth, host.clientHeight)))
      return () => draw()
    })
    raf = requestAnimationFrame(render)
    const lost = (e: Event) => {
      e.preventDefault()
      cancelAnimationFrame(raf)
      setError('Graphics context lost. Retry to rebuild the viewport.')
    }
    cnv.addEventListener('webglcontextlost', lost)
    return () => {
      highResolution.delete(cnv)
      cnv.removeEventListener('webglcontextlost', lost)
      cancelAnimationFrame(raf)
      stage.dispose()
    }
  }, [tape, retry])
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  return (
    <section className={'viewport panel ' + (portrait ? 'portrait' : '')}>
      <div className="view-heading">
        <h2>
          <Waveform weight="bold" />
          {name ?? 'Trajectory viewport'}
        </h2>
        <div className="view-actions">
          <select
            aria-label={(name ?? 'Trajectory') + ' projection'}
            value={view}
            onChange={(e) => setView(e.target.value as View)}
          >
            {(
              [
                'XY plane',
                'Tip close-up',
                'Space-time',
                'X / time',
                'Y / time',
                'Phase plane',
                'Phase volume',
              ] as View[]
            ).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <Action label="Presentation mode" onClick={expand}>
            <ArrowsOutSimple />
          </Action>
        </div>
      </div>
      <div ref={box} className={'field-canvas ' + (look.grid ? 'grid-on' : '')}>
        <canvas
          key={surfaceKey}
          ref={canvas}
          aria-label="Simulated pendulum trajectories"
          className="gl-canvas"
          style={{ visibility: view === 'Tip close-up' ? 'hidden' : undefined }}
        />
        <canvas
          ref={annotation}
          className="annotation"
          aria-label="Trajectory interaction surface"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, y: e.clientY, moved: false }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (!d) return
            if (e.pointerType === 'mouse' && e.buttons === 0) {
              drag.current = null
              return
            }
            const dx = e.clientX - d.x,
              dy = e.clientY - d.y
            if (Math.abs(dx) + Math.abs(dy) > 0) d.moved = true
            if ((view === 'Space-time' || view === 'Phase volume') && !e.shiftKey) {
              camera.current.rotation[0] += dx * 0.008
              camera.current.rotation[1] += dy * 0.008
            } else {
              camera.current.pan[0] += dx
              camera.current.pan[1] -= dy
            }
            d.x = e.clientX
            d.y = e.clientY
          }}
          onPointerUp={(e) => {
            if (drag.current && !drag.current.moved && props.snap && tape && view === 'XY plane') {
              const rect = e.currentTarget.getBoundingClientRect(),
                cam = camera.current,
                s =
                  ((Math.min(rect.width, rect.height) * 0.438) /
                    (props.worldSpan ?? tape.config.l1 + tape.config.l2)) *
                  cam.zoom
              const d = props.snap.observation.points.map(([x, y]) =>
                Math.hypot(
                  rect.width / 2 + cam.pan[0] + x * s - (e.clientX - rect.left),
                  rect.height / 2 - cam.pan[1] - y * s - (e.clientY - rect.top),
                ),
              )
              const min = Math.min(...d)
              if (min < 16) {
                focus.current = d.indexOf(min)
                if (props.snap.network) props.setSelected(focus.current)
              }
            }
            drag.current = null
          }}
          onPointerCancel={() => {
            drag.current = null
          }}
        />
        <div className="viewport-label">
          <i />
          {view.startsWith('Phase')
            ? look.phaseX + ' / ' + look.phaseY + (view === 'Phase volume' ? ' / ' + look.phaseZ : '')
            : view === 'XY plane'
              ? 'SPATIAL XY'
              : view === 'Space-time'
                ? 'X · Y · TIME'
                : view.toUpperCase()}
        </div>
        <div className="tools">
          <Action
            label="Reset camera"
            onClick={() => {
              camera.current = defaultCamera()
              setZoom(1)
            }}
          >
            <Crosshair />
          </Action>
          <Action label="Zoom in" onClick={() => changeZoom(1.25)}>
            <Plus />
          </Action>
          <Action label="Zoom out" onClick={() => changeZoom(0.8)}>
            <Minus />
          </Action>
          <span />
          <Action
            label="Toggle coordinate grid"
            active={look.grid}
            onClick={() => change({ grid: !look.grid })}
          >
            <GridFour />
          </Action>
          <Action
            label="Measure farthest pair"
            active={look.measure}
            onClick={() => {
              clock.pause()
              change({ measure: !look.measure })
            }}
          >
            <BoundingBox />
          </Action>
          <Action
            label="Capture viewport PNG"
            onClick={() => canvas.current && exportCanvas(canvas.current)}
          >
            <Camera />
          </Action>
        </div>
        {!tape && !error && (
          <div className="canvas-message">
            <i className="spinner" /> Integrating trajectories…
          </div>
        )}
        {error && (
          <div className="canvas-message">
            {error}
            <button onClick={() => setRetry(retry + 1)}>
              <ArrowsClockwise />
              Retry
            </button>
          </div>
        )}
        {director && (
          <div className="caption">
            <VideoCamera />
            {director}
          </div>
        )}
        <div className="legend">
          <span>{look.color}</span>
          <b />
          <small>{look.color === 'Initial offset' ? '− / + Δθ' : 'low / high'}</small>
        </div>
      </div>
      <div className="view-foot">
        <span>
          <i className="status-dot" />
          {backend ? 'WebGL 2' : 'Initializing'}
        </span>
        <span>{tape?.config.count.toLocaleString() ?? '…'} trajectories</span>
        <span className="right">
          {zoom.toFixed(2)}× &nbsp;·&nbsp;{' '}
          {view === 'Space-time'
            ? 'Z = time × scale'
            : view.startsWith('Phase')
              ? 'ω scaled by √(g/L)'
              : 'SI units'}
        </span>
      </div>
    </section>
  )
}
