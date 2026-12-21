import { useRef, useState, type PointerEvent } from 'react'
import { app, openItem } from '../store'
import { cx } from '../components/ui'
import { diffDays, range, today } from '../domain/utils'
import {
  position,
  presets,
  shiftPlan,
  type Period,
  type Scale,
  type Plan,
  type DragMode,
} from '../domain/timeline'
import * as I from '../icons'

export async function savePlan(
  row: Plan,
  patch: { start?: string; end?: string; planned?: number; actual?: number },
  message = '排期已调整',
) {
  const { issue, work } = row
  return !!(await app().send(
    work
      ? { type: 'ticket', id: issue.id, ticket: work.id, patch }
      : { type: 'patch', ids: [issue.id], patch },
    message,
  ))
}
type BarProps = {
  plan: Plan
  cells: Period[]
  scale: Scale
  actual: boolean
  showHours: boolean
  ownership: boolean
  selected: boolean
  focus: () => void
  view: { left: number; right: number }
  jump: (date: string) => void
}
export function PlanBar({
  plan: i,
  cells,
  scale,
  actual,
  showHours,
  ownership,
  selected,
  focus,
  jump,
  view,
}: BarProps) {
  const [offset, shift] = useState(0)
  const drag = useRef<{ x: number; mode: DragMode } | undefined>(undefined),
    mode = useRef<DragMode>('move')
  const delta = (e: PointerEvent<HTMLButtonElement>) => {
    const width = (e.currentTarget.parentElement?.clientWidth || 1) / cells.length
    return drag.current ? Math.round((e.clientX - drag.current.x) / width) : 0
  }
  const { start, end } = offset ? shiftPlan(i, scale, offset, mode.current) : i
  const percent = (n: number) => (100 * n) / cells.length + '%'
  const left = position(start, cells),
    right = position(end, cells, true)
  const real = position(i.began || start, cells),
    finished = position(i.finished || today(), cells, true)
  const px = (right - left) * presets[scale].width
  const done = i.status === '已完成'
  const title =
    ownership && i.work
      ? '（【' + i.issue.type + '】' + i.title + '）' + i.work.name
      : i.work?.name || i.title
  const hours = showHours
    ? i.began || i.actual
      ? i.actual + 'H/' + i.planned + 'H'
      : '–'
    : 1 + diffDays(end, start) + 'D'
  const outRight = right > view.right || end > cells.at(-1)!.end,
    outLeft = left < view.left || start < cells[0].start
  // The scroll window is measured in quarter cells. Reserve its rounding error as
  // well as space for the sticky jump buttons before placing text on the bar.
  const unit = presets[scale].width
  const room =
    (Math.min(right, view.right) - Math.max(left, view.left)) * unit -
    (Number(outLeft) + Number(outRight)) * (44 + unit / 4)
  const outside = !outRight && room < Math.min(560, 70 + title.length * 12)
  const innerValue = room > (showHours ? 74 : 32)
  const label = !outside && room > 32
  async function move(n: number, edge: DragMode) {
    if (n) await savePlan(i, shiftPlan(i, scale, n, edge))
  }
  function release(e: PointerEvent<HTMLButtonElement>) {
    if (!drag.current) return
    const n = delta(e),
      edge = drag.current.mode
    drag.current = undefined
    shift(0)
    if (n) void move(n, edge)
    else if (edge === 'move') openItem(i.issue, i.work)
  }
  if (i.unplanned) return null
  return (
    <div className="timeline-bars">
      {right > left && (
        <button
          type="button"
          className={cx(
            'timeline-bar',
            done
              ? 'finished'
              : i.status === '待启动'
                ? 'waiting'
                : i.status === '未开始'
                  ? 'inactive'
                  : 'running',
            selected && 'picked',
            !!offset && 'dragging',
            px < 21 && 'needle',
          )}
          style={{
            left: 'calc(' + percent(left) + ' + 2px)',
            width: 'max(4px,calc(' + percent(right - left) + ' - 4px))',
            paddingLeft:
              label && outLeft ? 'calc(var(--window-x, 0px) + 44px - ' + percent(left) + ')' : undefined,
            paddingRight:
              label && outRight
                ? 'calc(' + percent(right) + ' - var(--window-x, 0px) - var(--window-size, 100%) + 44px)'
                : undefined,
          }}
          aria-label={'调整排期 ' + i.title + (i.work ? ' ' + i.work.name : '')}
          data-tip={title + ' · ' + range(start, end) + ' · ' + hours}
          onPointerDown={(e) => {
            if (e.button !== 0 || e.pointerType === 'touch') return
            const side = (e.target as HTMLElement).dataset.edge
            mode.current = side === 'start' || side === 'end' ? side : 'move'
            drag.current = { x: e.clientX, mode: mode.current }
            focus()
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (drag.current) shift(delta(e))
          }}
          onPointerCancel={() => {
            drag.current = undefined
            shift(0)
          }}
          onPointerUp={release}
          onClick={(e) => {
            if (
              e.detail === 0 ||
              ('pointerType' in e.nativeEvent && e.nativeEvent.pointerType === 'touch')
            )
              openItem(i.issue, i.work)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && drag.current) {
              drag.current = undefined
              shift(0)
              e.stopPropagation()
            }
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault()
              void move(e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey ? 'end' : e.altKey ? 'start' : 'move')
            }
          }}
        >
          <span data-edge="start" className="bar-handle" />
          {label && <span className="ell">{title}</span>}
          {innerValue && <small>{hours}</small>}
          <span data-edge="end" className="bar-handle" />
        </button>
      )}
      {outside && right > left && right > view.left && (
        <button
          type="button"
          className="bar-outside ell"
          data-tip={title}
          style={{
            left: outLeft
              ? 'max(calc(' + percent(right) + ' + 3px), calc(var(--window-x, 0px) + 44px))'
              : 'calc(' + percent(right) + ' + 3px)',
          }}
          onClick={() => openItem(i.issue, i.work)}
        >
          {title}
        </button>
      )}
      {actual && i.began && finished > real && (
        <span
          className={cx('actual-bar', done && 'ended')}
          style={{ left: percent(real), width: percent(finished - real) }}
          data-tip={'实际运行 ' + range(i.began, i.finished)}
        />
      )}
      {([outLeft, outRight] as const).map((outside, side) =>
        outside && !offset ? (
          <button
            type="button"
            key={side}
            className={cx('bar-jump', !side && 'jump-left')}
            aria-label={'定位' + title + (side ? '结束日期' : '开始日期')}
            data-tip={side ? '定位结束日期 ' + end : '定位开始日期 ' + start}
            onClick={() => jump(side ? end : start)}
          >
            {side ? <I.ArrowRight /> : <I.ArrowLeft />}
          </button>
        ) : null,
      )}
      {!!offset && (
        <span className="bar-dates" style={{ left: percent(left) }}>
          {range(start, end)}
        </span>
      )}
    </div>
  )
}
