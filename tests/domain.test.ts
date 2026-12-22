import { body } from '../server/validation'
import { draftTickets, taskValues, byName } from '../src/domain/tasks'
import { defaultNodes } from '../src/domain/workflow'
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
    expect(item.tickets).toHaveLength(0)
    expect(() => step(w, id, '完成任务')).toThrow('子任务')
  })
  it('缺陷验证不通过后修复、复测、关闭，关闭后可说明原因重开', () => {
    const id = 'B100339'
    const reopened = step(seed(day), id, '重新打开', '移动端仍可复现')
    const sent = step(reopened, id, '提交修复')
    expect(find(sent, id).status).toBe('回归验证中')
    const closed = step(sent, id, '验证通过', '通过')
    expect(find(closed, id)).toMatchObject({ finished: day, resolution: '修复完成', status: '关闭' })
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
    const added = updated.views.find((v) => v.name === view.name)!
    expect(added.id).toBeTruthy()
    expect(run(updated, { type: 'view', value: added, remove: true }).views).toEqual(w.views)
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
describe('任务关联和依赖图', () => {
  it('改绑缺陷解除原任务的双向关系，解绑后保留单据', () => {
    const from = seed(day)
    const next = run(from, { type: 'bind', id: 'T32931', relation: '关联', ids: ['B100339', 'B100338'] })
    expect(find(next, 'T101368').linked).not.toContain('B100339')
    expect(find(next, 'B100339').linked).toEqual(['T32931'])
    expect(find(next).linked).toEqual(expect.arrayContaining(['B100339', 'B100338']))
    expect(find(from, 'T101368').linked).toContain('B100339')
    const unbound = run(next, {
      type: 'bind',
      id: 'T32931',
      relation: '关联',
      ids: ['B100339'],
      remove: true,
    })
    expect(find(unbound, 'B100339').linked).toEqual([])
    expect(find(unbound).linked).not.toContain('B100339')
  })
  it('拒绝跨层级循环、批量部分写入、删除仍含子项的任务', () => {
    const w = seed(day)
    expect(() =>
      run(w, { type: 'bind', id: 'T101367', ids: ['T101365'], relation: '前置任务' }),
    ).toThrow('循环')
    expect(() =>
      run(w, { type: 'bind', id: 'T101364', ids: ['T32932', 'T101365'], relation: '子任务' }),
    ).toThrow('上级')
    expect(find(w, 'T32932').parent).toBe('')
    expect(() => run(w, { type: 'deleteIssue', id: 'T101365' })).toThrow('子任务')
  })
  it('前置任务未完成需要确认启动，当天满足条件可自动启动', () => {
    const w = seed(day)
    const id = 'T101364'
    expect(() => step(w, id, '启动')).toThrow('前置任务')
    expect(find(run(w, { type: 'advance', id, action: '启动', forceStart: true }), id).status).toBe(
      '进行中',
    )
    expect(
      find(run(w, { type: 'patch', ids: ['T32932'], patch: { autoStart: true } }), 'T32932').status,
    ).toBe('进行中')
  })
  it('反馈完成需说明，话题解绑和删除仅影响当前演示空间', () => {
    const w = seed(day),
      id = 'F10652'
    expect(() => run(w, { type: 'feedbackStatus', id, status: '已处理' })).toThrow('处理结果')
    const done = run(w, { type: 'feedbackStatus', id, status: '已处理', result: '已解决' })
    expect(find(done, id).finished).toBe(day)
    const tagged = run(done, { type: 'topic', id, channel: '需求评审' })
    expect(find(tagged, id).topic).toBe('需求评审')
    expect(find(run(tagged, { type: 'topic', id, channel: '' }), id).topic).toBe('')
    const after = run(done, { type: 'deleteIssue', id })
    expect(find(after).linked).not.toContain(id)
    expect(find(w).linked).toContain(id)
  })
})
describe('任务集', () => {
  const set = draft({ type: '任务集', tickets: [], planned: 0 })
  const start = { id: 'start', template: 'a0', name: '拆分', after: [] }
  const end = { id: 'finish', template: 'a1', owner: 'u6', name: '立绘', after: ['start'] }
  it('单次提交按稳定标识生成子任务，继承版本和名称前缀，汇总工时并保留前置约束', () => {
    const { created, workspace: w } = applyCommand(
      seed(day),
      { type: 'create', issue: set, children: { prefix: true, rows: [end, start] } },
      stamp,
    )
    const parent = find(w, created)
    expect(parent.tickets).toHaveLength(0)
    const kids = w.items.filter((x) => x.parent === created)
    expect(kids).toHaveLength(2)
    const latter = kids.find((x) => x.title.endsWith('立绘'))!
    expect(latter.predecessors).toEqual([kids.find((x) => x.title === '表单交接 · 拆分')!.id])
    expect(latter.tickets.filter((x) => !x.check)).toHaveLength(1)
    expect(latter.version).toBe(parent.version)
    expect(latter.owner).toBe('u6')
    expect(parent.planned).toBe(40)
    expect(latter.planned).toBe(latter.tickets.find((t) => !t.check)?.planned)
    expect(() => step(w, latter.id, '启动')).toThrow('前置')
    const changed = run(w, {
      type: 'ticket',
      id: latter.id,
      ticket: latter.tickets[0].id,
      patch: { actual: 2.5 },
    })
    expect(find(changed, created).actual).toBe(2.5)
  })
  it('保留编排中的责任 PM、优先级和版本覆盖，其他子任务仍随任务集继承', () => {
    const w = seed(day)
    const rows = [{ ...start, pm: 'u2', priority: 'P0', version: '' }, end]
    const request = { rev: 0, command: { type: 'create', issue: set, children: { prefix: true, rows } } }
    const parsed = body.parse(request)
    const result = applyCommand(w, parsed.command, stamp)
    const children = result.workspace.items.filter((item) => item.parent === result.created)
    expect(children.find((c) => c.title.endsWith('拆分'))).toMatchObject({
      pm: 'u2',
      priority: 'P0',
      version: '',
    })
    expect(children.find((c) => c.title.endsWith('立绘'))).toMatchObject({
      pm: set.pm,
      priority: set.priority,
      version: set.version,
    })
    rows[0] = { ...start, pm: 'u2', priority: 'P9', version: '' }
    expect(body.safeParse(request).success).toBe(false)
  })
  it('空任务集可启动和完成，反向循环、失效模板与错误成员不产生半条记录', () => {
    const w = seed(day)
    const { created, workspace } = applyCommand(
      w,
      { type: 'create', issue: set, children: { prefix: false, rows: [] } },
      stamp,
    )
    const done = step(step(workspace, created!, '启动'), created!, '完成任务')
    expect(find(done, created).status).toBe('已完成')
    for (const [first, err] of [
      [{ ...start, after: ['finish'] }, '循环'],
      [{ ...start, owner: 'bad' }, '离职'],
      [{ ...start, template: 'a2' }, '任务集'],
      [{ ...start, template: 'bad' }, '停用'],
    ] as const) {
      expect(() =>
        run(w, {
          type: 'create',
          issue: set,
          children: { prefix: false, rows: [{ ...first, after: [...first.after] }, end] },
        }),
      ).toThrow(err)
    }
    expect(w.items.some((i) => i.title === set.title)).toBe(false)
  })
})
describe('任务模版发布和表单快照', () => {
  function setup() {
    const w = seed(day)
    const original = byName(w, '标准任务')!
    const steps = defaultNodes({ ...original, options: ['绘制', '评审'] })
    steps[0].assign = { source: '引用任务字段', field: 'reviewer', sync: true }
    steps[1].outputs = [
      {
        id: 'review',
        category: '字段管理',
        field: { kind: '单行文本', target: '工单' },
        name: '验收意见',
        active: true,
        required: false,
        description: '',
        options: [],
      },
    ]
    const command: Command = {
      type: 'config',
      value: {
        ...original,
        id: '',
        name: '设计评审',
        task: {
          mode: '标准任务',
          managers: ['u1'],
          pms: ['u3'],
          steps,
          form: [
            {
              id: 'reviewer',
              category: '字段管理',
              field: { kind: '人员单选', target: '任务', defaultValue: 'u2' },
              name: '交互设计师',
              active: true,
              required: true,
              description: '',
              options: [],
            },
          ],
          rules: { startFirst: false, finish: false, syncDates: true },
        },
      },
    }
    const parsed = body.parse({ rev: w.rev, command })
    const saved = run(w, parsed.command)
    const t = byName(saved, '设计评审')!
    const issue = draft({
      type: t.name,
      tickets: draftTickets(t, 'u1', day, addDays(3, day)),
      fields: taskValues(w, t),
    })
    return { saved, t, issue }
  }
  it('在手动模式分开启动任务、首个工单以及收尾，允许选填输出，工单输入随任务选人同步', () => {
    const { saved, t, issue } = setup()
    expect(t?.options).toEqual(['绘制', '评审'])
    expect(issue.fields).toEqual({ reviewer: 'u2' })
    const { workspace: created, created: id } = applyCommand(saved, { type: 'create', issue }, stamp)
    const i = find(created, id)
    expect(i.tickets[0].owner).toBe('u2')
    const w = run(created, { type: 'patch', ids: [i.id], patch: { fields: { reviewer: 'u3' } } })
    const started = step(w, i.id, '启动')
    expect(current(find(started, id))?.owner).toBe('u3')
    expect(current(find(started, id))?.began).toBeUndefined()
    expect(nextAction(find(started, id))).toBe('开始')
    expect(() => step(started, i.id, '完成')).toThrow('当前状态')
    const first = step(started, i.id, '开始')
    expect(current(find(first, id))?.began).toBe(day)
    const review = step(first, i.id, '完成')
    const ticket = i.tickets[1].id
    const changed = run(review, {
      type: 'ticket',
      id: i.id,
      ticket,
      patch: { fields: { review: '同意上线' } },
    })
    const end = step(changed, i.id, '通过')
    expect(find(end, id).tickets[1].fields?.review).toBe('同意上线')
    expect(nextAction(find(end, id))).toBe('完成任务')
    expect(find(step(end, i.id, '完成任务'), id).status).toBe('已完成')
    expect(() =>
      run(end, { type: 'ticket', id: i.id, ticket, patch: { fields: { review: '修改意见' } } }),
    ).toThrow('不可变更')
  })
  it('修改模版不覆盖已创建的表单，禁止重复字段和无管理员配置', () => {
    const { saved, t, issue } = setup()
    const { workspace, created: id } = applyCommand(saved, { type: 'create', issue }, stamp)
    const f = t.task!.form![0]
    const edit = (form: (typeof f)[], managers = ['u1']) =>
      run(workspace, { type: 'config', value: { ...t, task: { ...t.task!, form, managers } } })
    expect(() => edit([f], [])).toThrow('管理员')
    expect(() => edit([f, { ...f, id: 'duplicate' }])).toThrow('标题重复')
    const w = edit([{ ...f, name: '设计负责人' }])
    expect(find(w, id).form?.[0].name).toBe('交互设计师')
    expect(byName(w, t.name)?.task?.form?.[0].name).toBe('设计负责人')
    expect(() => run(saved, { type: 'create', issue: { ...issue, fields: {} } })).toThrow('交互设计师')
  })
  it('按计划时间判断是否启动，按所有已排期工单更新起止日期', () => {
    const { saved, t, issue } = setup()
    const configured = run(saved, {
      type: 'config',
      value: { ...t, task: { ...t.task!, rules: { startAt: '19:00', syncDates: true } } },
    })
    const { workspace, created: id } = applyCommand(configured, { type: 'create', issue }, stamp)
    const i = find(workspace, id)
    expect(i.status).toBe('待启动')
    const updated = applyCommand(
      workspace,
      { type: 'ticket', id: i.id, ticket: i.tickets[0].id, patch: { start: addDays(-1, day) } },
      day + 'T11:00:00Z',
    )
    expect(find(updated.workspace, id)).toMatchObject({ status: '进行中', start: addDays(-1, day) })
  })
  it('父任务字段不泄漏到其他模版，允许关闭子任务完成检查', () => {
    const { saved, t, issue } = setup()
    const temp = byName(saved, '任务集')!
    const w = run(saved, {
      type: 'config',
      value: { ...temp, task: { mode: '任务集', rules: { blockChildren: false }, form: t.task?.form } },
    })
    const { workspace, created: id } = applyCommand(
      w,
      {
        type: 'create',
        issue: { ...issue, type: '任务集', tickets: [] },
        children: { prefix: true, rows: [{ id: 'item', template: 'a0', name: '子任务', after: [] }] },
      },
      stamp,
    )
    expect(workspace.items.find((i) => i.parent === id)?.fields).toEqual({})
    expect(find(step(step(workspace, id!, '启动'), id!, '完成任务'), id).status).toBe('已完成')
  })
})
it('任务集首屏按依赖图汇总，解绑独立任务只改变分母和计划工时', () => {
  const w = seed(day)
  const parent = find(w, 'T101365')
  const children = w.items.filter((x) => x.parent === parent.id)
  expect(children).toHaveLength(5)
  expect(progress(parent)).toBe(40)
  expect(parent.actual).toBe(children.reduce((sum, i) => sum + i.actual, 0))
  expect(parent.planned).toBe(children.reduce((sum, i) => sum + i.planned, 0))
  const branch = find(w, 'T101364')
  expect(children.filter((x) => branch.predecessors?.includes(x.id))).toHaveLength(2)
  const next = run(w, {
    type: 'bind',
    id: parent.id,
    ids: ['T101362'],
    relation: '子任务',
    remove: true,
  })
  expect(find(next, parent.id)).toMatchObject({
    childProgress: 50,
    actual: parent.actual,
    planned: parent.planned - find(w, 'T101362').planned,
  })
  expect(find(next, 'T101364').predecessors).toEqual(branch.predecessors)
})
