import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CaretDown, Check, X } from '@phosphor-icons/react'
export function Num({
  label,
  value,
  onChange,
  min,
  max,
  unit,
  step = 'any',
  help,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
  unit?: string
  step?: number | 'any'
  help?: string
}) {
  const [str, setStr] = useState(String(value)),
    [error, setError] = useState('')
  useEffect(() => {
    setStr(String(value))
    setError('')
  }, [value])
  return (
    <label className="num" title={help}>
      <span>{label}</span>
      <span className="field">
        <input
          aria-label={label}
          type="number"
          step={step}
          min={min}
          max={max}
          value={str}
          onChange={(e) => {
            setError('')
            setStr(e.target.value)
          }}
          onBlur={(e) => {
            if (str !== '' && e.currentTarget.checkValidity() && Number.isFinite(+str)) onChange(+str)
            else {
              setError(
                'Enter ' +
                  (step === 1 ? 'an integer' : 'a number') +
                  ' between ' +
                  min +
                  ' and ' +
                  max +
                  '.',
              )
              setStr(String(value))
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        {unit && <small>{unit}</small>}
      </span>
      {error && <small role="alert">{error}</small>}
    </label>
  )
}
export type ChoiceOption<T extends string> = T | { value: T; label: string }
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly ChoiceOption<T>[]
  onChange: (v: T) => void
}) {
  return (
    <label className="choice">
      <span>{label}</span>
      <span className="select-wrap">
        <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map((s) =>
            typeof s === 'string' ? (
              <option key={s} value={s}>
                {s}
              </option>
            ) : (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ),
          )}
        </select>
        <CaretDown size={12} />
      </span>
    </label>
  )
}
export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" />
    </label>
  )
}
export function Action({
  children,
  label,
  onClick,
  active = false,
  disabled = false,
}: {
  children: ReactNode
  label: string
  onClick: () => void
  active?: boolean
  disabled?: boolean
}) {
  return (
    <button
      className={'icon ' + (active ? 'active' : '')}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string
  children: ReactNode
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = document.activeElement as HTMLElement | null
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      if (dialog?.open) dialog.close()
      el?.focus()
    }
  }, [])
  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-inner">
        <div className="panel-title">
          <h2>{title}</h2>
          <Action label="Close dialog" onClick={onClose}>
            <X />
          </Action>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Notice({ text }: { text: string }) {
  return text ? (
    <output className="notice">
      <Check />
      {text}
    </output>
  ) : null
}
