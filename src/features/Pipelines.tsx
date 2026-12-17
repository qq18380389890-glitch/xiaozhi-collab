import { useRef, useState } from 'react'
import { app, useApp, useData, type FormIntent } from '../store'
import { me, type Pipeline, type IssueDraft, type Issue } from '../domain/types'
import { addDays, current, dateStr, ended, late, range, today, total } from '../domain/utils'
import { pipelineDays, rolesOf, roleColors, stageTickets } from '../domain/pipeline'
import {
  Button,
  Confirm,
  cx,
  Empty,
  Field,
  IconButton,
  Input,
  IssueAction,
  MemberSelect,
  Modal,
  Select,
  Status,
  Tabs,
  VersionSelect,
} from '../components/ui'
import { Split, RecoverSide } from '../components/Shell'
import { Editor } from '../components/Description'
import { PipelineBoard, PipelineEditor, StepInfo } from './PipelineBoard'
import { templatePipeline } from '../domain/seed'
import * as I from '../icons'

export default function Pipelines() {
  const w = useData(),
    path = useApp((s) => s.route.sub)
  const items = w.items.filter((i) => i.kind === '管线实例' && i.pipeline)
  const picked = items.find((i) => i.id === path)
  const templates = w.configs.filter((c) => c.category === '管线模版管理' && c.active && c.pipeline)
  const [type, choose] = useState(picked?.type || templates[0]?.name || '')
  const [view, show] = useState(picked && ended(picked) ? '所有实例' : '未完成实例')
  const allTypes = [...new Set([...templates.map((c) => c.name), ...items.map((i) => i.type)])]
  const filtered = items.filter((i) => (!type || i.type === type) && (view === '所有实例' || !ended(i)))
  const selected = filtered.find((x) => x.id === path) || filtered[0]
  const template = templates.find((t) => t.name === type)
  return (
    <Split
      narrow
      className="pipeline-page"
      sidebar={
        <>
          <div className="pipe-nav row g4">
            <Select
              value={type}
              label="选择管线"
              onChange={(v) => {
                choose(v)
                app().go('管线')
              }}
              options={[{ value: '', label: '全部管线' }, ...allTypes]}
            />
            <IconButton
              label="管线模版管理"
              icon={I.NotePencil}
              className="blue"
              small
              onClick={() => app().go('设置', { sub: '管线模版管理' })}
            />
          </div>
          <div className="pipe-create">
            <Button
              variant="primary"
              disabled={!templates.length}
              onClick={() => app().edit({ kind: '管线实例', template: template?.id })}
            >
              新建管线实例
            </Button>
            <small className="muted">管线实例列表</small>
          </div>
          <div className="pipe-list with-scroll">
            {filtered.map((i) => (
              <button
                key={i.id}
                className={cx('pipe-item col', i.id === selected?.id && 'active')}
                title={i.title}
                onClick={() => app().go('管线', { sub: i.id })}
              >
                <span className="row g4">
                  <span className="ell grow">
                    {i.id} {i.title}
                  </span>
                  <Status value={i.status} />
                </span>
                <small className="row g4">
                  <I.CalendarBlank />
                  <span className="ell">
                    {dateStr(i.start)} - {dateStr(i.end)}
                  </span>
                </small>
                <small className="row g4">
                  <I.Flag />
                  <span className="ell grow">{current(i)?.name || '全部完成'}</span>
                  {late(i) && !ended(i) && <Status value="逾期" />}
                </small>
              </button>
            ))}
            {!filtered.length && <Empty title="暂无实例" />}
          </div>
          <div className="center sidebar-tabs">
            <Tabs items={['未完成实例', '所有实例']} kind="small" value={view} set={show} />
          </div>
        </>
      }
    >
      <div className="panel content-panel pipe-content">
        {selected ? (
          <PipelineView key={selected.id} issue={selected} />
        ) : (
          <>
            <div className="row pipe-top">
              <RecoverSide />
              <strong>{type || '管线'}</strong>
            </div>
            <Empty title="当前没有符合条件的管线实例">
              <Button
                onClick={() => app().edit({ kind: '管线实例', template: template?.id })}
                disabled={!templates.length}
              >
                新建管线实例
              </Button>
            </Empty>
          </>
        )}
      </div>
    </Split>
  )
}
function PipelineView({ issue: i }: { issue: Issue }) {
  const [node, select] = useState<number>()
  const [confirm, ask] = useState(false)
  const p = i.pipeline!,
    stage = i.tickets.findIndex((t) => !t.finished)
  const ids = p.steps.map((s, j) => (s.stage === stage && !s.taskId ? j : -1)).filter((j) => j !== -1)
  return (
    <>
      <div className="row pipe-top">
        <RecoverSide />
        <button className="row grow" title="打开实例详情" onClick={() => app().detail(i.id)}>
          <strong className="ell">{i.title}</strong>
          <I.ArrowSquareOut size={15} className="muted" />
        </button>
        <IconButton
          variant="light"
          label="编辑管线实例"
          icon={I.PencilSimpleLine}
          onClick={() => app().edit({ kind: '管线实例', edit: i.id })}
        />
      </div>
      <PipelineBoard
        value={p}
        instance={i}
        select={select}
        focus={node}
        stageClick={(k) => app().detail(i.id, i.tickets[k]?.id)}
      />
      <div className="pipe-action wrap">
        <small className="secondary row">
          <I.Info />
          {current(i)?.name || '全部完成'} · {i.tickets.filter((t) => !!t.finished).length}/
          {i.tickets.length} 个阶段
        </small>
        <span className="grow" />
        {ids.length > 0 && (
          <Button variant="light" onClick={() => ask(true)}>
            下发本阶段任务 ({ids.length})
          </Button>
        )}
        <Button onClick={() => app().detail(i.id)}>实例详情</Button>
        <IssueAction issue={i} primary />
      </div>
      {node !== undefined && <StepInfo issue={i} index={node} close={() => select(undefined)} />}
      {confirm && (
        <Confirm
          title="下发本阶段任务"
          label="确认下发"
          onClose={() => ask(false)}
          onConfirm={async () => {
            if (
              await app().send(
                { type: 'publishSteps', id: i.id, indices: ids },
                '已下发 ' + ids.length + ' 个任务',
              )
            )
              ask(false)
          }}
        >
          <div className="col">
            <p>
              将生成 {ids.length} 个任务并写入排期，关联至「{i.title}」。
            </p>
            {ids.map((j) => (
              <div className="row" key={j}>
                <I.ListChecks className="blue" />
                {p.steps[j].name}
                <small className="push muted">
                  {p.steps[j].role} · {p.steps[j].days} 天
                </small>
              </div>
            ))}
          </div>
        </Confirm>
      )}
    </>
  )
}

