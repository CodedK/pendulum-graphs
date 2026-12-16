import { useState } from 'react'
import {
  Camera,
  ChartLine,
  DownloadSimple,
  FileCsv,
  FileJs,
  FilmSlate,
  ShareNetwork,
} from '@phosphor-icons/react'
import { type Saved, type Config } from '../model/config'
import type { Snapshot } from '../simulation/client'
import type { Row } from '../analytics/series'
import type { Tape } from '../simulation/tape'
import { csv, download } from '../model/storage'
import { exportCanvas } from '../rendering/capture'
import { chartDownload } from '../charts/Chart'
import { Modal } from './Inputs'
export function graphML(c: Config, s: Snapshot) {
  const n = s.network
  if (!n) return
  const doc = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<graphml xmlns="http://graphml.graphdrawing.org/xmlns"><key id="w" for="edge" attr.name="distance_m" attr.type="double"/><key id="x" for="node" attr.name="x_m" attr.type="double"/><key id="y" for="node" attr.name="y_m" attr.type="double"/>',
    '<graph id="G" edgedefault="' + (n.directed ? 'directed' : 'undirected') + '">',
  ]
  s.observation.points.forEach(([x, y], i) =>
    doc.push(
      '<node id="p' + (i + 1) + '"><data key="x">' + x + '</data><data key="y">' + y + '</data></node>',
    ),
  )
  n.edges.forEach(([a, b, w]) =>
    doc.push(
      '<edge source="p' + (a + 1) + '" target="p' + (b + 1) + '"><data key="w">' + w + '</data></edge>',
    ),
  )
  doc.push('</graph></graphml>')
  download(
    'graph-' + c.count + '-' + s.observation.time.toFixed(3) + 's.graphml',
    doc.join('\n'),
    'application/graphml+xml',
  )
}
export function Exports({
  experiment,
  c,
  snap,
  tape,
  rows,
  selected,
  close,
  record,
  recording,
}: {
  c: Config
  experiment: Saved
  snap: Snapshot | null
  tape: Tape | null
  rows: Row[]
  selected: number
  close: () => void
  record: () => void
  recording: boolean
}) {
  const [all, setAll] = useState(false),
    [high, setHigh] = useState(true),
    actions = [
      {
        name: 'Experiment configuration',
        format: 'JSON',
        icon: FileJs,
        go: () => download('chaos-lab-config.json', JSON.stringify(experiment, null, 2)),
      },
      {
        name: 'Exact-time snapshot',
        format: 'JSON',
        icon: DownloadSimple,
        go: () => {
          if (snap)
            download(
              'chaos-lab-snapshot.json',
              JSON.stringify(
                {
                  experiment: experiment,
                  referenceId: selected + 1,
                  observation: snap.observation,
                  stateSI: Array.from(snap.state),
                  graph: snap.network,
                },
                null,
                2,
              ),
            )
        },
        disabled: !snap,
      },
      {
        name: 'Sampled metrics',
        format: 'CSV',
        icon: ChartLine,
        go: () => download('chaos-lab-metrics.csv', csv(rows), 'text/csv'),
        disabled: !rows.length,
      },
      {
        name: 'Endpoint trajectories',
        format: 'CSV',
        icon: FileCsv,
        go: () => {
          if (!tape) return
          const parts: BlobPart[] = ['time_s,id,x_m,y_m\r\n']
          for (let i = 0; i < tape.frameCount; i++) {
            let block = ''
            for (let j = all ? 0 : selected; j < (all ? c.count : selected + 1); j++) {
              const k = (i * c.count + j) * 8
              block += [i / tape.rate, j + 1, tape.frames[k + 2], tape.frames[k + 3]].join(',') + '\r\n'
            }
            parts.push(block)
          }
          download('terminal-trajectories.csv', new Blob(parts, { type: 'text/csv' }))
        },
        disabled: !tape,
      },
      {
        name: 'Spatial graph',
        format: 'GraphML',
        icon: ShareNetwork,
        go: () => {
          if (snap) graphML(c, snap)
        },
        disabled: !snap?.network,
      },
      {
        name: 'Viewport still',
        format: 'PNG',
        icon: Camera,
        go: () => {
          const canvas = document.querySelector<HTMLCanvasElement>('.gl-canvas')
          if (canvas) void exportCanvas(canvas, high ? 2 : 1)
        },
        disabled: !document.querySelector('.gl-canvas'),
      },
      {
        name: recording ? 'Stop recording' : 'Record viewport in real time',
        format: 'WebM',
        icon: FilmSlate,
        go: () => {
          record()
          close()
        },
        disabled: typeof MediaRecorder === 'undefined' || !document.querySelector('.gl-canvas'),
      },
    ]
  return (
    <Modal title="Export experiment" onClose={close}>
      <div className="export-list">
        {Array.from(document.querySelectorAll<HTMLElement>('[data-chart]')).map((chart, i) => (
          <button key={i} onClick={() => chartDownload(chart)}>
            <ChartLine />
            <b>{chart.dataset.chart}</b>
            <small>PNG</small>
          </button>
        ))}
        {actions.map((a) => (
          <button key={a.name} disabled={a.disabled} onClick={a.go}>
            <a.icon />
            <b>{a.name}</b>
            <small>{a.format}</small>
          </button>
        ))}
      </div>
      <label className="inline">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
        Include all members in trajectory CSV
      </label>
      <label className="inline">
        <input type="checkbox" checked={high} onChange={(e) => setHigh(e.target.checked)} />
        Render PNG at 2× resolution (up to 4,096 px)
      </label>
      <p className="hint">
        Trajectory CSV uses display samples. Exact snapshots contain Float64 states and SI measurements.
      </p>
    </Modal>
  )
}
