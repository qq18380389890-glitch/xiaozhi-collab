import { useRef, useState } from 'react'
import { app, useApp, useData, type FormIntent } from '../../store'
import { me, priorities, type Pipeline, type IssueDraft } from '../../domain/types'
import { addDays, today, total } from '../../domain/utils'
import { pipelineDays, rolesOf, stageTickets } from '../../domain/pipeline'
import { blueprintProblems, editablePipeline, emptyPipeline, type Focus } from '../../domain/blueprint'
import {
  Button,
  IconButton,
  Input,
  Confirm,
  Field,
  Select,
  MemberSelect,
  Empty,
  DateField,
  VersionSelect,
  MultiSelect,
  Modal,
  Dropdown,
} from '../../components/ui'
import { Editor } from '../../components/Description'
import { Blueprint, tint } from './Blueprint'
import { Preview } from './Preview'
import { useBlueprint } from './NodeEditor'
import * as I from '../../icons'
import '../../styles/pipe-launch.css'

const ready = (p: Pipeline) =>
  editablePipeline({
    ...p,
    roles: rolesOf(p),
    steps: p.steps.map((step) => ({ ...step, taskId: undefined })),
  })

function Arrange({
  current,
  close,
  save,
  initial,
}: {
  current: Pipeline
  close: () => void
  save: (p: Pipeline) => void
  initial?: Focus
}) {
  const w = useData()
  const [p, set] = useState(current),
    [ask, confirm] = useState(false)
  const { board, dialogs, select } = useBlueprint(p, set, initial)
  const error = blueprintProblems(w, p, { template: true })[0]
  const cancel = () => (p !== current ? confirm(true) : close())
  return (
    <Modal title="调整编排" hiddenTitle className="workflow-editor" onClose={cancel}>
      <div className="flow-editor-head row">
        <IconButton icon={I.ArrowLeft} label="退出编排" onClick={cancel} />
        <h3>调整编排</h3>
        {error && (
          <button
            className="push red ell"
            onClick={() => (error.focus ? select(error.focus) : app().notify(error.text, 'error'))}
          >
            {error.text}
          </button>
        )}
        <Button
          variant="primary"
          className={error ? '' : 'push'}
          disabled={!!error}
          onClick={() => save(p)}
        >
          保存编排
        </Button>
      </div>
      <div className="studio-page">{board}</div>
      {dialogs}
      {ask && (
        <Confirm
          title="退出编排？"
          label="放弃修改"
          danger
          onClose={() => confirm(false)}
          onConfirm={close}
        >
          当前对实例的编排调整将丢失。
        </Confirm>
      )}
    </Modal>
  )
}

