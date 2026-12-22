import { describe, it, expect } from 'vitest'
import { applyCommand } from '../src/domain/commands'
import { seed, templatePipeline } from '../src/domain/seed'
import {
  pipelineDefects,
  compactStage,
  blueprintProblems,
  dropNode,
  editablePipeline,
  pipeInputValues,
  stageRange,
} from '../src/domain/blueprint'
import { directory } from '../src/domain/access'
import { relevant } from '../src/domain/utils'
import { body } from '../server/validation'
import { arrangeSteps } from '../src/domain/pipeline'
import { defaultNodes } from '../src/domain/workflow'
import type { Command, Workspace } from '../src/domain/types'

const at = '2026-12-16T10:00:00Z',
  id = 'R10697'
const make = () => seed(at.slice(0, 10))
const run = (w: Workspace, c: Command) => applyCommand(w, c, at).workspace
const get = (w: Workspace, key = id) => w.items.find((i) => i.id === key)!
const plan = () => editablePipeline(templatePipeline())
describe('管线编辑', () => {
  it('阶段首尾裁剪只平移当前阶段，不改变节点次序和工作时长', () => {
    const p = plan()
    p.stages[0].days = 6
    p.steps.filter((s) => s.stage === 0).forEach((s) => (s.offset += 1))
    expect(stageRange(p, 0)).toEqual({ count: 3, first: 1, end: 3 })
    expect(blueprintProblems(make(), p, { trim: true })[0]).toMatchObject({ action: '自动消除' })
    const result = compactStage(p, 0)
    expect(result).toEqual(plan())
    expect(p.stages[0].days).toBe(6)
  })
  it('删除职能、阶段和任务都移除失效引用，保留其他数据', () => {
    const p = plan(),
      role = dropNode(p, { kind: 'role', index: 0 })
    expect(role.steps.some((s) => s.role === '策划')).toBe(false)
    expect(role.stages[0].gate?.inputs).toEqual([])
    expect(role.steps.find((s) => s.id === 'step4')?.inputs).toEqual([
      { node: 'stage0', field: 'decision' },
    ])
    const stage = dropNode(p, { kind: 'stage', index: 0 })
    expect(stage.steps[1]).toMatchObject({ stage: 0, inputs: [], id: 'step4' })
    expect(blueprintProblems(make(), stage, { template: true })).toEqual([])
    expect(dropNode(p, { kind: 'step', index: 0 }).stages[0].gate?.inputs).toEqual([])
    expect(p.steps[4].inputs).toHaveLength(2)
  })
  it('禁止循环或跨到后续阶段的引用，保存前校验空职能', () => {
    const p = plan(),
      w = make()
    p.steps[0].inputs = [{ node: 'stage0', field: 'decision' }]
    expect(blueprintProblems(w, p)[0].text).toContain('循环')
    p.steps[0].inputs = []
    p.stages[1].gate = structuredClone(p.stages[0].gate)
    p.steps[1].inputs = [{ node: 'stage1', field: 'decision' }]
    expect(blueprintProblems(w, p)[0].text).toContain('之前阶段')
    p.steps[1].inputs = []
    p.roles!.push('原画')
    const c = w.configs.find((c) => c.id === 'p0')!
    expect(() => run(w, { type: 'config', value: { ...c, pipeline: p } })).toThrow('职能')
  })
  it('长阶段的小任务分行，确保窄屏最小点击区域不会相互遮挡', () => {
    const p = plan()
    p.stages[0].days = 90
    p.steps = [0, 1, 2, 50, 89].map((offset, k) => ({ ...p.steps[1], id: 'p' + k, offset }))
    expect(arrangeSteps(p, '设计', 0.32).slots.map((s) => s.row)).toEqual([0, 1, 2, 0, 1])
  })
  it('按模板下发工作流与负责人，动态读取来源输出和阶段门槛值', () => {
    const p = plan(),
      w = make()
    p.requireAll = true
    p.prefix = false
    const work = defaultNodes()
    work[0].name = '整理评审摘要'
    work[0].planned = 6
    work[0].assign = { source: '指定成员', member: 'u2' }
    p.steps[0].workflow = work
    p.stages[0].gate!.outputs![0].required = true
    const saved = run(w, { type: 'patch', ids: [id], patch: { pipeline: p } })
    const active = run(saved, { type: 'advance', id, action: '启动' })
    expect(() => run(active, { type: 'advance', id, action: '完成' })).toThrow()
    expect(() =>
      run(active, { type: 'advance', id, action: '完成', ticketFields: { decision: '同意' } }),
    ).toThrow('全部任务')
    const sent = run(active, { type: 'publishSteps', id, indices: [0, 1, 2] })
    const task = get(sent, get(sent).pipeline!.steps[0].taskId)
    expect(task.title).toBe('需求分析')
    expect(task.tickets[0]).toMatchObject({ owner: 'u2', planned: 6, name: '整理评审摘要' })
    expect(task.form).toHaveLength(2)
    let done = sent
    for (const s of get(sent).pipeline!.steps.slice(0, 3)) {
      done = run(done, { type: 'advance', id: s.taskId!, action: '启动' })
      done = run(done, {
        type: 'advance',
        id: s.taskId!,
        action: '完成',
        fields: s.id === 'step0' ? { brief: '验收说明', scope: '界面走查' } : undefined,
      })
    }
    expect(pipeInputValues(done, get(done), 'stage0')[0].value).toBe('验收说明')
    const progressed = run(done, {
      type: 'advance',
      id,
      action: '完成',
      ticketFields: { decision: '通过' },
    })
    expect(pipeInputValues(progressed, get(progressed), 'step4').map((v) => v.value)).toEqual([
      '界面走查',
      '通过',
    ])
    expect(() => run(progressed, { type: 'patch', ids: [id], patch: { pipeline: p } })).toThrow(
      '无法调整编排',
    )
  })
})
describe('管线实例', () => {
  it('共同负责人出现在工作台且必须转交后才可以移出项目', () => {
    const w = make()
    const other = directory(w)[0].id
    const added = run(w, { type: 'addDirectory', ids: [other] })
    const command: Command = {
      type: 'patch',
      ids: [id],
      patch: { owner: 'u4' },
      pipelineOwners: ['u4', 'u1', other],
    }
    const updated = run(added, body.parse({ rev: added.rev, command }).command)
    expect(relevant(get(added))).toBe(false)
    expect(relevant(get(updated))).toBe(true)
    expect(get(updated).pipeline!.ownerIds).toEqual(['u4', 'u1', other])
    expect(() => run(updated, { type: 'removeMembers', ids: [other] })).toThrow('转交')
    expect(() => run(updated, { ...command, pipelineOwners: ['u1'] })).toThrow('请选择实例负责人')
    const transferred = run(updated, { ...command, pipelineOwners: ['u4', 'u1'] })
    const removed = run(transferred, { type: 'removeMembers', ids: [other] })
    expect(removed.members.find((m) => m.id === other)?.removed).toBe(true)
    const withoutMe = run(removed, { type: 'patch', ids: [id], patch: { owner: 'u1' } })
    expect(get(withoutMe).pipeline!.ownerIds).toEqual(['u1'])
  })
  it('实例汇总下发任务的关联缺陷，重复关联不重复计数，打开任务只看其自身缺陷', () => {
    const w = make(),
      instance = 'R10702',
      task = 'T101368',
      bug = 'B100339'
    expect(get(w, instance).pipeline!.steps.some((s) => s.taskId === task)).toBe(true)
    const ids = (w: Workspace, k: string) => pipelineDefects(w, get(w, k)).map((x) => x.id)
    expect(ids(w, instance)).toEqual([bug])
    const again = run(w, { type: 'link', id: instance, other: bug })
    expect(ids(again, instance)).toEqual([bug])
    const extra = run(again, { type: 'link', id: instance, other: 'B100338' })
    expect(ids(extra, instance)).toHaveLength(2)
    expect(ids(extra, task)).toEqual([bug])
    expect(() => run(extra, { type: 'link', id: instance, other: task, remove: true })).toThrow(
      '保留来源',
    )
  })
})
it('联调验收示例包含五项有效引用，删除上游时只清理对应表单', () => {
  const p = plan()
  const getReview = (value: typeof p) => value.steps.find((s) => s.id === 'step13')!
  expect(blueprintProblems(make(), p, { template: true })).toEqual([])
  const step = getReview(p)
  expect(step.inputs).toHaveLength(5)
  expect(step.workflow?.filter((n) => n.source)).toHaveLength(4)
  expect(step.workflow?.at(-1)?.after).toEqual(step.workflow?.slice(0, 4).map((n) => n.id))
  expect(step.outputs?.map((f) => f.required)).toEqual([true, true, false])
  const next = dropNode(p, { kind: 'step', index: 7 })
  expect(getReview(next).inputs).toEqual(step.inputs?.filter((ref) => ref.node !== 'step7'))
  expect(blueprintProblems(make(), next, { template: true })).toEqual([])
})
