import { peakDailyHours } from '../src/domain/workload'
import { describe, expect, it } from 'vitest'
import { applyCommand } from '../src/domain/commands'
import { arrangeSteps, pipelineDays, stageTickets, stepRange } from '../src/domain/pipeline'
import { makeTickets, seed, templatePipeline } from '../src/domain/seed'
import type { Action, Command, IssueDraft, SavedView, Workspace } from '../src/domain/types'
import {
  addDays,
  current,
  ended,
  matches,
  nextAction,
  progress,
  textMatch,
  total,
} from '../src/domain/utils'
import { checkIssue, checkPipeline } from '../src/domain/validate'

const day = '2026-12-17'
const stamp = day + 'T10:00:00Z'
const find = (w: Workspace, id = 'T32931') => w.items.find((i) => i.id === id)!
const run = (w: Workspace, c: Command) => applyCommand(w, c, stamp).workspace
const step = (w: Workspace, id: string, action: Action, note?: string, hours?: number) =>
  run(w, { type: 'advance', id, action, note, hours })
function draft(changes: Partial<IssueDraft> = {}): IssueDraft {
  return {
    kind: '任务',
    type: '标准任务',
    title: '表单交接',
    description: '核对字段和错误状态',
    owner: 'u1',
    pm: 'u4',
    qa: 'u5',
    priority: 'P1',
    version: 'v1',
    reason: '本期计划',
    parent: '',
    start: day,
    end: addDays(3, day),
    planned: 16,
    tickets: makeTickets(['开发', '验收'], 'u1', day, addDays(3, day)),
    attachments: [],
    ...changes,
  }
}
describe('工作项与工单', () => {
  it('离线重置及流转与服务端一致，在北京时间零点切换业务日期', () => {
    const seedAt = (stamp: string) => applyCommand(seed(day), { type: 'reset' }, stamp).workspace
    const before = seedAt('2026-12-17T15:59:59Z')
    const after = seedAt('2026-12-17T16:00:00Z')
    expect(find(before, 'T32932').start).toBe('2026-12-17')
    expect(find(after, 'T32932').start).toBe('2026-12-18')
    const result = applyCommand(
      after,
      { type: 'advance', id: 'T32932', action: '启动' },
      '2026-12-17T16:01:00Z',
    )
    expect(find(result.workspace, 'T32932').began).toBe('2026-12-18')
  })
  it('初始数据没有悬空关系或重复编号，计数来自任务明细', () => {
    const w = seed(day)
    expect(new Set(w.items.map((i) => i.id)).size).toBe(w.items.length)
    for (const i of w.items) {
      checkIssue(w, i)
      for (const id of i.linked) expect(find(w, id).linked).toContain(i.id)
      expect(!!nextAction(i)).toBe(!ended(i))
    }
    const tasks = w.items.filter((i) => i.version === 'v1' && i.kind === '任务')
    expect([tasks.length, tasks.filter(ended).length]).toEqual([18, 7])
  })
  it('创建时由服务端分配工单号和状态，不能伪造完成记录', () => {
    const issue = draft({ linkedTo: 'B100339' })
    issue.tickets[0].actual = 99
    issue.tickets[0].finished = day
    const { workspace: w, created } = applyCommand(seed(day), { type: 'create', issue }, stamp)
    expect(w.items[0].id).toBe(created)
    expect(w.items[0].tickets[0]).toMatchObject({ actual: 0, id: 'W10240100' })
    expect(w.items[0].tickets[0].finished).toBeUndefined()
    expect(find(w, 'B100339').linked).toContain(created)
    expect(w.items[0].status).toBe('待启动')
  })
  it('审核打回需要原因，保留已记工时，重新提交后可以完成', () => {
    const id = 'T32931',
      w = seed(day)
    expect(progress(find(w))).toBe(25)
    expect(() => step(w, id, '不通过', ' ')).toThrow('退回原因')
    const back = step(w, id, '不通过', '请补截图')
    expect(current(find(back))?.actual).toBe(7)
    expect(progress(find(back))).toBe(0)
    expect(back.logs[0].text).toContain('请补截图')
    const resubmitted = step(back, id, '完成', '已补截图', 7.5)
    const approved = step(resubmitted, id, '通过', '确认通过', 2)
    expect(find(approved).actual).toBe(9.5)
    expect(current(find(approved))?.name).toBe('发布就绪')
    const done = step(step(approved, id, '完成'), id, '完成')
    expect(progress(find(done))).toBe(100)
    expect(find(done).finished).toBe(day)
    expect(() => step(done, id, '完成')).toThrow('当前状态')
  })
  it('跨职能验收展示新的接手人，并将转交信息保存在动态中', () => {
    const w = seed(day)
    const id = 'T32931'
    const back = step(w, id, '不通过', '补充空状态设计')
    expect(back.logs[0].text).toContain('交给陈屿')
    const sent = step(w, id, '通过', '验收通过', 2.5)
    expect(current(find(sent))?.owner).toBe(find(sent).pm)
    expect(sent.logs[0].text).toContain('交给梁远')
    expect(find(sent).actual).toBe(9.5)
    expect(progress(find(sent))).toBe(50)
    const release = step(sent, id, '完成')
    expect(current(find(release))?.owner).toBe(find(release).qa)
  })
  it('总工时调整只作用于当前工单，阻止覆盖其他成员工时', () => {
    const w = seed(day),
      id = 'T32931'
    const update = (n: number) => run(w, { type: 'patch', ids: [id], patch: { actual: n } })
    expect(() => update(5)).toThrow('其他工单')
    const edited = update(8.5),
      ticket = current(find(edited))!
    expect(ticket.actual).toBe(1.5)
    const saved = run(edited, {
      type: 'ticket',
      id,
      ticket: ticket.id,
      patch: { actual: 2.5, planned: 6 },
    })
    expect(find(saved)).toMatchObject({ planned: 30, actual: 9.5 })
    expect(find(saved).actual).toBe(total(find(saved).tickets, 'actual'))
  })
  it('整体改期保留各工单相对起点；负责人修改不改已完成工单', () => {
    const w = seed(day),
      i = find(w)
    const shifted = run(w, {
      type: 'patch',
      ids: [i.id],
      patch: { start: addDays(2, i.start), end: addDays(2, i.end), owner: 'u6' },
    })
    expect(find(shifted).tickets[0].owner).toBe('u2')
    expect(current(find(shifted))?.owner).toBe('u6')
    expect(current(find(shifted))?.start).toBe(addDays(2, current(i)!.start))
    expect(current(i)?.owner).toBe('u1')
  })
  it('子任务未完成时阻止归档，拒绝循环的父子关系', () => {
    const w = seed(day),
      id = 'T101365'
    expect(() => run(w, { type: 'patch', ids: [id], patch: { parent: 'T101364' } })).toThrow('上级')
    const item = find(w, id)
    item.tickets.slice(0, -1).forEach((t) => {
      t.finished = day
    })
    expect(() => step(w, id, '完成')).toThrow('子任务')
  })
  it('缺陷验证不通过后修复、复测、关闭，关闭后可说明原因重开', () => {
    const id = 'B100339'
    const reopened = step(seed(day), id, '重新打开', '移动端仍可复现')
    const sent = step(reopened, id, '提交修复')
    expect(find(sent, id).status).toBe('回归验证中')
    const closed = step(sent, id, '验证通过', '通过')
    expect(find(closed, id)).toMatchObject({ finished: day, resolution: '通过', status: '关闭' })
    expect(find(step(closed, id, '重新打开', '再次出现'), id).finished).toBeUndefined()
  })
  it('反馈支持搁置、恢复与结束', () => {
    const id = 'F10652'
    const w = step(step(step(seed(day), id, '搁置'), id, '恢复'), id, '结束处理', '已采纳')
    expect(find(w, id)).toMatchObject({ status: '已处理', resolution: '已采纳' })
  })
  it('校验名称、描述、日期和自定义必填字段', () => {
    const w = seed(day)
    const create = (change: Partial<IssueDraft>) => run(w, { type: 'create', issue: draft(change) })
    expect(() => create({ title: ' ' })).toThrow('名称')
    expect(() => create({ description: '' })).toThrow('描述')
    expect(() => create({ end: addDays(-1, day) })).toThrow('结束时间')
    w.configs.find((c) => c.id === 'cf1')!.required = true
    expect(() => create({})).toThrow('交付平台')
    expect(create({ fields: { cf1: 'Web' } }).items[0].fields?.cf1).toBe('Web')
  })
})
describe('版本范围与筛选视图', () => {
  it('批量变更中任一条锁定移出时，整批回滚', () => {
    const w = seed(day),
      before = structuredClone(w)
    const id = w.items.find((i) => i.version === 'v4')!.id
    expect(() =>
      run(w, {
        type: 'patch',
        ids: ['T32931', id],
        patch: { version: 'v2', priority: 'P0' },
        reason: '调整范围',
      }),
    ).toThrow('锁定移出')
    expect(w).toEqual(before)
  })
  it('版本移入和移出分别控制，记录变更原因', () => {
    const w = seed(day),
      ids = ['T32931', 'T32932']
    expect(() => run(w, { type: 'patch', ids, patch: { version: 'v4' }, reason: '补充' })).toThrow(
      '锁定移入',
    )
    expect(() => run(w, { type: 'patch', ids, patch: { version: 'v2' } })).toThrow('原因')
    const changed = run(w, { type: 'patch', ids, patch: { version: 'v2' }, reason: '资源调整' })
    expect(
      changed.logs
        .slice(0, 2)
        .every((l) => l.from === 'v1' && l.to === 'v2' && l.text.includes('资源调整')),
    ).toBe(true)
  })
  it('封版快照不受后续进度影响，已完成版本禁止重开', () => {
    const w = seed(day)
    const sealed = run(w, { type: 'version', value: w.versions[0], seal: true })
    expect(sealed.versions[0]).toMatchObject({
      lockIn: true,
      lockOut: true,
      sealedAt: day,
      frozen: { total: 18, done: 7 },
    })
    const done = step(step(step(sealed, 'T32931', '通过'), 'T32931', '完成'), 'T32931', '完成')
    expect(done.versions[0].frozen?.done).toBe(7)
    expect(() => run(w, { type: 'version', value: { ...w.versions[3], status: '进行中' } })).toThrow(
      '不能重新开启',
    )
  })
  it('组合筛选、关键字与视图保存、重名保护和移除', () => {
    const w = seed(day)
    const view: SavedView = {
      id: '',
      name: '我的高优任务',
      kind: '任务',
      scope: '个人',
      query: 't329',
      match: 'all',
      conditions: [
        { field: '负责人', op: '等于', value: 'u1' },
        { field: '优先级', op: '等于', value: 'P1' },
      ],
    }
    const result = (match: 'all' | 'any') =>
      w.items.filter((i) => textMatch(i, view.query) && matches(w, i, view.conditions, match))
    expect(result('all').map((i) => i.id)).toEqual(['T32931'])
    expect(result('any')).toHaveLength(2)
    const updated = run(w, { type: 'view', value: view })
    expect(() => run(updated, { type: 'view', value: view })).toThrow('同名')
    expect(run(updated, { type: 'view', value: updated.views[0], remove: true }).views).toHaveLength(0)
  })
})
describe('管线与项目设置', () => {
  it('阶段日期包含首尾两天，重叠节点分行，越界拒绝保存', () => {
    const p = templatePipeline()
    expect(pipelineDays(p)).toBe(16)
    expect(stageTickets(p, 'u1', day).at(-1)?.end).toBe(addDays(15, day))
    const s = p.steps[1]
    expect(stepRange(p, s, day)).toEqual({ start: addDays(1, day), end: addDays(1, day) })
    p.steps.push({ ...s, name: '并行检查' })
    expect(
      arrangeSteps(p, '设计')
        .slots.filter((x) => x.step.stage === 0)
        .map((x) => x.row),
    ).toEqual([0, 1])
    s.days = 2
    expect(() => checkPipeline(p)).toThrow('超出')
  })
  it('单次下发、保护来源、阶段依赖与任务回写', () => {
    const w = seed(day),
      id = 'R10697'
    const publish: Command = { type: 'publishSteps', id, indices: [1] }
    const next = run(w, publish),
      task = next.items[0]
    expect(task).toMatchObject({ kind: '任务', owner: 'u1', planned: 8, linked: [id] })
    expect(find(next, id).pipeline?.steps[1].taskId).toBe(task.id)
    expect(() => run(next, publish)).toThrow('已下发')
    expect(() => run(next, { type: 'link', id, other: task.id, remove: true })).toThrow('保留来源')
    const running = step(next, id, '启动')
    expect(() => step(running, id, '完成')).toThrow('交互走查')
    const ok = step(step(running, task.id, '启动'), task.id, '完成')
    expect(current(find(step(ok, id, '完成'), id))?.name).toBe('方案设计')
  })
  it('不允许移除管理员或仍有工作的成员，访客至少保留查看权限', () => {
    const w = seed(day)
    expect(() => run(w, { type: 'removeMembers', ids: ['u1'] })).toThrow('当前账号')
    expect(() => run(w, { type: 'removeMembers', ids: ['u2'] })).toThrow('转交')
    expect(() => run(w, { type: 'permissions', role: '管理员', values: [] })).toThrow('权限')
    const edited = run(w, { type: 'permissions', role: '访客', values: ['新建任务'] })
    expect(edited.permissions.访客).toEqual(['查看项目', '新建任务'])
  })
  it('重命名用户组同步成员，非空组不能删除', () => {
    const w = run(seed(day), { type: 'group', previous: '体验设计', name: '用户体验' })
    expect(w.members.filter((m) => m.dept === '用户体验')).toHaveLength(2)
    expect(() => run(w, { type: 'group', name: '用户体验', remove: true })).toThrow('转移')
  })
})

describe('排期负荷', () => {
  it('同一月的不重叠任务不重复计入单日工时', () => {
    const rows = [
      { start: day, end: day, planned: 8 },
      { start: addDays(1, day), end: addDays(2, day), planned: 16 },
    ]
    expect(peakDailyHours(rows, day, addDays(30, day))).toBe(8)
    expect(peakDailyHours(rows, addDays(3, day), addDays(4, day))).toBe(0)
  })
  it('按包括首尾的自然日平摊，并在共同日期计算峰值', () => {
    const rows = [
      { start: day, end: addDays(1, day), planned: 6 },
      { start: addDays(1, day), end: addDays(2, day), planned: 16 },
    ]
    expect(peakDailyHours(rows, day, day)).toBe(3)
    expect(peakDailyHours(rows, day, addDays(30, day))).toBe(11)
  })
})
