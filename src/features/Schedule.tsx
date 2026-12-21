import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { app, openItem, useData } from '../store'
import {
  Button,
  Check,
  Confirm,
  Empty,
  HoursCell,
  IconButton,
  Person,
  Status,
  Tabs,
  cx,
} from '../components/ui'
import { RecoverSide } from '../components/Shell'
import { addDays, dateStr, diffDays, range, today, who } from '../domain/utils'
import { type Issue, me } from '../domain/types'
import { peakDailyHours, peakConcurrent, planningHours } from '../domain/workload'
import {
  ganttRows,
  planningRows,
  monthCaption,
  periods,
  presets,
  scales,
  type Period,
  type Plan,
  type Scale,
} from '../domain/timeline'
import * as I from '../icons'
import {
  FilterButton,
  ScheduleFields,
  defaultControls,
  initialDates,
  ScheduleLegend,
  ScheduleOptions,
  type ScheduleFilter,
} from './ScheduleFilters'
import { PlanBar, savePlan } from './PlanBar'

const swap = (values: string[], key: string) =>
  values.includes(key) ? values.filter((x) => x !== key) : [...values, key]
function LoadLine({ rows, cells, hours }: { rows: Plan[]; cells: Period[]; hours: boolean }) {
  const dated = rows.filter((r) => !r.unplanned)
  return (
    <div className="time-track">
      {cells.map((c) => {
        const peak = peakDailyHours(dated, c.start, c.end)
        const active = dated.filter((r) => r.start <= c.end && r.end >= c.start)
        const count = active.length
        const load = hours ? peak : peakConcurrent(active, c.start, c.end)
        const info =
          c.text +
          ' · ' +
          count +
          ' 个工单 · 单日最高计划 ' +
          Number(peak.toFixed(1)) +
          ' 小时' +
          (hours ? ' / 可排 ' + planningHours + ' 小时' : '')
        return (
          <span key={c.start} className={cx('time-cell', c.now && 'now')} data-tip={info}>
            <i
              className={cx(
                'load-line',
                load > 0 && 'occupied',
                load > (hours ? planningHours : 1)
                  ? 'over'
                  : load === (hours ? planningHours : 1) && 'busy',
              )}
            >
              {hours && count > 0 && (
                <span>
                  {peak.toFixed(1)}/{planningHours}
                </span>
              )}
            </i>
          </span>
        )
      })}
    </div>
  )
}
function PipelineLoad({ tasks, cells }: { tasks: Issue[]; cells: Period[] }) {
  return (
    <div className="time-track pipeline-load">
      {cells.map((c) => {
        const count = tasks.filter(
          (task) => !task.unscheduled && task.start <= c.end && task.end >= c.start,
        ).length
        return (
          <span
            key={c.start}
            className={cx('time-cell', c.now && 'now')}
            data-tip={c.text + ' · ' + count + ' 个下发任务'}
          >
            <i className={cx('load-line', count > 0 && 'over')} />
          </span>
        )
      })}
    </div>
  )
}

