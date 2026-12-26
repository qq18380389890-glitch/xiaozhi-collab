import { useEffect, useId, useRef, useState, type ReactNode, type KeyboardEvent } from 'react'
import * as Pop from '@radix-ui/react-popover'
import * as I from '../icons'

type Choice = {
  label: string
  value: string
  disabled?: boolean
  icon?: ReactNode
  badge?: string
  section?: string
  keywords?: string
}
export type Option = string | Choice
type Choose<T extends string> = {
  value: T
  onChange: (v: T) => void
  options: readonly Option[]
  label?: string
  placeholder?: string
  error?: string
  disabled?: boolean
  id?: string
  className?: string
  searchable?: boolean
  minWidth?: number
  emptyLabel?: string
  inline?: boolean
  onDismiss?: (canceled: boolean) => void
}
type More = {
  values: string[]
  setValues: (values: string[]) => void
  tags?: number
  endIcon?: ReactNode
  selectedSummary?: boolean
}
const optionOf = (o: Option): Choice => (typeof o === 'string' ? { value: o, label: o } : o)
const css = (...values: unknown[]) => values.filter(Boolean).join(' ')
const match = (o: Choice, q: string) =>
  (o.label + ' ' + (o.keywords || '')).toLowerCase().includes(q.toLowerCase().trim())

