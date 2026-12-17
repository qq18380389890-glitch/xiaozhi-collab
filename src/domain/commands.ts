import type { Command, Issue, Result, Workspace, Log, Patch, Ticket } from './types'
import { me, permNames } from './types'
import { seed, makeTickets } from './seed'
import { stepRange } from './pipeline'
import {
  addDays,
  businessDay,
  current,
  diffDays,
  ended,
  late,
  nextAction,
  total,
  verName,
  who,
} from './utils'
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
  if (p.priority && p.priority !== i.priority) updates.push('优先级调整为 ' + p.priority)
  if (p.start || p.end) updates.push('排期调整为 ' + (p.start || i.start) + ' 至 ' + (p.end || i.end))
  if (p.planned !== undefined) updates.push('计划工时调整为 ' + p.planned + ' 小时')
  if (p.actual !== undefined) updates.push('记录实际工时 ' + p.actual + ' 小时')
  if (p.following !== undefined) updates.push(p.following ? '关注了该事项' : '取消关注')
  if (p.pipeline) updates.push('更新管线编排')
  if (p.attachments) updates.push('更新附件')
  return updates.join('，') || '更新了' + i.kind + '信息'
}
function cleanTickets(ts: Ticket[], id: number) {
  return ts.map(({ name, owner, planned, start, end, check }, idx) => ({
    name,
    owner,
    planned,
    start,
    end,
    check,
    actual: 0,
    id: 'W' + (id * 100 + idx),
  }))
}
// A direct edit of the total changes only the active ticket. Preserve other people's hours.
function reconcileHours(issue: Issue, patch: Patch) {
  if (!issue.tickets.length) return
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
    ensure(!a?.lockOut && a?.status !== '已完成', '「' + a?.name + '」已锁定移出')
    ensure(!b?.lockIn && b?.status !== '已完成', '「' + b?.name + '」已锁定移入')
    if (from || to)
      log(
        id,
        '从「' + verName(w, from) + '」移至「' + verName(w, to) + '」' + (why ? '，' + why : ''),
        'scope',
        from,
        to,
      )
  }
  switch (c.type) {
    case 'reset':
      break
    case 'create': {
      ensure(w.items.length < 260, '演示数据已达上限，可在帮助中重置')
      const { reason, linkedTo, ...draft } = c.issue
      if (draft.version) ensure(reason?.trim(), '请填写加入版本原因')
      const id = { 任务: 'T', 缺陷: 'B', 管线实例: 'R', 反馈: 'F' }[draft.kind] + ++w.nextId
      const row: Issue = {
        ...draft,
        id,
        creator: me,
        created: anchor,
        following: draft.following ?? false,
        linked: [],
        actual: 0,
        tickets: cleanTickets(draft.tickets, w.nextId),
        status: draft.kind === '缺陷' ? '打开' : draft.kind === '反馈' ? '待处理' : '待启动',
      }
      ;[row.owner, row.pm, row.qa, ...row.tickets.map((t) => t.owner)].forEach(available)
      if (row.pipeline) row.pipeline.steps.forEach((s) => available(s.owner))
      if (row.tickets.length) row.planned = total(row.tickets, 'planned')
      checkIssue(w, row)
      if (row.parent) ensure(!ended(get(row.parent)), '父任务已完成，不能新增子任务')
      if (row.kind === '任务') {
        for (const field of w.configs.filter((f) => f.category === '字段管理' && f.required && f.active))
          ensure(row.fields?.[field.id]?.trim(), '请填写「' + field.name + '」')
      }
      scope(id, '', row.version, reason || '新建' + row.kind)
      if (linkedTo) {
        const other = get(linkedTo)
        other.linked.push(id)
        row.linked.push(other.id)
        log(other.id, '关联了' + row.kind + ' ' + id)
      }
      w.items.unshift(row)
      created = id
      log(id, '创建了' + row.kind)
      break
    }
    case 'patch': {
      const p = structuredClone(c.patch)
      ensure(Object.keys(p).length, '请指定变更内容')
      for (const id of c.ids) {
        const i = get(id)
        if (p.version !== undefined && p.version !== i.version) {
          ensure(c.reason?.trim(), '请填写版本变更原因')
          scope(id, i.version, p.version, c.reason)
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
        }
        const text = labelChange(w, i, p)
        if (p.start && p.start !== i.start && !p.tickets) {
          const diff = diffDays(p.start, i.start)
          for (const t of i.tickets) {
            t.start = addDays(diff, t.start)
            t.end = addDays(diff, t.end)
          }
        }
        if (p.tickets) {
          ensure(c.ids.length === 1 && i.status === '待启动', '已启动的流程请逐个更新工单')
          p.tickets = cleanTickets(p.tickets, ++w.nextId)
          p.tickets.forEach((t) => available(t.owner))
        }
        Object.assign(i, p)
        reconcileHours(i, p)
        checkIssue(w, i)
        if (p.version === undefined || Object.keys(p).length > 1) log(id, text)
      }
      break
    }
    case 'advance': {
      const i = get(c.id),
        t = current(i)
      const action = c.action
      const back = action === '不通过' && t?.check && i.status === '进行中'
      const reopen =
        action === '重新打开' && i.kind === '缺陷' && ['回归验证中', '关闭'].includes(i.status)
      const pause = action === '搁置' && i.kind === '反馈' && ['待处理', '处理中'].includes(i.status)
      ensure(action === nextAction(i) || back || reopen || pause, '当前状态不能执行该操作，请刷新后重试')
      let detail: string = action
      if (back || reopen) ensure(c.note?.trim(), '请填写退回原因')
      if (back && t) {
        const prior = i.tickets[Math.max(0, i.tickets.indexOf(t) - 1)]
        prior.finished = undefined
        prior.began = anchor
        detail = '「' + t.name + '」未通过，打回至「' + prior.name + '」，交给' + who(w, prior.owner)
      } else if (action === '启动') {
        i.status = '进行中'
        i.began = anchor
        if (t) t.began = anchor
        detail = '启动' + i.kind + (t ? '，当前工单「' + t.name + '」' : '')
      } else if (action === '完成' || action === '通过') {
        ensure(t, '没有待处理工单')
        const unfinished = i.pipeline?.steps.find(
          (s) => s.stage === i.tickets.indexOf(t) && s.taskId && !ended(get(s.taskId)),
        )
        ensure(!unfinished, '请先完成本阶段的「' + unfinished?.name + '」任务')
        if (t === i.tickets.at(-1))
          ensure(
            !w.items.some((x) => x.parent === i.id && !ended(x)),
            '还有未完成的子任务，请先处理子任务',
          )
        t.finished = anchor
        t.began = t.began || anchor
        t.actual = c.hours ?? (t.actual || t.planned)
        if (c.note !== undefined) t.output = c.note
        i.actual = total(i.tickets, 'actual')
        const next = current(i)
        if (next) next.began = anchor
        else {
          i.status = '已完成'
          i.finished = anchor
        }
        detail =
          action +
          '「' +
          t.name +
          '」' +
          (next ? '，进入「' + next.name + '」，交给' + who(w, next.owner) : '，' + i.kind + '已完成')
      } else if (action === '开始处理' || action === '恢复' || reopen) {
        i.status = i.kind === '缺陷' ? '缺陷处理中' : '处理中'
        i.began = i.began || anchor
        i.finished = undefined
        i.resolution = ''
      } else if (action === '提交修复') {
        i.status = '回归验证中'
        i.resolution = '修复完成'
      } else if (action === '验证通过' || action === '结束处理') {
        i.status = i.kind === '缺陷' ? '关闭' : '已处理'
        i.finished = anchor
        i.resolution = c.note || i.resolution || '已解决'
      } else if (pause) i.status = '暂时搁置'
      log(i.id, detail + (c.note ? ' · ' + c.note : ''))
      break
    }
    case 'ticket': {
      const i = get(c.id),
        t = i.tickets.find((x) => x.id === c.ticket)
      ensure(t, '工单不存在')
      if (c.patch.owner) available(c.patch.owner)
      Object.assign(t, c.patch)
      if (c.patch.planned !== undefined) i.planned = total(i.tickets, 'planned')
      if (c.patch.actual !== undefined) i.actual = total(i.tickets, 'actual')
      checkIssue(w, i)
      log(i.id, '更新了工单「' + t.name + '」')
      break
    }
    case 'comment':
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
          title: (i.title + ' · ' + step.name).slice(0, 120),
          type: '管线任务',
          description:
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
        row.tickets[0].planned = row.planned
        scope(id, '', row.version, '管线下发')
        checkIssue(w, row)
        step.taskId = id
        i.linked.push(id)
        w.items.unshift(row)
        log(id, '由管线 ' + i.id + ' 下发')
        log(i.id, '下发「' + step.name + '」至 ' + who(w, step.owner) + ' · ' + id)
        created = id
      }
      break
    }
    case 'link': {
      const a = get(c.id),
        b = get(c.other)
      ensure(a !== b, '不能关联当前事项')
      if (c.remove)
        ensure(
          !a.pipeline?.steps.some((s) => s.taskId === b.id) &&
            !b.pipeline?.steps.some((s) => s.taskId === a.id),
          '管线下发的任务需要保留来源',
        )
      for (const [x, y] of [
        [a, b],
        [b, a],
      ]) {
        if (c.remove) x.linked = x.linked.filter((id) => id !== y.id)
        else if (!x.linked.includes(y.id)) x.linked.push(y.id)
        log(x.id, (c.remove ? '取消关联 ' : '关联了 ') + y.id + ' ' + y.title)
      }
      break
    }
    case 'view': {
      const v = { ...c.value, id: c.value.id || 'view' + ++w.nextId }
      ensure(
        !w.views.some((row) => row.kind === v.kind && row.id !== v.id && row.name === v.name),
        '已有同名视图',
      )
      ensure(c.remove || v.name.length <= 15, '视图名最多 15 个字符')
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
      }
      available(v.owner)
      ensure(v.start <= v.freeze && v.freeze <= v.end, '封版日期应在版本周期内')
      ensure(!w.versions.some((x) => x.name === v.name && x.id !== v.id), '已有同名版本')
      if (prev?.status === '已完成') ensure(v.status === '已完成', '已完成的版本不能重新开启')
      if (v.status === '已完成') {
        v.lockIn = true
        v.lockOut = true
      }
      if ((c.seal || v.status === '已完成') && !v.frozen) {
        const rows = w.items.filter((i) => i.version === v.id && i.kind === '任务')
        v.sealedAt = anchor
        v.lockIn = true
        v.lockOut = true
        log(v.id, '记录封版快照，锁定任务移入与移出', 'system')
        v.frozen = {
          total: rows.length,
          done: rows.filter(ended).length,
          openLate: rows.filter((i) => late(i, anchor) && !ended(i)).length,
          finishedLate: rows.filter((i) => late(i, anchor) && ended(i)).length,
        }
      }
      upsert(w.versions, v)
      log(v.id, prev ? '更新版本设置' : '新建版本', 'system')
      created = v.id
      break
    }
    case 'member': {
      const m = { ...c.value, id: c.value.id || 'u' + ++w.nextId }
      ensure(
        !w.members.some((x) => !x.removed && x.name === m.name && x.id !== m.id),
        '项目中已有同名成员',
      )
      ensure(m.id !== me || m.role === '管理员', '请保留当前演示账号的管理员权限')
      upsert(w.members, m)
      log(m.id, '更新项目成员 ' + m.name, 'system')
      break
    }
    case 'group': {
      const names = new Set([
        ...(w.userGroups || []),
        ...w.members.filter((m) => !m.removed).map((m) => m.dept),
      ])
      if (c.previous) {
        ensure(names.has(c.previous), '用户组已被修改，请刷新')
        names.delete(c.previous)
      }
      if (c.remove) {
        ensure(!w.members.some((m) => m.dept === c.name && !m.removed), '请先将组内成员转移至其他用户组')
        names.delete(c.name)
      } else {
        ensure(!names.has(c.name), '用户组名称重复')
        names.add(c.name)
        if (c.previous)
          w.members.forEach((m) => {
            if (m.dept === c.previous) m.dept = c.name
          })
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
                i.tickets.some((t) => !t.finished && t.owner === id)),
          ),
          '「' + m.name + '」仍有进行中的工作，请先转交',
        )
        ensure(
          !w.versions.some((v) => v.owner === id && v.status !== '已完成') &&
            !w.items.some((i) => !ended(i) && i.pipeline?.steps.some((s) => s.owner === id)),
          '「' + m.name + '」仍负责管线或版本，请先转交',
        )
        m.removed = true
        log(id, '移出项目成员 ' + m.name, 'system')
      }
      break
    }
    case 'permissions':
      ensure(c.role !== '管理员' && c.values.every((v) => permNames.includes(v)), '不支持修改该权限')
      w.permissions[c.role] = [...new Set(['查看项目', ...c.values])]
      break
    case 'config': {
      const v = { ...c.value, id: c.value.id || 'cfg' + ++w.nextId }
      if (v.pipeline) {
        checkPipeline(v.pipeline)
        v.pipeline.steps.forEach((step) => available(step.owner))
      }
      if (v.category === '管线模版管理') ensure(v.pipeline, '缺少管线编排')
      if (v.category === '任务模版管理') ensure(v.options.length, '请添加至少一个工单')
      ensure(
        !w.configs.some((x) => x.id !== v.id && x.name === v.name && x.category === v.category),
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
  w.logs = w.logs.slice(0, 330)
  return { workspace: w, created }
}
