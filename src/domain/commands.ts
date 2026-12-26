import type { Command, Issue, IssueDraft, Result, Workspace, Log, Patch, Ticket } from './types'
import { previewBatch } from './batch'
import { freezeVersion, invalidVersion, projectMinute, synchronizeVersions } from './versions'
import { commentTextLimit, me, permNames } from './types'
import {
  directory,
  groupNames,
  memberRoles,
  memberTeams,
  setRoles,
  setTeams,
  canChangePoint,
  roleNames,
  renameTeamReferences,
} from './access'
import { seed, makeTickets } from './seed'
import { asNodes, remapWork, priorTickets, runnable, ready } from './graph'
import { definitionProblems, ownerFor, toTickets, workflowIssues } from './workflow'
import { byName, modeOf, taskValues, childIssue, childError, graphError } from './tasks'
import { rollUpSets } from './taskTree'
import { checkDefect, isBugSet, manageReviews, defectPlan } from './defects'
import { viewList, publicNodes, insertInto } from './views'
import { stepRange, stageTickets } from './pipeline'
import { blueprintProblems } from './blueprint'
import {
  addDays,
  businessDay,
  current,
  diffDays,
  ended,
  isSet,
  nextAction,
  manualWork,
  needsChildren,
  total,
  verName,
  who,
} from './utils'
import { customFields, initialValues, definitionError, fieldError, spec, valuesError } from './fields'
import { blocking, autoStartWarnings, checkLinks, transferredFrom } from './relations'
import { checkIssue, checkPipeline, ensure } from './validate'

