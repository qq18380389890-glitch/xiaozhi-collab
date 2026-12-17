import { Fragment, useState, type CSSProperties } from 'react'
import { app, useData } from '../store'
import type { Issue, Pipeline, PipelineStep, Stage } from '../domain/types'
import { arrangeSteps, pipelineDays, roleColors, rolesOf, stepRange } from '../domain/pipeline'
import { current, ended, range, ticketStatus, who } from '../domain/utils'
import {
  Button,
  cx,
  Empty,
  Field,
  Input,
  MemberSelect,
  Modal,
  Person,
  Select,
  Status,
} from '../components/ui'
import * as I from '../icons'

export function PipelineBoard({
  value: p,
  select,
  focus,
  instance,
  stageClick,
}: {
  value: Pipeline
  select: (index: number) => void
  focus?: number
  instance?: Issue
  stageClick?: (index: number) => void
}) {
  const w = useData()
  const roles = rolesOf(p)
  const width = p.stages.reduce((s, t) => s + Math.max(220, Math.min(450, 80 * t.days)), 180)
  const columns =
    '180px ' +
    p.stages.map((t) => 'minmax(' + Math.max(220, Math.min(450, 80 * t.days)) + 'px,1fr)').join(' ')
  const active = instance && current(instance)
  return (
    <div className="pipe-board" role="region" aria-label="管线编排" tabIndex={0}>
      <div
        className="pipe-matrix"
        style={
          {
            minWidth: width,
            gridTemplateColumns: columns,
            gridTemplateRows:
              '68px ' +
              roles.map((role) => arrangeSteps(p, role).height + 'px').join(' ') +
              ' minmax(14px,1fr)',
            '--stages': p.stages.length,
          } as CSSProperties
        }
      >
        <div className="pipe-corner">总时长 · {pipelineDays(p)}D</div>
        {p.stages.map((stage, index) => {
          const t = instance?.tickets[index]
          return (
            <button
              type="button"
              key={index}
              className={cx('stage-heading', active && active === t && 'now', t?.finished && 'finished')}
              disabled={!stageClick}
              onClick={() => stageClick?.(index)}
              title={stage.name}
            >
              <span className="row">
                <strong className="ell">{stage.name}</strong>
                <span className="push secondary">{stage.days}D</span>
              </span>
              <span className="row text-sm">
                <span className="ell">
                  {t && instance && (t.finished || active === t) ? ticketStatus(instance, t) : ''}
                </span>
                <span className="ell push">{stage.milestone || '阶段节点'}</span>
                <I.FlagPennant weight="fill" size={12} />
              </span>
            </button>
          )
        })}
        {roles.map((role, r) => {
          const { slots, height } = arrangeSteps(p, role),
            color = roleColors[r % roleColors.length]
          return (
            <Fragment key={role}>
              <div className="lane-role" style={{ height }}>
                <span className="row">
                  <I.Circle size={9} weight="fill" color={color} />
                  <span className="ell">{role}</span>
                </span>
              </div>
              {p.stages.map((s, k) => (
                <div
                  className={cx('lane-box', active && active === instance?.tickets[k] && 'now')}
                  key={k}
                >
                  {slots
                    .filter((x) => x.step.stage === k)
                    .map(({ step: t, index, row }) => {
                      const task = t.taskId && w.items.find((x) => x.id === t.taskId)
                      return (
                        <button
                          key={index}
                          aria-pressed={focus === index}
                          title={t.name + ' · ' + who(w, t.owner) + ' · ' + t.days + ' 天'}
                          className="step-block row g4"
                          onClick={() => select(index)}
                          style={{
                            left: 'calc(' + (t.offset * 100) / s.days + '% + 5px)',
                            width: 'calc(' + (t.days * 100) / s.days + '% - 10px)',
                            borderLeftColor: color,
                            top: 8 + row * 31,
                          }}
                        >
                          <span className="ell">{t.name}</span>
                          {task ? (
                            <I.CheckCircle
                              size={13}
                              weight={ended(task) ? 'fill' : 'regular'}
                              color={ended(task) ? 'var(--green)' : 'var(--blue)'}
                            />
                          ) : (
                            <span className="muted push">{t.days}D</span>
                          )}
                        </button>
                      )
                    })}
                </div>
              ))}
            </Fragment>
          )
        })}
        <div className="pipe-blank" />
        {p.stages.map((_, k) => (
          <div className="lane-box" key={k} />
        ))}
      </div>
      {!roles.length && <Empty title="暂未安排任务" />}
    </div>
  )
}

