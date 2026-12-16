import { validate, type Config } from '../model/config'
import { Replay } from '../physics/engine'
import { record } from '../simulation/tape'
type Task = { id: number; config?: Config; time?: number }
let replay: Replay
self.onmessage = (e: MessageEvent<Task>) => {
  const { id, config, time } = e.data
  try {
    if (config) {
      replay = new Replay(validate(config))
      const data = record(replay)
      postMessage({ id, data }, { transfer: [data.frames.buffer, data.sampleStates.buffer] })
    } else {
      const data = replay.at(time!)
      postMessage({ id, data }, { transfer: [data.buffer] })
    }
  } catch (error) {
    postMessage({ id, error: String(error) })
  }
}