function CalendarLine({ cells, plan, leave }: { cells: Period[]; plan: Plan; leave?: string[] }) {
  const [entry, setEntry] = useState('')
  const free = cells.filter(
    (c) =>
      !leave?.some((date) => date >= c.start && date <= c.end) &&
      (plan.unplanned || plan.start > c.end || plan.end < c.start),
  )
  const active = plan.unplanned
    ? free.find((c) => c.start === entry) || free.find((c) => c.now) || free[0]
    : undefined
  function assign(date: string) {
    void savePlan(plan, {
      start: date,
      end: plan.unplanned ? date : addDays(diffDays(plan.end, plan.start), date),
    })
  }
  return (
    <>
      {cells.map((c) => {
        const holiday = leave?.some((date) => date >= c.start && date <= c.end)
        const editable = !holiday && (plan.unplanned || plan.start > c.end || plan.end < c.start)
        const tip = (plan.unplanned ? '添加排期' : '移至') + ' ' + c.start
        return (
          <div
            key={c.start}
            className={cx('time-cell', c.off && 'weekend', holiday && 'leave', c.now && 'now')}
            data-tip={holiday ? '请假' : undefined}
          >
            {editable &&
              (plan.unplanned ? (
                <button
                  type="button"
                  className="add-slot"
                  aria-label={'将' + (plan.work?.name || plan.title) + '排到' + c.start}
                  tabIndex={active === c ? 0 : -1}
                  onClick={() => assign(c.start)}
                  data-tip={tip}
                  data-date={c.start}
                  onKeyDown={(e) => {
                    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
                    e.preventDefault()
                    const target = free[free.indexOf(c) + (e.key === 'ArrowLeft' ? -1 : 1)]
                    if (target) {
                      setEntry(target.start)
                      e.currentTarget
                        .closest('.time-track')
                        ?.querySelector<HTMLElement>('[data-date="' + target.start + '"]')
                        ?.focus()
                    }
                  }}
                />
              ) : (
                <span className="add-slot" data-tip={tip} onClick={() => assign(c.start)} aria-hidden />
              ))}
          </div>
        )
      })}
    </>
  )
}
type TimelineProps = {
  items: Issue[]
  grouped?: boolean
  filters?: ScheduleFilter
  mine?: boolean
  onPeriod?: (a: string, b: string) => void
  showActual?: boolean
  expand?: boolean
  headers?: string[]
}
export function Timeline({
  items,
  grouped = true,
  filters,
  mine,
  onPeriod,
  showActual = false,
  expand = false,
  headers,
}: TimelineProps) {
  const data = useData()
  const [removing, remove] = useState<Plan>()
  const [scale, setScale] = useState<Scale>(grouped && !mine ? '周' : '月')
  const [cursor, setCursor] = useState(today()),
    [tick, bump] = useState(0),
    [folded, fold] = useState<string[]>([]),
    [collapseAll, setCollapsed] = useState<boolean | undefined>(),
    [personOverride, foldPerson] = useState<Record<string, boolean>>({}),
    [full, more] = useState<string[]>([]),
    [openSteps, steps] = useState<string[]>([]),
    [selected, focus] = useState('')
  const [controls, configure] = useState(defaultControls),
    [pendingOnly, togglePending] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const { width, advance, marker } = presets[scale]
  const from = filters?.from,
    until = filters?.to
  const anchor = from && until && cursor >= from && cursor <= until ? cursor : from || cursor
  const showCurrent = from && until && from <= today() && today() <= until
  const lead = scale === '年' ? 335 : scale === '季' ? 35 : scale === '月' ? 10 : 5
  const start = (scale === '周' && from) || addDays(-lead, showCurrent ? today() : anchor)
  const finish = until || addDays(22, cursor)
  const cells = useMemo(() => periods(start, finish, scale), [start, finish, scale])
  const [windowRange, setWindowRange] = useState({ left: 0, right: cells.length })
  const go = (date: string) => {
    setCursor(date)
    if (onPeriod && from && until) {
      const length = diffDays(until, from)
      const first = addDays(-Math.min(5, length), date)
      onPeriod(first, addDays(length, first))
    }
    bump((x) => x + 1)
  }
  function move(n: number) {
    if (n === 0) {
      go(today())
      return
    }
    if (onPeriod && from && until) {
      const a = addDays(n * advance, from),
        b = addDays(n * advance, until)
      onPeriod(a, b)
      setCursor(addDays(Math.min(5, diffDays(b, a)), a))
      bump((x) => x + 1)
    } else go(addDays(n * advance, cursor))
  }
  useLayoutEffect(() => {
    const el = scroll.current
    if (!el) return
    const column = el.querySelector<HTMLElement>('.time-fixed')
    const track = el.querySelector<HTMLElement>('.time-track')
    if (!column || !track) return
    let span = 0,
      unit = width,
      previous = -1
    const measureTrack = () => {
      const x = Math.max(0, el.scrollLeft)
      if (x === previous) return
      previous = x
      el.style.setProperty('--window-x', x + 'px')
      const left = Math.floor((x / unit) * 4) / 4,
        right = Math.ceil(((x + span) / unit) * 4) / 4
      setWindowRange((old) => (old.left === left && old.right === right ? old : { left, right }))
    }
    const fit = () => {
      const w = el.clientWidth - column.offsetWidth
      if (w <= 0 || span === w) return
      span = w
      unit = track.clientWidth / cells.length || width
      const now = cells.findIndex((c) => c.now)
      el.style.setProperty('--window-size', w + 'px')
      el.scrollLeft =
        now >= 0 && w < (now + 1) * unit
          ? Math.max(0, (now - Math.floor(Math.max(0, w - unit) / (2 * unit))) * unit)
          : 0
      previous = -1
      measureTrack()
    }
    el.scrollLeft = 0
    fit()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(fit)
    observer?.observe(el)
    observer?.observe(column)
    el.addEventListener('scroll', measureTrack, { passive: true })
    return () => {
      observer?.disconnect()
      el.removeEventListener('scroll', measureTrack)
    }
  }, [cells, tick, width])
  function locate(date: string) {
    const el = scroll.current
    const at = cells.findIndex((c) => c.start <= date && date <= c.end)
    if (!el || at < 0) return go(date)
    const w = el.clientWidth - (el.querySelector('.time-fixed')?.clientWidth || 0)
    const unit = (el.querySelector('.time-track')?.clientWidth || 0) / cells.length
    el.scrollLeft = Math.round((at + 0.5) * unit - w / 2)
  }
  const members = data.members.filter(
    (m) =>
      !m.removed &&
      (mine
        ? m.id === me
        : !filters?.people.length ||
          filters.people.some((id) => id === m.id || id === 'group:' + m.group)),
  )
  const expanded = openSteps
  const collapsed =
    expand || grouped ? folded : data.items.map((i) => i.id).filter((id) => !folded.includes(id))
  const plans = grouped
    ? planningRows(items).filter(
        (t) =>
          (!filters?.status || t.status === filters.status) &&
          (pendingOnly
            ? t.unplanned
            : !t.unplanned && (!from || t.end >= from) && (!until || t.start <= until)),
      )
    : ganttRows(items, expanded, collapsed, data.items)
  if (grouped) plans.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
  const hasRows = plans.some((p) => members.some((m) => m.id === p.owner))
  const groups = grouped
    ? members
        .map((m) => ({ id: m.id, rows: plans.filter((t) => t.owner === m.id), leave: m.leave }))
        .filter((g) => hasRows && (g.rows.length || !!filters?.people.includes(g.id)))
    : [{ id: 'all', rows: plans, leave: undefined }]
  const cols = grouped
    ? ([
        ['', 48],
        ['名称', 344],
        ['计划工时', 91],
        ['实际工时', 91],
        ['状态', 82],
      ] as const)
    : (
        [
          ['编号', 86],
          ['名称', 310],
          ['负责人', 148],
          ['状态', 88],
          ['计划排期', 210],
          ['实际运行', 210],
        ] as const
      )
        .filter(([name], n) => n < 2 || !headers || headers.includes(name))
        .sort(([a], [b]) => {
          if (!headers) return 0
          const list = ['编号', '名称', ...headers]
          return list.indexOf(a) - list.indexOf(b)
        })
  const style = {
    '--cols': cols.map(([, width]) => width + 'px').join(' '),
    '--task-md': cols
      .filter(([name]) => !['计划排期', '实际运行'].includes(name))
      .map(([name]) =>
        name === '名称'
          ? 'minmax(0, 1fr)'
          : name === '负责人'
            ? 'min(112px, 11cqw)'
            : name === '编号'
              ? '80px'
              : '78px',
      )
      .join(' '),
    '--fixed': cols.reduce((s, c) => s + c[1], 0) + 'px',
  } as CSSProperties
  const caption = monthCaption(scale, cells[Math.floor(windowRange.left)]?.start || cells[0].start)
  const periodsWidth = width * cells.length
  const collapsedGroups = groups
    .filter((g, k) => {
      const compact = collapseAll ?? (k >= 2 && !pendingOnly && !filters?.status)
      return personOverride[g.id] ?? compact
    })
    .map((g) => g.id)
  const allFolded = groups.length > 0 && groups.length === collapsedGroups.length
  const rangeLimit = !!until && cells.at(-1)!.end < until
  return (
    <div className={cx('timeline', grouped ? 'by-person' : 'by-task')} style={style}>
      <div className="timeline-actions" role="group" aria-label="排期视图控制">
        {grouped && (
          <button
            type="button"
            role="switch"
            aria-checked={pendingOnly}
            className="toggle-switch"
            onClick={() => {
              togglePending(!pendingOnly)
              foldPerson({})
              setCollapsed(undefined)
            }}
          >
            <i />
            未排期工单
          </button>
        )}
        <Tabs
          kind="plain"
          items={scales}
          value={scale}
          set={(s) => {
            setScale(s)
            bump((v) => v + 1)
          }}
          label="时间粒度"
        />
        <span className="vline" />
        <IconButton small label="上一时段" icon={I.CaretLeft} onClick={() => move(-1)} />
        <Button small variant="text" onClick={() => move(0)}>
          今天
        </Button>
        <IconButton small label="下一时段" icon={I.CaretRight} onClick={() => move(1)} />
        <ScheduleLegend grouped={grouped} />
        {grouped && <ScheduleOptions value={controls} set={configure} />}
      </div>
      <div ref={scroll} className="timeline-scroll" tabIndex={0} aria-label="排期时间表">
        <div className="timeline-inner" style={{ width: 'calc(var(--fixed) + ' + periodsWidth + 'px)' }}>
          <div className="time-row time-header">
            <div className="time-fixed">
              {cols.map(([title]) =>
                title ? (
                  <span key={title} className={'time-col-' + title}>
                    {title}
                    {grouped && title === '状态' && <I.Info size={12} aria-label="工单状态" />}
                  </span>
                ) : (
                  <button
                    key="fold"
                    type="button"
                    aria-label={allFolded ? '全部展开' : '全部收起'}
                    disabled={!groups.length}
                    onClick={() => {
                      foldPerson({})
                      setCollapsed(!allFolded)
                    }}
                  >
                    {allFolded ? <I.PlusSquare /> : <I.MinusSquare />}
                  </button>
                ),
              )}
            </div>
            <div className="time-track">
              <div className="timeline-month">
                {caption}
                {rangeLimit && <small> · 仅显示至 {cells.at(-1)!.end}，可切换粒度</small>}
              </div>
              {cells.map((c, j) => (
                <span
                  key={c.start}
                  className={cx('time-cell', c.now && 'now')}
                  data-tip={dateStr(c.start)}
                >
                  {scale === '年' && j > 0 && c.start.endsWith('01-01') && (
                    <small className="new-year">{c.start.slice(0, 4)}年</small>
                  )}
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
                  {c.now && <b>{marker}</b>}
                </span>
              ))}
            </div>
          </div>
          {groups.map(({ id, rows, leave }) => (
            <div className="time-section" key={id}>
              {grouped && (
                <div className="time-row group-row">
                  <div className="time-fixed">
                    <button
                      type="button"
                      className="group-toggle"
                      aria-expanded={!collapsedGroups.includes(id)}
                      onClick={() =>
                        foldPerson({ ...personOverride, [id]: !collapsedGroups.includes(id) })
                      }
                    >
                      {collapsedGroups.includes(id) ? (
                        <I.CaretCircleRight size={16} />
                      ) : (
                        <I.CaretCircleDown size={16} />
                      )}
                      <span className="ell">
                        {who(data, id)}
                        {mine && '（' + data.members.find((m) => m.id === id)?.dept + '）'}
                      </span>
                      <span className={cx('push', rows.length ? 'muted' : 'no-work')}>
                        {rows.length ? rows.length + '个工单' : '暂无工单'}
                      </span>
                    </button>
                  </div>
                  <LoadLine rows={rows} cells={cells} hours={controls.occupancy === '工时'} />
                </div>
              )}
              {(!grouped || !collapsedGroups.includes(id)) &&
                (grouped && !full.includes(id) ? rows.slice(0, 10) : rows).map((p, j) => {
                  const { issue, work, groupTasks } = p
                  const hasChildren =
                    !!groupTasks || (!grouped && !work && items.some((i) => i.parent === issue.id))
                  const shut = collapsed.includes(issue.id)
                  const TreeIcon = groupTasks
                    ? shut
                      ? I.CaretCircleRight
                      : I.CaretCircleDown
                    : shut
                      ? I.CaretRight
                      : I.CaretDown
                  return (
                    <div
                      key={p.key}
                      className={cx(
                        'time-row line-item',
                        selected === p.key && 'line-selected',
                        !grouped && work && 'time-nested',
                      )}
                    >
                      <div className="time-fixed">
                        {cols.map(([name]) => {
                          const k = name === '计划工时' ? 'planned' : 'actual'
                          return (
                            <div key={name} className={'time-col-' + name}>
                              {name === '' ? (
                                j + 1
                              ) : name === '编号' ? (
                                work?.id || issue.id
                              ) : name === '名称' ? (
                                <div className="schedule-name" style={{ paddingLeft: p.level * 18 }}>
                                  {hasChildren && (
                                    <button
                                      type="button"
                                      className="tree-toggle"
                                      onClick={() => fold(swap(folded, issue.id))}
                                      aria-label={
                                        groupTasks
                                          ? (shut ? '展开管线 ' : '收起管线 ') + issue.id
                                          : '展开或折叠子任务 ' + issue.id
                                      }
                                      aria-expanded={!shut}
                                    >
                                      <TreeIcon
                                        weight={groupTasks ? 'regular' : 'fill'}
                                        size={groupTasks ? 16 : 13}
                                      />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="table-link ell"
                                    data-tip={grouped || !work ? p.title : work.name}
                                    onClick={() => openItem(issue, work)}
                                  >
                                    {grouped || !work ? p.title : work.name}
                                  </button>
                                  {!grouped && !work && !groupTasks && !!issue.tickets.length && (
                                    <button
                                      type="button"
                                      className="tree-toggle push"
                                      aria-label={'展开或折叠工单 ' + issue.id}
                                      onClick={() => steps(swap(openSteps, issue.id))}
                                    >
                                      {expanded.includes(issue.id) ? (
                                        <I.MinusSquare />
                                      ) : (
                                        <I.PlusSquare />
                                      )}
                                    </button>
                                  )}
                                  {work && !work.began && !work.finished && !p.unplanned && (
                                    <IconButton
                                      small
                                      icon={I.CalendarMinus}
                                      className="clear-slot"
                                      label={'取消排期 ' + work.id}
                                      onClick={() => remove(p)}
                                    />
                                  )}
                                  {grouped && controls.ownership && work && (
                                    <small className="ell push" data-tip={work.name}>
                                      {work.name}
                                    </small>
                                  )}
                                </div>
                              ) : name === '状态' ? (
                                <Status value={p.status} />
                              ) : name === '负责人' ? (
                                <Person id={p.owner} size={24} />
                              ) : name === '计划排期' ? (
                                p.unplanned ? (
                                  '未排期'
                                ) : (
                                  range(p.start, p.end)
                                )
                              ) : name === '实际运行' ? (
                                range(p.began, p.finished)
                              ) : (
                                <HoursCell
                                  value={p[k]}
                                  label={name + ' ' + (work?.id || issue.id)}
                                  onSave={(v) => savePlan(p, { [k]: v }, '工时已保存')}
                                />
                              )}
                            </div>
                          )
                        })}
                      </div>
                      {groupTasks ? (
                        <PipelineLoad tasks={groupTasks} cells={cells} />
                      ) : (
                        <div className="time-track">
                          <CalendarLine cells={cells} plan={p} leave={leave} />
                          <PlanBar
                            plan={p}
                            cells={cells}
                            scale={scale}
                            actual={showActual}
                            ownership={controls.ownership}
                            showHours={controls.timing === '工时'}
                            selected={selected === p.key}
                            focus={() => focus(p.key)}
                            view={windowRange}
                            jump={locate}
                          />
                        </div>
                      )}
                    </div>
                  )
                })}
              {grouped && !collapsedGroups.includes(id) && rows.length > 10 && (
                <div className="time-row schedule-more">
                  <div className="time-fixed">
                    <button
                      type="button"
                      className="group-toggle"
                      aria-expanded={full.includes(id)}
                      aria-label={
                        (full.includes(id) ? '收起' : '展开更多') + ' ' + who(data, id) + '的工单'
                      }
                      onClick={() => more(swap(full, id))}
                    >
                      {full.includes(id) ? '收起' : '展开更多'}
                    </button>
                  </div>
                  <div className="time-track">
                    {cells.map((c) => (
                      <span key={c.start} className={cx('time-cell', c.now && 'now')} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        {removing && (
          <Confirm
            title="取消工单排期"
            label="取消排期"
            onClose={() => remove(undefined)}
            onConfirm={async () => {
              if (
                removing.work &&
                (await app().send(
                  {
                    type: 'ticket',
                    id: removing.issue.id,
                    ticket: removing.work.id,
                    patch: { unscheduled: true },
                  },
                  '已移至未排期工单',
                ))
              )
                remove(undefined)
            }}
          >
            取消「{removing.title} · {removing.work?.name}
            」的计划排期？工单和工时会保留，可在“未排期工单”中重新安排。
          </Confirm>
        )}
        {!groups.some((g) => g.rows.length) && (
          <Empty data-tip={grouped ? (pendingOnly ? '暂无未排期工单' : '暂无人员排期') : '暂无任务'} />
        )}
      </div>
    </div>
  )
}
export function Schedule({ mine }: { mine?: Issue[] }) {
  const data = useData()
  const items = mine || data.items.filter((i) => i.kind === '任务')
  const [filters, set] = useState<ScheduleFilter>(() => ({
    status: '',
    people: mine
      ? [me]
      : data.members
          .filter((m) => !m.removed && items.some((i) => i.tickets.some((t) => t.owner === m.id)))
          .map((m) => m.id),
    ...initialDates(),
  }))
  const [actual, show] = useState(!!mine)
  const tools = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState(false)
  useLayoutEffect(() => {
    const el = tools.current
    if (!el) return
    // Measure the toolbar, since toggling a sidebar also changes the space available.
    // Unmount the unused controls so their portals cannot outlive a hidden trigger.
    function fit() {
      const width = el?.getBoundingClientRect().width
      if (width) setCompact(width <= 1260)
    }
    fit()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', fit)
      return () => window.removeEventListener('resize', fit)
    }
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return (
    <section className={cx('panel content-panel schedule-page', mine && 'personal-calendar')}>
      <div className="schedule-tools" ref={tools}>
        {mine && <RecoverSide />}
        {compact ? (
          <FilterButton filters={filters} mine={!!mine} set={set} />
        ) : (
          <div className="schedule-wide">
            <ScheduleFields filters={filters} mine={!!mine} set={set} />
          </div>
        )}
        <Check checked={actual} onChange={show}>
          显示实际运行时间
        </Check>
      </div>
      <Timeline
        items={items}
        filters={filters}
        onPeriod={(from, to) => set({ ...filters, from, to })}
        mine={!!mine}
        showActual={actual}
      />
    </section>
  )
}
