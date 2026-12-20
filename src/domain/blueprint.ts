import {
  type Pipeline,
  type PipelineStep,
  type Stage,
  type FormDef,
  type InputRef,
  type Workspace,
  type Issue,
  me,
} from './types'
import { definitionProblems, workflowIssues } from './workflow'
import { graphError } from './graph'
import { rolesOf } from './pipeline'
import { memberTeams } from './access'
import { displayField } from './fields'

export type Focus = { kind: 'stage' | 'marker' | 'step' | 'role'; index: number }
export type PipeProblem = { text: string; focus?: Focus; action?: '删除阶段' | '自动消除' | '删除职能' }
export function pipelineDefects(w: Workspace, i: Issue) {
  const ids = new Set([i.id, ...(i.pipeline?.steps || []).flatMap((s) => (s.taskId ? [s.taskId] : []))])
  return w.items.filter((x) => x.kind === '缺陷' && x.linked.some((v) => ids.has(v)))
}
export const stageId = (s: Stage, index: number) => s.id || 'stage' + index
export const stepId = (s: PipelineStep, index: number) => s.id || 'step' + index
export function editablePipeline(p: Pipeline): Pipeline {
  return {
    ...p,
    roles: rolesOf(p),
    stages: p.stages.map((s, k) => ({ ...s, id: stageId(s, k) })),
    steps: p.steps.map((s, k) => ({ ...s, id: stepId(s, k) })),
  }
}
export const emptyPipeline = (): Pipeline => ({
  name: '',
  managers: [me],
  prefix: false,
  roles: [],
  stages: [],
  steps: [],
})
export const availableRoles = (w: Workspace) =>
  Array.from(
    new Set([
      'IP',
      '策划',
      '原画',
      '导演',
      '程序',
      '测试',
      '设计',
      '研发',
      '模型',
      '动画',
      '美术',
      '音效',
      '特效',
      '运营',
      ...w.members.flatMap((m) => [m.group, m.dept, ...memberTeams(m)]),
    ]),
  ).filter(Boolean)
export const roleMembers = (w: Workspace, name: string) => {
  const fit: Record<string, string> = {
    IP: '策划',
    研发: '端',
    程序: '端',
    原画: '美术',
    导演: '策划',
    模型: '美术',
    特效: '美术',
    动画: '美术',
  }
  return w.members.filter(
    (m) => !m.removed && [m.group, m.dept, ...memberTeams(m)].some((t) => t.includes(fit[name] || name)),
  )
}

export type PipeSource = {
  id: string
  stage: number
  role: string
  label: string
  outputs: FormDef[]
  inputs: InputRef[]
  stepIndex?: number
}
export function pipeSources(p: Pipeline): PipeSource[] {
  return [
    ...p.stages.map((s, stage) => ({
      id: stageId(s, stage),
      stage,
      role: '',
      label: s.milestone || '阶段节点',
      outputs: s.gate?.outputs || [],
      inputs: s.gate?.inputs || [],
    })),
    ...p.steps.map((s, k) => ({
      id: stepId(s, k),
      stage: s.stage,
      role: s.role,
      label: s.name,
      outputs: s.outputs || [],
      inputs: s.inputs || [],
      stepIndex: k,
    })),
  ]
}
export const matchesRef = (a: InputRef, b: InputRef) => a.node === b.node && a.field === b.field
export function pipeInputValues(w: Workspace, instance: Issue, node: string) {
  const p = instance.pipeline
  if (!p) return []
  const sources = pipeSources(p),
    source = sources.find((s) => s.id === node)
  return (source?.inputs || []).map((ref) => {
    const target = sources.find((x) => x.id === ref.node),
      f = target?.outputs.find((x) => x.id === ref.field)
    const data =
      target?.stepIndex !== undefined
        ? w.items.find((i) => i.id === p.steps[target.stepIndex!]?.taskId)?.fields
        : target
          ? instance.tickets[target.stage]?.fields
          : undefined
    return {
      id: ref.node + '-' + ref.field,
      name: f?.name || '失效的引用',
      source: target?.label || '—',
      value: (f && displayField(w, f, data?.[ref.field] || '')) || '暂未填写',
    }
  })
}
export const stageRange = (p: Pipeline, index: number) => {
  const rows = p.steps.filter((s) => s.stage === index)
  return {
    count: rows.length,
    first: rows.length ? Math.min(...rows.map((s) => s.offset)) : 0,
    end: Math.max(0, ...rows.map((s) => s.offset + s.days)),
  }
}
export function compactStage(p: Pipeline, index: number): Pipeline {
  const { count, first, end } = stageRange(p, index)
  if (!count) return p
  const days = Math.max(end - first, p.stages[index].gate?.days || 0)
  return {
    ...p,
    steps: p.steps.map((s) => (s.stage === index ? { ...s, offset: s.offset - first } : s)),
    stages: p.stages.map((s, j) => (j === index ? { ...s, days } : s)),
  }
}
export function stripBrokenInputs(p: Pipeline) {
  const sources = pipeSources(p)
  const clean = (refs?: InputRef[]) =>
    refs?.filter((r) => sources.some((s) => s.id === r.node && s.outputs.some((o) => o.id === r.field)))
  return {
    ...p,
    steps: p.steps.map((s) => (s.inputs ? { ...s, inputs: clean(s.inputs) } : s)),
    stages: p.stages.map((s) =>
      s.gate?.inputs ? { ...s, gate: { ...s.gate, inputs: clean(s.gate.inputs) } } : s,
    ),
  }
}
export function dropNode(p: Pipeline, focus: Focus) {
  const { index, kind } = focus,
    roles = rolesOf(p)
  if (kind === 'stage')
    return stripBrokenInputs({
      ...p,
      stages: p.stages.filter((_, j) => j !== index),
      steps: p.steps
        .filter((s) => s.stage !== index)
        .map((s) => (s.stage > index ? { ...s, stage: s.stage - 1 } : s)),
    })
  if (kind === 'role')
    return stripBrokenInputs({
      ...p,
      roles: roles.filter((_, j) => j !== index),
      steps: p.steps.filter((s) => s.role !== roles[index]),
    })
  if (kind === 'marker')
    return stripBrokenInputs({
      ...p,
      stages: p.stages.map((s, j) => (j === index ? { ...s, milestone: '', gate: undefined } : s)),
    })
  return stripBrokenInputs({ ...p, steps: p.steps.filter((_, j) => j !== index) })
}

