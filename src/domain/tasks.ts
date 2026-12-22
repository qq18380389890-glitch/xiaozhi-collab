import type { ChildDraft, ChildPlan, Config, Issue, IssueDraft, TaskMode, Workspace } from './types'
import { customFields, initialValues, valuesError } from './fields'
import { makeTickets, standardSteps } from './seed'
import { toTickets } from './workflow'

export const taskTemplates = (w: Workspace) =>
  w.configs.filter((x) => x.active && x.category === '任务模版管理')
export const byName = (w: Workspace, name: string) => taskTemplates(w).find((x) => x.name === name)
export function modeOf(t?: Config): TaskMode {
  return t?.task?.mode ?? (t?.name === '任务集' || t?.name === '美术资产任务' ? t.name : '标准任务')
}
export const blankPlan = (): ChildPlan => ({ prefix: true, rows: [] })
export function planOf(w: Workspace, t?: Config): ChildPlan {
  if (modeOf(t) !== '任务集') return blankPlan()
  if (t?.task?.children) return structuredClone(t.task.children)
  // The built-in set also works in workspaces saved before templates had editable child rows.
  if (t?.id === 'a2' && taskTemplates(w).some((x) => x.id === 'a0' && modeOf(x) !== '任务集')) {
    return {
      prefix: true,
      rows: ['资源准备', '界面接入', '整体验收'].map((name, j) => ({
        id: 'C' + j,
        name,
        template: 'a0',
        after: j ? ['C' + (j - 1)] : [],
      })),
    }
  }
  return blankPlan()
}
export function draftTickets(t: Config | undefined, owner: string, start: string, end: string) {
  if (modeOf(t) === '任务集') return []
  if (t?.task?.steps?.length) {
    const ts = toTickets(t.task.steps, owner, start, end)
    return modeOf(t) === '美术资产任务'
      ? ts.map((ticket) => ({ ...ticket, start: ticket.check ? end : start, end }))
      : ts
  }
  const names = t?.options.length ? t.options : standardSteps
  if (modeOf(t) === '美术资产任务') {
    const chosen = names.length > 2 && t?.id === 'a1' ? [names[1], names[2]] : names
    return makeTickets(chosen, owner, start, end).map((ticket, j) => ({
      ...ticket,
      start: j ? end : start,
      end,
      check: j > 0,
    }))
  }
  return makeTickets(names, owner, start, end)
}
export function childTitle(row: ChildDraft, t: Config | undefined, index: number) {
  return row.name.trim() || (t?.name ?? '子任务') + ' ' + (index + 1)
}
export { graphError } from './graph'
export function taskValues(w: Workspace, t?: Config, inherited: ChildDraft['fields'] = {}) {
  const fields = customFields(w, '任务', undefined, t?.task?.form)
  return {
    ...initialValues(fields),
    ...Object.fromEntries(
      fields.filter((f) => Object.hasOwn(inherited, f.id)).map((f) => [f.id, inherited[f.id]]),
    ),
  }
}
export function defaultPM(w: Workspace, t?: Config) {
  return t?.task?.pms?.find((id) => w.members.some((m) => m.id === id && !m.removed))
}

export function childIssues(
  w: Workspace,
  r: ChildDraft,
  creating: boolean,
  inherited?: ChildDraft['fields'],
) {
  const errors: Partial<Record<'template' | 'owner' | 'pm' | 'version' | 'fields', string>> = {}
  const t = taskTemplates(w).find((x) => x.id === r.template)
  if (!t) errors.template = '子任务类型已被删除或停用'
  else if (modeOf(t) === '任务集') errors.template = '子任务类型已改为任务集'
  for (const key of ['owner', 'pm'] as const)
    if (r[key] && !w.members.some((m) => m.id === r[key] && !m.removed)) errors[key] = '选择成员已离职'
  if (r.version && !w.versions.some((v) => v.id === r.version && !v.lockIn && v.status !== '已完成'))
    errors.version = '子任务版本不可移入'
  if (t && !errors.template && (creating || r.fields)) {
    const invalid = valuesError(
      w,
      '任务',
      { ...taskValues(w, t, inherited), ...r.fields },
      undefined,
      {},
      !creating,
      t.task?.form,
    )
    if (invalid) errors.fields = invalid
  }
  return errors
}
export function childError(...args: Parameters<typeof childIssues>) {
  return Object.values(childIssues(...args))[0] || ''
}
export function childIssue(
  w: Workspace,
  parent: Issue,
  plan: ChildPlan,
  r: ChildDraft,
  index: number,
  reason?: string,
): IssueDraft {
  const t = taskTemplates(w).find((x) => x.id === r.template)!
  const owner = r.owner || parent.owner
  const title = (plan.prefix ? parent.title + ' · ' : '') + childTitle(r, t, index)
  return {
    kind: '任务',
    type: t.name,
    parent: parent.id,
    title,
    owner,
    pm: r.pm || parent.pm,
    qa: parent.qa,
    version: r.version ?? parent.version,
    reason: reason || '随任务集创建',
    start: parent.start,
    end: parent.end,
    priority: r.priority ?? parent.priority,
    description: t.description || parent.description,
    tickets: draftTickets(t, owner, parent.start, parent.end),
    planned: 0,
    attachments: [],
    fields: { ...taskValues(w, t, parent.fields), ...r.fields },
  }
}
