import { describe, it, expect } from 'vitest'
import { seed } from '../src/domain/seed'
import { applyCommand } from '../src/domain/commands'
import {
  currentBranch,
  invalidVersion,
  projectMinute,
  renderReport,
  reportOptions,
  reportValues,
  synchronizeVersions,
  versionStats,
} from '../src/domain/versions'

const date = '2026-12-17'
const time = '2026-12-17T09:05:00Z'
describe('版本节点与统计', () => {
  it('统一项目时区，到期才锁定范围，封版保存当时的完成和逾期数', () => {
    const w = seed(date),
      v = w.versions[0]
    expect(projectMinute(Date.parse(time))).toBe('2026-12-17 17:05')
    synchronizeVersions(w, '2026-12-18 17:59')
    expect(v.lockIn).toBe(false)
    synchronizeVersions(w, '2026-12-18 18:00')
    expect(v.lockIn).toBe(true)
    expect(v.lockOut).toBe(false)
    synchronizeVersions(w, '2026-12-19 18:00')
    expect(v.lockOut).toBe(true)
    expect(v.frozen).toBeUndefined()
    expect(currentBranch(v)).toEqual('Weekly')
    synchronizeVersions(w, '2026-12-21 15:00')
    expect(v.frozen).toMatchObject({ done: 7, total: 18 })
    expect(currentBranch(v)).toEqual('Milestone')
    const before = structuredClone(v.frozen)
    w.items[0].status = '已完成'
    synchronizeVersions(w, '2026-12-21 15:01')
    expect(v.frozen).toEqual(before)
    expect(reportValues(w, v).任务完成率).toBe('39%')
  })
  it('手动解锁清理已生效的定时点，保留首次锁定基线并按任务去重', () => {
    const w = seed(date),
      v = w.versions[0]
    const at = '2026-12-19T12:05:00Z'
    const a = applyCommand(
      w,
      { type: 'version', value: { ...v, lockOut: false, lockIn: true } },
      at,
    ).workspace
    expect(a.versions[0].lockOutAt).toBeUndefined()
    expect(a.versions[0].outSince).toEqual('2026-12-19 18:00')
    const b = applyCommand(
      a,
      { type: 'patch', ids: ['T32932', 'B100339'], patch: { version: 'v2' }, reason: '延期' },
      at,
    ).workspace
    const c = applyCommand(
      b,
      {
        type: 'patch',
        ids: ['T32932'],
        patch: { version: 'v1' },
        reason: '按原计划发布',
        confirmScope: true,
      },
      at,
    ).workspace
    const d = applyCommand(
      c,
      { type: 'patch', ids: ['T32932'], patch: { version: 'v2' }, reason: '联调延期' },
      at,
    ).workspace
    expect(versionStats(d, d.versions[0])).toMatchObject({ incoming: 1, outgoing: 1 })
    expect(d.logs[0].reason).toBe('联调延期')
    expect(w.versions[0].lockIn).toBe(false)
  })
  it('时间不能越出版本周期，日期和封版时间必须对应', () => {
    const v = seed(date).versions[0]
    expect(invalidVersion({ ...v, lockInAt: '2026-12-28 10:45' })).toMatch('周期')
    expect(invalidVersion({ ...v, lockOutAt: '2026-12-18 25:60' })).toMatch('有效')
    expect(invalidVersion({ ...v, sealAt: date + ' 09:05' })).toMatch('不一致')
    expect(invalidVersion({ ...v, milestone: '' })).toBe('')
  })
  it('按报告变量一次替换，不对描述里的文字二次展开，保留未知变量', () => {
    const w = seed(date),
      v = { ...w.versions[0], description: '保留 $版本名称$' }
    expect(
      renderReport(w, v, '$版本描述$，$全部任务$ 项，$已完成任务$ 项完成，完成率 $任务完成率$/$未知$'),
    ).toBe('保留 $版本名称$，18 项，7 项完成，完成率 39%/$未知$')
    // The imported, unassigned defect must not be counted in this version.
    expect(reportValues(w, v)).toMatchObject({ 全部缺陷: '16', 锁定后移入任务数: '0' })
    const scoped = applyCommand(
      w,
      { type: 'patch', ids: ['B100334'], patch: { version: v.id }, reason: '纳入本轮' },
      time,
    ).workspace
    expect(reportValues(scoped, v).全部缺陷).toBe('17')
    const old = w.configs.find((c) => c.id === 'vt1')!
    old.description = '两周版本周期'
    expect(reportOptions(w).find((c) => c.id === old.id)!.description).toContain('$任务完成率$')
    expect(old.description).toBe('两周版本周期')
    old.description = '自定义正文'
    expect(reportOptions(w).find((c) => c.id === old.id)!.description).toBe('自定义正文')
  })
  it('移动快照不会被客户端覆盖，发布后仍可单独更新负责人', () => {
    const w = seed(date)
    const sealed = applyCommand(w, { type: 'version', value: w.versions[0], seal: true }, time).workspace
    const v = sealed.versions[0]
    const update = applyCommand(
      sealed,
      { type: 'version', value: { ...v, owner: 'u2', frozen: undefined, sealedAt: undefined } },
      time,
    ).workspace
    expect(update.versions[0]).toMatchObject({
      owner: 'u2',
      frozen: { total: 18, done: 7 },
      sealedAt: date,
    })
  })
})