export function PipelineForm({ intent }: { intent: FormIntent }) {
  const w = useData(),
    busy = useApp((s) => s.pending)
  const item = w.items.find((x) => x.id === intent.edit)
  const templates = w.configs.filter((c) => c.category === '管线模版管理' && c.active && c.pipeline)
  const initial = templates.find((c) => c.id === intent.template) || templates[0]
  const [p, set] = useState(() => item?.pipeline || ready(initial?.pipeline || emptyPipeline()))
  const [title, name] = useState(item?.title || ''),
    [description, desc] = useState(item?.description || '')
  const [owners, own] = useState(item?.pipeline?.ownerIds || [item?.owner || me]),
    owner = owners[0] || ''
  const [version, plan] = useState(item?.version || intent.version || ''),
    [start, date] = useState(item?.start || today())
  const [priority, prioritize] = useState(item?.priority || 'P2')
  const [pm, manage] = useState(item?.pm || p.pms?.[0] || 'u4'),
    [qa, test] = useState(item?.qa || 'u5')
  const [reason, why] = useState(''),
    [confirm, cancel] = useState(false),
    [edit, configure] = useState<Focus | true>()
  const [errors, flag] = useState(false),
    [node, select] = useState<Focus>(),
    [more, expand] = useState(false)
  const basic = useRef<HTMLDivElement>(null),
    dirty = useRef(false)
  const runtime = !!item && (item.status !== '待启动' || p.steps.some((s) => s.taskId))
  const end = start ? addDays(pipelineDays(p) - 1, start) : ''
  const roles = rolesOf(p),
    people = w.members.filter((m) => !m.removed)
  const options = people.map((m) => ({ value: m.id, label: m.name, keywords: m.group + m.dept }))
  const scoped = version !== (item?.version || '')
  const members = [...owners, pm, qa]
  const inactive = members.some((uid) => !people.some((m) => m.id === uid))
  const problems = runtime ? undefined : blueprintProblems(w, p, { template: true })[0]
  function close() {
    if (busy) return
    if (dirty.current) cancel(true)
    else app().edit()
  }
  function change<T>(fn: (value: T) => void, v: T) {
    dirty.current = true
    fn(v)
  }
  function updateRole(role: string, id: string) {
    change(set, { ...p, steps: p.steps.map((s) => (s.role === role ? { ...s, owner: id } : s)) })
  }
  function choose(template: Pipeline) {
    change(set, ready(template))
    manage(template.pms?.[0] || 'u4')
    select(undefined)
  }
  async function submit() {
    if (
      !title.trim() ||
      !owner ||
      !start ||
      inactive ||
      !pm ||
      !qa ||
      (scoped && !reason.trim()) ||
      problems
    ) {
      flag(true)
      if ((scoped && !reason.trim()) || inactive) expand(true)
      app().notify(
        problems?.text || (inactive ? '请重新选择在职成员' : '必填信息完成后，才可发起需求'),
        'error',
      )
      requestAnimationFrame(() => {
        const field = basic.current?.querySelector<HTMLElement>('.invalid input,.invalid button')
        field?.focus()
        field?.scrollIntoView({ block: 'center' })
      })
      return
    }
    const tickets = stageTickets(p, owner, start)
    const shared = {
      title: title.trim(),
      description: description.trim(),
      owner,
      pm,
      qa,
      priority,
      version,
    }
    const workflow = {
      pipeline: { ...p, ownerIds: owners },
      type: p.name,
      start,
      end,
      planned: total(tickets, 'planned'),
      tickets,
    }
    const issue: IssueDraft = {
      ...shared,
      ...workflow,
      kind: '管线实例',
      parent: '',
      attachments: [],
      reason,
      linkedTo: intent.linkedTo,
    }
    const result = await app().send(
      item
        ? {
            type: 'patch',
            ids: [item.id],
            patch: runtime ? shared : { ...shared, ...workflow },
            pipelineOwners: runtime ? owners : undefined,
            reason,
          }
        : { type: 'create', issue },
      item ? '已更新管线实例' : '已发起管线实例',
    )
    if (result) {
      app().edit()
      app().go('管线', { sub: item?.id || result.created })
    }
  }
  if (!initial && !item)
    return (
      <Modal title="新建管线实例" onClose={close}>
        <Empty title="请先发布管线模板">
          <Button
            onClick={() => {
              app().edit()
              app().go('设置', { sub: '管线模版管理' })
            }}
          >
            管理模板
          </Button>
        </Empty>
      </Modal>
    )
  return (
    <Modal
      hiddenTitle
      title={item ? '编辑管线实例' : '新建管线实例'}
      className="workflow-editor pipeline-launch"
      onClose={close}
    >
      <div className="row pipe-form-nav">
        <IconButton label="返回管线" icon={I.ArrowLeft} onClick={close} />
        <span className="launch-symbol center">
          <I.ArrowsLeftRight size={13} weight="bold" />
        </span>
        <h3 className="ell">需求：{title || '需求名称'}</h3>
        <div className="push" />
        {!item && (
          <Dropdown
            items={templates.map((t) => ({
              label: t.name,
              active: t.name === p.name,
              onClick: () => choose(t.pipeline!),
            }))}
            align="end"
          >
            <Button variant="text" className="launch-choose" small>
              选择模板
              <I.CaretDown size={12} />
            </Button>
          </Dropdown>
        )}
        {!runtime && (
          <Button small variant="text" icon={I.NotePencil} onClick={() => configure(true)}>
            调整编排
          </Button>
        )}
        <IconButton
          small
          label="版本与优先级"
          aria-expanded={more}
          icon={I.SlidersHorizontal}
          onClick={() => expand(!more)}
        />
      </div>
      <div className="launch-scroll">
        <div className="launch-chart">
          <Blueprint compact value={p} instance={item} select={select} active={node} />
        </div>
        <div className="pipe-form-panel">
          <div className="pipe-form-title row g12">
            <h2 className="ell">
              {item ? '正在编辑' : '正在发起'}“{p.name}”的需求
            </h2>
            <div className="push" />
            <Button onClick={close}>退出</Button>
            <Button variant="primary" busy={busy} onClick={submit}>
              {item ? '保存' : '确认发起'}
            </Button>
          </div>
          <div className="pipeline-inputs" ref={basic}>
            <section className="inner-card">
              <h4 className="section-label">基础信息</h4>
              <div className="col">
                <Field label="需求名称" required error={errors && !title.trim() ? '请填写需求名称' : ''}>
                  <Input
                    maxLength={120}
                    aria-label="需求名称"
                    value={title}
                    onChange={(e) => change(name, e.target.value)}
                    placeholder="请输入"
                  />
                </Field>
                <Field label="需求描述">
                  <Editor value={description} set={(v) => change(desc, v)} label="需求描述" />
                </Field>
                <Field
                  label="负责人"
                  required
                  error={errors && !owner ? '请选择负责人' : ''}
                  hint={<I.Info size={14} className="muted" data-tip="第一位负责人是阶段默认办理人" />}
                >
                  <MultiSelect
                    label="负责人"
                    options={options}
                    values={owners}
                    tags={5}
                    setValues={(ids) => change(own, ids)}
                  />
                </Field>
                <div className="launch-dates">
                  <Field label="预计开始时间" required error={errors && !start ? '请选择日期' : ''}>
                    <DateField
                      value={start}
                      label="预计开始时间"
                      disabled={runtime}
                      onChange={(v) => change(date, v)}
                    />
                  </Field>
                  <span className="center muted">—</span>
                  <Field
                    label="预期完成时间"
                    hint={
                      <I.Info
                        size={15}
                        className="muted"
                        data-tip="基于管线时长推算，如不符合预期，可在实际运行中调整"
                      />
                    }
                  >
                    <DateField value={end} label="预期完成时间" disabled />
                  </Field>
                </div>
              </div>
            </section>
            <div className="launch-side col g16">
              <section className="inner-card">
                <h4 className="section-label">
                  对接人配置<span className="required">*</span>
                </h4>
                <div className="role-setup">
                  {roles.map((role, k) => {
                    const ids = [...new Set(p.steps.filter((s) => s.role === role).map((s) => s.owner))]
                    return (
                      <div className="row" key={role}>
                        <span className="row" data-tip={role}>
                          <I.Circle weight="fill" size={10} color={tint(role, k)} />
                          <span className="ell">{role}</span>
                        </span>
                        <Select
                          label={role + '对接人'}
                          value={ids.length === 1 ? ids[0] : ''}
                          placeholder={ids.length > 1 ? '多位对接人' : '请选择'}
                          searchable
                          options={options}
                          disabled={runtime}
                          onChange={(id) => updateRole(role, id)}
                        />
                      </div>
                    )
                  })}
                </div>
                {runtime && (
                  <p className="secondary text-sm">已启动或下发任务的实例，保留原有编排和对接人。</p>
                )}
              </section>
              {(more || scoped) && (
                <section className="inner-card">
                  <h4 className="section-label">版本与优先级</h4>
                  <div className="col g16">
                    <div className="row g16">
                      <Field className="grow" label="责任PM" required>
                        <MemberSelect label="责任PM" value={pm} onChange={(v) => change(manage, v)} />
                      </Field>
                      <Field className="grow" label="回归验证负责人" required>
                        <MemberSelect
                          label="回归验证负责人"
                          value={qa}
                          onChange={(v) => change(test, v)}
                        />
                      </Field>
                    </div>
                    <Field label="优先级">
                      <Select
                        label="优先级"
                        value={priority}
                        options={priorities}
                        onChange={(v) => change(prioritize, v)}
                      />
                    </Field>
                    <Field label="所属版本">
                      <VersionSelect value={version} onChange={(v) => change(plan, v)} />
                    </Field>
                    {scoped && (
                      <Field
                        label="版本变更原因"
                        required
                        error={errors && !reason.trim() ? '请填写版本变更原因' : ''}
                      >
                        <Input
                          aria-label="版本变更原因"
                          maxLength={200}
                          value={reason}
                          placeholder="请输入"
                          onChange={(e) => change(why, e.target.value)}
                        />
                      </Field>
                    )}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>
      {confirm && (
        <Confirm
          title="退出编辑？"
          label="放弃修改"
          danger
          onClose={() => cancel(false)}
          onConfirm={() => app().edit()}
        >
          尚未保存的配置将被清除。
        </Confirm>
      )}
      {node && (
        <Preview
          value={p}
          instance={item}
          start={start}
          focus={node}
          close={() => select(undefined)}
          edit={
            runtime
              ? undefined
              : () => {
                  configure(node)
                  select(undefined)
                }
          }
        />
      )}
      {edit && (
        <Arrange
          current={p}
          initial={edit === true ? undefined : edit}
          close={() => configure(undefined)}
          save={(value) => {
            change(set, value)
            configure(undefined)
          }}
        />
      )}
    </Modal>
  )
}
