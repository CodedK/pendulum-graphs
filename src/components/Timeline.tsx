import { useState } from 'react'
import {
  BookmarkSimple,
  CaretDown,
  ClockCountdown,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  ArrowCounterClockwise,
  Rewind,
  Plus,
} from '@phosphor-icons/react'
import { clock } from '../simulation/clock'
import { useClock } from '../app/hooks'
import { Action, Modal, Num, Toggle } from './Inputs'
import type { Config } from '../model/config'
export const standardTimes = [0, 1, 2, 3, 4, 5, 7, 10, 15, 20]
export function Timeline({
  c,
  ready,
  marks,
  setMarks,
  auto,
  setAuto,
}: {
  c: Config
  ready: boolean
  marks: number[]
  setMarks: (v: number[]) => void
  auto: boolean
  setAuto: (v: boolean) => void
}) {
  const { playing, time, speed, direction } = useClock(),
    [edit, setEdit] = useState(false),
    [value, setValue] = useState(0),
    [manual, setManual] = useState<string | null>(null)
  const precise = playing
    ? time.toFixed(3)
    : Number(time.toFixed(12)).toFixed(
        Math.max(3, Math.min(12, String(Number(time.toFixed(12))).split('.')[1]?.length ?? 0)),
      )
  const displayed = manual ?? precise
  const ticks = Array.from({ length: 11 }, (_, i) => (c.duration * i) / 10),
    pct = (100 * time) / c.duration
  return (
    <section className="timeline panel">
      <div className="timeline-head">
        <h2>
          <ClockCountdown />
          Playback timeline
        </h2>
        <button
          className="text-button"
          onClick={() => {
            setValue(clock.time)
            setEdit(true)
          }}
        >
          <BookmarkSimple />
          Bookmarks<span className="count-badge">{marks.filter((t) => t <= c.duration).length}</span>
        </button>
      </div>
      <div className="ruler">
        <div className="ruler-ticks" />
        <div className="ruler-fill" style={{ width: pct + '%' }} />
        {marks
          .filter((t) => t <= c.duration)
          .map((t) => (
            <i className="bookmark" key={t} style={{ left: (t / c.duration) * 100 + '%' }} />
          ))}
        <b className="playhead" style={{ left: pct + '%' }} />
        <input
          aria-label="Simulation timeline"
          type="range"
          min={0}
          max={c.duration}
          step="any"
          value={time}
          onChange={(e) => clock.seek(+e.target.value)}
        />
      </div>
      <div className="ruler-labels">
        {ticks.map((t) => (
          <span key={t}>{+t.toFixed(2)}s</span>
        ))}
      </div>
      <div className="transport">
        <div className="transport-buttons">
          <button
            className="play"
            disabled={!ready}
            aria-label={playing ? 'Pause' : 'Play'}
            title={clock.preview ? 'Play from release' : playing ? 'Pause' : 'Play'}
            onClick={() => (playing ? clock.pause() : clock.play(1))}
          >
            {playing ? <Pause weight="fill" /> : <Play weight="fill" />}
          </button>
          <Action label="Restart at zero" onClick={() => clock.seek(0)}>
            <ArrowCounterClockwise />
          </Action>
          <Action label="Previous frame" onClick={() => clock.seek(clock.time - 1 / c.sampleHz)}>
            <SkipBack />
          </Action>
          <Action label="Next frame" onClick={() => clock.seek(clock.time + 1 / c.sampleHz)}>
            <SkipForward />
          </Action>
          <Action
            label="Reverse replay"
            active={playing && direction < 0}
            disabled={!ready}
            onClick={() => clock.play(-1)}
          >
            <Rewind />
          </Action>
          <Action label="Advance one integration step" onClick={() => clock.seek(clock.time + 1 / c.hz)}>
            <Plus />
          </Action>
        </div>
        <div className="timecode">
          <input
            aria-label="Exact simulation time"
            type="number"
            step="any"
            min={0}
            max={c.duration}
            style={{ width: Math.max(6, displayed.length + 1) + 'ch' }}
            value={displayed}
            onFocus={(e) => {
              clock.pause()
              setManual(precise)
              e.target.select()
            }}
            onChange={(e) => setManual(e.target.value)}
            onBlur={() => {
              if (manual !== null && manual.trim() !== '' && Number.isFinite(+manual))
                clock.seek(+manual)
              setManual(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
          <span>s &nbsp;/&nbsp; {c.duration.toFixed(2)} s</span>
        </div>
        <label className="speed">
          Speed
          <select
            aria-label="Playback speed"
            value={speed}
            onChange={(e) => clock.setSpeed(+e.target.value)}
          >
            {[0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10].map((v) => (
              <option value={v} key={v}>
                {v}×
              </option>
            ))}
          </select>
          <CaretDown />
        </label>
      </div>
      {edit && (
        <Modal title="Timeline bookmarks" onClose={() => setEdit(false)}>
          <div className="chips">
            {marks
              .filter((t) => t <= c.duration)
              .map((t) => (
                <div key={t}>
                  <button
                    onClick={() => {
                      clock.seek(t)
                      setEdit(false)
                    }}
                  >
                    {t} s
                  </button>
                  <button
                    aria-label={'Remove ' + t + ' second bookmark'}
                    onClick={() => setMarks(marks.filter((v) => v !== t))}
                  >
                    ×
                  </button>
                </div>
              ))}
          </div>
          <Num
            label="Bookmark time"
            value={value}
            min={0}
            max={c.duration}
            unit="s"
            onChange={setValue}
          />
          <button onClick={() => setMarks([...new Set([...marks, value])].sort((a, b) => a - b))}>
            <Plus />
            Add bookmark
          </button>
          <Toggle label="Pause at bookmarks" checked={auto} onChange={setAuto} />
        </Modal>
      )}
    </section>
  )
}
