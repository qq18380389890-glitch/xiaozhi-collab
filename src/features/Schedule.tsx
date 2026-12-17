import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import dayjs from 'dayjs'
import { app, openItem, useData } from '../store'
import {
  Button,
  Check,
  DateRange,
  Empty,
  Fold,
  HoursCell,
  IconButton,
  Popover,
  Select,
  Status,
  Tabs,
  cx,
} from '../components/ui'
import { ItemLink } from '../components/Issues'
import { RecoverSide } from '../components/Shell'
import { addDays, current, dateStr, diffDays, range, today, who } from '../domain/utils'
import type { Issue } from '../domain/types'
import { peakDailyHours } from '../domain/workload'
import * as I from '../icons'
const scales = ['周', '月', '季', '年'] as const
type Scale = (typeof scales)[number]
const presets: Record<Scale, { step: number; width: number; size: number }> = {
  周: { step: 1, width: 97, size: 14 },
  月: { step: 1, width: 64, size: 31 },
  季: { step: 7, width: 88, size: 15 },
  年: { step: 30, width: 101, size: 13 },
}
type Period = { start: string; end: string; text: string; off: boolean; now: boolean }
function periods(base: string, scale: Scale, count: number): Period[] {
  return Array.from({ length: count }, (_, j) => {
    const t = today(),
      s =
        scale === '年'
          ? dayjs(base).startOf('month').add(j, 'month')
          : dayjs(base).add(j * presets[scale].step, 'day')
    const start = s.format('YYYY-MM-DD'),
      end = (scale === '年' ? s.endOf('month') : s.add(presets[scale].step - 1, 'day')).format(
        'YYYY-MM-DD',
      )
    return {
      start,
      end,
      now: start <= t && end >= t,
      off: ['周', '月'].includes(scale) && [0, 6].includes(s.day()),
      text:
        scale === '年'
          ? s.format('YY 年 M 月')
          : scale === '季'
            ? s.format('M/D') + ' – ' + dayjs(end).format('M/D')
            : s.format('DD') + (scale === '周' ? ' ' + '日一二三四五六'[s.day()] : ''),
    }
  })
}
function position(date: string, cells: Period[], end = false) {
  const idx = cells.findIndex((c) => date <= c.end)
  if (idx === -1) return cells.length
  const cell = cells[idx]
  return (
    idx +
    Math.max(0, (diffDays(date, cell.start) + (end ? 1 : 0)) / (diffDays(cell.end, cell.start) + 1))
  )
}
function TimelineBar({ i, cells, actual }: { i: Issue; cells: Period[]; actual: boolean }) {
  const [delta, setDelta] = useState(0)
  const start = useRef<number | null>(null)
  const percent = (n: number) => (100 * n) / cells.length + '%'
  const positionStyle = (a: number, b: number, min: number) => ({
    left: 'calc(' + percent(a) + ' + 2px)',
    width: 'max(' + min + 'px, calc(' + percent(b - a) + ' - 4px))',
  })
  const a = position(i.start, cells),
    b = position(i.end, cells, true)
  const active = position(i.began || i.start, cells),
    end = position(i.finished || today(), cells, true)
  const drag = (e: PointerEvent<HTMLButtonElement>) => {
    if (start.current === null) return 0
    const column = (e.currentTarget.parentElement?.clientWidth || 1) / cells.length
    return Math.round((e.clientX - start.current) / column)
  }
  async function move(n: number) {
    if (!n) return
    const offset =
      cells[0].start.slice(-2) === '01' && diffDays(cells[0].end, cells[0].start) > 26
        ? dayjs(i.start).add(n, 'month').diff(dayjs(i.start), 'day')
        : n * (diffDays(cells[0].end, cells[0].start) + 1)
    await app().send(
      {
        type: 'patch',
        ids: [i.id],
        patch: { start: addDays(offset, i.start), end: addDays(offset, i.end) },
      },
      '排期已调整',
    )
  }
  return (
    <div className="timeline-bars">
      {b > a && (
        <button
          type="button"
          className={cx(
            'timeline-bar',
            i.status === '已完成' ? 'finished' : i.status === '待启动' ? 'waiting' : 'running',
          )}
          style={positionStyle(a + delta, b + delta, 16)}
          title={i.title + ' · ' + range(i.start, i.end) + ' · 拖动调整，回车查看详情'}
          aria-label={'调整排期 ' + i.title}
          onPointerDown={(e) => {
            if (e.button !== 0 || e.pointerType === 'touch') return
            start.current = e.clientX
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (start.current !== null) setDelta(drag(e))
          }}
          onPointerCancel={() => {
            start.current = null
            setDelta(0)
          }}
          onPointerUp={(e) => {
            if (start.current === null) return
            const n = drag(e)
            start.current = null
            setDelta(0)
            if (n) void move(n)
            else openItem(i)
          }}
          onClick={(e) => {
            if (
              e.detail === 0 ||
              ('pointerType' in e.nativeEvent && e.nativeEvent.pointerType === 'touch')
            )
              openItem(i)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault()
              void move(e.key === 'ArrowLeft' ? -1 : 1)
            }
          }}
        >
          <span className="ell">{i.title}</span>
          <small>
            {i.actual}H / {i.planned}H
          </small>
        </button>
      )}
      {actual && i.began && end > active && (
        <span
          className="actual-bar"
          style={positionStyle(active, end, 2)}
          title={'实际运行 ' + range(i.began, i.finished)}
        />
      )}
    </div>
  )
}
export function Timeline({
  items,
  grouped = true,
  from,
  until,
  onPeriod,
}: {
  items: Issue[]
  grouped?: boolean
  from?: string
  until?: string
  onPeriod?: (a: string, b: string) => void
}) {
  const w = useData()
  const [scale, setScale] = useState<Scale>(grouped ? '周' : '月')
  const [shift, setShift] = useState(0)
  const [focusTick, refocus] = useState(0)
  const [folded, setFolded] = useState<string[]>([])
  const [extra, setExtra] = useState(false)
  const [actual, setActual] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const { width, step, size } = presets[scale]
  const base = from || addDays(scale === '年' ? -96 : scale === '季' ? -35 : -5)
  const span =
    until && from
      ? scale === '年'
        ? 1 + dayjs(until).startOf('month').diff(dayjs(from).startOf('month'), 'month')
        : Math.ceil((1 + diffDays(until, from)) / step)
      : size
  const count = Math.min(132, Math.max(1, span))
  const periodStep = scale === '周' ? 7 : scale === '月' ? 30 : scale === '季' ? 91 : 365
  function moveWindow(n: number) {
    // The range may already include today while a narrow time grid is scrolled away.
    if (n === 0) refocus((key) => key + 1)
    if (onPeriod && from && until) {
      const start =
        n === 0 ? addDays(-Math.min(5, diffDays(until, from))) : addDays(n * periodStep, from)
      onPeriod(start, addDays(diffDays(until, from), start))
      setShift(0)
    } else change(scale, n === 0 ? 0 : shift + n * periodStep)
  }
  const cells = useMemo(() => periods(addDays(shift, base), scale, count), [base, scale, count, shift])
  const anchor = dayjs(cells[0].start)
  useLayoutEffect(() => {
    const el = scroll.current
    if (!el) return
    const todayIndex = cells.findIndex((c) => c.now)
    const fixed = el.querySelector('.time-fixed')?.clientWidth || 0
    const visible = el.clientWidth - fixed
    const column = (el.querySelector('.time-track')?.clientWidth || 0) / cells.length
    el.scrollLeft =
      todayIndex >= 0 && visible < (todayIndex + 1) * column
        ? Math.max(0, (todayIndex - Math.floor(Math.max(0, visible - column) / (2 * column))) * column)
        : 0
  }, [cells, focusTick])
  const change = (s: Scale, n: number) => {
    setScale(s)
    setShift(n)
    if (scroll.current) scroll.current.scrollLeft = 0
  }
  const groups = grouped
    ? w.members
        .filter((m) => items.some((i) => i.owner === m.id))
        .map((m) => ({ id: m.id, rows: items.filter((i) => i.owner === m.id) }))
    : [{ id: 'all', rows: items }]
  const grid = () =>
    cells.map((c) => (
      <span key={c.start} className={cx('time-cell', c.off && 'weekend', c.now && 'now')} />
    ))
  const calendarWidth = cells.length * width
  return (
    <div className={cx('timeline', grouped ? 'by-person' : 'by-task', extra && 'wide-info')}>
      <div className="timeline-controls">
        <span>
          {anchor.format('YYYY年M月')}
          {span > count && <small className="muted"> · 显示前 {count} 格，请切换粒度</small>}
        </span>
        <div className="row g4 push time-action">
          <Check checked={actual} onChange={setActual}>
            显示实际运行时间
          </Check>
          <Tabs kind="plain" items={scales} value={scale} set={(s) => change(s, 0)} label="时间粒度" />
          <span className="vline" />
          <IconButton small label="上一时段" icon={I.CaretLeft} onClick={() => moveWindow(-1)} />
          <Button small variant="text" onClick={() => moveWindow(0)}>
            今天
          </Button>
          <IconButton small label="下一时段" icon={I.CaretRight} onClick={() => moveWindow(1)} />
          <Popover
            align="end"
            width={290}
            content={
              <div className="col text-sm">
                <b>排期操作</b>
                <p>
                  点击色条查看详情。左右拖动色条，或聚焦后按方向键微调。周、月按天，季按周，年按月调整。
                </p>
                <p>同一人当天的计划工时超过 8 小时，汇总行会标红。实际运行时间用深色细条标识。</p>
              </div>
            }
          >
            <IconButton label="排期说明" icon={I.Info} small />
          </Popover>
          <IconButton
            className="time-extra"
            label="切换工时与日期列"
            icon={I.Gear}
            small
            onClick={() => setExtra(!extra)}
          />
        </div>
      </div>
      <div ref={scroll} className="timeline-scroll" tabIndex={0} aria-label="排期时间表">
        <div
          className="timeline-inner"
          style={{ width: 'calc(var(--fixed) + ' + calendarWidth + 'px)' }}
        >
          <div className="time-row time-header">
            <div className="time-fixed">
              {grouped ? (
                <button
                  type="button"
                  title="全部展开或收起"
                  onClick={() => setFolded(folded.length ? [] : groups.map((g) => g.id))}
                >
                  {folded.length ? <I.PlusSquare /> : <I.MinusSquare />}
                </button>
              ) : (
                <span>编号</span>
              )}
              <span>名称</span>
              {grouped ? (
                <>
                  <span>计划工时</span>
                  <span>实际工时</span>
                </>
              ) : (
                <>
                  <span>负责人</span>
                  <span>计划排期</span>
                </>
              )}
              <span>状态</span>
              {extra && <span>实际运行</span>}
            </div>
            <div className="time-track">
              {cells.map((c) => (
                <span className={cx('time-cell', c.now && 'now')} key={c.start} title={dateStr(c.start)}>
                  {c.text}
                </span>
              ))}
            </div>
          </div>
          <div className="time-row today-marker">
            <div className="time-fixed" />
            <div className="time-track">
              {cells.map((c) => (
                <span key={c.start} className={cx('time-cell', c.now && 'now')}>
                  {c.now && <b>今日</b>}
                </span>
              ))}
            </div>
          </div>
          {groups.map(({ id, rows }) => (
            <div key={id}>
              {grouped && (
                <div className="time-row group-row">
                  <div className="time-fixed">
                    <Fold
                      open={!folded.includes(id)}
                      toggle={() =>
                        setFolded((v) => (v.includes(id) ? v.filter((k) => k !== id) : [...v, id]))
                      }
                    >
                      {who(w, id)}
                    </Fold>
                    <small className="muted">{rows.length} 个任务</small>
                  </div>
                  <div className="time-track">
                    {cells.map((c) => {
                      const hours = peakDailyHours(rows, c.start, c.end)
                      return (
                        <span
                          key={c.start}
                          className={cx('time-cell', c.now && 'now')}
                          title={c.text + ' · 单日最高计划 ' + hours.toFixed(1) + ' 小时'}
                        >
                          <i className={cx('load-line', hours > 8 && 'over')} />
                        </span>
                      )
                    })}
                  </div>
                </div>
              )}
              {!folded.includes(id) &&
                rows.map((i, n) => (
                  <div key={i.id} className="time-row">
                    <div className="time-fixed">
                      <span>{grouped ? n + 1 : i.id}</span>
                      <div className="row g4">
                        <ItemLink issue={i} />
                        {grouped && <small className="ell muted push">{current(i)?.name}</small>}
                      </div>
                      {grouped ? (
                        (['planned', 'actual'] as const).map((k) => (
                          <span key={k}>
                            <HoursCell
                              value={i[k]}
                              onSave={async (x) =>
                                !!(await app().send(
                                  { type: 'patch', ids: [i.id], patch: { [k]: x } },
                                  '工时已保存',
                                ))
                              }
                            />
                          </span>
                        ))
                      ) : (
                        <>
                          <span>{who(w, i.owner)}</span>
                          <span>{range(i.start, i.end)}</span>
                        </>
                      )}
                      <span>
                        <Status value={i.status} />
                      </span>
                      {extra && <span>{range(i.began, i.finished)}</span>}
                    </div>
                    <div className="time-track">
                      {grid()}
                      <TimelineBar i={i} cells={cells} actual={actual} />
                    </div>
                  </div>
                ))}
            </div>
          ))}
        </div>
        {!items.length && <Empty title="当前筛选下没有排期" />}
      </div>
    </div>
  )
}
export function Schedule({ mine }: { mine?: Issue[] }) {
  const data = useData()
  const [people, setPeople] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const [[from, to], setRange] = useState([addDays(-5), addDays(20)])
  const filtered = (mine || data.items.filter((i) => i.kind === '任务')).filter(
    (i) =>
      (!people.length || people.includes(i.owner)) &&
      (!status || i.status === status) &&
      (!from || i.end >= from) &&
      (!to || i.start <= to),
  )
  return (
    <section className={cx('panel content-panel schedule-page', !!mine && 'personal-calendar')}>
      <div className="schedule-tools">
        {mine ? (
          <div className="row">
            <RecoverSide />
            <h1>我的排期</h1>
          </div>
        ) : (
          <div className="row">
            <span>人员</span>
            <Popover
              width={275}
              content={
                <div className="col g12">
                  <div className="between">
                    <b>选择人员</b>
                    <Button small variant="link" onClick={() => setPeople([])}>
                      选择全部
                    </Button>
                  </div>
                  {data.members
                    .filter((m) => !m.removed)
                    .map((m) => (
                      <Check
                        key={m.id}
                        checked={people.includes(m.id)}
                        onChange={(on) =>
                          setPeople(on ? [...people, m.id] : people.filter((id) => id !== m.id))
                        }
                      >
                        {m.name}
                        <small className="muted">{m.group}</small>
                      </Check>
                    ))}
                </div>
              }
            >
              <button type="button" className="people-select">
                <span className="ell">
                  {people.length
                    ? people
                        .slice(0, 2)
                        .map((id) => who(data, id))
                        .join('、')
                    : '全部人员'}
                </span>
                {people.length > 2 && <span className="chip">+{people.length - 2}</span>}
                <I.UserPlus className="push" size={16} />
              </button>
            </Popover>
          </div>
        )}
        <div className="row">
          <span>状态</span>
          <Select
            label="按状态筛选排期"
            value={status}
            onChange={setStatus}
            options={[{ value: '', label: '全部状态' }, '待启动', '进行中', '已完成']}
          />
        </div>
        <div className="row time-range">
          <span>时间</span>
          <DateRange start={from} end={to} set={(a, b) => setRange([a, b])} />
        </div>
        <Button
          small
          variant="text"
          icon={I.ArrowCounterClockwise}
          onClick={() => {
            setRange([addDays(-5), addDays(20)])
            setPeople([])
            setStatus('')
          }}
        >
          重置
        </Button>
      </div>
      {from && to && from > to ? (
        <div className="form-alert" role="alert">
          结束日期不能早于开始日期
        </div>
      ) : (
        <Timeline
          items={filtered}
          from={from}
          until={to}
          onPeriod={(a, b) => setRange([a, b])}
          grouped={!mine}
        />
      )}
    </section>
  )
}
