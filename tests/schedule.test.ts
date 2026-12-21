import { describe, it, expect } from 'vitest'
import {
  monthCaption,
  periods,
  position,
  shiftPlan,
  ganttRows,
  planningRows,
} from '../src/domain/timeline'
import { applyCommand } from '../src/domain/commands'
import { peakConcurrent, peakDailyHours, planningHours } from '../src/domain/workload'
import { seed } from '../src/domain/seed'

describe('工单排期', () => {
  it('按自然月和自然周计算闰年边界，结束日期包含当日', () => {
    const months = periods('2023-12-23', '2024-04-02', '年')
    expect(months[2]).toMatchObject({ start: '2024-02-01', end: '2024-02-29' })
    expect(position('2024-02-29', months, true)).toBe(3)
    expect(position('2024-02-01', months)).toBe(2)
    const quarter = periods('2024-03-02', '2024-04-02', '季')
    expect(quarter[0]).toMatchObject({ start: '2024-02-25', end: '2024-03-02' })
    expect(monthCaption('季', '2024-04-11')).toBe('2024年 二季度')
  })
  it('整体拖动保留工期，两端缩放不能越界', () => {
    const range = { start: '2024-01-31', end: '2024-02-02' }
    expect(shiftPlan(range, '年', 1, 'move')).toEqual({ start: '2024-02-29', end: '2024-03-02' })
    expect(shiftPlan(range, '月', -5, 'end')).toEqual({ ...range, end: range.start })
    expect(shiftPlan(range, '季', 1, 'start')).toEqual({ ...range, start: range.end })
    expect(shiftPlan(range, '周', 1, 'move').end).toBe('2024-02-03')
  })
  it('以工单负责人归组，展开工单时保持任务层级，折叠不呈现子项', () => {
    const w = seed(),
      tasks = w.items.filter((i) => i.kind === '任务')
    expect(planningRows(tasks).find((t) => t.work?.id === 'W31000')?.owner).toBe('u2')
    const parent = 'T101365'
    expect(ganttRows(tasks, [parent], []).filter((p) => p.issue.id === parent)).toHaveLength(1)
    expect(ganttRows(tasks, ['T32931'], []).filter((p) => p.issue.id === 'T32931')).toHaveLength(5)
    expect(planningRows(tasks).some((p) => p.issue.id === parent)).toBe(false)
    expect(ganttRows(tasks, [], [parent]).some((p) => p.issue.parent === parent)).toBe(false)
    expect(ganttRows(tasks, [], []).some((p) => p.level === 1 && p.issue.parent === parent)).toBe(true)
  })
  it('按实际下发关系归组，保留筛选顺序和任务集层级，折叠时汇总条仍包含下发任务', () => {
    const w = seed()
    const find = (id: string) => w.items.find((i) => i.id === id)!
    const source = find('R10702'),
      root = find('T101368'),
      other = find('T32931')
    const parent = find('T101365'),
      child = find('T101364')
    const steps = source.pipeline!.steps
    steps.push({ ...steps[9] }, { ...steps[9], taskId: parent.id })
    source.linked.push(other.id)
    other.linked.push(source.id)
    const tasks = [root, other, child, parent]
    const open = ganttRows(tasks, [source.id], [], w.items)
    expect(open.map(({ key, level }) => [key, level])).toEqual([
      [source.id, 0],
      [root.id, 1],
      [parent.id, 1],
      [child.id, 2],
      [other.id, 0],
    ])
    const folded = ganttRows(tasks, [root.id], [source.id], w.items)
    expect(folded.map((p) => p.key)).toEqual([source.id, other.id])
    expect(folded[0].groupTasks?.map((i) => i.id)).toEqual([root.id, parent.id])
    expect(ganttRows([child, other], [], [], w.items).map((p) => p.key)).toEqual([child.id, other.id])
    expect(ganttRows([root], [], [], w.items)[0].groupTasks).toEqual([root])
  })
  it('旧数据也可以移出后重排，不会误改已启动工单', () => {
    const w = seed('2026-04-05')
    const cmd = { type: 'ticket' as const, id: 'T32932', ticket: w.items[1].tickets[0].id }
    const pending = applyCommand(w, { ...cmd, patch: { unscheduled: true } }).workspace
    expect(pending.items[1].tickets[0].unscheduled).toBe(true)
    expect(w.items[1].tickets[0].unscheduled).toBeUndefined()
    const assigned = applyCommand(pending, {
      ...cmd,
      patch: { start: '2026-03-31', end: '2026-04-01' },
    }).workspace
    expect(assigned.items[1].tickets[0].unscheduled).toBe(false)
    expect(assigned.items[1].start).toBe('2026-03-31')
    expect(() =>
      applyCommand(w, { ...cmd, id: 'T32931', ticket: 'W31001', patch: { unscheduled: true } }),
    ).toThrow('不能移除')
  })
})
it('月内不同日期的工单不算排期冲突，交叠时按工单数和每日可排工时分别显示', () => {
  const a = { start: '2026-09-01', end: '2026-09-02', planned: 4 }
  const b = { start: '2026-09-03', end: '2026-09-06', planned: 14 }
  const count = (rows: (typeof a)[]) => peakConcurrent(rows, a.start, b.end)
  expect(count([a, b])).toBe(1)
  const overlap = { ...a, end: b.start, planned: 6 }
  expect(count([overlap, b])).toBe(2)
  expect(peakDailyHours([overlap, b], a.start, b.end)).toBe(planningHours)
})
