import { useRef, useState } from 'react'
import {
  ArrowRight,
  Copy,
  DownloadSimple,
  Flask,
  FolderOpen,
  PencilSimple,
  Plus,
  Trash,
  UploadSimple,
} from '@phosphor-icons/react'
import { envelope, PRESETS, validate, type Config, type Saved } from '../model/config'
import { download } from '../model/storage'
import { Action, Modal } from './Inputs'
export function Experiments({
  experiment,
  c,
  items,
  save,
  load,
  renameActive,
  notify,
}: {
  c: Config
  experiment: Saved
  items: Saved[]
  save: (s: Saved[]) => boolean
  load: (c: Config, source?: Saved) => void
  renameActive: (name: string) => void
  notify: (s: string) => void
}) {
  const input = useRef<HTMLInputElement>(null),
    [rename, setRename] = useState<Saved | null>(null),
    [name, setName] = useState(c.name),
    [del, setDel] = useState<Saved | null>(null)
  return (
    <>
      <section className="panel padded">
        <div className="panel-title">
          <h2>
            <FolderOpen />
            Local library
          </h2>
          <div className="inline">
            <button onClick={() => input.current?.click()}>
              <UploadSimple />
              Import JSON
            </button>
            <button
              className="accent"
              onClick={() => {
                if (save([...items.filter((s) => s.id !== experiment.id), experiment]))
                  notify('Experiment saved locally.')
              }}
            >
              <Plus />
              Save current
            </button>
          </div>
        </div>
        <input
          hidden
          type="file"
          accept=".json,application/json"
          ref={input}
          onChange={async (e) => {
            const inputEl = e.currentTarget
            const f = inputEl.files?.[0]
            if (!f) return
            try {
              if (f.size > 1000000) throw Error('Configuration exceeds 1 MB.')
              const obj = JSON.parse(await f.text()),
                rawConfig = obj && typeof obj === 'object' && 'config' in obj ? obj.config : obj,
                config = validate(rawConfig)
              if (save([...items, envelope(config)])) notify('Configuration imported.')
            } catch (err) {
              notify(String(err))
            }
            inputEl.value = ''
          }}
        />
        {!items.length ? (
          <p className="empty">
            Your saved experiments will appear here. Save the current configuration to reproduce this
            run.
          </p>
        ) : (
          items.map((s) => (
            <div className="library-row" key={s.id}>
              <Flask />
              <div>
                <b>{s.config.name}</b>
                <small>
                  {s.config.count} pendulums · {s.config.spread}° ·{' '}
                  {new Date(s.created).toLocaleDateString()}
                </small>
              </div>
              <Action label={'Load ' + s.config.name} onClick={() => load(s.config, s)}>
                <ArrowRight />
              </Action>
              <Action
                label={'Rename ' + s.config.name}
                onClick={() => {
                  setName(s.config.name)
                  setRename(s)
                }}
              >
                <PencilSimple />
              </Action>
              <Action
                label={'Duplicate ' + s.config.name}
                onClick={() =>
                  save([
                    ...items,
                    envelope({ ...s.config, name: s.config.name.slice(0, 142) + ' (copy)' }),
                  ])
                }
              >
                <Copy />
              </Action>
              <Action
                label={'Export ' + s.config.name}
                onClick={() => download('experiment.json', JSON.stringify(s, null, 2))}
              >
                <DownloadSimple />
              </Action>
              <Action label={'Delete ' + s.config.name} onClick={() => setDel(s)}>
                <Trash />
              </Action>
            </div>
          ))
        )}
      </section>
      <section className="panel padded">
        <h2>
          <Flask />
          Experiment presets
        </h2>
        <div className="presets">
          {PRESETS.map((p, i) => (
            <button onClick={() => load(p)} key={p.name}>
              <small>{String(i + 1).padStart(2, '0')}</small>
              <span>
                <b>{p.name}</b>
                <em>
                  {p.count} members · {p.spread}° spread
                </em>
              </span>
              <ArrowRight />
            </button>
          ))}
        </div>
      </section>
      {rename && (
        <Modal title="Rename experiment" onClose={() => setRename(null)}>
          <label>
            Experiment name
            <input maxLength={150} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button
            className="accent"
            disabled={!name.trim()}
            onClick={() => {
              const renamed = name.trim()
              const stored = save(
                items.map((s) =>
                  s.id === rename.id ? { ...s, config: { ...s.config, name: renamed } } : s,
                ),
              )
              // The active experiment shares this identity, so a later Save current must keep the new name.
              if (stored && rename.id === experiment.id) renameActive(renamed)
              setRename(null)
            }}
          >
            Save name
          </button>
        </Modal>
      )}
      {del && (
        <Modal title="Delete saved experiment?" onClose={() => setDel(null)}>
          <p>{del.config.name}</p>
          <button onClick={() => setDel(null)}>Cancel</button>{' '}
          <button
            className="accent"
            onClick={() => {
              save(items.filter((s) => s.id !== del.id))
              setDel(null)
            }}
          >
            Delete experiment
          </button>
        </Modal>
      )}
    </>
  )
}
