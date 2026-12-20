import { describe, expect, it } from 'vitest'
import { seed } from '../src/domain/seed'
import { compareItems, matches, today } from '../src/domain/utils'
import { applyCommand } from '../src/domain/commands'
import { publicNodes, insertInto, moveItem } from '../src/domain/views'
import type { Condition, SavedView } from '../src/domain/types'

describe('组合筛选和列表状态', () => {
  it('按组计算与或，支持本人、业务组和相对日期', () => {
    const w = seed(today())
    const rules: Condition[] = [
      { field: '状态', op: '不等于', value: '已完成' },
      { field: '负责人', op: '等于', value: 'self', group: 'g1', logic: 'any' },
      { field: '计划开始时间', op: '等于', value: '今日（当前日期）', group: 'g1', logic: 'any' },
    ]
    const actual = w.items.filter((i) => matches(w, i, rules))
    expect(actual).toEqual(
      w.items.filter((i) => i.status !== '已完成' && (i.owner === 'u1' || i.start === today())),
    )
    const byGroup: Condition = { field: '负责人', op: '等于', value: 'group:设计组', extra: ['u2'] }
    expect(matches(w, w.items[0], [byGroup])).toBe(true)
    expect(matches(w, w.items[0], [byGroup], 'all', w.items[0].tickets[0])).toBe(true)
    expect(matches(w, w.items[0], [{ ...byGroup, extra: [] }], 'all', w.items[0].tickets[0])).toBe(false)
  })
  it('工单负责人和状态按工单独立匹配，排序按多字段逐级比较', () => {
    const w = seed(),
      i = w.items[0]
    const rules: Condition[] = [
      { field: '负责人', op: '等于', value: 'self' },
      { field: '状态', op: '等于', value: '进行中' },
      { field: '实际工时', op: '小于', value: '3.5' },
    ]
    expect(i.tickets.filter((t) => matches(w, i, rules, 'all', t)).map((t) => t.name)).toEqual([
      'UI 验收',
    ])
    const sort = [
      { field: '实际工时', direction: 'desc' },
      { field: '优先级', direction: 'asc' },
    ] as const
    const rows = [
      { ...i, actual: 12.05 },
      { ...i, actual: 12.5 },
      { ...i, priority: 'P0' as const, actual: 12.5 },
    ]
    expect([...rows].sort((a, b) => compareItems(w, a, b, [...sort]))).toEqual([
      rows[2],
      rows[1],
      rows[0],
    ])
  })
  it('公共视图可移动到分组，删除分组保留其中的视图，拒绝漏项与重复', () => {
    const w = seed()
    const view: SavedView = {
      id: '',
      name: '走查清单',
      kind: '任务',
      scope: '公共',
      audience: ['group:设计组'],
      conditions: [],
      query: '',
      match: 'all',
      headers: { 任务列表: ['状态', '负责人'] },
    }
    const { workspace: s, created } = applyCommand(w, { type: 'view', value: view, folder: 'artViews' })
    const list = publicNodes(s, '任务')
    expect(list.find((g) => g.id === 'artViews')?.children).toContain(created)
    const moved = insertInto(list, created!, 'sceneViews')
    const promoted = moved.flatMap((n) =>
      n.id === 'sceneViews' ? n.children!.map((id) => ({ id })) : [n],
    )
    const updated = applyCommand(s, {
      type: 'viewLayout',
      kind: '任务',
      nodes: moveItem(promoted, 1, 0),
    }).workspace
    expect(publicNodes(updated, '任务').some((v) => v.id === created)).toBe(true)
    expect(updated.views[0].headers?.任务列表).toEqual(['状态', '负责人'])
    expect(() => applyCommand(s, { type: 'viewLayout', kind: '任务', nodes: list.slice(1) })).toThrow(
      '视图已变化',
    )
    expect(() =>
      applyCommand(s, { type: 'viewLayout', kind: '任务', nodes: [...list, list[0]] }),
    ).toThrow('不能重复')
  })
})