export function upsert<T extends { id: string }>(list: T[], value: T, remove = false) {
  const index = list.findIndex((x) => x.id === value.id)
  if (index < 0) {
    ensure(!remove, '找不到要移除的记录')
    list.unshift(value)
  } else if (remove) list.splice(index, 1)
  else list[index] = value
}
function labelChange(w: Workspace, i: Issue, p: Patch) {
  const updates: string[] = []
  if (p.title) updates.push('修改名称为「' + p.title + '」')
  if (p.owner && p.owner !== i.owner) updates.push('负责人变更为 ' + who(w, p.owner))
  if (p.pm && p.pm !== i.pm) updates.push('责任PM变更为 ' + who(w, p.pm))
  if (p.qa && p.qa !== i.qa) updates.push('责任QA变更为 ' + who(w, p.qa))
  if (p.severity) updates.push('严重程度调整为 ' + p.severity)
  if (p.frequency) updates.push('复现概率调整为 ' + p.frequency)
  if (p.priority && p.priority !== i.priority) updates.push('优先级调整为 ' + p.priority)
  if (p.unscheduled && !i.unscheduled) updates.push('移除计划排期')
  else if (!p.unscheduled && (p.start || p.end))
    updates.push('排期调整为 ' + (p.start || i.start) + ' 至 ' + (p.end || i.end))
  if (p.planned !== undefined) updates.push('计划工时调整为 ' + p.planned + ' 小时')
  if (p.actual !== undefined) updates.push('记录实际工时 ' + p.actual + ' 小时')
  if (p.following !== undefined) updates.push(p.following ? '关注了该事项' : '取消关注')
  if (p.pipeline) updates.push('更新管线编排')
  if (p.attachments) updates.push('更新附件')
  return updates.join('，') || '更新了' + i.kind + '信息'
}
function cleanTickets(ts: Ticket[], id: number): Ticket[] {
  const error = graphError(asNodes(ts))
  ensure(!error, error)
  const ids = new Map(ts.map((t, idx) => [t.id, 'W' + (id * 100 + idx)]))
  return remapWork(ts, ids).map(
    ({
      id,
      name,
      owner,
      planned,
      start,
      end,
      check,
      unscheduled,
      requiredFields,
      description,
      assign,
      after,
      outputs,
      inputs,
    }) => ({
      id,
      name,
      owner,
      planned,
      start,
      end,
      check,
      actual: 0,
      ...(requiredFields?.length ? { requiredFields } : {}),
      ...(unscheduled ? { unscheduled } : {}),
      ...(description ? { description } : {}),
      ...(assign ? { assign } : {}),
      ...(after ? { after } : {}),
      ...(outputs?.length ? { outputs } : {}),
      ...(inputs?.length ? { inputs } : {}),
    }),
  )
}
// A direct edit of the total changes only the active ticket. Preserve other people's hours.
function reconcileHours(issue: Issue, patch: Patch) {
  if (!issue.tickets.length) return
  if (issue.mode === '美术资产任务') {
    const exec = issue.tickets.find((t) => !t.check)
    if (exec && !patch.tickets) {
      for (const key of ['planned', 'actual', 'start', 'end'] as const) {
        if (patch[key] !== undefined) Object.assign(exec, { [key]: patch[key] })
      }
    }
    return
  }
  const ticket = current(issue) ?? issue.tickets[issue.tickets.length - 1]
  for (const field of ['planned', 'actual'] as const) {
    const value = patch[field]
    const others = total(issue.tickets, field) - ticket[field]
    if (value !== undefined) {
      ensure(value >= others, '其他工单已有 ' + others + ' 小时，请到各工单中分别修改')
      ticket[field] = value - others
    }
    if (patch.tickets || value !== undefined) issue[field] = total(issue.tickets, field)
  }
}
// Apply changes to a copy. A rule failure discards the entire batch.
export function applyCommand(
  input: Workspace,
  command: Command,
  at = new Date().toISOString(),
  anchor = businessDay(Date.parse(at)),
): Result {
  const w = command.type === 'reset' ? seed(anchor) : structuredClone(input)
  const now = projectMinute(Date.parse(at))
  synchronizeVersions(w, now)
  w.rev = input.rev + 1
  const c = command
  let created: string | undefined
  const log = (
    target: string,
    text: string,
    action: Log['action'] = 'update',
    from?: string,
    to?: string,
  ) => {
    w.logs.unshift({
      id: 'l' + w.rev + '-' + w.logs.length,
      target,
      text,
      action,
      actor: me,
      at,
      from,
      to,
    })
  }
  const get = (id: string) => {
    const i = w.items.find((x) => x.id === id)
    ensure(i, '未找到事项，请刷新重试')
    return i
  }
  const available = (id: string) =>
    ensure(
      w.members.some((m) => m.id === id && !m.removed),
      '该成员已移出项目，请重新选择',
    )
  const scope = (id: string, from: string, to: string, why?: string) => {
    const a = w.versions.find((v) => v.id === from),
      b = w.versions.find((v) => v.id === to)
    const confirm =
      c.type === 'patch' &&
      c.ids.length === 1 &&
      c.confirmScope &&
      why?.trim() &&
      w.members.some((m) => m.id === me && m.role === '管理员' && !m.removed)
    ensure((!a?.lockOut || confirm) && a?.status !== '已完成', '「' + a?.name + '」已锁定移出')
    ensure((!b?.lockIn || confirm) && b?.status !== '已完成', '「' + b?.name + '」已锁定移入')
    if (from || to) {
      log(
        id,
        (confirm && (a?.lockOut || b?.lockIn) ? '确认锁定范围变更，' : '') +
          '从「' +
          verName(w, from) +
          '」移至「' +
          verName(w, to) +
          '」' +
          (why ? '，' + why : ''),
        'scope',
        from,
        to,
      )
      if (why) w.logs[0].reason = why
    }
  }
  function startReady(i: Issue) {
    for (const work of runnable(i)) {
      if (manualWork(i, work)) continue
      work.began ??= anchor
      work.unscheduled = false
    }
  }
  function createIssue(value: IssueDraft) {
    ensure(w.items.length < 260, '演示数据已达上限，可在帮助中重置')
    const { reason, linkedTo, ...draft } = value
    if (draft.version) ensure(reason?.trim(), '请填写加入版本原因')
    const id = { 任务: 'T', 缺陷: 'B', 管线实例: 'R', 反馈: 'F' }[draft.kind] + ++w.nextId
    const template = draft.kind === '任务' ? byName(w, draft.type) : undefined
    const row: Issue = {
      ...draft,
      ...(draft.kind === '任务'
        ? {
            mode: modeOf(template),
            form: template?.task?.form,
            rules: template?.task?.rules,
            autoStart: !!template?.task?.rules?.startAt,
          }
        : {}),
      id,
      creator: me,
      created: anchor,
      following: draft.following ?? false,
      linked: [],
      actual: 0,
      tickets: cleanTickets(draft.tickets, w.nextId),
      status: draft.kind === '缺陷' ? '打开' : draft.kind === '反馈' ? '待处理' : '待启动',
    }
    for (const t of row.tickets)
      if (t.assign && t.assign.source !== '无') t.owner = ownerFor(w, t.assign, row)
    if (row.pipeline) {
      const invalid = blueprintProblems(w, row.pipeline, { template: true })[0]
      ensure(!invalid, invalid?.text || '请检查管线编排')
      row.pipeline.ownerIds?.forEach(available)
      if (row.pipeline.ownerIds) ensure(row.pipeline.ownerIds[0] === row.owner, '实例负责人不一致')
      row.tickets = cleanTickets(stageTickets(row.pipeline, row.owner, row.start), w.nextId)
      row.end = row.tickets.at(-1)?.end || row.end
      for (const t of row.tickets) if (t.outputs) t.fields = initialValues(t.outputs)
    }
    if (row.kind === '任务') {
      if (!isSet(row) && row.tickets.some((t) => t.after || t.inputs || t.outputs)) {
        const invalid = workflowIssues(w, asNodes(row.tickets), row.form, row.mode === '美术资产任务')
        ensure(!invalid.length, invalid[0]?.message || '请检查工作流程')
      }
      for (const t of row.tickets) if (t.outputs?.length) t.fields = initialValues(t.outputs)
    }
    ;[row.owner, row.pm, row.qa, ...row.tickets.map((t) => t.owner)].forEach(available)
    if (row.pipeline) row.pipeline.steps.forEach((s) => available(s.owner))
    if (isSet(row)) ensure(!row.tickets.length, '任务集仅汇总子任务，不生成独立工单')
    if (row.tickets.length) row.planned = total(row.tickets, 'planned')
    checkIssue(w, row)
    checkDefect(w, row)
    if (row.parent) ensure(!ended(get(row.parent)), '父任务已完成，不能新增子任务')
    if (row.kind === '任务' || row.kind === '缺陷') {
      const error = valuesError(w, row.kind, row.fields, undefined, undefined, false, row.form)
      ensure(!error, error)
    }
    scope(id, '', row.version, reason || '新建' + row.kind)
    if (linkedTo) {
      const other = get(linkedTo)
      other.linked.push(id)
      row.linked.push(other.id)
      log(other.id, '关联了' + row.kind + ' ' + id)
    }
    w.items.unshift(row)
    log(id, '创建了' + row.kind)
    return row
  }
  switch (c.type) {
    case 'reset':
      break
    case 'create': {
      const parent = createIssue(c.issue)
      created = parent.id
      if (c.taskLink) {
        const target = get(c.taskLink)
        ensure(
          parent.kind === '缺陷' &&
            target.kind === '任务' &&
            !parent.linked.some((id) => get(id).kind === '任务'),
          '请检查关联任务',
        )
        parent.linked.push(target.id)
        target.linked.push(parent.id)
        log(target.id, '关联了缺陷 ' + parent.id)
      }
      const plan = c.children
      if (plan?.rows.length) {
        ensure(isSet(parent), '只有任务集可批量创建子任务')
        const invalid = graphError(plan.rows)
        ensure(!invalid, invalid)
        const children = new Map<string, Issue>()
        plan.rows.forEach((row, j) => {
          const error = childError(w, row, true, parent.fields)
          ensure(!error, '子任务 ' + (j + 1) + ' · ' + error)
          children.set(row.id, createIssue(childIssue(w, parent, plan, row, j, c.issue.reason)))
        })
        for (const { id, after } of plan.rows)
          children.get(id)!.predecessors = after.map((x) => children.get(x)!.id)
        checkLinks(w)
        log(parent.id, '同步创建 ' + children.size + ' 个子任务')
      }
      break
    }
    case 'batch':
    case 'patch': {
      const plan = c.type === 'batch' ? previewBatch(w, c.ids.map(get), c.rules) : undefined
      if (c.type === 'batch' && plan) {
        ensure(!plan.error, plan.error)
        ensure(plan.total > 0, '所选数据无可变更项')
        ensure(plan.total === c.expected, '可变更的字段数已变化，请刷新并重新确认')
      }
      const changes =
        c.type === 'patch' ? c.ids.map((id) => ({ issue: get(id), patch: c.patch })) : plan!.affected
      const reason = c.type === 'batch' ? c.rules.find((r) => r.key === 'version')?.reason : c.reason
      for (const { issue: i, patch } of changes) {
        const id = i.id
        const p = structuredClone(patch)
        ensure(Object.keys(p).length, '请指定变更内容')
        if (p.version !== undefined && p.version !== i.version) {
          ensure(reason?.trim(), '请填写版本变更原因')
          scope(id, i.version, p.version, reason)
        }
        if (c.type === 'patch' && c.pipelineOwners) {
          ensure(c.ids.length === 1 && i.pipeline && !p.pipeline, '请单独编辑实例负责人')
          c.pipelineOwners.forEach(available)
          ensure(c.pipelineOwners.length > 0 && c.pipelineOwners[0] === p.owner, '请选择实例负责人')
          const owners = [...new Set(c.pipelineOwners)]
          if (owners.join() !== (i.pipeline.ownerIds || [i.owner]).join())
            log(i.id, '实例负责人更新为 ' + owners.map((id) => who(w, id)).join('、'))
          i.pipeline.ownerIds = owners
        } else if (i.pipeline && p.owner && !p.pipeline) {
          i.pipeline.ownerIds = [
            p.owner,
            ...(i.pipeline.ownerIds || []).slice(1).filter((id) => id !== p.owner),
          ]
        }
        if (p.owner && p.owner !== i.owner) {
          available(p.owner)
          for (const t of i.tickets) if (!t.finished && t.owner === i.owner) t.owner = p.owner
        }
        if (p.pm) available(p.pm)
        if (p.qa) available(p.qa)
        if (p.parent && p.parent !== i.parent) ensure(!ended(get(p.parent)), '不能移动至已完成的父任务')
        if (p.pipeline) {
          ensure(
            i.kind === '管线实例' && i.status === '待启动' && !i.pipeline?.steps.some((s) => s.taskId),
            '该实例已启动或已下发任务，无法调整编排',
          )
          p.pipeline.steps.forEach((s) => available(s.owner))
          p.pipeline.ownerIds?.forEach(available)
          if (p.pipeline.ownerIds)
            ensure(p.pipeline.ownerIds[0] === (p.owner || i.owner), '实例负责人不一致')
          const invalid = blueprintProblems(w, p.pipeline, { template: true })[0]
          ensure(!invalid, invalid?.text || '请检查管线编排')
          p.tickets = stageTickets(p.pipeline, p.owner || i.owner, p.start || i.start)
          p.end = p.tickets.at(-1)?.end || p.end
        }
        if (p.fields && (i.kind === '任务' || i.kind === '缺陷')) {
          const switched = p.type && p.type !== i.type && i.kind === '任务'
          const form = switched ? byName(w, p.type!)?.task?.form : i.form
          const error = valuesError(w, i.kind, p.fields, undefined, i.fields, !switched, form)
          ensure(!error, error)
        }
        if (i.kind === '缺陷' && p.unscheduled === undefined && (p.start || p.end)) p.unscheduled = false
        if (i.unscheduled && p.unscheduled === false) ensure(p.start && p.end, '请填写完整的计划排期')
        const text = labelChange(w, i, p)
        if (p.start && p.start !== i.start && !p.tickets) {
          const diff = diffDays(p.start, i.start)
          for (const t of i.tickets) {
            t.start = addDays(diff, t.start)
            t.end = addDays(diff, t.end)
          }
        }
        if (p.type && p.type !== i.type && i.kind === '任务') {
          const template = byName(w, p.type)
          ensure(template, '所选任务类型已停用')
          const mode = modeOf(template)
          ensure(
            i.status === '待启动' || isSet(i) === (mode === '任务集'),
            '已启动任务不能直接切换为任务集或移除任务集属性',
          )
          i.mode = mode
          if (!p.fields) i.fields = taskValues(w, template, i.fields)
          i.form = template.task?.form
          i.rules = template.task?.rules
          i.autoStart = !!i.rules?.startAt
          delete i.childProgress
        }
        if (p.tickets) {
          if (isSet(i)) ensure(!p.tickets.length, '任务集不支持单独配置工单')
          ensure(c.ids.length === 1 && i.status === '待启动', '已启动的流程请逐个更新工单')
          p.tickets = cleanTickets(p.tickets, ++w.nextId)
          for (const t of p.tickets) {
            if (t.assign && t.assign.source !== '无') t.owner = ownerFor(w, t.assign, { ...i, ...p })
            available(t.owner)
            if (t.outputs?.length) t.fields = initialValues(t.outputs)
          }
          if (
            i.kind === '任务' &&
            !isSet(i) &&
            p.tickets.some((t) => t.after || t.inputs || t.outputs)
          ) {
            const invalid = workflowIssues(w, asNodes(p.tickets), i.form, i.mode === '美术资产任务')
            ensure(!invalid.length, invalid[0]?.message)
          }
        }
        if (p.autoStart)
          ensure(!autoStartWarnings(w, { ...i, ...p }, anchor).length, '请检查自动启动条件')
        if (i.kind === '缺陷') {
          if (p.type && (p.type === '缺陷集') !== isBugSet(i)) {
            ensure(!i.reviews?.length && i.status === '打开', '已有处理记录，不能切换缺陷集类型')
            delete i.defectPlan
          }
          if (p.defectPlan && isBugSet(i) && i.defectCursor)
            ensure(p.defectPlan.length === defectPlan(i).length, '已开始审核，不能调整节点数')
          if (p.owner && i.defectPlan && !p.defectPlan) i.defectPlan[0].owner = p.owner
          if (p.qa && i.defectPlan && !p.defectPlan && !isBugSet(i)) i.defectPlan[1].owner = p.qa
          if (c.type === 'patch' && c.taskLink !== undefined) {
            ensure(c.ids.length === 1, '请单独修改任务关联')
            for (const prev of w.items.filter((x) => x.kind === '任务' && i.linked.includes(x.id))) {
              prev.linked = prev.linked.filter((id) => id !== i.id)
              i.linked = i.linked.filter((id) => id !== prev.id)
              log(prev.id, '解除关联 ' + i.id)
            }
            if (c.taskLink) {
              const task = get(c.taskLink)
              ensure(task.kind === '任务', '关联任务不可用')
              i.linked.push(task.id)
              task.linked.push(i.id)
              log(task.id, '关联了缺陷 ' + i.id)
            }
          }
        }
        Object.assign(i, p)
        if (p.defectPlan || p.followers) checkDefect(w, i)
        for (const t of i.tickets)
          if (!t.began && !t.finished && t.assign?.sync) {
            t.owner = ownerFor(w, t.assign, i)
            available(t.owner)
          }
        reconcileHours(i, p)
        checkIssue(w, i)
        if (p.parent !== undefined) checkLinks(w)
        if (p.version === undefined || Object.keys(p).length > 1) log(id, text)
      }
      break
    }
    case 'defectReview': {
      const i = get(c.id)
      const next = { ...i.fields, ...c.fields }
      const invalid = valuesError(w, '缺陷', next, undefined, i.fields)
      ensure(!invalid || (c.mode === '保存' && !c.fields), invalid)
      if (c.fields) i.fields = next
      const message = manageReviews(w, i, structuredClone(c.rows), c.mode, anchor, createIssue)
      log(i.id, message)
      break
    }
    case 'advance': {
      const i = get(c.id),
        t = c.ticket ? i.tickets.find((x) => x.id === c.ticket) : current(i)
      if (c.ticket) ensure(t && ready(i, t), '该工单尚不能操作或已结束')
      const action = c.action
      if (isBugSet(i))
        ensure(action === '开始处理' || action === '重新打开', '请在缺陷集工单中完成此操作')
      const back = action === '不通过' && t?.check && nextAction(i, t) === '通过'
      const reopen =
        action === '重新打开' && i.kind === '缺陷' && ['回归验证中', '关闭'].includes(i.status)
      const pause = action === '搁置' && i.kind === '反馈' && ['待处理', '处理中'].includes(i.status)
      ensure(
        action === nextAction(i, t) || back || reopen || pause,
        '当前状态不能执行该操作，请刷新后重试',
      )
      if (i.kind === '管线实例' && t && action === '完成') {
        const values = { ...t.fields, ...c.ticketFields }
        for (const f of t.outputs || []) {
          const issue = fieldError(w, f, values[f.id])
          ensure(!issue, issue || '请补全阶段节点输出')
        }
        t.fields = values
      }
      if ((i.kind === '任务' || i.kind === '缺陷') && !back && !reopen) {
        const next = { ...i.fields, ...c.fields }
        const error = valuesError(w, i.kind, next, undefined, i.fields, false, i.form)
        ensure(!error, error)
        if (c.fields) i.fields = next
        if (t && (action === '完成' || action === '通过')) {
          const output = { ...t.fields, ...c.ticketFields }
          const invalid = valuesError(w, '工单', output, t, t.fields)
          ensure(!invalid, invalid)
          if (c.ticketFields) t.fields = output
        }
      }
      let detail: string = action
      if (back || reopen) ensure(c.note?.trim(), '请填写退回原因')
      if (back && t) {
        const parents = priorTickets(i, t)
        const prior = c.returnTo ? parents.find((p) => p.id === c.returnTo) : (parents[0] ?? t)
        ensure(prior, '请选择打回的前置工单')
        prior.returnedFrom = t.id
        prior.returns = (prior.returns ?? 0) + 1
        if (prior !== t) t.began = undefined
        prior.finished = undefined
        prior.began = anchor
        detail = '「' + t.name + '」未通过，打回至「' + prior.name + '」，交给' + who(w, prior.owner)
      } else if (action === '启动') {
        ensure(c.forceStart || !blocking(w, i).length, '当前任务的前置任务尚未完成')
        i.status = '进行中'
        i.began = anchor
        startReady(i)
        detail = '启动' + i.kind + (t ? '，当前工单「' + t.name + '」' : '')
      } else if (action === '开始') {
        ensure(t && ready(i, t), '工单尚不能开始')
        t.began = anchor
        t.unscheduled = false
        detail = '开始工单「' + t.name + '」'
      } else if (action === '完成任务') {
        ensure(
          !needsChildren(i) || !w.items.some((x) => x.parent === i.id && !ended(x)),
          '还有未完成的子任务，请先处理子任务',
        )
        i.status = '已完成'
        i.finished = anchor
        detail = isSet(i) ? '完成任务集' : '完成任务'
      } else if (action === '完成' || action === '通过') {
        ensure(t, '没有待处理工单')
        if (i.pipeline?.requireAll)
          ensure(
            !i.pipeline.steps.some((s) => s.stage === i.tickets.indexOf(t) && !s.taskId),
            '请先下发本阶段的全部任务',
          )
        const unfinished = i.pipeline?.steps.find(
          (s) => s.stage === i.tickets.indexOf(t) && s.taskId && !ended(get(s.taskId)),
        )
        ensure(!unfinished, '请先完成本阶段的「' + unfinished?.name + '」任务')
        if (i.rules?.finish !== false && i.tickets.every((x) => x === t || x.finished))
          ensure(
            !needsChildren(i) || !w.items.some((x) => x.parent === i.id && !ended(x)),
            '还有未完成的子任务，请先处理子任务',
          )
        t.finished = anchor
        delete t.returnedFrom
        t.began = t.began || anchor
        t.actual = c.hours ?? (t.actual || t.planned)
        if (c.note !== undefined) t.output = c.note
        i.actual = total(i.tickets, 'actual')
        const next = current(i)
        if (next) {
          startReady(i)
        } else if (i.rules?.finish !== false) {
          i.status = '已完成'
          i.finished = anchor
        }
        detail =
          action +
          '「' +
          t.name +
          '」' +
          (next
            ? '，进入「' + next.name + '」，交给' + who(w, next.owner)
            : i.rules?.finish === false
              ? '，等待完成任务'
              : '，' + i.kind + '已完成')
      } else if (action === '开始处理' || action === '恢复' || reopen) {
        i.status = i.kind === '缺陷' ? '缺陷处理中' : '处理中'
        i.began = i.began || anchor
        i.finished = undefined
        i.resolution = ''
        if (reopen) {
          i.rejection = c.note?.trim()
          i.resultNote = ''
        }
      } else if (action === '提交修复') {
        i.began ??= anchor
        i.status = '回归验证中'
        i.resolution = c.result || '修复完成'
        i.resultNote = c.note?.trim()
        delete i.rejection
        detail = '提交处理结果 · ' + i.resolution
      } else if (action === '验证通过' || action === '结束处理') {
        i.status = i.kind === '缺陷' ? '关闭' : '已处理'
        i.finished = anchor
        if (i.kind !== '缺陷') i.resolution = c.note || i.resolution || '已解决'
      } else if (pause) i.status = '暂时搁置'
      log(i.id, detail + (c.note ? ' · ' + c.note : ''))
      if (t) w.logs[0].work = t.id
      break
    }
    case 'workflow': {
      const i = get(c.id)
      ensure(i.kind === '任务' && !isSet(i) && !ended(i), '该事项不能调整工作流程')
      const nodes = c.steps
      const problems = workflowIssues(
        w,
        nodes,
        i.form,
        i.mode === '美术资产任务' || i.type === '美术资产任务',
      )
      ensure(!problems.length, problems[0]?.message)
      const before = asNodes(i.tickets)
      for (const node of before) {
        const t = i.tickets.find((x) => x.id === node.id)!
        if (!t.began && !t.finished) continue
        const next = nodes.find((n) => n.id === node.id)
        const kept =
          next &&
          next.name === node.name &&
          next.description === node.description &&
          next.check === node.check &&
          next.planned === node.planned &&
          (['assign', 'inputs', 'outputs', 'after'] as const).every(
            (k) => JSON.stringify(next[k]) === JSON.stringify(node[k]),
          )
        ensure(kept, '已开始或已完成的节点不能删除、改写或添加前置依赖')
      }
      const ids = new Map<string, string>()
      for (const n of nodes)
        if (!before.some((p) => n.id === p.id)) ids.set(n.id, 'W' + ++w.nextId * 100)
      const raw = toTickets(nodes, i.owner, i.start, i.end).map((t) => {
        const old = i.tickets.find((x) => x.id === t.id)
        if (old && (old.finished || old.began)) return { ...old, after: t.after }
        const owner = t.assign ? ownerFor(w, t.assign, i) : (old?.owner ?? i.owner)
        available(owner)
        return {
          ...t,
          owner,
          ...(old
            ? {
                actual: old.actual,
                start: old.start,
                end: old.end,
                output: old.output,
                fields:
                  t.outputs?.length || old.outputs?.length
                    ? {
                        ...initialValues(t.outputs ?? []),
                        ...Object.fromEntries(
                          Object.entries(old.fields ?? {}).filter(([field]) => {
                            const previous = old.outputs?.find((v) => v.id === field)
                            return (
                              !previous ||
                              t.outputs?.some(
                                (v) => v.id === field && previous.field.kind === v.field.kind,
                              )
                            )
                          }),
                        ),
                      }
                    : old.fields,
                requiredFields: old.requiredFields,
                unscheduled: old.unscheduled,
              }
            : { fields: initialValues(t.outputs ?? []) }),
        }
      })
      i.tickets = remapWork(raw, ids)
      i.planned = total(i.tickets, 'planned')
      i.actual = total(i.tickets, 'actual')
      if (i.status === '进行中') startReady(i)
      checkIssue(w, i)
      log(i.id, '编辑了工作流程，共 ' + nodes.length + ' 个节点')
      break
    }
    case 'ticket': {
      const i = get(c.id),
        t = i.tickets.find((x) => x.id === c.ticket)
      ensure(t, '工单不存在')
      if (c.patch.owner) available(c.patch.owner)
      if (c.patch.unscheduled) ensure(!t.began && !t.finished, '已经开始或完成的工单不能移除排期')
      if (c.patch.fields) {
        ensure(!t.finished, '已完成工单的自定义输出不可变更')
        const error = valuesError(w, '工单', c.patch.fields, t, t.fields, true)
        ensure(!error, error)
      }
      Object.assign(t, c.patch)
      if (c.patch.start || c.patch.end) {
        t.unscheduled = false
        if (t.start < i.start) i.start = t.start
        if (t.end > i.end) i.end = t.end
      }
      if (c.patch.planned !== undefined) i.planned = total(i.tickets, 'planned')
      if (c.patch.actual !== undefined) i.actual = total(i.tickets, 'actual')
      checkIssue(w, i)
      log(
        i.id,
        c.patch.unscheduled
          ? '取消了工单「' + t.name + '」的排期'
          : c.patch.start || c.patch.end
            ? '工单「' + t.name + '」排期调整为 ' + t.start + ' 至 ' + t.end
            : '更新了工单「' + t.name + '」',
      )
      w.logs[0].work = t.id
      break
    }
    case 'comment': {
      ensure(c.text.trim() || c.attachments?.length, '请输入评论或添加附件')
      ensure(c.text.length <= commentTextLimit, '评论最多 ' + commentTextLimit + ' 字')
      ensure(
        c.ids.length === 1 || !(c.attachments?.length || c.replyTo || c.work),
        '回复或附件只能关联一个事项',
      )
      for (const id of c.ids) {
        const item = get(id)
        if (c.replyTo)
          ensure(
            w.logs.some((l) => l.id === c.replyTo && l.target === id),
            '原动态不存在或已删除',
          )
        if (c.work)
          ensure(
            item.tickets.some((t) => t.id === c.work),
            '当前工单不存在',
          )
        log(id, c.text.trim(), 'comment')
        Object.assign(w.logs[0], { attachments: c.attachments, replyTo: c.replyTo, work: c.work })
      }
      break
    }
    case 'reviseComment':
    case 'removeComment': {
      const l = w.logs.find((l) => l.id === c.id)
      ensure(l?.action === 'comment' && l.actor === me, '只能修改或删除自己的评论')
      if (c.type === 'removeComment') w.logs = w.logs.filter((x) => x.id !== c.id)
      else {
        const files = c.attachments ?? l.attachments
        ensure(c.text.trim() || files?.length, '请输入评论或添加附件')
        ensure(c.text.length <= commentTextLimit, '评论最多 ' + commentTextLimit + ' 字')
        Object.assign(l, { attachments: files, text: c.text.trim(), editedAt: at })
      }
      break
    }
    case 'remind':
      c.ids.forEach((id) => log(get(id).id, c.text, c.type))
      break
    case 'publishSteps': {
      const i = get(c.id),
        p = i.pipeline
      ensure(p && i.kind === '管线实例' && !ended(i), '管线未找到或已结束')
      ensure(w.items.length + c.indices.length <= 260, '演示空间剩余容量不足')
      for (const index of c.indices) {
        const step = p.steps[index]
        ensure(step && !step.taskId, '当前步骤无效或已下发')
        ensure(!i.tickets[step.stage]?.finished, '当前步骤所属阶段已结束')
        available(step.owner)
        const { start, end } = stepRange(p, step, i.start)
        const id = 'T' + ++w.nextId
        const row: Issue = {
          id,
          title: (p.prefix === false ? step.name : i.title + ' · ' + step.name).slice(0, 120),
          type: '管线任务',
          form: step.outputs,
          fields: initialValues(step.outputs || []),
          description:
            step.description?.trim() ||
            '来自「' +
              i.title +
              '」的' +
              p.stages[step.stage].name +
              '阶段，按节点排期提交「' +
              step.name +
              '」的交付结果。',
          kind: '任务',
          status: '待启动',
          start,
          end,
          planned: 8 * step.days,
          actual: 0,
          owner: step.owner,
          qa: i.qa,
          pm: i.pm,
          priority: i.priority,
          attachments: [],
          parent: '',
          created: anchor,
          creator: me,
          version: i.version,
          linked: [i.id],
          following: false,
          tickets: cleanTickets(makeTickets([step.name], step.owner, start, end), w.nextId),
        }
        if (step.workflow?.length) {
          row.tickets = cleanTickets(toTickets(step.workflow, step.owner, start, end), w.nextId)
          row.planned = total(row.tickets, 'planned')
          for (const t of row.tickets) {
            if (t.assign && t.assign.source !== '无') t.owner = ownerFor(w, t.assign, row)
            available(t.owner)
            if (t.outputs) t.fields = initialValues(t.outputs)
          }
        } else row.tickets[0].planned = row.planned
        scope(id, '', row.version, '管线下发')
        checkIssue(w, row)
        checkDefect(w, row)
        step.taskId = id
        i.linked.push(id)
        w.items.unshift(row)
        log(id, '由管线 ' + i.id + ' 下发')
        log(i.id, '下发「' + step.name + '」至 ' + who(w, step.owner) + ' · ' + id)
        created = id
      }
      break
    }

    case 'feedbackStatus': {
      const i = get(c.id)
      ensure(i.kind === '反馈' && !ended(i), '仅可变更待处理、处理中或搁置的反馈')
      ensure(c.status !== '已处理' || c.result?.trim(), '请填写反馈的处理结果')
      i.status = c.status
      if (i.status === '待处理') i.began = undefined
      else if (i.status !== '暂时搁置') i.began = i.began || anchor
      if (i.status === '已处理') {
        i.resolution = c.result
        i.finished = anchor
      }
      log(i.id, '变更反馈状态为' + c.status + (i.resolution ? '，' + i.resolution : ''))
      break
    }
    case 'topic': {
      const i = get(c.id)
      ensure(!i.topic || !c.channel, '请先解绑已关联的话题')
      i.topic = c.channel.trim()
      log(i.id, i.topic ? '创建并绑定话题 · ' + i.topic : '解绑了话题')
      break
    }
    case 'deleteIssue': {
      const i = get(c.id)
      ensure(i.kind !== '管线实例', '请在管线中管理该实例')
      ensure(!w.items.some((x) => x.parent === i.id), '请先移除子任务')
      ensure(
        !w.items.some((x) => x.pipeline?.steps.some((s) => s.taskId === i.id)),
        '管线下发的任务需要保留来源',
      )
      if (i.version) scope(i.id, i.version, '', '删除' + i.kind)
      for (const row of w.items) {
        row.linked = row.linked.filter((id) => id !== i.id)
        for (const feedback of row.reviews || [])
          if (feedback.defectId === i.id) delete feedback.defectId
        if (row.predecessors) row.predecessors = row.predecessors.filter((id) => id !== i.id)
      }
      w.items = w.items.filter((x) => x !== i)
      w.logs = w.logs.filter((l) => l.target !== i.id || l.action === 'scope')
      break
    }
    case 'link':
    case 'bind': {
      const a = get(c.id),
        ids = c.type === 'bind' ? c.ids : [c.other]
      const relation = c.type === 'bind' ? c.relation : '关联'
      if (a.kind === '缺陷' && relation === '关联' && !c.remove)
        ensure(ids.filter((id) => get(id).kind === '任务').length <= 1, '缺陷只能绑定一个任务')
      function link(x: Issue, y: Issue, remove = false) {
        if (remove) {
          ensure(
            !x.pipeline?.steps.some((s) => s.taskId === y.id) &&
              !y.pipeline?.steps.some((s) => s.taskId === x.id),
            '管线下发的任务需要保留来源',
          )
          x.linked = x.linked.filter((id) => id !== y.id)
        } else if (!x.linked.includes(y.id)) x.linked.push(y.id)
        log(x.id, (remove ? '取消关联 ' : '关联了 ') + y.id + ' ' + y.title)
      }
      for (const id of ids) {
        const b = get(id)
        ensure(a !== b, '不能关联当前事项')
        if (relation === '子任务') {
          ensure(a.kind === '任务' && b.kind === '任务', '仅任务可以建立父子关系')
          ensure(c.remove ? b.parent === a.id : !ended(a), '请检查父任务状态')
          const old = b.parent
          b.parent = c.remove ? '' : a.id
          if (old) log(old, '解绑子任务 ' + b.id)
          if (!c.remove) log(a.id, '添加子任务 ' + b.id)
          checkIssue(w, b)
          log(b.id, (c.remove ? '解绑父任务 ' : '绑定父任务 ') + a.id)
        } else if (relation === '前置任务') {
          ensure(a.kind === '任务' && b.kind === '任务', '请选择任务作为前置')
          a.predecessors = c.remove
            ? (a.predecessors || []).filter((x) => x !== id)
            : [...new Set([...(a.predecessors || []), id])]
          log(a.id, (c.remove ? '移除前置任务 ' : '添加前置任务 ') + id)
        } else {
          if (!c.remove)
            for (const other of transferredFrom(w, a, b, relation)) {
              const bug = a.kind === '缺陷' ? a : b
              link(other, bug, true)
              link(bug, other, true)
            }
          link(a, b, c.remove)
          link(b, a, c.remove)
        }
      }
      if (relation !== '关联') checkLinks(w)
      break
    }
    case 'savePreferences': {
      ensure(/^(task|bug)_[a-zA-Z0-9_-]+$/.test(c.key), '保存位置不可用')
      w.viewPreferences = { ...w.viewPreferences, [c.key]: c.value }
      break
    }
    case 'viewLayout': {
      const expected = viewList(w, c.kind)
        .filter((v) => v.scope === '公共')
        .map((v) => v.id)
      const used = c.nodes.flatMap((n) => n.children || [n.id])
      const allIds = c.nodes.flatMap((n) => [n.id, ...(n.children || [])])
      ensure(new Set(allIds).size === allIds.length, '分组或视图不能重复')
      ensure(
        used.length === expected.length && expected.every((id) => used.includes(id)),
        '视图已变化，请刷新列表',
      )
      const names = c.nodes.filter((n) => n.children).map((n) => n.name?.trim() || '')
      ensure(
        names.every((n) => n && n.length <= 30) && new Set(names).size === names.length,
        '分组名不能为空、重复或超过30个字符',
      )
      w.viewLists = { ...w.viewLists, [c.kind]: c.nodes }
      break
    }
    case 'view': {
      const v = { ...c.value, id: c.value.id || 'view' + ++w.nextId }
      ensure(
        !w.views.some((row) => row.kind === v.kind && row.id !== v.id && row.name === v.name),
        '已有同名视图',
      )
      ensure(c.remove || v.name.length <= 15, '视图名最多 15 个字符')
      if (v.kind === '任务' || v.kind === '缺陷') {
        const prior = w.views.find((x) => x.id === v.id)
        ensure(!c.value.id || prior?.kind === v.kind, '视图不存在')
        ensure(!prior || prior.scope === v.scope, '已创建的视图不可更改类型')
        ensure(
          c.remove || !viewList(w, v.kind).some((x) => x.id !== v.id && x.name === v.name),
          '已有同名视图',
        )
        if (v.scope === '公共' && c.folder !== undefined && !c.remove) {
          const nodes = publicNodes(w, v.kind)
          ensure(!c.folder || nodes.some((n) => n.children && n.id === c.folder), '分组不存在')
          if (!prior || (nodes.find((n) => n.children?.includes(v.id))?.id || '') !== c.folder)
            w.viewLists = { ...w.viewLists, [v.kind]: insertInto(nodes, v.id, c.folder) }
        }
      }
      upsert(w.views, v, c.remove)
      created = v.id
      break
    }
    case 'version': {
      const prev = w.versions.find((v) => v.id === c.value.id)
      const v = {
        ...c.value,
        id: c.value.id || 'v' + ++w.nextId,
        frozen: prev?.frozen,
        sealedAt: prev?.sealedAt,
        actualStart: prev?.actualStart,
        actualEnd: prev?.actualEnd,
        inSince: prev?.inSince,
        outSince: prev?.outSince,
      }
      available(v.owner)
      const invalid = invalidVersion(v)
      ensure(!invalid, invalid)
      ensure(!c.value.id || prev, '未找到该版本')
      if (v.status !== '未开始' && prev?.status !== '进行中') v.actualStart ??= now
      if (v.status === '未开始') delete v.actualStart
      if (v.status === '已完成') v.actualEnd ??= now
      if (v.lockIn && !prev?.lockIn) v.inSince ??= now
      if (v.lockOut && !prev?.lockOut) v.outSince ??= now
      if (!v.lockIn && prev?.lockIn && v.lockInAt === prev.lockInAt) delete v.lockInAt
      if (!v.lockOut && prev?.lockOut && v.lockOutAt === prev.lockOutAt) delete v.lockOutAt
      ensure(!w.versions.some((x) => x.name === v.name && x.id !== v.id), '已有同名版本')
      if (prev?.status === '已完成') ensure(v.status === '已完成', '已完成的版本不能重新开启')
      if (v.status === '已完成') {
        v.lockIn = true
        v.lockOut = true
      }
      if ((c.seal || v.status === '已完成') && !v.frozen) {
        freezeVersion(w, v, now)
        log(v.id, '记录封版快照，锁定任务移入与移出', 'system')
      }
      upsert(w.versions, v)
      synchronizeVersions(w, now)
      log(v.id, prev ? '更新版本设置' : '新建版本', 'system')
      created = v.id
      break
    }
    case 'member': {
      const candidate = { ...c.value, id: c.value.id || 'u' + ++w.nextId }
      const m = setRoles(candidate, memberRoles(candidate))
      if (m.teams)
        ensure(
          m.teams.every((k) => groupNames(w).includes(k)),
          '请选择已有用户组',
        )
      ensure(
        !w.members.some((x) => !x.removed && x.name === m.name && x.id !== m.id),
        '项目中已有同名成员',
      )
      ensure(m.id !== me || m.role === '管理员', '请保留当前演示账号的管理员权限')
      upsert(w.members, m)
      log(m.id, '更新项目成员 ' + m.name, 'system')
      break
    }
    case 'addDirectory': {
      const list = directory(w)
      if (c.team) ensure(groupNames(w).includes(c.team), '用户组不存在')
      for (const id of c.ids) {
        const found = list.find((m) => m.id === id)
        ensure(found, '该成员已加入项目或不在通讯录中')
        const m = c.team ? setTeams(found, [...memberTeams(found), c.team]) : found
        upsert(w.members, m)
        log(m.id, '添加项目成员 ' + m.name, 'system')
      }
      break
    }
    case 'membership': {
      ensure(!!c.role !== !!c.team, '请指定角色或用户组')
      if (c.team) ensure(groupNames(w).includes(c.team), '用户组不存在')
      for (const id of c.ids) {
        const m = w.members.find((x) => x.id === id && !x.removed)
        ensure(m, '仅可选择项目内的成员')
        if (c.role) {
          const values = memberRoles(m)
          ensure(id !== me || c.role !== '管理员' || !c.remove, '请保留当前演示账号的管理员权限')
          Object.assign(
            m,
            setRoles(m, c.remove ? values.filter((r) => r !== c.role) : [...values, c.role]),
          )
        } else if (c.team) {
          const values = memberTeams(m)
          Object.assign(
            m,
            setTeams(m, c.remove ? values.filter((t) => t !== c.team) : [...values, c.team]),
          )
        }
        log(
          id,
          m.name +
            (c.remove ? ' 移出' : ' 加入') +
            (c.role ? '角色 ' + roleNames[c.role] : '用户组 ' + c.team),
          'system',
        )
      }
      break
    }
    case 'group': {
      const names = new Set(groupNames(w))
      if (c.previous) {
        ensure(names.has(c.previous), '用户组已被修改，请刷新')
        names.delete(c.previous)
      }
      if (c.remove) {
        ensure(c.previous === undefined || c.previous === c.name, '用户组已变更')
        ensure(
          !w.members.some((m) => memberTeams(m).includes(c.name) && !m.removed),
          '请先将组内成员转移至其他用户组',
        )
        names.delete(c.name)
      } else {
        ensure(!names.has(c.name), '用户组名称重复')
        names.add(c.name)
        if (c.previous) renameTeamReferences(w, c.previous, c.name)
      }
      w.userGroups = [...names]
      log('settings', (c.remove ? '移除用户组 ' : '更新用户组 ') + c.name, 'system')
      break
    }
    case 'removeMembers': {
      for (const id of c.ids) {
        const m = w.members.find((x) => x.id === id)
        ensure(m && id !== me, '不能移除当前账号')
        ensure(
          !w.items.some(
            (i) =>
              !ended(i) &&
              (i.owner === id ||
                i.qa === id ||
                i.pm === id ||
                i.defectPlan?.some((n) => n.owner === id) ||
                i.reviews?.some((r) => !r.defectId && (r.owner === id || r.qa === id)) ||
                i.tickets.some((t) => !t.finished && t.owner === id)),
          ),
          '「' + m.name + '」仍有进行中的工作，请先转交',
        )
        ensure(
          !w.versions.some((v) => v.owner === id && v.status !== '已完成') &&
            !w.items.some(
              (i) =>
                !ended(i) &&
                (i.pipeline?.ownerIds?.includes(id) || i.pipeline?.steps.some((s) => s.owner === id)),
            ),
          '「' + m.name + '」仍负责管线或版本，请先转交',
        )
        m.removed = true
        log(id, '移出项目成员 ' + m.name, 'system')
      }
      break
    }
    case 'permissions':
      ensure(
        c.role !== '管理员' &&
          c.values.every(
            (v) => permNames.includes(v) && (v === '查看项目' || canChangePoint(c.role, v)),
          ),
        '不支持修改该权限',
      )
      w.permissions[c.role] = [...new Set(['查看项目', ...c.values])]
      log('settings', '更新' + roleNames[c.role] + '权限', 'system')
      break
    case 'config': {
      const v = { ...c.value, id: c.value.id || 'cfg' + ++w.nextId }
      const old = w.configs.find((x) => x.id === v.id)
      if (c.value.id) ensure(old && v.category === old.category, '找不到原有配置')
      if (v.category === '版本模版配置' && !c.remove) ensure(v.description.trim(), '请填写模板内容')
      if (v.category === '字段管理' && !c.remove) {
        if (old)
          ensure(
            spec(old).kind === spec(v).kind && spec(old).target === spec(v).target,
            '不可变更已有字段的内容类型和所属范围',
          )
        const err = definitionError(w, v)
        ensure(!err, err)
        ensure(old || customFields(w, spec(v).target).length < 60, '同一分类最多可用 60 个自定义字段')
      }
      if (v.pipeline && !c.remove && v.active) {
        checkPipeline(v.pipeline)
        const error = blueprintProblems(w, v.pipeline, { template: true, trim: true })[0]
        ensure(!error, error?.text || '请检查管线编排')
        if (v.pipeline.managers) ensure(v.pipeline.managers.length, '请至少添加一个管理员')
        for (const uid of [...(v.pipeline.managers ?? []), ...(v.pipeline.pms ?? [])]) available(uid)
        v.pipeline = { ...v.pipeline, name: v.name, templateId: v.id }
        v.pipeline.steps.forEach((step) => available(step.owner))
      }
      if (v.category === '管线模版管理') ensure(v.pipeline, '缺少管线编排')
      if (v.category === '任务模版管理' && !c.remove && v.active) {
        if (v.task?.managers) ensure(v.task.managers.length, '请指定流程管理员')
        for (const uid of [...(v.task?.managers ?? []), ...(v.task?.pms ?? [])]) available(uid)
        const formErrors = definitionProblems(w, v.task?.form || [], '任务')
        ensure(!formErrors.length, formErrors[0])
        if (v.task?.steps && modeOf(v) !== '任务集') {
          const errors = workflowIssues(w, v.task.steps, v.task.form, modeOf(v) === '美术资产任务')
          ensure(!errors.length, errors[0]?.message)
          v.options = v.task.steps.map((n) => n.name)
        }
        if (modeOf(v) === '任务集') {
          const rows = v.task?.children?.rows ?? []
          const invalid = graphError(rows)
          ensure(!invalid, invalid)
          rows.forEach((row) => {
            ensure(row.template !== v.id, '子任务不能引用当前任务集')
            const error = childError(w, row, false)
            ensure(!error, error)
          })
        } else ensure(v.options.length, '请添加至少一个工单')
      }
      ensure(
        !w.configs.some(
          (x) =>
            x.id !== v.id &&
            x.name === v.name &&
            x.category === v.category &&
            (v.category !== '字段管理' || spec(x).target === spec(v).target),
        ),
        '已存在相同名称',
      )
      if (v.category === '任务模版管理' && (!v.active || c.remove))
        ensure(
          w.configs.some((x) => x.id !== v.id && x.active && x.category === v.category),
          '至少保留一个任务模版',
        )
      upsert(w.configs, v, c.remove)
      created = v.id
      break
    }
  }
  // Evaluate scheduled starts on workspace writes. No background jobs are required for a demo.
  for (const i of w.items)
    if (
      i.autoStart &&
      i.status === '待启动' &&
      i.start <= anchor &&
      (!i.rules?.startAt ||
        i.start < anchor ||
        new Date(Date.parse(at) + 8 * 3600000).toISOString().slice(11, 16) >= i.rules.startAt) &&
      !blocking(w, i).length
    ) {
      const error = valuesError(w, '任务', i.fields, undefined, i.fields, false, i.form)
      if (error) continue
      i.status = '进行中'
      i.began = anchor
      startReady(i)
      log(i.id, '按计划自动启动任务', 'system')
    }
  for (const i of w.items) {
    if (i.kind !== '任务' || ended(i)) continue
    const times =
      !isSet(i) && i.rules?.syncDates && i.tickets.every((t) => !t.unscheduled) ? i.tickets : []
    if (times.length) {
      i.start = times.map((t) => t.start).sort()[0]
      i.end = times
        .map((t) => t.end)
        .sort()
        .at(-1)!
    }
  }
  rollUpSets(w)
  w.logs = w.logs.slice(0, 330)
  return { workspace: w, created }
}
