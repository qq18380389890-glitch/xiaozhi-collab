import { descriptionLimit, type Issue, type Workspace, type Pipeline, type Ticket } from './types'
import { asNodes, graphError } from './graph'
import { diffDays, isSet } from './utils'
export class RuleError extends Error {}
export function ensure(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new RuleError(msg)
}
export function checkPipeline(p: Pipeline) {
  if (p.ownerIds) ensure(p.ownerIds.length === new Set(p.ownerIds).size, '实例负责人不能重复')
  ensure(p.stages.length > 0 && p.stages.length <= 16, '管线需要 1 至 16 个阶段')
  const seen = new Set<string>()
  for (const stage of p.stages) {
    ensure(stage.name.trim().length && stage.name.length <= 20, '阶段名称请填写 1 至 20 个字符')
    ensure(!seen.has(stage.name), '阶段名称不能重复')
    seen.add(stage.name)
    ensure(
      Number.isInteger(stage.days) && stage.days > 0 && stage.days <= 90,
      '阶段时长需为 1 至 90 个整天',
    )
  }
  ensure(p.steps.length > 0 && p.steps.length <= 120, '管线需要 1 至 120 个任务节点')
  for (const step of p.steps) {
    const stage = p.stages[step.stage]
    ensure(
      stage &&
        step.days > 0 &&
        Number.isInteger(step.days) &&
        step.offset >= 0 &&
        Number.isInteger(step.offset) &&
        step.days + step.offset <= stage.days,
      '「' + step.name + '」超出所在阶段时长，请检查开始日和天数',
    )
    ensure(step.role.trim() && step.name.trim() && step.owner, '请补全任务、职能和负责人')
  }
}
export function checkTickets(ts: Ticket[]) {
  ensure(new Set(ts.map((t) => t.id)).size === ts.length, '工单编号不能重复')
  const error = graphError(asNodes(ts))
  ensure(!error, error)
  for (const t of ts) {
    ensure(
      [t.actual, t.planned].every((value) => value >= 0 && value <= 10000 && value % 0.5 === 0),
      '请按 0.5 小时填写工时',
    )
    ensure(t.start <= t.end, '工单「' + t.name + '」的结束时间不能早于开始时间')
    ensure(t.owner && t.name.trim(), '请补全工单名称和负责人')
  }
}
export function checkIssue(w: Workspace, i: Issue) {
  ensure(!i.unscheduled || i.kind === '缺陷', '仅缺陷可保留空排期')
  ensure(i.title.trim().length > 0 && i.title.length <= 120, '名称请填写 1 至 120 个字符')
  ensure(i.description.length <= descriptionLimit, '描述不能超过 ' + descriptionLimit + ' 字')
  ensure(i.kind === '缺陷' || i.kind === '管线实例' || i.description.trim().length > 0, '请填写描述')
  ensure(
    i.start <= i.end && diffDays(i.end, i.start) <= 730,
    '结束时间应不早于开始时间，且排期不超过两年',
  )
  ensure(
    [i.owner, i.pm, i.qa, ...i.tickets.map((t) => t.owner)].every((id) =>
      w.members.some((m) => m.id === id),
    ),
    '成员不可用，请重新选择',
  )
  ensure(!i.version || w.versions.some((v) => v.id === i.version), '所属版本不存在')
  if ((i.kind === '任务' && !isSet(i)) || i.kind === '管线实例')
    ensure(i.tickets.length, '至少保留一个工单')
  if (i.kind === '管线实例') ensure(i.pipeline, '缺少管线编排')
  if (i.pipeline) {
    ensure(
      i.kind === '管线实例' && i.pipeline.stages.length === i.tickets.length,
      '管线阶段与工单不一致',
    )
    checkPipeline(i.pipeline)
  }
  if (i.kind === '缺陷' || i.kind === '反馈') ensure(!i.tickets.length, '该事项不支持工单')
  if (i.parent) ensure(i.kind === '任务', '仅任务可以设置父任务')
  checkTickets(i.tickets)
  let parent = i.parent
  const seen = new Set([i.id])
  while (parent) {
    ensure(!seen.has(parent), '任务不能成为自己的上级')
    seen.add(parent)
    const target = w.items.find((x) => x.id === parent)
    ensure(target && target.kind === '任务', '请选择有效的父任务')
    parent = target.parent
  }
}
