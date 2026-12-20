import type {
  Config,
  FieldValues,
  FormDef,
  Issue,
  Ticket,
  WorkNode,
  Workspace,
  AssigneeRule,
  FieldTarget,
} from './types'
import { memberRoles, memberTeams } from './access'
import { graphError, upstream } from './graph'
import { customFields, definitionError, spec, displayField } from './fields'
import { who, verName, range } from './utils'
import { makeTickets } from './seed'

export const standardRefs = [
  { id: 'title', name: '任务名称', kind: '单行文本' },
  { id: 'owner', name: '负责人', kind: '人员单选' },
  { id: 'pm', name: '责任PM', kind: '人员单选' },
  { id: 'version', name: '所属版本', kind: '单选' },
  { id: 'dates', name: '计划排期', kind: '日期区间' },
  { id: 'description', name: '任务描述', kind: '富文本' },
]
export function readRef(w: Workspace, i: Issue, ref: { node: string; field: string }) {
  const source = i.tickets.find((t) => t.id === ref.node)
  if (source && ref.field === 'output') return source.output || '暂未填写'
  if (ref.node === 'task') {
    const raw: Record<string, string> = {
      title: i.title,
      owner: who(w, i.owner),
      pm: who(w, i.pm),
      version: verName(w, i.version),
      dates: range(i.start, i.end),
      description: i.description,
    }
    if (standardRefs.some((x) => x.id === ref.field)) return raw[ref.field]
  }
  const f = (source ? source.outputs : [...customFields(w, '任务'), ...(i.form ?? [])])?.find(
    (x) => x.id === ref.field,
  )
  return f
    ? displayField(w, f, (source ? source.fields : i.fields)?.[f.id] || '') || '暂未填写'
    : '来源已移除'
}
export function refOptions(w: Workspace, nodes: WorkNode[], form: FormDef[] = []) {
  const task = [
    ...standardRefs,
    ...[...customFields(w, '任务'), ...form].map((f) => ({
      id: f.id,
      name: f.name,
      kind: spec(f).kind,
    })),
  ]
  return [
    ...task.map((f) => ({ ...f, node: 'task', source: '需求详情' })),
    ...nodes.flatMap((n) => [
      { id: 'output', node: n.id, source: n.name, name: '工单输出', kind: '富文本' },
      ...(n.outputs ?? []).map((f) => ({
        id: f.id,
        node: n.id,
        source: n.name,
        name: f.name,
        kind: f.field.kind,
      })),
    ]),
  ]
}
export function definitionProblems(w: Workspace, defs: FormDef[], target: FieldTarget) {
  const issues: string[] = []
  if (new Set(defs.map((f) => f.id)).size !== defs.length) issues.push('字段编号重复')
  if (new Set(defs.map((f) => f.name.trim())).size !== defs.length) issues.push('字段标题重复')
  for (const f of defs) {
    const error = definitionError(w, f)
    if (error) issues.push((f.name || '未命名字段') + ' · ' + error)
    if (
      f.field.target !== target ||
      !f.active ||
      w.configs.some((g) => g.category === '字段管理' && g.id === f.id)
    )
      issues.push('请检查字段所属范围或编号')
  }
  return issues
}
export type Problem = { id: string; category: string; message: string }
export function workflowIssues(w: Workspace, nodes: WorkNode[], form: FormDef[] = [], art = false) {
  const errors: Problem[] = []
  const issue = (id: string, category: string, message: string) => errors.push({ id, category, message })
  const graph = graphError(nodes)
  if (graph) issue('', '构成回环', graph)
  if (!nodes.length) issue('', '缺少输入/输出', '至少需要一个操作节点')
  if (nodes.length > 32) issue('', '工单数量', '最多可配置 32 张工单')
  if (art && (nodes.filter((x) => !x.check).length !== 1 || nodes.some((x) => x.source && x.check)))
    issue('', '美术资产任务', '请将唯一执行单放在所有审核单之前')
  const refs = refOptions(w, nodes, form)
  for (const node of nodes) {
    const errors: string[] = []
    const { id, after, source, sink, name, assign } = node
    const prior = upstream(nodes, id)
    const next = nodes.some((n) => n.after.includes(id))
    if (!after.length && !source) errors.push('输入')
    if (!next && !sink) errors.push('输出')
    if (errors.length)
      issue(id, '缺少输入/输出', (name || '未命名工单') + ' 节点缺少' + errors.join('、'))
    if ((after.length && source) || (next && sink)) issue(id, '冗余连线', name + ' 同时连接了端点和工单')
    if (!name.trim() || name.length > 120 || id === 'task') issue(id, '节点内容', '请填写有效的工单名称')
    if (node.planned < 0 || node.planned % 0.5 !== 0 || node.planned > 10000)
      issue(id, '节点内容', name + ' 请按 0.5 小时设置计划工时')
    if (assign?.source === '指定成员' && !w.members.some((m) => m.id === assign.member && !m.removed))
      issue(id, '默认负责人', name + ' 请选择在职成员')
    if (
      assign?.source === '引用任务字段' &&
      !refs.some((x) => x.node === 'task' && x.id === assign.field && x.kind === '人员单选')
    )
      issue(id, '默认负责人', name + ' 请选择人员单选字段')
    for (const ref of node.inputs || []) {
      if (
        (ref.node !== 'task' && !prior.has(ref.node)) ||
        !refs.some((f) => f.node === ref.node && ref.field === f.id)
      )
        issue(id, '无效引用', name + ' 的输入只能来自任务表单或上游工单')
    }
    if ((node.outputs?.length ?? 0) > 32) issue(id, '工单输出', name + ' 最多可配置 32 项输出')
    if ((node.inputs?.length ?? 0) > 60) issue(id, '工单输入', name + ' 最多可引用 60 项内容')
    for (const e of definitionProblems(w, node.outputs || [], '工单'))
      issue(id, '工单输出', name + ' · ' + e)
  }
  return errors
}
export function ownerFor(
  w: Workspace,
  rule: AssigneeRule | undefined,
  source: { owner: string; pm: string; fields?: FieldValues },
) {
  if (rule?.source === '指定成员') return rule.member ?? ''
  const field = rule?.field ?? ''
  const owner =
    rule?.source === '引用任务字段'
      ? field === 'pm'
        ? source.pm
        : field === 'owner'
          ? source.owner
          : source.fields?.[field] || source.owner
      : source.owner
  if (rule?.source === '部门主管' || (rule?.source === '引用任务字段' && rule.manager)) {
    const dept = w.members.find((m) => m.id === owner)?.dept
    return (
      w.members.find(
        (m) =>
          !m.removed && !!dept && memberTeams(m).includes(dept) && memberRoles(m).includes('项目负责人'),
      )?.id ||
      source.pm ||
      owner
    )
  }
  return owner
}
export function toTickets(nodes: WorkNode[], owner: string, start: string, end: string) {
  const slots = makeTickets(
    nodes.map((n) => n.name),
    owner,
    start,
    end,
  )
  return nodes.map((n, j): Ticket => ({
    ...slots[j],
    id: n.id,
    after: n.after,
    check: n.check,
    planned: n.planned,
    description: n.description,
    owner: n.assign?.source === '指定成员' ? n.assign.member || owner : owner,
    assign: n.assign,
    inputs: n.inputs,
    outputs: n.outputs,
  }))
}
export function defaultNodes(template?: Config): WorkNode[] {
  if (template?.task?.steps) return structuredClone(template.task.steps)
  const art = template?.name === '美术资产任务'
  const names =
    art && template?.id === 'a1'
      ? ['资产制作', '美术验收']
      : template?.options.length
        ? template.options
        : ['执行单']
  return names.map((name, j) => ({
    id: 'n' + j,
    name,
    source: j === 0,
    sink: j === names.length - 1,
    after: j ? ['n' + (j - 1)] : [],
    check: art ? j > 0 : /审核|验收|评审|回归/.test(name),
    planned: 8,
  }))
}
