import { useId, useRef, useState, type KeyboardEvent } from 'react'
import * as Pop from '@radix-ui/react-popover'
import dayjs from 'dayjs'
import * as I from '../icons'
import { addDays, today } from '../domain/utils'
import { dateUnits, type FieldSpec } from '../domain/types'
import { validStamp } from '../domain/fields'
import { Select } from './Picker'

const fmt = 'YYYY-MM-DD'
export const validDate = (date: string) =>
  /^\d{4}-\d\d-\d\d$/.test(date) && dayjs(date).format(fmt) === date
const clean = (text: string) =>
  text
    .trim()
    .replaceAll('/', '-')
    .replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3')
type Pair = [string, string]
type RangeProps = {
  start: string
  end: string
  set: (a: string, b: string) => void
  label?: string
  disabled?: boolean
  single?: boolean
  clearable?: boolean
  unit?: FieldSpec['unit']
  labels?: [string, string]
  startOpen?: boolean
  onDismiss?: () => void
}
function Month({
  month,
  active,
  dates,
  hover,
  onPick,
  point,
  onCursor,
}: {
  month: string
  active: string
  dates: Pair
  hover: string
  onPick: (d: string) => void
  point: (d: string) => void
  onCursor: (d: string) => void
}) {
  const day = dayjs(month).startOf('month')
  const days = Array.from({ length: 42 }, (_, i) => day.add(i - day.day(), 'day').format(fmt))
  const [a, b] = dates,
    hi = b || hover
  const cursor = useRef<HTMLDivElement>(null)
  function onKey(e: KeyboardEvent, d: string) {
    const deltas: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -dayjs(d).day(),
      End: 6 - dayjs(d).day(),
    }
    if (!(e.key in deltas) && e.key !== 'PageUp' && e.key !== 'PageDown') return
    e.preventDefault()
    const date =
      e.key in deltas
        ? addDays(deltas[e.key], d)
        : dayjs(d)
            .add(e.key === 'PageUp' ? -1 : 1, 'month')
            .format(fmt)
    const container = cursor.current?.closest('.cal-panel')
    onCursor(date)
    requestAnimationFrame(() =>
      container
        ?.querySelector<HTMLElement>('[data-day="' + date + '"]:not(.cal-out)')
        ?.focus({ preventScroll: true }),
    )
  }
  return (
    <div className="cal-month" ref={cursor}>
      <div className="cal-week">
        {[...'日一二三四五六'].map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
      <div className="cal-days" onPointerLeave={() => point('')}>
        {days.map((d) => {
          const isDay = d === a || d === b,
            outside = d.slice(0, 7) !== month.slice(0, 7),
            now = d === today()
          const between = a && hi && a < d && d < hi
          return (
            <button
              type="button"
              data-day={d}
              aria-pressed={isDay}
              key={d}
              aria-label={d}
              aria-current={now ? 'date' : undefined}
              tabIndex={outside || d !== active ? -1 : 0}
              className={[
                outside && 'cal-out',
                now && 'cal-now',
                isDay && 'cal-chosen',
                between && 'cal-band',
              ]
                .filter(Boolean)
                .join(' ')}
              onPointerEnter={() => point(d)}
              onClick={() => onPick(d)}
              onKeyDown={(e) => onKey(e, d)}
            >
              <span>{+d.slice(-2)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
export function DateRange({
  start,
  end,
  set,
  label = '计划排期',
  disabled,
  single = false,
  clearable = false,
  unit,
  labels,
  startOpen = false,
  onDismiss,
}: RangeProps) {
  const half = unit === dateUnits[1],
    timed = half || unit === dateUnits[2]
  const dates: Pair = [start.slice(0, 10), end.slice(0, 10)]
  const times: Pair = [
    start.slice(11) || (half ? '上午' : '09:00'),
    end.slice(11) || (half ? '下午' : '18:00'),
  ]
  const [clock, setTime] = useState(times)
  const [opened, toggle] = useState(startOpen),
    [draft, write] = useState<Pair>(dates),
    [side, edit] = useState<0 | 1>(0),
    [base, view] = useState(startOpen && validDate(dates[0]) ? dates[0] : today()),
    [hover, point] = useState(''),
    [error, warn] = useState('')
  const anchor = useRef<HTMLDivElement>(null)
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const panel = useId()
  function open(i: 0 | 1) {
    if (disabled) return
    if (!opened) {
      write(dates)
      setTime(times)
      warn('')
      point('')
    }
    const x = (opened ? draft[i] : dates[i]) || dates[0] || today()
    view(validDate(x) ? x : today())
    edit(i)
    toggle(true)
  }
  const close = () => {
    toggle(false)
    point('')
    warn('')
  }
  function apply([a, b]: Pair = draft, at = clock) {
    a = clean(a)
    b = clean(b)
    if (!validDate(a) || (!single && !validDate(b))) {
      warn('请填写有效日期，格式为 YYYY-MM-DD')
      return
    }
    if (timed) {
      a += ' ' + at[0]
      if (!single) b += ' ' + at[1]
      if (!validStamp(a, unit) || (!single && !validStamp(b, unit))) {
        warn('请补全时间')
        return
      }
    }
    if (!single && b < a) {
      warn('结束日期不能早于开始日期')
      return
    }
    if (start !== a || (!single && end !== b)) set(a, single ? '' : b)
    else onDismiss?.()
    close()
  }
  function select(d: string) {
    warn('')
    view(d)
    if (single) {
      write([d, ''])
      if (!timed) apply([d, ''])
      return
    }
    if (side === 0 || !draft[0]) {
      write([d, ''])
      edit(1)
    } else if (d < draft[0]) {
      write([d, ''])
      edit(1)
    } else {
      write([draft[0], d])
      if (!timed) apply([draft[0], d])
    }
  }
  function shift(n: number) {
    view(dayjs(base).add(n, 'month').format(fmt))
  }
  function change(i: 0 | 1, text: string) {
    const pair: Pair = [...draft]
    pair[i] = text
    write(pair)
    warn('')
    if (validDate(clean(text))) view(clean(text))
  }
  function input(i: 0 | 1) {
    const name = single ? label : label + (labels?.[i] || (i ? '结束' : '开始'))
    return (
      <input
        key={i}
        value={i ? end : start}
        readOnly
        aria-label={name}
        placeholder={single ? '请选择日期' : labels?.[i] || (i ? '结束日期' : '开始日期')}
        aria-haspopup="dialog"
        aria-expanded={opened}
        aria-controls={opened ? panel : undefined}
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation()
          open(i)
        }}
        onKeyDown={(e) => {
          if (['Enter', ' ', 'ArrowDown'].includes(e.key)) {
            e.preventDefault()
            open(i)
          } else if (e.key === 'Delete' && clearable) {
            set('', '')
            close()
          }
        }}
      />
    )
  }
  const quick = (a: string, b = a) => apply([a, b])
  function currentTime() {
    const now = new Date(Date.now() + 8 * 3600000)
    const t = half ? (now.getUTCHours() < 12 ? '上午' : '下午') : now.toISOString().slice(11, 16)
    apply([today(), today()], [t, t])
  }
  const timeControl = (i: 0 | 1) => {
    const name = single ? '指定时间' : i ? '结束时间' : '开始时间'
    const set = (v: string) => {
      const pair: Pair = [...clock]
      pair[i] = v
      setTime(pair)
      warn('')
    }
    return half ? (
      <Select label={name} options={['上午', '下午']} value={clock[i]} onChange={set} />
    ) : (
      <input
        aria-label={name}
        placeholder="选择时间"
        maxLength={5}
        value={clock[i]}
        onChange={(e) => set(e.currentTarget.value)}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            apply()
          }
        }}
      />
    )
  }
  return (
    <Pop.Root
      open={opened}
      onOpenChange={(v) => {
        if (v) open(0)
        else {
          close()
          onDismiss?.()
        }
      }}
    >
      <Pop.Anchor asChild>
        <div
          ref={anchor}
          className={'date-range' + (single ? ' date-single' : '')}
          data-disabled={disabled}
          data-open={opened}
          onClick={() => open(0)}
        >
          {input(0)}
          {!single && (
            <>
              <span>至</span>
              {input(1)}
            </>
          )}
          <button type="button" tabIndex={-1} aria-label={'打开' + label + '日历'} disabled={disabled}>
            {timed && single ? <I.Clock size={16} /> : <I.Calendar size={16} />}
          </button>
        </div>
      </Pop.Anchor>
      <Pop.Portal>
        <Pop.Content
          role="dialog"
          id={panel}
          aria-label={label + '日历'}
          className="flyout cal-panel"
          sideOffset={4}
          collisionPadding={8}
          align="start"
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            inputs.current[side]?.focus({ preventScroll: true })
            inputs.current[side]?.select()
          }}
          onInteractOutside={(e) => {
            if (anchor.current?.contains(e.target as Node)) e.preventDefault()
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            if (document.activeElement === document.body)
              anchor.current?.querySelector('input')?.focus({ preventScroll: true })
          }}
        >
          <div className="cal-edits">
            {([0, 1] as const).map((i) =>
              single && i ? null : (
                <input
                  key={i}
                  autoComplete="off"
                  ref={(el) => {
                    inputs.current[i] = el
                  }}
                  value={draft[i]}
                  className={i === side ? 'cal-focus' : ''}
                  aria-label={single ? '指定日期' : i ? '指定结束日期' : '指定开始日期'}
                  placeholder={single ? '选择日期' : i ? '结束日期' : '开始日期'}
                  maxLength={10}
                  onFocus={(e) => {
                    edit(i)
                    if (validDate(draft[i])) view(draft[i])
                    e.target.select()
                  }}
                  onChange={(e) => change(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      if (!single && !i && !draft[1]) inputs.current[1]?.focus()
                      else apply()
                    }
                    if (e.key === 'ArrowDown') {
                      e.preventDefault()
                      e.currentTarget
                        .closest('.cal-panel')
                        ?.querySelector<HTMLElement>('[data-day][tabindex="0"]')
                        ?.focus()
                    }
                  }}
                />
              ),
            )}
            {single && timed && timeControl(0)}
          </div>
          {!single && timed && (
            <div className="cal-edits">
              {timeControl(0)}
              {timeControl(1)}
            </div>
          )}
          <div className="cal-nav">
            <button type="button" aria-label="上一年" onClick={() => shift(-12)}>
              <I.CaretDoubleLeft />
            </button>
            <button type="button" aria-label="上个月" onClick={() => shift(-1)}>
              <I.CaretLeft />
            </button>
            <strong aria-live="polite">{dayjs(base).format('YYYY 年  M 月')}</strong>
            <button type="button" aria-label="下个月" onClick={() => shift(1)}>
              <I.CaretRight />
            </button>
            <button type="button" aria-label="下一年" onClick={() => shift(12)}>
              <I.CaretDoubleRight />
            </button>
          </div>
          <Month
            month={base}
            active={base}
            dates={draft}
            hover={!single && side === 1 ? hover : ''}
            point={point}
            onPick={select}
            onCursor={view}
          />
          {error && (
            <div className="cal-error" role="alert">
              {error}
            </div>
          )}
          <div className="cal-foot">
            {clearable && (
              <button
                type="button"
                onClick={() => {
                  set('', '')
                  close()
                }}
              >
                清空
              </button>
            )}
            {!single && (
              <button type="button" onClick={() => quick(today(), addDays(6))}>
                未来 7 天
              </button>
            )}
            <button type="button" className="push" onClick={timed ? currentTime : () => quick(today())}>
              {timed ? '此刻' : '今天'}
            </button>
            <button type="button" className="btn btn-plain btn-sm" onClick={() => apply()}>
              确定
            </button>
          </div>
        </Pop.Content>
      </Pop.Portal>
    </Pop.Root>
  )
}
export function DateField({
  label,
  value,
  onChange,
  disabled,
  clearable,
}: {
  label: string
  value: string
  onChange?: (date: string) => void
  disabled?: boolean
  clearable?: boolean
}) {
  return (
    <DateRange
      single
      label={label}
      start={value}
      end=""
      set={(date) => onChange?.(date)}
      disabled={disabled}
      clearable={clearable}
    />
  )
}