/** The same listbox is used for one value, tagged selections and grouped member search. */
function ChoiceField<T extends string>({
  value,
  onChange,
  options,
  placeholder = '请选择',
  error,
  label,
  id,
  disabled,
  className,
  searchable,
  minWidth = 0,
  emptyLabel,
  more,
  inline = false,
  onDismiss,
}: Choose<T> & { more?: More }) {
  const [opened, toggle] = useState(inline),
    [active, point] = useState(() =>
      inline ? options.findIndex((o) => optionOf(o).value === value) : -1,
    ),
    [query, search] = useState('')
  const control = useRef<HTMLButtonElement>(null),
    field = useRef<HTMLInputElement>(null)
  const list = useId()
  const all = options.map(optionOf),
    item = all.find((o) => o.value === value)
  const selected = more
    ? more.values.map((x) => all.find((o) => o.value === x)).filter((a): a is Choice => !!a)
    : item
      ? [item]
      : []
  const visible = all.filter((o) => !query || match(o, query))
  const checked = (o: Choice) => (more ? more.values.includes(o.value) : o.value === value)
  const disabledAt = (i: number) => !visible[i] || visible[i].disabled
  const current = disabledAt(active) ? -1 : active
  const [typing, setTyping] = useState('')
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  function open(next: boolean) {
    if (!next && inline) onDismiss?.(false)
    search('')
    point(next && !more?.selectedSummary ? all.findIndex((o) => !o.disabled && checked(o)) : -1)
    toggle(next)
  }
  const select = (o: Choice) => {
    if (o.disabled) return
    if (more) {
      more.setValues(checked(o) ? more.values.filter((v) => v !== o.value) : [...more.values, o.value])
      if (searchable) field.current?.focus()
      return
    }
    onChange(o.value as T)
    if (!inline) open(false)
  }
  const step = (i: number, delta: number) => {
    if (!visible.length) return
    for (let j = 0; j < visible.length; j++) {
      i = (i + delta + visible.length) % visible.length
      if (!disabledAt(i)) {
        point(i)
        break
      }
    }
  }
  function keys(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Tab') {
      open(false)
      return
    }
    const input = e.target instanceof HTMLInputElement
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (!input && ['Home', 'End'].includes(e.key))) {
      e.preventDefault()
      if (!opened) open(true)
      const backwards = e.key === 'ArrowUp' || e.key === 'End'
      const initial =
        e.key === 'Home' || e.key === 'End' ? -1 : opened ? current : visible.findIndex(checked)
      step(initial < 0 ? (backwards ? 0 : -1) : initial, backwards ? -1 : 1)
    } else if (opened && (e.key === 'Enter' || (!input && e.key === ' '))) {
      e.preventDefault()
      if (current !== -1) select(visible[current])
    } else if (!input && e.key.length === 1 && e.key !== ' ') {
      const q = typing + e.key
      if (!opened) open(true)
      if (searchable) {
        search(q)
        point(all.filter((o) => match(o, q)).findIndex((o) => !o.disabled))
      } else point(visible.findIndex((o) => !o.disabled && match(o, q)))
      setTyping(q)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setTyping(''), 550)
    }
  }
  useEffect(() => {
    if (opened && current >= 0)
      document.getElementById(list + '-' + current)?.scrollIntoView?.({ block: 'nearest' })
  }, [current, opened, list, query])
  const tags = more?.tags ?? 2
  const selectedLabel = more ? selected.map((o) => o.label).join('、') : item?.label
  const renderText = more ? selected.length > 0 : item !== undefined && !(value === '' && emptyLabel)
  const title = selectedLabel || emptyLabel || placeholder
  return (
    <Pop.Root open={opened} onOpenChange={open}>
      <span
        className={css('select-wrap', more && 'pick-many', inline && 'inline-picker', className)}
        data-expanded={opened}
      >
        <Pop.Anchor asChild>
          <span className="pick-box">
            <Pop.Trigger asChild>
              <button
                ref={control}
                type="button"
                id={id}
                disabled={disabled}
                className={css('pick-trigger', !renderText && 'is-placeholder')}
                data-tip={error || title}
                aria-label={label}
                aria-invalid={!!error || undefined}
                aria-describedby={error ? list + '-error' : undefined}
                role="combobox"
                aria-haspopup="listbox"
                aria-expanded={opened}
                aria-controls={opened ? list : undefined}
                aria-activedescendant={opened && current >= 0 ? list + '-' + current : undefined}
                onKeyDown={keys}
              >
                {more && selected.length ? (
                  <span className="sr">{selectedLabel}</span>
                ) : (
                  <>
                    {renderText && item?.icon}
                    <span className={css('ell', renderText && item?.badge)}>
                      {renderText ? item?.label : emptyLabel || placeholder}
                    </span>
                  </>
                )}
                <span className="pick-end">
                  {more?.endIcon ?? <I.CaretDown weight="fill" size={11} />}
                </span>
              </button>
            </Pop.Trigger>
            {more && selected.length > 0 && (
              <span className="pick-tags">
                {selected.slice(0, tags).map((o) => (
                  <span key={o.value} className="pick-chip" data-tip={o.label}>
                    {inline && o.icon}
                    <span className={css('ell', o.badge)}>{o.label}</span>
                    {!disabled && !o.disabled && (
                      <button type="button" aria-label={'移除' + o.label} onClick={() => select(o)}>
                        <I.X size={12} />
                      </button>
                    )}
                  </span>
                ))}
                {selected.length > tags && <span className="chip">+{selected.length - tags}</span>}
              </span>
            )}
          </span>
        </Pop.Anchor>
        {error && (
          <span className="pick-warning red" data-tip={error} id={list + '-error'}>
            <I.WarningCircle weight="fill" size={16} />
            <span className="sr">{error}</span>
          </span>
        )}
      </span>
      <Pop.Portal>
        <Pop.Content
          className={css('flyout pick-panel', inline && 'inline-menu')}
          onEscapeKeyDown={
            inline
              ? (e) => {
                  e.preventDefault()
                  onDismiss?.(true)
                }
              : undefined
          }
          role="presentation"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          style={{ minWidth: 'min(' + minWidth + 'px, calc(100vw - 20px))' }}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            if (searchable) field.current?.focus({ preventScroll: true })
            else if (inline) control.current?.focus({ preventScroll: true })
          }}
          onCloseAutoFocus={(e) => {
            if (!searchable) e.preventDefault()
          }}
          onKeyDown={keys}
        >
          {searchable && (
            <div className="pick-search">
              <I.MagnifyingGlass size={16} />
              <input
                autoComplete="off"
                ref={field}
                aria-label={'搜索' + (label || '选项')}
                role="searchbox"
                aria-controls={list}
                aria-activedescendant={current >= 0 ? list + '-' + current : undefined}
                placeholder="输入搜索关键词"
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  point(all.filter((o) => match(o, e.target.value)).findIndex((o) => !o.disabled))
                }}
              />
              {query && (
                <button
                  type="button"
                  aria-label="清空关键词"
                  onClick={() => {
                    search('')
                    point(-1)
                    field.current?.focus()
                  }}
                >
                  <I.XCircle size={15} weight="fill" />
                </button>
              )}
            </div>
          )}
          <div className={css('pick-options', more?.selectedSummary && 'people-options')}>
            {more?.selectedSummary && !query.trim() && selected.length > 0 && (
              <div className="pick-summary" role="group" aria-label="已选项">
                {selected.map((o) => (
                  <button
                    type="button"
                    key={o.value}
                    className="pick-row"
                    disabled={o.disabled}
                    aria-label={'移除已选 ' + o.label}
                    tabIndex={-1}
                    data-tip={o.label}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => select(o)}
                  >
                    {o.icon}
                    <span className="ell">{o.label}</span>
                    <I.Check size={17} className="push" color="var(--blue)" weight="bold" />
                  </button>
                ))}
              </div>
            )}
            <div id={list} role="listbox" aria-label={label || '选项'} aria-multiselectable={!!more}>
              {visible.map((o, k) => (
                <div key={o.value + '-' + k} role="presentation">
                  {o.section && o.section !== visible[k - 1]?.section && (
                    <div className="pick-label">{o.section}</div>
                  )}
                  <div
                    id={list + '-' + k}
                    role="option"
                    aria-selected={checked(o)}
                    aria-disabled={o.disabled || undefined}
                    className={css('pick-row', current === k && 'pick-active')}
                    data-tip={o.label}
                    onPointerMove={(e) => {
                      if (e.pointerType !== 'touch' && !o.disabled) point(k)
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => select(o)}
                  >
                    {inline ? (
                      <span className="cell-tag">
                        {o.icon}
                        <span className={css('ell', o.badge)}>{o.label}</span>
                      </span>
                    ) : (
                      <>
                        {o.icon}
                        <span className={css('ell', o.badge)}>{o.label}</span>
                      </>
                    )}
                    {checked(o) && (
                      <I.Check size={17} className="push" color="var(--blue)" weight="bold" />
                    )}
                  </div>
                </div>
              ))}
              {!visible.length && <div className="pick-empty">暂无符合条件的选项</div>}
            </div>
          </div>
          {more && (
            <div className="pick-foot">
              <button
                type="button"
                onClick={() => more.setValues(selected.filter((o) => o.disabled).map((o) => o.value))}
              >
                清空
              </button>
              <button type="button" onClick={() => open(false)}>
                完成
              </button>
            </div>
          )}
        </Pop.Content>
      </Pop.Portal>
    </Pop.Root>
  )
}
export function Select<T extends string = string>(props: Choose<T>) {
  return <ChoiceField {...props} />
}
export function MultiSelect({
  values,
  setValues,
  tags,
  endIcon,
  selectedSummary,
  ...rest
}: Omit<Choose<string>, 'value' | 'onChange'> & More) {
  return (
    <ChoiceField
      {...rest}
      value=""
      onChange={() => {}}
      more={{ values, setValues, tags, endIcon, selectedSummary }}
    />
  )
}

