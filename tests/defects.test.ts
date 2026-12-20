import { describe, expect, it } from 'vitest'
import { applyCommand } from '../src/domain/commands'
import { fieldValue, late } from '../src/domain/utils'
import { seed } from '../src/domain/seed'
import { defectStage, defaultDefectPlan } from '../src/domain/defects'
import type { Command, Workspace } from '../src/domain/types'
const at = '2026-12-16T10:00:00Z',
  id = 'B100337'
const init = () => seed(at.slice(0, 10))
const get = (w: Workspace, key = id) => w.items.find((x) => x.id === key)!
const run = (w: Workspace, c: Command) => applyCommand(w, c, at).workspace
type Mode = Extract<Command, { type: 'defectReview' }>['mode']
const review = (w: Workspace, mode: Mode, rows = get(w).reviews!) =>
  run(w, { type: 'defectReview', id, mode, rows })
describe('缺陷集审核与单个缺陷验证', () => {
  it('回归不通过时显示原因，复测通过保留原处理结果', () => {
    const id = 'B100339'
    const w = run(init(), { type: 'advance', id, action: '重新打开', note: '窄屏仍然错位' })
    expect(get(w, id).rejection).toBe('窄屏仍然错位')
    const fixed = run(w, {
      type: 'advance',
      id,
      action: '提交修复',
      result: '设计如此',
      note: '核对了断点规则',
    })
    expect(get(fixed, id).rejection).toBeUndefined()
    const closed = run(fixed, { type: 'advance', id, action: '验证通过', note: '核对无误' })
    expect(get(closed, id)).toMatchObject({
      resolution: '设计如此',
      resultNote: '核对了断点规则',
      status: '关闭',
    })
  })
  it('多轮审核不得跳步或遗漏结果，首轮审核后能继续复核', () => {
    const w = init(),
      bug = get(w)
    const nodes = defaultDefectPlan('缺陷集', bug.owner, bug.qa)
    nodes.splice(2, 0, { name: '反馈审核', owner: 'u1' })
    bug.defectPlan = nodes
    const rows = bug.reviews!.map((r) => ({ ...r, result: undefined }))
    expect(() => review(w, '推进', rows)).toThrow('审核结果')
    expect(() => review(w, '建单')).toThrow('请先完成反馈审核')
    const second = review(w, '推进')
    expect(defectStage(get(second))).toBe('反馈审核')
    expect(defectStage(get(review(second, '推进')))).toBe('反馈建单')
  })
  it('只创建审核通过的缺陷，后续补建不重复。新旧单据双向关联且不能漏掉未关闭的缺陷', () => {
    const w = review(init(), '推进')
    const next = review(w, '建单')
    expect(next.items.length).toBe(w.items.length + 1)
    const rows = get(next).reviews!,
      child = get(next, rows[0].defectId!)
    expect(child.title).toEqual(rows[0].name)
    expect(child.linked).toContain(id)
    expect(get(next).linked).toContain(child.id)
    expect(rows[1].defectId).toBeUndefined()
    expect(() => review(next, '建单')).toThrow('暂无审核通过')
    expect(() => review(next, '完成')).toThrow('请先关闭')
    expect(() => review(next, '保存', rows.slice(1))).toThrow('不能修改或删除')
    const extra = review(
      next,
      '建单',
      rows.map((r, k) => (k === 1 ? { ...r, result: '审核通过' } : r)),
    )
    expect(extra.items.length).toBe(next.items.length + 1)
    expect(get(extra).reviews![0].defectId).toBe(child.id)
    for (const row of get(extra).reviews!) if (row.defectId) get(extra, row.defectId).status = '关闭'
    expect(get(review(extra, '完成')).status).toBe('关闭')
  })
  it('第二条数据超出容量时整批回滚，不改变源数据和传入的反馈', () => {
    const w = review(init(), '推进')
    while (w.items.length < 259) w.items.push({ ...w.items[0], id: 'Tcap' + w.items.length })
    const rows = get(w).reviews!.map((r) => ({ ...r, result: '审核通过' as const }))
    const before = structuredClone(w)
    expect(() => review(w, '建单', rows)).toThrow('上限')
    expect(w).toEqual(before)
    expect(rows.every((r) => !r.defectId)).toBe(true)
  })
})
it('未排期的缺陷不显示推算日期，也不参与逾期判断。设置计划后可正常筛选', () => {
  const id = 'B100334'
  const w = init()
  const bug = get(w, id)
  expect(fieldValue(w, bug, '计划开始时间')).toBe('')
  expect(fieldValue(w, bug, '计划结束时间')).toBe('')
  expect(late(bug, '2030-01-01')).toBe(false)
  expect(() => run(w, { type: 'patch', ids: [id], patch: { unscheduled: false } })).toThrow('请填写完整')
  const planned = run(w, { type: 'patch', ids: [id], patch: { start: '2026-12-18', end: '2026-12-21' } })
  expect(fieldValue(planned, get(planned, id), '计划开始时间')).toBe('2026-12-18')
  expect(late(get(planned, id), '2026-12-22')).toBe(true)
  expect(() => run(w, { type: 'patch', ids: ['T32931'], patch: { unscheduled: true } })).toThrow(
    '仅缺陷',
  )
})
it('正式提交缺陷时为历史导入的空记录补上开始日期，保留流程结果', () => {
  const id = 'B100334'
  const w = run(init(), { type: 'advance', id, action: '提交修复', result: '修复完成' })
  expect(get(w, id).began).toBe('2026-12-16')
  expect(get(w, id).status).toBe('回归验证中')
})
