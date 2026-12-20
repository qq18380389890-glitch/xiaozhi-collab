import { useState, type ReactNode } from 'react'
import { useData, app } from '../../store'
import {
  me,
  type Pipeline,
  type PipelineStep,
  type Stage,
  type PipelineContent,
} from '../../domain/types'
import {
  availableRoles,
  stageId,
  stepId,
  roleMembers,
  type Focus,
  stageRange,
  stripBrokenInputs,
  dropNode,
  pipeSources,
} from '../../domain/blueprint'
import { defaultNodes, definitionProblems, workflowIssues } from '../../domain/workflow'
import { rolesOf } from '../../domain/pipeline'
import { Field, Input, Button, Select, Modal, Person, MemberSelect } from '../../components/ui'
import { Editor } from '../../components/Description'
import { Graph } from '../../components/Network'
import { FlowEditor } from '../FlowEditor'
import { PipeOutputs, PipeSection, References } from './PipeFields'
import { Blueprint, type Editing } from './Blueprint'
import * as I from '../../icons'
import '../../styles/pipe-editor.css'

const names = { stage: '阶段', marker: '阶段节点', role: '职能', step: '任务' }

export function PipeConfirm({
  title,
  label = '确认',
  danger = false,
  close,
  confirm,
  children,
}: {
  title: string
  label?: string
  danger?: boolean
  close: () => void
  confirm: () => void
  children: ReactNode
}) {
  return (
    <Modal
      title={title}
      className="version-dialog pipe-confirm"
      width={480}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={confirm}>
            {label}
          </Button>
        </>
      }
    >
      <div className="dialog-body break">{children}</div>
    </Modal>
  )
}
export function Removal({
  value: p,
  focus: { kind, index },
  close,
  confirm,
}: {
  value: Pipeline
  focus: Focus
  close: () => void
  confirm: () => void
}) {
  const name =
    kind === 'stage'
      ? p.stages[index].name
      : kind === 'step'
        ? p.steps[index].name
        : kind === 'role'
          ? rolesOf(p)[index]
          : p.stages[index].milestone
  return (
    <PipeConfirm title={'删除' + names[kind]} danger close={close} confirm={confirm}>
      是否确认删除【{name}】？
      {kind === 'step' || kind === 'marker'
        ? '删除后将不可恢复。'
        : '删除后，将清空该' + names[kind] + '下所有已创建的任务。'}
    </PipeConfirm>
  )
}

type EditingFocus = Focus & { created?: PipelineStep }
type EditProps = {
  value: Pipeline
  focus: EditingFocus
  save: (n: Pipeline) => void
  remove: (f: Focus) => void
  close: () => void
}
const positive = (n: string, min = 1) => /^\d+$/.test(n) && +n >= min && +n <= 90
const replaceAt = <T,>(values: T[], j: number, v: T) => values.map((s, k) => (j === k ? v : s))

