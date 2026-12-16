import { useEffect, useRef, useState } from 'react'
import { Play, SlidersHorizontal } from '@phosphor-icons/react'
import { distanceText, parseTimestamps } from '../model/config'
import { clock } from '../simulation/clock'
import type { Snapshot } from '../simulation/client'
import type { Config } from '../model/config'
import type { Script } from '../model/storage'
import type { View } from '../rendering/options'
import { Modal, Num } from './Inputs'
export type { Script }
export function DirectorSettings({
  script,
  start,
  close,
  duration,
}: {
  script: Script
  start: (s: Script) => void
  close: () => void
  duration: number
}) {
  const [s, set] = useState(script),
    [times, setTimes] = useState(s.times.join(', ')),
    [error, err] = useState('')
  return (
    <Modal title="Cinematic director" onClose={close}>
      <label>
        Opening caption
        <input value={s.intro} onChange={(e) => set({ ...s, intro: e.target.value })} />
      </label>
      <label>
        Measurement timestamps (s)
        <input value={times} onChange={(e) => setTimes(e.target.value)} />
      </label>
      <Num
        label="Caption hold"
        value={s.hold}
        min={0.5}
        max={20}
        unit="s"
        onChange={(hold) => set({ ...s, hold })}
      />
      <label>
        Release caption
        <input value={s.release ?? ''} onChange={(e) => set({ ...s, release: e.target.value })} />
      </label>
      <Num
        label="Space-time yaw"
        value={s.yaw ?? -41}
        min={-180}
        max={180}
        unit="°"
        onChange={(yaw) => set({ ...s, yaw })}
      />
      <Num
        label="Space-time pitch"
        value={s.pitch ?? 21}
        min={-89}
        max={89}
        unit="°"
        onChange={(pitch) => set({ ...s, pitch })}
      />
      <Num
        label="Opening magnification"
        min={1}
        max={12}
        value={s.zoom}
        onChange={(zoom) => set({ ...s, zoom })}
      />
      {error && <p role="alert">{error}</p>}
      <button
        className="accent"
        onClick={() => {
          try {
            const vals = times.trim() ? parseTimestamps(times, 0, duration, false) : []
            start({ ...s, times: vals.sort((a, b) => a - b) })
          } catch {
            err('Enter timestamps inside the experiment duration.')
          }
        }}
      >
        <Play />
        Start film
      </button>
    </Modal>
  )
}
export function useDirector(
  active: boolean,
  script: Script,
  c: Config,
  snap: Snapshot | null,
  scene: (v: 'Studio' | 'Compare', view: View, measure: boolean, zoom: number) => void,
) {
  const [caption, setCaption] = useState(''),
    latest = useRef({ snap, scene })
  latest.current = { snap, scene }
  useEffect(() => {
    if (!active) return
    let timer = 0,
      stopped = false,
      index = 0
    const oldSpeed = clock.speed
    clock.seek(0)
    clock.setSpeed(1)
    clock.stops = script.times
    const later = (fn: () => void, scale = 1) => {
      timer = window.setTimeout(
        () => {
          if (!stopped) fn()
        },
        script.hold * 1000 * scale,
      )
    }
    latest.current.scene('Studio', 'XY plane', false, script.zoom)
    setCaption(script.intro)
    const measure = () => {
      const t = clock.time
      latest.current.scene('Studio', 'XY plane', true, 1)
      const wait = () => {
        if (stopped) return
        const o = latest.current.snap?.observation
        if (!o || Math.abs(o.time - t) > 1e-8) {
          timer = window.setTimeout(wait, 80)
          return
        }
        setCaption('At ' + t.toFixed(2) + ' s, the farthest tips are ' + distanceText(o.max) + ' apart.')
        later(() => {
          index++
          setCaption('')
          latest.current.scene('Studio', 'XY plane', false, 1)
          clock.play(1)
        })
      }
      wait()
    }
    let wasPlaying = false
    const off = clock.subscribe(() => {
      const playing = clock.playing
      if (wasPlaying && !playing) {
        wasPlaying = false
        if (index < script.times.length && Math.abs(clock.time - script.times[index]) < 1e-7) {
          measure()
          return
        }
        if (clock.time >= c.duration) {
          latest.current.scene('Compare', 'XY plane', false, 1)
          setCaption('Compare the same system with a thousandfold smaller initial spread.')
          later(() => {
            latest.current.scene('Studio', 'Space-time', false, 1)
            setCaption('Each trajectory extends through time.')
            later(() => {
              setCaption(
                'Final maximum separation · ' +
                  distanceText(latest.current.snap?.observation.max ?? null),
              )
            })
          })
          return
        }
      }
      wasPlaying = playing
    })
    later(() => {
      latest.current.scene('Studio', 'Tip close-up', false, 1)
      setCaption(c.count + ' independent pendulums · ' + c.spread + '° initial spread')
      later(() => {
        latest.current.scene('Studio', 'XY plane', false, 1)
        setCaption(script.release ?? '')
        clock.play(1)
      })
    })
    return () => {
      stopped = true
      clearTimeout(timer)
      off()
      clock.pause()
      clock.setSpeed(oldSpeed)
      clock.stops = []
      setCaption('')
    }
  }, [active, script, c])
  return caption
}
export const DirectorIcon = SlidersHorizontal
