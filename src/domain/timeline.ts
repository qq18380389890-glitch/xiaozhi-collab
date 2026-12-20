import dayjs from 'dayjs'
import type { Issue, Ticket } from './types'
import { addDays, isSet, diffDays, ticketStatus, today } from './utils'

export const scales = ['周', '月', '季', '年'] as const
export type Scale = (typeof scales)[number]
export const presets: Record<
  Scale,
  { width: number; step: number; length: number; advance: number; marker: string }
> = {
  周: { width: 97, step: 1, length: 14, advance: 7, marker: '今日' },
  月: { width: 65, step: 1, length: 31, advance: 30, marker: '今日' },
  季: { width: 97, step: 7, length: 14, advance: 91, marker: '本周' },
  年: { width: 49, step: 30, length: 24, advance: 365, marker: '本月' },
}
export type Period = { start: string; end: string; text: string; off: boolean; now: boolean }
export function periods(from: string, until: string, scale: Scale): Period[] {
  const { step, length } = presets[scale]
  const anchor = dayjs(from)
  const first =
    scale === '年' ? anchor.startOf('month') : scale === '季' ? anchor.startOf('week') : anchor
  const count =
    scale === '年'
      ? dayjs(until).startOf('month').diff(first, 'month') + 1
      : Math.ceil((dayjs(until).diff(first, 'day') + 1) / step)
  const size = Math.min(Math.max(length, count), scale === '年' ? 120 : scale === '季' ? 150 : 366)
  const now = today()
  return Array.from({ length: size }, (_, j) => {
    const s = scale === '年' ? first.add(j, 'month') : first.add(j * step, 'day')
    const e = scale === '年' ? s.endOf('month') : s.add(step - 1, 'day')
    const start = s.format('YYYY-MM-DD'),
      end = e.format('YYYY-MM-DD')
    const text =
      scale === '年'
        ? s.format('M月')
        : scale === '季'
          ? s.format('M/D') + '-' + e.format('M/D')
          : s.format('D') + (scale === '周' ? ' ' + '日一二三四五六'[s.day()] : '')
    return {
      start,
      end,
      text,
      off: step === 1 && [0, 6].includes(s.day()),
      now: start <= now && now <= end,
    }
  })
}
export function position(date: string, cells: Period[], end = false) {
  const idx = cells.findIndex((c) => date <= c.end)
  if (idx < 0) return cells.length
  const cell = cells[idx]
  return (
    idx +
    Math.max(0, (diffDays(date, cell.start) + (end ? 1 : 0)) / (diffDays(cell.end, cell.start) + 1))
  )
}
export function monthCaption(scale: Scale, date: string) {
  const d = dayjs(date)
  return scale === '年'
    ? d.format('YYYY年')
    : scale === '季'
      ? d.format('YYYY年 ') + '一二三四'[Math.floor(d.month() / 3)] + '季度'
      : d.format('YYYY年M月')
}
export type Plan = {
  key: string
  issue: Issue
  work?: Ticket
  status: string
  title: string
  owner: string
  actual: number
  planned: number
  start: string
  end: string
  began?: string
  finished?: string
  unplanned: boolean
  level: number
}
export function asPlan(issue: Issue, work?: Ticket, level = 0): Plan {
  const data = work || issue
  const stage = work ? ticketStatus(issue, work) : issue.status
  return {
    key: issue.id + (work ? '_' + work.id : ''),
    title: issue.title,
    issue,
    work,
    level,
    status: stage === '未激活' ? '未开始' : stage,
    owner: data.owner,
    start: data.start,
    end: data.end,
    actual: data.actual,
    planned: data.planned,
    began: data.began,
    finished: data.finished,
    unplanned: !!work?.unscheduled,
  }
}
export function planningRows(items: Issue[]) {
  return items.flatMap((i) =>
    i.tickets.length ? i.tickets.map((t) => asPlan(i, t)) : isSet(i) ? [] : [asPlan(i)],
  )
}
export function ganttRows(items: Issue[], expanded: string[], collapsed: string[]) {
  const ids = new Set(items.map((i) => i.id)),
    rows: Plan[] = []
  function visit(item: Issue, level: number) {
    rows.push(asPlan(item, undefined, level))
    if (expanded.includes(item.id)) rows.push(...item.tickets.map((t) => asPlan(item, t, level + 1)))
    if (!collapsed.includes(item.id))
      items.filter((i) => i.parent === item.id).forEach((i) => visit(i, level + 1))
  }
  items.filter((i) => !ids.has(i.parent)).forEach((i) => visit(i, 0))
  return rows
}
export type DragMode = 'move' | 'start' | 'end'
export function shiftPlan(row: Pick<Plan, 'start' | 'end'>, scale: Scale, n: number, mode: DragMode) {
  const shift = (d: string) =>
    scale === '年' ? dayjs(d).add(n, 'month').format('YYYY-MM-DD') : addDays(n * presets[scale].step, d)
  const start = mode === 'end' ? row.start : shift(row.start)
  const end =
    mode === 'start'
      ? row.end
      : mode === 'move'
        ? addDays(diffDays(row.end, row.start), start)
        : shift(row.end)
  return start <= end ? { start, end } : mode === 'end' ? { start, end: start } : { start: end, end }
}