export function blueprintProblems(
  w: Workspace,
  p: Pipeline,
  { trim = false, template = false } = {},
): PipeProblem[] {
  const issues: PipeProblem[] = []
  const issue = (text: string, focus?: Focus, action?: PipeProblem['action']) =>
    issues.push({ text, focus, action })
  if (!p.stages.length) issue('管线需要包含至少一个阶段')
  if (p.stages.reduce((days, s) => days + s.days, 0) > 731) issue('管线总时长不得超过两年')
  if (!p.steps.length) issue('管线需要包含至少一个任务')
  const roles = rolesOf(p)
  if (p.roles && new Set(p.roles).size !== p.roles.length) issue('请检查重复的职能')
  if (template)
    roles.forEach((name, index) => {
      if (!p.steps.some((s) => s.role === name))
        issue('【' + name + '】职能下尚未添加任务', { kind: 'role', index }, '删除职能')
    })
  p.stages.forEach((s, index) => {
    const stage: Focus = { kind: 'stage', index },
      marker: Focus = { kind: 'marker', index }
    const { count, first, end } = stageRange(p, index)
    const label = '【' + s.name + '】'
    if (!s.name.trim() || s.name.trim().length > 20) issue('阶段名称请填写 1 至 20 个字符', stage)
    else if (p.stages.some((v, j) => j !== index && v.name.trim() === s.name.trim()))
      issue(label + '阶段名称重复', stage)
    if (s.days < (s.gate?.days || 0)) issue(label + '阶段节点时长超过阶段时长', marker)
    if (!count && template) issue(label + '阶段至少应存在一个任务工作单', stage, '删除阶段')
    else if (end > s.days) issue(label + '阶段时长不足，任务结束于第 ' + end + ' 天', stage)
    else if (
      trim &&
      count &&
      (first > 0 || end < s.days) &&
      Math.max(end - first, s.gate?.days || 0) < s.days
    )
      issue(label + '阶段首尾存在无任务的空白时间', stage, '自动消除')
    if (s.gate && !s.milestone.trim()) issue('请填写阶段节点名称', marker)
  })
  p.steps.forEach((s, index) => {
    const focus: Focus = { kind: 'step', index }
    if (!s.name.trim() || !p.stages[s.stage]) issue('请补全任务名称和阶段', focus)
    if (!w.members.some((m) => m.id === s.owner && !m.removed))
      issue('【' + s.name + '】请选择在职负责人', focus)
    if (s.workflow) {
      const error = workflowIssues(w, s.workflow, s.outputs)[0]
      if (error) issue('【' + s.name + '】' + error.message, focus)
    }
  })
  const sources = pipeSources(p)
  const graph = graphError(
    sources.map((s) => ({ id: s.id, after: [...new Set(s.inputs.map((i) => i.node))] })),
  )
  if (graph) issue('节点表单引用有误，' + graph)
  for (const source of sources) {
    const focus: Focus =
      source.stepIndex === undefined
        ? { kind: 'marker', index: source.stage }
        : { kind: 'step', index: source.stepIndex }
    const errors = definitionProblems(w, source.outputs, source.role ? '任务' : '工单')
    if (errors.length) issue('【' + source.label + '】' + errors[0], focus)
    for (const ref of source.inputs) {
      const origin = sources.find((s) => s.id === ref.node)
      if (
        !origin ||
        !origin.outputs.some((f) => f.id === ref.field) ||
        origin.stage > source.stage ||
        source.inputs.filter((r) => matchesRef(r, ref)).length > 1
      )
        issue('【' + source.label + '】请选择本阶段或之前阶段的有效表单', focus)
    }
  }
  return issues
}