export function StepInfo({
  issue: i,
  index,
  close,
}: {
  issue: Issue
  index: number
  close: () => void
}) {
  const w = useData(),
    p = i.pipeline!,
    step = p.steps[index]
  const target = w.items.find((t) => t.id === step.taskId)
  const period = stepRange(p, step, i.start)
  const done = i.tickets[step.stage]?.finished || ended(i)
  async function submit() {
    const result = await app().send(
      { type: 'publishSteps', id: i.id, indices: [index] },
      '已下发至任务列表与人力排期',
    )
    if (result) {
      close()
      app().detail(result.created)
    }
  }
  return (
    <Modal
      width={470}
      title={step.name}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>关闭</Button>
          {target ? (
            <Button
              variant="primary"
              onClick={() => {
                close()
                app().detail(target.id)
              }}
            >
              查看任务
            </Button>
          ) : (
            !done && (
              <Button variant="primary" onClick={submit}>
                下发任务
              </Button>
            )
          )}
        </>
      }
    >
      <div className="dialog-body col g16">
        <dl className="record-props">
          <dt>管线实例</dt>
          <dd>{i.title}</dd>
          <dt>阶段</dt>
          <dd>{p.stages[step.stage].name}</dd>
          <dt>职能</dt>
          <dd>{step.role}</dd>
          <dt>对接人</dt>
          <dd>
            <Person id={step.owner} />
          </dd>
          <dt>计划排期</dt>
          <dd>
            {range(period.start, period.end)}（{step.days} 天）
          </dd>
          <dt>任务状态</dt>
          <dd>
            {target ? (
              <span className="row">
                {target.id}
                <Status value={target.status} />
              </span>
            ) : done ? (
              '阶段已结束'
            ) : (
              '待下发'
            )}
          </dd>
        </dl>
        {!target && !done && (
          <small className="muted">
            下发后会在任务列表中创建一条关联任务。完成这条任务后，管线才可通过本阶段。
          </small>
        )}
      </div>
    </Modal>
  )
}