export function PipelineForm({ intent }: { intent: FormIntent }) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const item = w.items.find((x) => x.id === intent.edit)
  const templates = w.configs.filter((c) => c.category === '管线模版管理' && c.active && c.pipeline)
  const initial = templates.find((c) => c.id === intent.template) || templates[0]
  const [p, assign] = useState<Pipeline>(item?.pipeline || initial?.pipeline || templatePipeline())
  const [title, name] = useState(item?.title || ''),
    [description, desc] = useState(item?.description || ''),
    [owner, own] = useState(item?.owner || me)
  const [version, plan] = useState(item?.version || ''),
    [start, date] = useState(item?.start || today())
  const [reason, why] = useState(''),
    [confirm, cancel] = useState(false),
    [edit, configure] = useState(false),
    [errors, flag] = useState(false),
    [node, select] = useState<number>()
  const basic = useRef<HTMLDivElement>(null)
  const dirty = useRef(false)
  const runtime = item && (item.status !== '待启动' || p.steps.some((s) => s.taskId))
  const end = start ? addDays(pipelineDays(p) - 1, start) : ''
  const roles = rolesOf(p)
  function close() {
    if (dirty.current) cancel(true)
    else app().edit()
  }
  function update(value: Pipeline) {
    assign(value)
    dirty.current = true
  }
  function map(role: string, id: string) {
    update({ ...p, steps: p.steps.map((s) => (s.role === role ? { ...s, owner: id } : s)) })
  }
  const scoped = version !== (item?.version || '')
  const valid = title.trim() && description.trim() && owner && start && (!scoped || reason.trim())
  async function submit() {
    if (!valid) {
      flag(true)
      requestAnimationFrame(() =>
        basic.current?.querySelector<HTMLElement>('.invalid input,.invalid textarea')?.focus(),
      )
      return
    }
    const tickets = stageTickets(p, owner, start)
    const shared = { title: title.trim(), description: description.trim(), owner, version }
    const workflow = {
      pipeline: p,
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
      pm: 'u4',
      qa: 'u5',
      priority: 'P2',
      parent: '',
      attachments: [],
      reason,
    }
    const result = await app().send(
      item
        ? { type: 'patch', ids: [item.id], patch: runtime ? shared : { ...shared, ...workflow }, reason }
        : { type: 'create', issue },
      item ? '已更新管线实例' : '已发起管线实例',
    )
    if (result) {
      app().edit()
      const id = item?.id || result.created
      app().go('管线', { sub: id })
    }
  }
  if (!initial && !item)
    return (
      <Modal title="新建管线实例" onClose={close}>
        <Empty title="请先启用管线模版">
          <Button
            onClick={() => {
              app().edit()
              app().go('设置', { sub: '管线模版管理' })
            }}
          >
            管理模版
          </Button>
        </Empty>
      </Modal>
    )
  return (
    <Modal
      hiddenTitle
      className="pipeline-form"
      title={item ? '编辑管线实例' : '新建管线实例'}
      onClose={close}
    >
      <div className="row pipe-form-nav">
        <IconButton label="返回管线" icon={I.ArrowLeft} onClick={close} />
        <I.FlowArrow size={21} color="var(--green)" />
        <h3 className="ell">{title || '管线实例'}</h3>
        {!item && (
          <Select
            value={p.name}
            label="选择模版"
            options={templates.map((t) => t.name)}
            onChange={(n) => update(templates.find((t) => t.name === n)!.pipeline!)}
          />
        )}
        <div className="push" />
        {!runtime && (
          <Button icon={I.PencilSimple} small variant="light" onClick={() => configure(true)}>
            调整编排
          </Button>
        )}
      </div>
      <div className="pipe-form-scroll">
        <div className="form-chart">
          <PipelineBoard value={p} select={(j) => select(j)} />
        </div>
        <div className="pipe-form-panel">
          <div className="pipe-form-title row g12">
            <h2 className="ell">
              {item ? '正在编辑' : '正在发起'} “{p.name}” 的需求
            </h2>
            <div className="grow" />
            <Button onClick={close}>退出</Button>
            <Button variant="primary" busy={pending} onClick={submit}>
              {item ? '保存' : '确认发起'}
            </Button>
          </div>
          <div className="pipeline-inputs" ref={basic} onChange={() => (dirty.current = true)}>
            <section className="inner-card">
              <h4 className="section-label">基础信息</h4>
              <div className="col g20">
                <Field label="需求名称" required error={errors && !title.trim() ? '请填写需求名称' : ''}>
                  <Input
                    aria-label="需求名称"
                    maxLength={120}
                    data-autofocus
                    value={title}
                    placeholder="请输入"
                    onChange={(e) => name(e.target.value)}
                  />
                </Field>
                <Field
                  label="需求描述"
                  required
                  error={errors && !description.trim() ? '请填写需求描述' : ''}
                >
                  <Editor
                    value={description}
                    set={(value) => {
                      dirty.current = true
                      desc(value)
                    }}
                    label="需求描述"
                  />
                </Field>
                <Field label="负责人" required>
                  <MemberSelect value={owner} onChange={own} />
                </Field>
                <div className="row g16">
                  <Field
                    className="grow"
                    label="预计开始时间"
                    required
                    error={errors && !start ? '请选择日期' : ''}
                  >
                    <Input
                      type="date"
                      value={start}
                      disabled={!!runtime}
                      onChange={(e) => date(e.target.value)}
                      aria-label="预计开始时间"
                    />
                  </Field>
                  <Field
                    className="grow"
                    label="预期完成时间"
                    hint={
                      <span className="muted" title="基于各阶段时长计算，含开始当日">
                        <I.Info />
                      </span>
                    }
                  >
                    <Input type="date" value={end} aria-label="预期完成时间" disabled />
                  </Field>
                </div>
                <Field label="所属版本">
                  <VersionSelect value={version} onChange={plan} />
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
                      placeholder="请输入"
                      value={reason}
                      onChange={(e) => why(e.target.value)}
                    />
                  </Field>
                )}
              </div>
            </section>
            <section className="inner-card">
              <h4 className="section-label">
                对接人配置 <span className="required">*</span>
              </h4>
              <div className="role-setup">
                {roles.map((role, k) => {
                  const people = [...new Set(p.steps.filter((s) => s.role === role).map((s) => s.owner))]
                  return (
                    <div className="row" key={role}>
                      <span className="row">
                        <I.Circle weight="fill" size={10} color={roleColors[k % roleColors.length]} />
                        <span className="ell">{role}</span>
                      </span>
                      <Select
                        label={role + '对接人'}
                        disabled={!!runtime}
                        value={people.length === 1 ? people[0] : ''}
                        placeholder="多位对接人"
                        options={w.members
                          .filter((m) => !m.removed)
                          .map((m) => ({ value: m.id, label: m.name }))}
                        onChange={(v) => map(role, v)}
                      />
                    </div>
                  )
                })}
              </div>
              <p className="secondary text-sm">
                {runtime
                  ? '任务已下发或管线已启动，编排和对接人保留原记录。'
                  : '同一职能的对接人可统一指定。不同节点分别负责时，请在「调整编排」中设置。'}
              </p>
              {node !== undefined && p.steps[node] && (
                <div className="node-preview col">
                  <strong>{p.steps[node].name}</strong>
                  <span>
                    {p.steps[node].role} · 第 {p.steps[node].offset + 1} 天开始 · 持续{' '}
                    {p.steps[node].days} 天
                  </span>
                  {start && (
                    <small className="secondary">
                      阶段排期{' '}
                      {range(
                        stageTickets(p, owner, start)[p.steps[node].stage].start,
                        stageTickets(p, owner, start)[p.steps[node].stage].end,
                      )}
                    </small>
                  )}
                </div>
              )}
            </section>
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
      {edit && (
        <BoardDialog
          current={p}
          close={() => configure(false)}
          save={(value) => {
            update(value)
            configure(false)
          }}
        />
      )}
    </Modal>
  )
}
function BoardDialog({
  current,
  close,
  save,
}: {
  current: Pipeline
  close: () => void
  save: (v: Pipeline) => void
}) {
  const [v, set] = useState(current)
  return (
    <Modal
      width={1360}
      title="调整编排"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button variant="primary" onClick={() => save(v)}>
            应用
          </Button>
        </>
      }
    >
      <div className="dialog-body">
        <PipelineEditor value={v} onChange={set} />
      </div>
    </Modal>
  )
}
