import { useState } from 'react'
import { useData } from '../../store'
import type { Issue, Pipeline } from '../../domain/types'
import { type Focus, pipeInputValues, pipeSources, stepId, stageId } from '../../domain/blueprint'
import { firstDay, stepRange, rolesOf } from '../../domain/pipeline'
import { addDays, range } from '../../domain/utils'
import { Description } from '../../components/Description'
import { Graph } from '../../components/Network'
import { Person, Button, Modal } from '../../components/ui'
import { displayField } from '../../domain/fields'

export function PipeInputs({ instance, node }: { instance: Issue; node: string }) {
  const values = pipeInputValues(useData(), instance, node)
  if (!values.length) return null
  return (
    <section className="pipe-source">
      <h4 className="section-label">引用表单</h4>
      <dl>
        {values.map((r) => (
          <div key={r.id}>
            <dt className="break">
              {r.name}
              <small className="secondary">来自 {r.source}</small>
            </dt>
            <dd>
              <Description value={r.value} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function TaskInputs({ issue }: { issue: Issue }) {
  const w = useData()
  const instance = w.items.find((x) => x.pipeline?.steps.some((s) => s.taskId === issue.id))
  if (!instance?.pipeline) return null
  const p = instance.pipeline,
    index = p.steps.findIndex((s) => s.taskId === issue.id)
  return <PipeInputs instance={instance} node={stepId(p.steps[index], index)} />
}

export function Preview({
  value: p,
  focus: { kind, index },
  start,
  close,
  instance,
  edit,
  dispatch,
}: {
  value: Pipeline
  focus: Focus
  start?: string
  close: () => void
  instance?: Issue
  edit?: () => void
  dispatch?: () => void
}) {
  const w = useData()
  const [pick, select] = useState('')
  const task = kind === 'step' ? p.steps[index] : undefined,
    gate = kind === 'marker'
  const role = kind === 'role' ? rolesOf(p)[index] : task?.role
  const part = task?.stage ?? index,
    stage = kind === 'role' ? undefined : p.stages[part]
  const title =
    kind === 'role' ? role : task ? task.name : gate ? stage?.milestone || '阶段节点' : stage?.name
  const content = kind === 'role' ? undefined : task || stage?.gate
  const node = task ? stepId(task, index) : stage ? stageId(stage, part) : ''
  const description = task ? task.description : gate ? stage?.gate?.description : stage?.description
  const rows = p.steps.filter((s) => (role ? s.role === role : s.stage === part))
  const date = stage && start ? addDays(firstDay(p, part), start) : ''
  const period =
    stage && start
      ? task
        ? stepRange(p, task, start)
        : { start: date, end: addDays(stage.days - 1, date) }
      : undefined
  const info =
    instance && stage
      ? task
        ? w.items.find((i) => i.id === task.taskId)?.fields
        : instance.tickets[part]?.fields
      : undefined
  const src = pipeSources(p),
    work = task?.workflow?.find((n) => n.id === pick)
  return (
    <Modal
      title={title}
      width={532}
      className="pipe-preview-dialog"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>关闭</Button>
          {edit && (
            <Button variant="primary" onClick={edit}>
              编辑{task ? '任务' : gate ? '阶段节点' : role ? '职能' : '阶段'}
            </Button>
          )}
          {dispatch && (
            <Button variant="primary" onClick={dispatch}>
              下发任务
            </Button>
          )}
        </>
      }
    >
      <div className="dialog-body col g16">
        <dl className="record-props">
          {instance && (
            <>
              <dt>管线实例</dt>
              <dd>{instance.title}</dd>
            </>
          )}
          {stage && (
            <>
              <dt>阶段</dt>
              <dd>
                {stage.name} · {stage.days} 天
              </dd>
            </>
          )}
          {role && (
            <>
              <dt>职能</dt>
              <dd>{role}</dd>
            </>
          )}
          {task && (
            <>
              <dt>对接人</dt>
              <dd>
                <Person id={task.owner} />
              </dd>
              <dt>任务时长</dt>
              <dd>
                第 {task.offset + 1} 天开始，持续 {task.days} 天
              </dd>
            </>
          )}
          {gate && (
            <>
              <dt>节点时长</dt>
              <dd>{stage?.gate?.days || 0} 天</dd>
            </>
          )}
          {period && (
            <>
              <dt>计划排期</dt>
              <dd>{range(period.start, period.end)}</dd>
            </>
          )}
          {stage && !task && stage.goal && (
            <>
              <dt>目标</dt>
              <dd>
                <Description value={stage.goal} />
              </dd>
            </>
          )}
          {description && (
            <>
              <dt>描述</dt>
              <dd>
                <Description value={description} />
              </dd>
            </>
          )}
        </dl>
        {!task && !gate && (
          <>
            <h4 className="section-label">任务（{rows.length}）</h4>
            {rows.map((s, j) => (
              <div className="between" key={j}>
                <span className="ell">{s.name}</span>
                <Person id={s.owner} />
              </div>
            ))}
          </>
        )}
        {task?.workflow && (
          <div className="bp-graph">
            <Graph
              nodes={task.workflow.map((n) => ({ ...n, label: n.name }))}
              onSelect={select}
              selected={pick}
            />
          </div>
        )}
        {work && (
          <div className="col g4">
            <strong>
              {work.name} · {work.check ? '审核单' : '执行单'} · {work.planned} 小时
            </strong>
            <Description value={work.description || '暂无工作单描述'} />
          </div>
        )}
        {instance ? (
          <PipeInputs instance={instance} node={node} />
        ) : (
          !!content?.inputs?.length && (
            <>
              <h4 className="section-label">输入</h4>
              {content.inputs.map((r, j) => {
                const source = src.find((s) => s.id === r.node)
                return (
                  <div key={j} className="between">
                    {source?.label}
                    <span>{source?.outputs.find((f) => f.id === r.field)?.name}</span>
                  </div>
                )
              })}
            </>
          )
        )}
        {!!content?.outputs?.length && (
          <>
            <h4 className="section-label">{task ? '任务' : '阶段节点'}输出</h4>
            {content.outputs.map((f) => (
              <div className="between" key={f.id}>
                <span>
                  {f.name}
                  {f.required && <span className="required"> *</span>}
                </span>
                <span className="secondary break">
                  {instance ? displayField(w, f, info?.[f.id] || '') || '暂未填写' : f.field.kind}
                </span>
              </div>
            ))}
          </>
        )}
        {dispatch && (
          <small className="secondary">
            下发后会在任务列表中创建关联任务。任务完成后，管线才可通过本阶段。
          </small>
        )}
      </div>
    </Modal>
  )
}
