import { useRef, useState } from 'react'
import { app, useApp, useData } from '../../store'
import type { Issue } from '../../domain/types'
import { current, ended, range, diffDays, progress, verName } from '../../domain/utils'
import { pipelineDefects, type Focus } from '../../domain/blueprint'
import {
  Button,
  Confirm,
  Dropdown,
  IconButton,
  IssueAction,
  Person,
  PriorityTag,
  Status,
  Tabs,
} from '../../components/ui'
import { Grid } from '../../components/Grid'
import { Conversation } from '../../components/Conversation'
import { Donut } from '../../components/Donut'
import { DescriptionField } from '../../components/Description'
import { EditableCell } from '../../components/EditableCell'
import { RecoverSide } from '../../components/Shell'
import { RelationPicker } from '../Relations'
import { Blueprint } from './Blueprint'
import { Preview, TaskInputs } from './Preview'
import * as I from '../../icons'

function Defects({ issue: i, link }: { issue: Issue; link: () => void }) {
  const w = useData(),
    rows = pipelineDefects(w, i)
  const linked = (x: Issue) => w.items.find((task) => task.kind === '任务' && x.linked.includes(task.id))
  const open = (x: Issue) => app().detail(x.id)
  return (
    <div className="pipe-defects">
      <Grid
        small
        label="关联缺陷"
        rows={rows}
        onRow={open}
        rowKey={(r) => r.id}
        columns={[
          { key: 'id', label: '编号', size: 100, render: (x) => x.id },
          {
            key: 'name',
            label: '缺陷名称',
            size: 290,
            flex: true,
            render: (x) => (
              <button className="table-link ell" data-tip={x.title} onClick={() => open(x)}>
                {x.title}
              </button>
            ),
          },
          { key: 'status', label: '状态', size: 120, render: (x) => x.status },
          { key: 'result', label: '处理结果', size: 120, render: (x) => x.resolution || '—' },
          {
            key: 'owner',
            label: '缺陷处理负责人',
            size: 138,
            render: (x) => <Person id={x.owner} size={24} />,
          },
          {
            key: 'test',
            label: '回归验证负责人',
            size: 136,
            render: (x) => <Person id={x.qa} size={24} />,
          },
          {
            key: 'priority',
            label: '优先级',
            size: 76,
            render: (x) => <PriorityTag value={x.priority} />,
          },
          { key: 'qa', label: '跟进QA', size: 122, render: (x) => <Person id={x.qa} size={24} /> },
          {
            key: 'task',
            label: '关联任务',
            size: 220,
            render: (x) => {
              const task = linked(x)
              return task ? (
                <button
                  className="ell"
                  data-tip={task.id + ' ' + task.title}
                  onClick={(e) => {
                    e.stopPropagation()
                    open(task)
                  }}
                >
                  {task.id} {task.title}
                </button>
              ) : (
                '—'
              )
            },
          },
          { key: 'version', label: '所属版本', size: 138, render: (x) => verName(w, x.version) },
        ]}
      />
      {!rows.length && (
        <Button variant="link" icon={I.Plus} onClick={link}>
          关联已有缺陷
        </Button>
      )}
    </div>
  )
}

