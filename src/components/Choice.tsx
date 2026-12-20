import { useId, type ReactNode } from 'react'
import { cx } from './ui'
export function RadioGroup<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled = false,
  vertical = false,
}: {
  options: readonly (T | { value: T; label: string; note?: ReactNode; disabled?: boolean })[]
  value: T
  onChange: (value: T) => void
  label: string
  disabled?: boolean
  vertical?: boolean
}) {
  const id = useId()
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx('radio-group', vertical && 'radio-vertical')}
    >
      {options.map((o) => {
        const v = typeof o === 'string' ? { value: o, label: o } : o
        return (
          <label key={v.value}>
            <input
              type="radio"
              name={id}
              checked={v.value === value}
              value={v.value}
              onChange={() => onChange(v.value)}
              disabled={v.disabled || disabled}
            />
            {v.label}
            {v.note && <small>{v.note}</small>}
          </label>
        )
      })}
    </div>
  )
}
export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  children,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  disabled?: boolean
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      className="toggle-switch"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      disabled={disabled}
    >
      <i />
      {children}
    </button>
  )
}
