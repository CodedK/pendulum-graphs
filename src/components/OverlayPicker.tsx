import { useEffect, useState } from 'react'
import type { Saved } from '../model/config'
import { Experiment } from '../simulation/client'
import type { Row } from '../analytics/series'
export interface OverlaySeries {
  id: string
  name: string
  rows: Row[]
}
export function OverlayPicker({
  items,
  onChange,
  member,
}: {
  items: Saved[]
  onChange: (rows: OverlaySeries[]) => void
  member: number
}) {
  const [ids, setIds] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  useEffect(() => {
    let active = true,
      client: Experiment | undefined
    const abort = new AbortController()
    setError('')
    setBusy(ids.length > 0)
    onChange([])
    async function read() {
      const out: OverlaySeries[] = []
      for (const id of ids) {
        const s = items.find((v) => v.id === id)
        if (!s) continue
        client = new Experiment(s.config)
        try {
          const rows = await client.series(Math.min(member, s.config.count - 1), undefined, abort.signal)
          if (!active) return
          out.push({ id, name: s.config.name, rows })
          onChange([...out])
        } finally {
          client.dispose()
          client = undefined
        }
      }
      if (active) setBusy(false)
    }
    read().catch((e) => {
      if (active) {
        setError(e.message)
        setBusy(false)
      }
    })
    return () => {
      active = false
      abort.abort()
      client?.dispose()
    }
  }, [ids, items, onChange, member])
  return (
    <details className="overlay-picker">
      <summary>Saved overlays ({ids.length})</summary>
      <div>
        {items.length ? (
          items.map((s) => (
            <label className="inline" key={s.id}>
              <input
                type="checkbox"
                checked={ids.includes(s.id)}
                onChange={(e) =>
                  setIds(e.target.checked ? [...ids, s.id] : ids.filter((k) => k !== s.id))
                }
              />
              {s.config.name}
            </label>
          ))
        ) : (
          <p className="hint">Save experiments in the local library to overlay their curves.</p>
        )}
        {busy && <p className="hint">Computing overlay curves…</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  )
}