export function InstanceChart({
  issue: i,
  selected,
  activate,
  open,
}: {
  issue: Issue
  selected?: string
  activate: (task: Issue) => void
  open?: (focus: Focus) => void
}) {
  const w = useData(),
    p = i.pipeline!
  const [focus, select] = useState<Focus>()
  const task = focus?.kind === 'step' ? p.steps[focus.index] : undefined
  const done = task && (i.tickets[task.stage]?.finished || ended(i))
  const index = selected ? p.steps.findIndex((s) => s.taskId === selected) : -1
  const busy = useApp((s) => s.pending)
  function choose(f: Focus) {
    const target = f.kind === 'step' ? w.items.find((x) => x.id === p.steps[f.index].taskId) : undefined
    if (target) return activate(target)
    if (f.kind === 'stage' && open) return open(f)
    select(f)
  }
  async function dispatch() {
    if (!focus || busy) return
    const result = await app().send(
      { type: 'publishSteps', id: i.id, indices: [focus.index] },
      '已下发至任务列表与人力排期',
    )
    const next = result?.workspace.items.find((x) => x.id === result.created)
    if (next) {
      select(undefined)
      activate(next)
    }
  }
  return (
    <>
      <div className="instance-chart">
        <Blueprint
          value={p}
          instance={i}
          compact
          active={focus || (index < 0 ? undefined : { kind: 'step', index })}
          select={choose}
        />
      </div>
      {focus && (
        <Preview
          value={p}
          instance={i}
          start={i.start}
          focus={focus}
          close={() => select(undefined)}
          dispatch={task && !task.taskId && !done ? dispatch : undefined}
        />
      )}
    </>
  )
}
function InstanceOverview({ issue: i }: { issue: Issue }) {
  const owners = i.pipeline?.ownerIds || [i.owner]
  const duration = (a?: string, b?: string) => (
    <>
      {range(a, b)}
      {a && b && <span>（共 {diffDays(b, a) + 1} 天）</span>}
    </>
  )
  return (
    <div className="instance-props">
      <dl>
        <dt>{i.pipeline ? '实例' : ''}负责人</dt>
        <dd className="wrap">
          {owners.map((id) => (
            <Person key={id} id={id} />
          ))}
        </dd>
        <dt>责任PM</dt>
        <dd>
          <EditableCell row={{ i }} column="pm" title="责任PM">
            <Person id={i.pm} />
          </EditableCell>
        </dd>
        <dt>优先级</dt>
        <dd>
          <EditableCell row={{ i }} column="priority" title="优先级">
            <PriorityTag value={i.priority} />
          </EditableCell>
        </dd>
        <dt>计划排期</dt>
        <dd>{duration(i.start, i.end)}</dd>
        <dt>实际运行</dt>
        <dd>{duration(i.began, i.finished)}</dd>
      </dl>
      {!i.pipeline && <TaskInputs issue={i} />}
      <div className="col g12">
        <span>{i.pipeline ? '实例' : '任务'}描述</span>
        <DescriptionField issue={i} />
      </div>
    </div>
  )
}

function Summary({ issue: i, open }: { issue: Issue; open: () => void }) {
  const score = progress(i),
    active = !ended(i)
  return (
    <div className="instance-summary row g12">
      <div className="instance-name row g4">
        <button className="instance-label" data-tip={i.title} onClick={open}>
          {i.id} {i.title}
        </button>
        <IconButton
          small
          label={'编辑' + i.kind}
          icon={I.NotePencil}
          onClick={() => app().edit({ kind: i.kind, edit: i.id })}
        />
        <Status value={i.status} />
      </div>
      <div className="row g12 push">
        <span
          className="row g4"
          data-tip={
            '已完成 ' +
            i.tickets.filter((t) => t.finished).length +
            ' / ' +
            i.tickets.length +
            (i.pipeline ? ' 个阶段' : ' 张工单')
          }
        >
          <Donut
            size={24}
            thickness={4}
            segments={[
              { label: '进度', value: score, color: '#00ac1a' },
              { label: '剩余', value: 100 - score, color: '#dcdde8' },
            ]}
          />
          {score}%<I.Info size={14} className="muted" />
        </span>
        {active && (
          <IconButton
            label="提醒办理"
            icon={I.Bell}
            size={19}
            variant="plain"
            className="blue"
            onClick={() => app().handle({ id: i.id, mode: 'remind' })}
          />
        )}
        {(i.status === '待启动' || !i.pipeline) && <IssueAction issue={i} primary />}
      </div>
    </div>
  )
}

function PendingSteps({ issue: i, ids, close }: { issue: Issue; ids: number[]; close: () => void }) {
  return (
    <Confirm
      title="下发本阶段任务"
      label="确认下发"
      onClose={close}
      onConfirm={async () => {
        if (
          await app().send(
            { type: 'publishSteps', id: i.id, indices: ids },
            '已下发 ' + ids.length + ' 个任务',
          )
        )
          close()
      }}
    >
      <div className="col">
        <p>
          将生成 {ids.length} 个任务并写入排期，关联至「{i.title}」。
        </p>
        {ids.map((j) => {
          const step = i.pipeline!.steps[j]
          return (
            <div className="row" key={j}>
              <I.ListChecks className="blue" />
              <span className="ell">{step.name}</span>
              <small className="push muted">
                {step.role} · {step.days} 天
              </small>
            </div>
          )
        })}
      </div>
    </Confirm>
  )
}
function Content({
  instance: i,
  issue,
  activate,
  link,
  open,
}: {
  instance: Issue
  issue: Issue
  activate: (task: Issue) => void
  link: () => void
  open: (work?: string) => void
}) {
  const [tab, set] = useState('实例概要'),
    bottom = useRef<HTMLDivElement>(null)
  const task = i.id !== issue.id
  function reveal() {
    set('动态')
    requestAnimationFrame(() => bottom.current?.scrollIntoView({ block: 'start' }))
  }
  const summary = <Summary issue={issue} open={() => open()} />
  return (
    <div className="instance-scroll">
      {!task && summary}
      <InstanceChart
        issue={i}
        selected={task ? issue.id : undefined}
        activate={activate}
        open={(f) => app().detail(i.id, i.tickets[f.index]?.id)}
      />
      {task && <div className="task-on-pipe">{summary}</div>}
      <div ref={bottom} className="instance-tabs">
        <Tabs
          label="实例栏目"
          items={['实例概要', '关联缺陷', '动态']}
          value={tab}
          set={(value) => {
            set(value)
            if (window.innerHeight < 810 || window.innerWidth <= 720)
              requestAnimationFrame(() => bottom.current?.scrollIntoView({ block: 'start' }))
          }}
        />
        {task && (
          <Button variant="link" className="push" icon={I.ArrowSquareOut} onClick={() => open()}>
            任务详情
          </Button>
        )}
      </div>
      {tab === '实例概要' && <InstanceOverview issue={issue} />}
      {tab === '关联缺陷' && <Defects issue={issue} link={link} />}
      <Conversation issue={issue} visible={tab === '动态'} reveal={reveal} />
    </div>
  )
}