type Editing = { type: 'stage' | 'step'; index: number }
export function PipelineEditor({
  value,
  onChange,
}: {
  value: Pipeline
  onChange: (p: Pipeline) => void
}) {
  const [editing, show] = useState<Editing>()
  function open(type: Editing['type'], index = -1) {
    show({ type, index })
  }
  return (
    <div className="col pipe-editor">
      <div className="wrap">
        <h4>阶段与任务</h4>
        <small className="muted">点击列头编辑阶段，点击任务块修改排期</small>
        <div className="push" />
        <Button
          variant="light"
          small
          icon={I.Plus}
          onClick={() => open('stage')}
          disabled={value.stages.length >= 16}
        >
          新增阶段
        </Button>
        <Button
          variant="light"
          small
          icon={I.Plus}
          onClick={() => open('step')}
          disabled={value.steps.length >= 120}
        >
          新增节点
        </Button>
      </div>
      <PipelineBoard
        value={value}
        select={(j) => open('step', j)}
        stageClick={(j) => open('stage', j)}
      />
      {editing && (
        <StepEdit
          intent={editing}
          value={value}
          close={() => show(undefined)}
          save={(p) => {
            onChange(p)
            show(undefined)
          }}
        />
      )}
    </div>
  )
}
function StepEdit({
  intent: { type, index },
  value: p,
  close,
  save,
}: {
  value: Pipeline
  intent: Editing
  close: () => void
  save: (p: Pipeline) => void
}) {
  const stage = type === 'stage',
    fresh = index < 0
  const [period, change] = useState<Stage>(p.stages[index] || { name: '', days: 3, milestone: '' })
  const [node, modify] = useState<PipelineStep>(
    p.steps[index] || {
      name: '',
      owner: 'u1',
      offset: 0,
      days: 1,
      stage: p.stages.length - 1,
      role: rolesOf(p)[0] || '设计',
    },
  )
  const row = stage ? period : node
  const used = stage && p.steps.some((x) => x.stage === index)
  const invalid = !row.name.trim()
    ? '请填写名称'
    : !Number.isInteger(row.days) || row.days < 1 || row.days > 90
      ? '时长应在 1 至 90 天之间'
      : stage
        ? p.stages.some((s, j) => s.name === row.name && j !== index)
          ? '阶段名称不能重复'
          : p.steps.some((s) => s.stage === index && s.days + s.offset > period.days)
            ? '该阶段仍有超出新时长的任务'
            : ''
        : !node.role.trim()
          ? '请填写职能'
          : node.offset < 0 ||
              !Number.isInteger(node.offset) ||
              node.offset + node.days > p.stages[node.stage].days
            ? '任务起止日期超出阶段时长'
            : ''
  function apply(remove = false) {
    const v = structuredClone(p)
    if (stage) {
      if (remove) {
        v.stages.splice(index, 1)
        v.steps.forEach((s) => {
          if (s.stage > index) s.stage--
        })
      } else v.stages[fresh ? v.stages.length : index] = { ...period, name: period.name.trim() }
    } else if (remove) v.steps.splice(index, 1)
    else
      v.steps[fresh ? v.steps.length : index] = {
        ...node,
        role: node.role.trim(),
        name: node.name.trim(),
      }
    save(v)
  }
  return (
    <Modal
      title={(fresh ? '新增' : '编辑') + (stage ? '阶段' : '任务节点')}
      onClose={close}
      footer={
        <>
          {!fresh && (
            <Button
              variant="text"
              className="red"
              onClick={() => apply(true)}
              disabled={stage ? used || p.stages.length < 2 : p.steps.length < 2}
            >
              删除
            </Button>
          )}
          <div className="grow" />
          <Button onClick={close}>取消</Button>
          <Button variant="primary" disabled={!!invalid} onClick={() => apply()}>
            确定
          </Button>
        </>
      }
    >
      <div className="dialog-body col g16">
        <Field label="名称" required>
          <Input
            aria-label="名称"
            maxLength={20}
            data-autofocus
            value={row.name}
            onChange={(e) =>
              stage
                ? change({ ...period, name: e.target.value })
                : modify({ ...node, name: e.target.value })
            }
          />
        </Field>
        {stage ? (
          <Field label="关键节点">
            <Input
              aria-label="关键节点"
              maxLength={40}
              value={period.milestone}
              onChange={(e) => change({ ...period, milestone: e.target.value })}
            />
          </Field>
        ) : (
          <>
            <Field label="所属阶段">
              <Select
                label="所属阶段"
                options={p.stages.map((s, i) => ({
                  label: s.name + ' · ' + s.days + ' 天',
                  value: String(i),
                }))}
                value={String(node.stage)}
                onChange={(k) => modify({ ...node, stage: Number(k), offset: 0 })}
              />
            </Field>
            <div className="row">
              <Field className="grow" label="职能">
                <Input
                  list="job-roles"
                  aria-label="职能"
                  value={node.role}
                  maxLength={20}
                  onChange={(e) => modify({ ...node, role: e.target.value })}
                />
                <datalist id="job-roles">
                  {rolesOf(p).map((x) => (
                    <option key={x} value={x} />
                  ))}
                </datalist>
              </Field>
              <Field className="grow" label="对接人">
                <MemberSelect
                  label="对接人"
                  value={node.owner}
                  onChange={(owner) => modify({ ...node, owner })}
                />
              </Field>
            </div>
          </>
        )}
        <div className="row">
          {!stage && (
            <Field className="grow" label="第几天开始">
              <Input
                type="number"
                aria-label="第几天开始"
                value={node.offset + 1}
                onChange={(e) => modify({ ...node, offset: Number(e.target.value) - 1 })}
              />
            </Field>
          )}
          <Field className="grow" label="时长（天）">
            <Input
              aria-label="时长"
              type="number"
              value={row.days}
              min={1}
              max={90}
              onChange={(e) =>
                stage
                  ? change({ ...period, days: Number(e.target.value) })
                  : modify({ ...node, days: Number(e.target.value) })
              }
            />
          </Field>
        </div>
        {used && <small className="muted">移动或删除阶段内的全部节点后才能删除该阶段。</small>}
        {invalid && (
          <small role="alert" className="red">
            {invalid}
          </small>
        )}
      </div>
    </Modal>
  )
}
