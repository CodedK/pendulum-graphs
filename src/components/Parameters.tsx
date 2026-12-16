import { useEffect, useState } from 'react'
import { SlidersHorizontal, X, ArrowCounterClockwise, Check } from '@phosphor-icons/react'
import { DEFAULT, bounds, validate, type Config, type Distribution } from '../model/config'
import { Action, Num, Choice } from './Inputs'
export function Parameters({
  config,
  apply,
  close,
}: {
  config: Config
  apply: (c: Config) => void
  close: () => void
}) {
  const [c, set] = useState(config),
    [error, err] = useState(''),
    [custom, setCustom] = useState(JSON.stringify(c.custom))
  useEffect(() => {
    set((old) => ({ ...old, graph: config.graph }))
  }, [config.graph])
  const patch = (v: Partial<Config>) => set({ ...c, ...v })
  const descriptions: Partial<Record<keyof typeof bounds, string>> = {
    spread:
      'Extreme-to-extreme angular span for the linear distribution. Gaussian input is six standard deviations.',
    theta1: 'Absolute first-rod angle from the downward vertical.',
    theta2: 'Absolute second-rod angle from the downward vertical.',
    omega1: 'Time derivative of the absolute first angle.',
    omega2: 'Time derivative of the absolute second angle.',
    damping:
      'Each absolute coordinate receives a generalized drag torque of minus this coefficient times its angular velocity.',
    hz: 'One canonical RK4 step lasts the reciprocal of this frequency, in seconds.',
    sampleHz: 'Requested frequency for display samples. This leaves the integration step fixed.',
    analysisHz: 'Requested frequency for sampled statistics and first-detected crossings.',
  }
  const number = (key: keyof typeof bounds, label: string, unit?: string) => (
    <Num
      label={label}
      help={descriptions[key]}
      value={c[key]}
      min={bounds[key][0]}
      max={bounds[key][1]}
      unit={unit}
      step={['count', 'hz', 'seed', 'sampleHz'].includes(key) ? 1 : 'any'}
      onChange={(n) => patch({ [key]: n })}
    />
  )
  return (
    <aside className="parameters panel">
      <div className="panel-title">
        <h2>
          <SlidersHorizontal />
          Parameters
        </h2>
        <Action label="Close parameters" onClick={close}>
          <X />
        </Action>
      </div>
      <div className="scroll">
        <h3>Ensemble</h3>
        {number('count', 'Pendulums')}
        {number('spread', 'Total angular spread', '°')}
        <Choice
          label="Perturb angle"
          value={c.target}
          options={['theta1', 'theta2', 'both']}
          onChange={(target) => patch({ target })}
        />
        <Choice
          label="Distribution"
          value={c.distribution}
          options={['linear', 'uniform', 'gaussian', 'groups', 'custom'] as Distribution[]}
          onChange={(distribution) => patch({ distribution })}
        />
        <p className="hint">
          {c.distribution === 'gaussian'
            ? 'Unbounded normal distribution. The spread field denotes six standard deviations.'
            : c.distribution === 'linear'
              ? 'Extreme-to-extreme span. Adjacent spacing is ' +
                (c.count > 1
                  ? (c.spread / (c.count - 1)).toExponential(3) + '°'
                  : 'undefined for one member') +
                '.'
              : 'Spread sets the interval for generated offsets.'}
        </p>
        {['gaussian', 'uniform'].includes(c.distribution) && number('seed', 'Random seed')}
        {c.distribution === 'custom' && (
          <label>
            Rows [θ₁, θ₂, ω₁, ω₂]
            <textarea value={custom} onChange={(e) => setCustom(e.target.value)} />
          </label>
        )}
        <h3>Physical system</h3>
        {number('l1', 'First rod', 'm')}
        {number('l2', 'Second rod', 'm')}
        {number('m1', 'First mass', 'kg')}
        {number('m2', 'Second mass', 'kg')}
        {number('g', 'Gravity', 'm/s²')}
        {number('damping', 'Angular damping', 'N m s/rad')}
        <h3>Initial state</h3>
        {number('theta1', 'First angle', '°')}
        {number('theta2', 'Second angle', '°')}
        {number('omega1', 'First angular rate', '°/s')}
        {number('omega2', 'Second angular rate', '°/s')}
        {number('velocitySpread', 'Velocity spread', '°/s')}
        <h3>Integration & sampling</h3>
        {number('duration', 'Duration', 's')}
        {number('hz', 'RK4 frequency', 'Hz')}
        {number('sampleHz', 'Trajectory rate', 'Hz')}
        {number('analysisHz', 'Analysis rate', 'Hz')}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="panel-actions">
        <Action
          label="Restore default parameters"
          onClick={() => {
            set(DEFAULT)
            setCustom('[]')
          }}
        >
          <ArrowCounterClockwise />
        </Action>
        <button
          className="accent"
          onClick={() => {
            try {
              apply(
                validate({ ...c, custom: c.distribution === 'custom' ? JSON.parse(custom) : c.custom }),
              )
              close()
            } catch (e) {
              err(String(e))
            }
          }}
        >
          <Check />
          Apply parameters
        </button>
      </div>
    </aside>
  )
}
