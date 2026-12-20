import { describe, it, expect } from 'vitest'
import { body } from '../server/validation'
import { applyCommand } from '../src/domain/commands'
import { previewBatch } from '../src/domain/batch'
import { seed } from '../src/domain/seed'
import type { BatchRule, Workspace } from '../src/domain/types'
const date = '2026-12-19',
  stamp = date + 'T05:30:00Z'
const change = (key: string, value: string, reason?: string): BatchRule => ({
  key,
  value,
  action: '变更',
  reason,
})
const clear = (key: string, reason?: string): BatchRule => ({ key, value: '', action: '清空', reason })
const issue = (w: Workspace, id: string) => w.items.find((i) => i.id === id)!
const run = (w: Workspace, ids: string[], rules: BatchRule[], expected: number) => {
  const input = body.parse({ rev: w.rev, command: { type: 'batch', ids, rules, expected } })
  return applyCommand(w, input.command, stamp).workspace
}
describe('多字段批量变更', () => {
  it('预览与接口逐格一致，未选、已完成及无此字段的事项保留原值', () => {
    const w = seed(date)
    const ids = ['T32932', 'T101368', 'T101365', 'T101359']
    const rules = [change('planned', '36'), change('priority', 'P0')]
    const plan = previewBatch(
      w,
      ids.map((id) => issue(w, id)),
      rules,
    )
    expect(plan.counts).toEqual([2, 2])
    expect(plan.changes.map((item) => item.cells.map((c) => c.state))).toEqual([
      ['可变更', '可变更'],
      ['可变更', '不可变更'],
      ['无此字段', '可变更'],
      ['不可变更', '不可变更'],
    ])
    const next = run(w, ids, rules, 4)
    expect(next.rev).toBe(1)
    expect(issue(next, 'T32932')).toMatchObject({ priority: 'P0', planned: 36 })
    expect(issue(next, 'T101365').priority).toBe('P0')
    expect(issue(next, 'T101359')).toEqual(issue(w, 'T101359'))
    expect(issue(next, 'T32931').priority).toBe('P1')
  })
  it('版本锁定或字段失效时拒绝过时的预览，保留其他字段和原有工时', () => {
    const w = seed(date),
      ids = ['T32931']
    const rules = [change('version', 'v2', '调整计划'), change('priority', 'P0')]
    expect(previewBatch(w, [w.items[0]], rules).total).toBe(2)
    w.versions[1].lockIn = true
    expect(() => run(w, ids, rules, 2)).toThrow(/数量|字段数/)
    expect(w.items[0].priority).toBe('P1')
    const plan = previewBatch(w, [w.items[0]], [clear('planned')])
    expect(plan.changes[0].cells[0].reason).toMatch('其他工单')
    expect(() => run(w, ids, [clear('owner')], 1)).toThrow('不能清空')
    expect(() => run(w, ids, [change('priority', 'P1'), change('priority', 'P2')], 1)).toThrow('重复')
  })
  it('变更后可追溯版本原因，不影响不相关的字段', () => {
    const w = seed(date)
    const next = run(
      w,
      ['T32932'],
      [clear('version', '下期安排'), change('owner', 'u2'), change('schedule', '2026-12-22|2026-12-29')],
      3,
    )
    const i = issue(next, 'T32932')
    expect(i.version).toBe('')
    expect(i.start).toEqual('2026-12-22')
    expect(i.tickets.filter((t) => t.owner === 'u1')).toHaveLength(0)
    expect(next.logs.find((l) => l.target === i.id && l.action === 'scope')?.reason).toEqual('下期安排')
    expect(() => run(w, ['T32932'], [clear('version')], 1)).toThrow(/变更原因/)
  })
  it('区分单条缺陷和缺陷集，按任务模版识别可清空的字段', () => {
    const w = seed(date)
    const next = run(w, ['B100338', 'B100337'], [change('severity', '致命')], 1)
    expect(issue(next, 'B100338').severity).toBe('致命')
    expect(issue(next, 'B100337').severity).toEqual(issue(w, 'B100337').severity)
    w.items[0].form = [
      {
        id: 'extra',
        category: '字段管理',
        name: '评审备注',
        description: '',
        options: [],
        required: false,
        active: true,
        field: { target: '任务', kind: '单行文本' },
      },
    ]
    const ids = ['T32931', 'T32932']
    const extra = run(w, ids, [change('custom:extra', '需要复核')], 1)
    expect(extra.items[0].fields?.extra).toBe('需要复核')
    expect(extra.items[1].fields?.extra).toBeUndefined()
    expect(run(extra, ids, [clear('custom:extra')], 1).items[0].fields?.extra).toBe('')
  })
})