function NodeEditor({ value: p, focus, save, remove, close }: EditProps) {
  const w = useData()
  const { index, kind, created } = focus,
    role = kind === 'role',
    task = kind === 'step',
    base = kind === 'stage'
  const roles = rolesOf(p),
    step = task ? created || p.steps[index] : undefined,
    part = step?.stage ?? index
  const stage = p.stages[part]
  const label = names[kind]
  const initialName = role ? roles[index] : (step?.name ?? (base ? stage.name : stage.milestone))
  const initialDays = String(role ? 0 : (step?.days ?? (base ? stage.days : stage.gate?.days || 0)))
  const initialData = role ? undefined : base ? stage : step || stage.gate
  const [name, title] = useState(initialName),
    [days, length] = useState(initialDays)
  const [from, start] = useState(String(1 + (step?.offset || 0)))
  const [goal, target] = useState(base ? stage.goal || '' : '')
  const [owner, assign] = useState(step?.owner || me)
  const [data, set] = useState<PipelineContent>(initialData || {})
  const patch = (next: Partial<PipelineContent>) => set({ ...data, ...next })
  const [work, configure] = useState(step?.workflow)
  const [flow, show] = useState(false)
  const [ask, question] = useState<'时长' | '退出' | '引用'>()
  const daysNeeded = role ? 0 : Math.max(stageRange(p, part).end, stage.gate?.days || 0)
  const end = (task ? Number(from) - 1 : 0) + Number(days)
  const nError = !name.trim()
    ? '请输入' + label + '名称'
    : base && p.stages.some((s, i) => i !== index && s.name === name.trim())
      ? '该名称与其他阶段重名'
      : ''
  const min = kind === 'marker' ? 0 : 1
  const dError = !positive(days, min)
    ? '时长需为 ' + min + ' 至 90 个整天'
    : base && Number(days) < daysNeeded
      ? '阶段时长不得小于该阶段下任务结束时间（' + daysNeeded + '天）'
      : task && end > 90
        ? '任务需在阶段的第 90 天内结束'
        : ''
  const sError =
    task && (!positive(from) || Number(from) > stage.days)
      ? '开始时间不得超过阶段时长（' + stage.days + '天）'
      : ''
  const workNodes = work || defaultNodes().map((n) => ({ ...n, planned: Number(days) * 8 }))
  const formError =
    base || role
      ? ''
      : definitionProblems(w, data.outputs || [], task ? '任务' : '工单')[0] ||
        (task ? workflowIssues(w, workNodes, data.outputs)[0]?.message : '')
  const ownerError =
    task && !w.members.some((m) => m.id === owner && !m.removed) ? '请选择在职负责人' : ''
  const changed =
    !!created ||
    name !== initialName ||
    days !== initialDays ||
    Number(from) !== 1 + (step?.offset || 0) ||
    goal !== (base ? stage.goal || '' : '') ||
    owner !== (step?.owner || me) ||
    !!(data !== initialData && Object.keys(data).length) ||
    work !== step?.workflow
  const node = role ? '' : step ? stepId(step, index) : stageId(stage, part)
  const members = role ? roleMembers(w, name) : []
  const removed = pipeSources(p).filter((src) =>
    src.inputs.some((i) => i.node === node && !data.outputs?.some((o) => o.id === i.field)),
  )
  function commit(confirmed?: '时长' | '引用') {
    if (role) {
      const old = roles[index]
      save({
        ...p,
        roles: replaceAt(roles, index, name),
        steps: p.steps.map((s) =>
          s.role === old ? { ...s, role: name, owner: members[0]?.id || s.owner } : s,
        ),
      })
      return
    }
    if (!base && removed.length && !confirmed) return question('引用')
    const extend = !base && end > stage.days
    if (extend && confirmed !== '时长') return question('时长')
    let updated: Stage = { ...stage, days: extend ? end : stage.days }
    let steps = p.steps
    if (base)
      updated = {
        ...updated,
        name: name.trim(),
        days: Number(days),
        description: data.description,
        goal,
      }
    else if (step) {
      const item: PipelineStep = {
        ...step,
        ...data,
        name: name.trim(),
        days: Number(days),
        owner,
        offset: Number(from) - 1,
        workflow: work,
      }
      steps = created ? [...steps, item] : replaceAt(steps, index, item)
    } else updated = { ...updated, milestone: name.trim(), gate: { ...data, days: Number(days) } }
    save(stripBrokenInputs({ ...p, steps, stages: replaceAt(p.stages, part, updated) }))
    if (extend) app().notify('阶段时长已自动调整')
  }
  const leave = () => (changed ? question('退出') : close())
  function dayInput(title: string, error: string, v: string, update: (v: string) => void, ord = false) {
    return (
      <Field
        label={title}
        required={ord || base || task}
        className={base ? 'bp-stage-days' : 'bp-days'}
        error={error}
      >
        <span className="row g12">
          {ord && '第'}
          <Input
            aria-label={title}
            aria-invalid={!!error}
            maxLength={3}
            placeholder="请输入"
            value={v}
            inputMode="numeric"
            onChange={(e) => update(e.target.value)}
          />
          天
        </span>
      </Field>
    )
  }
  const description = (name: string, text: string, update: (s: string) => void) => (
    <Field label={name}>
      <Editor underline label={name} placeholder={'请填写' + name} value={text} set={update} />
    </Field>
  )
  return (
    <Modal
      title={'编辑' + label}
      drawer
      width={532}
      onClose={leave}
      className={'pipe-editor edit-' + kind}
      footer={
        <>
          {!created && kind !== 'marker' && (
            <Button variant="text" icon={I.Trash} onClick={() => remove(focus)}>
              删除此{label}
            </Button>
          )}
          <Button className="push" onClick={leave}>
            取消
          </Button>
          <Button
            variant="primary"
            disabled={
              !!((!changed && task) || nError || sError || formError || ownerError || (!role && dError))
            }
            onClick={() => commit()}
          >
            保存
          </Button>
        </>
      }
    >
      <div className="dialog-body col">
        {role ? (
          <>
            <Field label="当前职能" required>
              <Select
                label="当前职能"
                value={name}
                options={[...new Set([...availableRoles(w), name])].filter(
                  (r) => !roles.includes(r) || r === roles[index],
                )}
                onChange={title}
              />
            </Field>
            <Field label="职能成员预览">
              <div className="bp-members with-scroll">
                {members.map((m) => (
                  <Person key={m.id} id={m.id} size={30} />
                ))}
                {!members.length && <span className="muted">暂无成员</span>}
              </div>
            </Field>
          </>
        ) : (
          <>
            <Field label={label + '名称'} required error={nError}>
              <Input
                value={name}
                maxLength={base ? 20 : task ? 120 : 40}
                aria-label={label + '名称'}
                aria-invalid={!!nError}
                placeholder={'请输入' + label + '名称'}
                onChange={(e) => title(e.target.value)}
              />
            </Field>
            {task && dayInput('开始时间', sError, from, start, true)}
            {dayInput(label + '时长', dError, days, length)}
            {base ? (
              <PipeSection title="阶段信息">
                {description('描述', data.description || '', (s) => patch({ description: s }))}
                {description('目标', goal, target)}
              </PipeSection>
            ) : (
              <>
                {description(label + '描述', data.description || '', (s) => patch({ description: s }))}
                <PipeSection title={label + '输入'}>
                  <References
                    value={p}
                    node={node}
                    stage={part}
                    inputs={data.inputs || []}
                    write={(inputs) => patch({ inputs })}
                  />
                </PipeSection>
                {task && (
                  <PipeSection title="工作流程">
                    <div className="pipe-inset">
                      <div className="between">
                        配置工作流程
                        <Button icon={I.NotePencil} variant="link" onClick={() => show(true)}>
                          编辑
                        </Button>
                      </div>
                      <div className="bp-graph with-scroll">
                        <Graph
                          nodes={workNodes.map((v) => ({ ...v, label: v.name }))}
                          onSelect={() => show(true)}
                        />
                      </div>
                    </div>
                  </PipeSection>
                )}
                <PipeSection title={label + '输出'}>
                  <PipeOutputs
                    outputs={data.outputs || []}
                    write={(outputs) => patch({ outputs })}
                    task={task}
                  />
                </PipeSection>
                {task && (
                  <Field label="默认负责人" required error={ownerError}>
                    <MemberSelect value={owner} label="默认负责人" onChange={assign} />
                  </Field>
                )}
                {formError && (
                  <small role="alert" className="red">
                    {formError}
                  </small>
                )}
              </>
            )}
          </>
        )}
      </div>
      {flow && (
        <FlowEditor
          value={workNodes}
          form={data.outputs}
          close={() => show(false)}
          save={(nodes) => {
            configure(nodes)
            show(false)
          }}
        />
      )}
      {ask === '退出' && (
        <PipeConfirm title="内容已变更" close={() => question(undefined)} confirm={close}>
          检测到内容有修改。离开后，系统将不会自动保存当前修改的内容。是否确认要离开？
        </PipeConfirm>
      )}
      {ask === '时长' && (
        <PipeConfirm
          title={label + '时长冲突'}
          danger
          label="自动延长"
          close={() => question(undefined)}
          confirm={() => commit('时长')}
        >
          当前所设置的{label}结束时间（第 {end} 天）大于所属阶段时长（{stage.days}{' '}
          天），是否需要系统自动延长阶段时长，以匹配该{label}设置？
        </PipeConfirm>
      )}
      {ask === '引用' && (
        <PipeConfirm
          title="输出已被引用"
          danger
          label="继续保存"
          close={() => question(undefined)}
          confirm={() => commit('引用')}
        >
          保存将同时移除【{removed.map((v) => v.label).join('、')}】中对已删除表单的引用。确认继续吗？
        </PipeConfirm>
      )}
    </Modal>
  )
}

export function useBlueprint(value: Pipeline, update: (p: Pipeline) => void, start?: Focus) {
  const w = useData()
  const [focus, select] = useState<EditingFocus | undefined>(start),
    [removal, remove] = useState<Focus>()
  const close = () => select(undefined)
  const editing: Editing = {
    update,
    remove,
    create(stage, role, offset) {
      const created: PipelineStep = {
        id: 'step' + crypto.randomUUID(),
        stage,
        role,
        offset,
        days: 1,
        owner: roleMembers(w, role)[0]?.id || me,
        name: '未命名任务',
      }
      select({ kind: 'step', index: value.steps.length, created })
    },
  }
  const board = <Blueprint value={value} editing={editing} active={focus} select={select} />
  const dialogs = (
    <>
      {focus && (
        <NodeEditor
          focus={focus}
          value={value}
          save={(next) => {
            update(next)
            close()
          }}
          close={close}
          remove={remove}
        />
      )}
      {removal && (
        <Removal
          value={value}
          focus={removal}
          close={() => remove(undefined)}
          confirm={() => {
            update(dropNode(value, removal))
            remove(undefined)
            close()
            app().notify('删除成功')
          }}
        />
      )}
    </>
  )
  return { select, remove, board, dialogs }
}