export function ComboText({
  options,
  label,
  value,
  set,
  placeholder = '请输入或选择',
  maxLength = 40,
  autoFocus,
  disabled,
}: {
  options: string[]
  label: string
  value: string
  set: (s: string) => void
  placeholder?: string
  maxLength?: number
  autoFocus?: boolean
  disabled?: boolean
}) {
  const [open, show] = useState(false),
    [typed, changed] = useState(false),
    [pos, point] = useState(-1)
  const items = options.filter((x) => !typed || x.toLowerCase().includes(value.toLowerCase().trim()))
  const id = useId(),
    input = useRef<HTMLInputElement>(null)
  function choose(text: string) {
    set(text)
    show(false)
    changed(false)
    point(-1)
  }
  return (
    <Pop.Root open={open} onOpenChange={show}>
      <Pop.Anchor asChild>
        <div className="choice-text">
          <input
            role="combobox"
            ref={input}
            data-autofocus={autoFocus || undefined}
            disabled={disabled}
            autoComplete="off"
            aria-controls={id}
            aria-expanded={open}
            aria-activedescendant={pos < 0 ? undefined : id + pos}
            aria-label={label}
            className="input"
            value={value}
            placeholder={placeholder}
            maxLength={maxLength}
            onChange={(e) => {
              set(e.target.value)
              show(true)
              changed(true)
              point(-1)
            }}
            onClick={() => {
              show(true)
              changed(false)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Tab') show(false)
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                show(true)
                if (items.length)
                  point(
                    (pos + (e.key === 'ArrowDown' ? 1 : pos < 0 ? 0 : -1) + items.length) % items.length,
                  )
              } else if (e.key === 'Enter' && open) {
                e.preventDefault()
                choose(items[pos] || value)
              }
            }}
          />
          <button
            disabled={disabled}
            aria-label={'展开' + label}
            onClick={() => {
              changed(false)
              input.current?.focus()
              show(!open)
            }}
            type="button"
          >
            <I.CaretDown size={11} weight="fill" />
          </button>
        </div>
      </Pop.Anchor>
      <Pop.Portal>
        <Pop.Content
          role="listbox"
          id={id}
          className="flyout pick-panel"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            if (input.current?.parentElement?.contains(e.target as Node)) e.preventDefault()
          }}
        >
          {items.map((x, i) => (
            <div
              role="option"
              id={id + i}
              aria-selected={x === value}
              key={x}
              className={css('pick-row', i === pos && 'pick-active')}
              onPointerMove={() => point(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(x)}
            >
              {x}
              {x === value && <I.Check className="push" color="var(--blue)" />}
            </div>
          ))}
          {!items.length && <div className="pick-empty">按回车使用输入内容</div>}
        </Pop.Content>
      </Pop.Portal>
    </Pop.Root>
  )
}