export function Instance({ issue: i }: { issue: Issue }) {
  const w = useData(),
    route = useApp((s) => s.route)
  const p = i.pipeline!,
    stage = i.tickets.findIndex((t) => !t.finished)
  const chosen = w.items.find((x) => x.id === route.v && p.steps.some((s) => s.taskId === x.id))
  const [recent, remember] = useState(chosen?.id)
  const task = chosen || w.items.find((x) => x.id === recent)
  const issue = chosen || i
  const ids = p.steps.flatMap((s, k) => (s.stage === stage && !s.taskId ? [k] : []))
  const [dispatch, ask] = useState(false),
    [link, bind] = useState(false)
  const pending = useApp((s) => s.pending)
  const show = (x: Issue) => {
    const v = x === i ? undefined : x.id
    if (v) remember(v)
    app().go('管线', { sub: i.id, v })
  }
  const open = (work?: string) => app().detail(issue.id, work)
  const linkBug = () => bind(true)
  const active = !ended(i)
  const ticket = current(i)
  return (
    <>
      <div className="instance-head row">
        <RecoverSide />
        <div className="instance-docs row">
          {[i, ...(task ? [task] : [])].map((x) => (
            <button
              key={x.id}
              aria-pressed={x === issue}
              className="row g4"
              onClick={() => show(x)}
              data-tip={x.title}
            >
              <span>{x.id}</span>
              <b className="ell">{x.title}</b>
            </button>
          ))}
        </div>
        <Dropdown
          align="end"
          width={176}
          items={[
            { label: chosen ? '任务详情' : '实例详情', icon: I.ArrowSquareOut, onClick: () => open() },
            {
              label: '编辑' + issue.kind,
              icon: I.NotePencil,
              onClick: () => app().edit({ kind: issue.kind, edit: issue.id }),
            },
            !chosen &&
              !!ids.length &&
              active && {
                label: '下发本阶段任务 (' + ids.length + ')',
                icon: I.ListChecks,
                onClick: () => ask(true),
              },
            !chosen &&
              i.status === '进行中' && {
                label: '完成阶段',
                icon: I.CheckCircle,
                onClick: () => {
                  if (route.sub !== i.id) show(i)
                  app().handle({ id: i.id, mode: 'advance' })
                },
              },
            !chosen &&
              !!ticket && { label: '查看当前阶段', icon: I.Flag, onClick: () => open(ticket.id) },
            'line',
            { label: '关联已有缺陷', icon: I.Bug, onClick: linkBug },
            {
              label: '新建缺陷',
              icon: I.Plus,
              onClick: () => app().edit({ kind: '缺陷', linkedTo: issue.id, version: issue.version }),
            },
            {
              label: '管线模板管理',
              icon: I.Gear,
              onClick: () => app().go('设置', { sub: '管线模版管理' }),
            },
          ]}
        >
          <IconButton
            variant="plain"
            label="更多操作"
            className="push"
            icon={I.DotsThree}
            disabled={pending}
            small
          />
        </Dropdown>
      </div>
      <Content
        key={issue.id}
        instance={i}
        issue={issue}
        activate={(x) => (x === issue ? open() : show(x))}
        open={open}
        link={linkBug}
      />
      {dispatch && <PendingSteps issue={i} ids={ids} close={() => ask(false)} />}
      {link && <RelationPicker issue={issue} kind="缺陷" close={() => bind(false)} />}
    </>
  )
}
