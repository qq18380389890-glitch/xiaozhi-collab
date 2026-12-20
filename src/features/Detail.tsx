import { InstanceChart } from './pipeline/Instance'
import { spaceLink } from '../services/space'
import { PipeInputs, TaskInputs } from './pipeline/Preview'
import { stageId } from '../domain/blueprint'
import { currentBranch } from '../domain/versions'
import { Fragment, useRef, useState, type ReactNode } from 'react'
import { asNodes, priorTickets, ready } from '../domain/graph'
import { FlowEditor } from './FlowEditor'
import { refOptions, readRef } from '../domain/workflow'
import { app, useApp, useData } from '../store'
import { type Issue, type Ticket } from '../domain/types'
import {
  isSet,
  current,
  dateStr,
  diffDays,
  ended,
  late,
  progress,
  range,
  ticketStatus,
} from '../domain/utils'
import {
  Button,
  cx,
  Dropdown,
  Empty,
  Field,
  Fold,
  HoursCell,
  IconButton,
  IssueAction,
  MemberSelect,
  Modal,
  Person,
  PriorityTag,
  Status,
  Tabs,
} from '../components/ui'
import { FileList } from '../components/Files'
import { AssignedVersion, AutoStart, Hierarchy, Topic, TypeDialog } from './DetailTools'
import { EditableCell } from '../components/EditableCell'
import { Grid } from '../components/Grid'
import { Conversation } from '../components/Conversation'
import { Description, DescriptionField } from '../components/Description'
import { Donut } from '../components/Donut'
import { TicketEditor, ticketChange, Workflow } from '../components/Workflow'
import { Relations, RelationPicker } from './Relations'
import { BugDetails } from './BugDetails'
import * as I from '../icons'
import { CustomField } from '../components/CustomField'
import { type Config } from '../domain/types'
import { customFields, displayField, fieldError, spec } from '../domain/fields'

function Section({
  label,
  children,
  start = true,
}: {
  label: string
  children: ReactNode
  start?: boolean
}) {
  const [open, set] = useState(start)
  return (
    <section className="detail-section">
      <Fold open={open} toggle={() => set(!open)}>
        {label}
      </Fold>
      {open && <div className="section-rows">{children}</div>}
    </section>
  )
}
function Remind({ issue }: { issue: Issue }) {
  return (
    <IconButton
      label="提醒办理"
      icon={I.BellRinging}
      size={18}
      variant="plain"
      className="blue"
      onClick={() => app().handle({ id: issue.id, mode: 'remind' })}
    />
  )
}
function OutputField({ issue: i, t, field: f }: { issue: Issue; t: Ticket; field: Config }) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const [editing, edit] = useState(false),
    [value, set] = useState('')
  const raw = t.fields?.[f.id] || ''
  const error = fieldError(w, f, value)
  if (spec(f).kind === '说明') return <Description value={spec(f).hint || f.description} />
  return (
    <Field
      label={f.name}
      required={f.required}
      hint={
        !t.finished &&
        !ended(i) && (
          <IconButton
            small
            icon={I.PencilSimpleLine}
            label={'编辑输出 ' + f.name}
            onClick={() => {
              set(raw)
              edit(true)
            }}
          />
        )
      }
    >
      {raw ? (
        <Description value={displayField(w, f, raw)} />
      ) : (
        <span className="muted">{f.required ? '提交时填写' : '暂未填写'}</span>
      )}
      {editing && (
        <Modal
          width={480}
          title="编辑工单输出"
          onClose={() => edit(false)}
          footer={
            <>
              <Button onClick={() => edit(false)}>取消</Button>
              <Button
                variant="primary"
                busy={pending}
                disabled={!!error || raw === value}
                onClick={async () => {
                  if (
                    await app().send(
                      {
                        type: 'ticket',
                        id: i.id,
                        ticket: t.id,
                        patch: { fields: { ...t.fields, [f.id]: value } },
                      },
                      '输出已保存',
                    )
                  )
                    edit(false)
                }}
              >
                保存
              </Button>
            </>
          }
        >
          <div className="dialog-body">
            <CustomField field={f} value={value} set={set} error={value ? error : undefined} />
          </div>
        </Modal>
      )}
    </Field>
  )
}

function TicketCard({
  issue: i,
  t,
  onClose,
  output,
  set,
}: {
  issue: Issue
  t: Ticket
  onClose: () => void
  output: string
  set: (v?: string) => void
}) {
  const [edit, change] = useState(false)

  const w = useData()
  const active = ready(i, t)
  return (
    <div className="ticket-detail">
      <IconButton className="ticket-close" icon={I.X} label="收起工单信息" onClick={onClose} small />
      <div className="ticket-summary col g16">
        <div className="row">
          <h2 className="ell" data-tip={t.name}>
            {t.id} {t.name}
          </h2>
          <IconButton small label="编辑工单" icon={I.PencilSimpleLine} onClick={() => change(true)} />
          <Status value={ticketStatus(i, t)} />
          <span className="push" />
          {active && (
            <>
              <Remind issue={i} />
              <IssueAction issue={i} primary ticket={t.id} output={output} />
            </>
          )}
        </div>
        <div className="wrap g20">
          <span className="row">
            <span className="secondary">
              负责人 <span className="required">*</span>
            </span>
            <Person id={t.owner} size={25} />
          </span>
          <span className="row">
            <span className="secondary">责任PM</span>
            <Person id={i.pm} size={25} />
          </span>
        </div>
      </div>
      <div className="ticket-metrics">
        <div>
          <span>
            计划排期 <small>共 {diffDays(t.end, t.start) + 1} 天</small>
          </span>
          <div>{range(t.start, t.end)}</div>
        </div>
        <div>
          <span>计划工时</span>
          <div>{t.planned} 小时</div>
        </div>
        <div>
          <span>实际运行</span>
          <div>{range(t.began, t.finished)}</div>
        </div>
        <div>
          <span>实际工时</span>
          <HoursCell
            label="实际工时"
            value={t.actual}
            onSave={async (actual) =>
              !!(await app().send(
                { type: 'ticket', id: i.id, ticket: t.id, patch: { actual } },
                '实际工时已更新',
              ))
            }
          />
        </div>
      </div>
      <div className="ticket-info">
        {i.pipeline && i.tickets.indexOf(t) >= 0 && (
          <PipeInputs
            instance={i}
            node={stageId(i.pipeline.stages[i.tickets.indexOf(t)], i.tickets.indexOf(t))}
          />
        )}

        <Section label="工单描述" start={false}>
          <Description value={t.description || i.description} />
        </Section>
        <Section label="工单输入">
          {t.inputs?.length ? (
            t.inputs.map((ref) => {
              const f = refOptions(w, asNodes(i.tickets), i.form).find(
                (p) => p.node === ref.node && p.id === ref.field,
              )
              return (
                <Field key={ref.node + '-' + ref.field} label={f?.name || '工单输入'}>
                  <div
                    className="read-only-work"
                    aria-readonly="true"
                    role="textbox"
                    data-tip={'引用自' + (f?.source || '工单')}
                  >
                    {readRef(w, i, ref)}
                  </div>
                </Field>
              )
            })
          ) : priorTickets(i, t).length ? (
            priorTickets(i, t).map((p) => (
              <div key={p.id} className="read-only-work">
                <small className="muted">{p.name}</small>
                <p>{p.output || '上一个工单暂未填写输出'}</p>
              </div>
            ))
          ) : (
            <Description value={i.description} />
          )}
        </Section>
        <Section label="工单输出">
          {customFields(w, '工单', t)
            .filter((f) => t.fields?.[f.id] || f.required || t.outputs?.some((p) => p.id === f.id))
            .map((f) => (
              <OutputField key={t.id + '-' + f.id} issue={i} t={t} field={f} />
            ))}
          <Field label="负责人" required>
            <MemberSelect
              value={t.owner}
              label="当前工单负责人"
              onChange={(owner) => void ticketChange(i, { ...t, owner })}
            />
          </Field>
          <div className="row">
            <textarea
              aria-label="填写工单输出"
              placeholder="填写交付内容或验收结果"
              maxLength={2000}
              value={output}
              onChange={(e) => set(e.target.value)}
            />
            {output !== (t.output || '') && (
              <Button
                variant="light"
                onClick={async () => {
                  if (await ticketChange(i, { ...t, output })) set()
                }}
              >
                保存输出
              </Button>
            )}
          </div>
        </Section>
        <Section label="关联反馈">
          <Relations kind="反馈" issue={i} />
        </Section>
      </div>
      {edit && (
        <TicketEditor
          ticket={{ ...t, output }}
          onClose={() => change(false)}
          change={async (value) => {
            if (await ticketChange(i, value)) {
              set()
              change(false)
            }
          }}
        />
      )}
    </div>
  )
}

function Properties({ issue: i }: { issue: Issue }) {
  const w = useData()
  const task = i.kind === '任务',
    bug = i.kind === '缺陷'
  const props: [string, ReactNode][] = [
    [bug ? '处理负责人' : '负责人', <Person id={i.owner} />],
    ...((bug
      ? [
          ['跟进QA / 回归验证', <Person id={i.qa} />],
          ['严重程度', i.severity],
          ['复现概率', i.frequency],
        ]
      : task
        ? [['责任PM', <Person id={i.pm} />]]
        : []) as [string, ReactNode][]),
    ['优先级', <PriorityTag value={i.priority} />],
    [
      '计划排期',
      <div className="wrap">
        {range(i.start, i.end)}（共 {diffDays(i.end, i.start) + 1} 天）
        {task && i.status === '待启动' && <AutoStart issue={i} />}
        {late(i) && <Status value={ended(i) ? '完工逾期' : '已逾期'} />}
      </div>,
    ],
    ['实际运行', range(i.began, i.finished)],
    [i.kind + '类型', i.type],
    ['所属版本', <AssignedVersion issue={i} />],
    [i.kind + '描述', <DescriptionField issue={i} />],
  ]
  if (task || i.kind === '管线实例')
    props.splice(5, 0, [
      '工时',
      <div className="wrap">
        计划 {i.planned} 小时
        <span className="vline" />
        实际 {i.actual} 小时
      </div>,
    ])
  if (i.resolution) props.push(['处理结果', <span className="break">{i.resolution}</span>])
  for (const [id, val] of Object.entries(i.fields || {})) {
    const f = [...w.configs, ...(i.form ?? [])].find((x) => x.id === id)
    if (f && val && !i.form?.some((x) => x.id === id)) props.push([f.name, displayField(w, f, val)])
  }
  for (const f of i.form || []) {
    const v = i.fields?.[f.id]
    props.push([
      f.name,
      spec(f).kind === '说明' ? (
        <Description value={spec(f).hint || f.description} />
      ) : (
        <EditableCell row={{ i }} column={'field_' + f.id} title={f.name}>
          {v ? displayField(w, f, v) : <span className="muted">暂未填写</span>}
        </EditableCell>
      ),
    ])
  }
  if (i.attachments.length) props.push(['附件', <FileList files={i.attachments} />])
  props.push([
    '创建信息',
    <span className="row">
      <Person id={i.creator} size={23} />
      <small className="muted">{dateStr(i.created)}</small>
    </span>,
  ])
  return (
    <div className="col g16">
      {task && <TaskInputs issue={i} />}
      <dl className="record-props">
        {props.map(([label, value]) => (
          <Fragment key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </Fragment>
        ))}
      </dl>
      <div className="wrap">
        <Button icon={I.PencilSimple} onClick={() => app().edit({ kind: i.kind, edit: i.id })}>
          编辑{i.kind}
        </Button>
        {i.kind === '反馈' && (
          <Button
            icon={I.Bug}
            variant="light"
            onClick={() => app().edit({ kind: '缺陷', linkedTo: i.id, version: i.version })}
          >
            转为关联缺陷
          </Button>
        )}
        {i.kind === '管线实例' && (
          <Button icon={I.GitBranch} variant="light" onClick={() => app().go('管线', { sub: i.id })}>
            查看管线编排
          </Button>
        )}
      </div>
    </div>
  )
}

function DetailBody({ issue: i }: { issue: Issue }) {
  const w = useData(),
    { route, opened } = useApp()
  const [full, max] = useState(false),
    [process, configure] = useState(false)
  const [dialog, setDialog] = useState<'type' | 'rename' | 'delete' | 'linkBug'>()
  const first = i.kind + '详情'
  const [tab, select] = useState(isSet(i) ? '子任务' : first)
  const [hidden, showHidden] = useState(false)
  const [outputs, setOutputs] = useState<
    Record<string, { value?: string; original?: string } | undefined>
  >({})
  const draftFor = (work?: Ticket) => {
    const edited = work && outputs[work.id]
    return edited?.original === work?.output ? edited?.value : undefined
  }
  const instance =
    i.kind === '任务' ? w.items.find((x) => x.pipeline?.steps.some((s) => s.taskId === i.id)) : undefined
  const ticket =
    (instance && !route.work) || hidden || (isSet(i) && !route.work)
      ? undefined
      : (route.work ?? current(i)?.id)
  const t = i.tickets.find((x) => x.id === ticket)
  const tabs = [
    first,
    ...(i.tickets.length ? ['工单列表'] : []),
    ...(i.kind === '任务' ? ['子任务'] : []),
    '关联任务',
    '关联缺陷',
    ...(i.kind !== '反馈' ? ['关联反馈'] : []),
    '动态',
  ]
  const version = w.versions.find((v) => v.id === i.version),
    parent = w.items.find((x) => x.id === i.parent)
  const flow = useRef<HTMLDivElement>(null),
    bottom = useRef<HTMLDivElement>(null)
  const score = progress(i)
  const isDone = ended(i)
  const edit = () => app().edit({ kind: i.kind, edit: i.id })
  const close = () => app().detail()
  const follow = () =>
    app().send(
      { type: 'patch', ids: [i.id], patch: { following: !i.following } },
      i.following ? '已取消关注' : '已加入我关注的',
    )
  function switchWork(id?: string) {
    if (id && !full) select(first)
    showHidden(!id)
    app().detail(i.id, id)
    if (id) requestAnimationFrame(() => flow.current?.scrollIntoView({ block: 'start' }))
  }
  function reveal() {
    select('动态')
    requestAnimationFrame(() => bottom.current?.scrollIntoView({ block: 'start' }))
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(spaceLink(location.hash))
      app().notify('链接已复制，同一浏览器可定位自己的演示数据', 'info')
    } catch {
      app().notify('复制受限，可从地址栏复制链接', 'info')
    }
  }
  function forget(id: string) {
    const left = opened.filter((k) => k !== id)
    useApp.setState({ opened: left })
    if (i.id === id) app().detail(left.at(-1))
  }
  return (
    <Modal
      drawer
      title={i.kind + '详情 ' + i.id}
      hiddenTitle
      onClose={close}
      className={cx('detail-pane', full && 'detail-full', i.kind === '缺陷' && 'bug-pane')}
    >
      <div className="detail-head row g4">
        <div className="row detail-tabs grow">
          {instance && !opened.includes(instance.id) && (
            <div className="row g4">
              <button onClick={() => app().detail(instance.id)} data-tip={instance.title}>
                #{instance.id}
                <span className="tab-caption ell">{instance.title}</span>
              </button>
            </div>
          )}
          {opened.map((id) => {
            const x = w.items.find((y) => y.id === id)
            if (!x) return null
            return (
              <div key={id} className={cx('row g4', id === i.id && 'active')}>
                <button data-tip={x.title} onClick={() => app().detail(id)}>
                  #{id}
                  {opened.length < 5 && <span className="tab-caption ell">{x.title}</span>}
                </button>
                <IconButton icon={I.X} size={12} label={'关闭 ' + id} onClick={() => forget(id)} />
              </div>
            )
          })}
        </div>
        <Topic issue={i} />
        <IconButton icon={I.LinkSimple} label="复制链接" onClick={copy} />
        <IconButton
          icon={full ? I.ArrowsIn : I.ArrowsOut}
          label={full ? '退出全屏详情' : '全屏详情'}
          onClick={() => max(!full)}
        />
        <Dropdown
          align="end"
          items={[
            { label: i.kind + '名称', icon: I.PencilSimpleLine, onClick: () => setDialog('rename') },
            i.kind !== '管线实例' && {
              label: '变更类型',
              icon: I.ArrowRight,
              onClick: () => setDialog('type'),
            },
            i.kind !== '管线实例' && {
              label: '以此新建',
              icon: I.CopySimple,
              onClick: () => app().edit({ kind: i.kind, copy: i.id }),
            },
            { label: '编辑' + i.kind, icon: I.PencilSimple, onClick: edit },
            { label: i.following ? '取消关注' : '关注', icon: I.Star, onClick: follow },
            i.kind === '任务' &&
              !isDone && {
                label: '新建子任务',
                icon: I.Plus,
                onClick: () => app().edit({ kind: '任务', parent: i.id, version: i.version }),
              },
            {
              label: '关联缺陷',
              icon: I.Bug,
              onClick: () => {
                if (i.kind === '缺陷') return setDialog('linkBug')
                select('关联缺陷')
                requestAnimationFrame(() => bottom.current?.scrollIntoView())
              },
            },
            {
              label: '关闭其他标签',
              icon: I.XCircle,
              onClick: () => useApp.setState({ opened: [i.id] }),
            },
            i.kind !== '管线实例' && 'line',
            i.kind !== '管线实例' && {
              label: '删除' + i.kind,
              icon: I.Trash,
              danger: true,
              onClick: () => setDialog('delete'),
            },
          ]}
        >
          <IconButton label="详情选项" icon={I.DotsThree} size={18} />
        </Dropdown>
        <IconButton variant="plain" icon={I.X} size={20} label="关闭详情" onClick={close} />
      </div>
      {dialog === 'linkBug' ? (
        <RelationPicker issue={i} kind="缺陷" close={() => setDialog(undefined)} />
      ) : (
        dialog && (
          <TypeDialog
            issue={i}
            mode={dialog}
            close={() => setDialog(undefined)}
            onRemove={() => forget(i.id)}
          />
        )
      )}
      <div className="detail-scroll">
        {i.kind === '缺陷' ? (
          <BugDetails issue={i} full={full} onEdit={edit} />
        ) : (
          <>
            {instance && (
              <div className="detail-pipe">
                <InstanceChart
                  issue={instance}
                  selected={i.id}
                  activate={(task) => app().detail(task.id)}
                  open={(f) => app().detail(instance.id, instance.tickets[f.index]?.id)}
                />
              </div>
            )}
            <div className="item-summary row g12">
              <div className="grow col g4">
                <div className="row secondary text-sm">
                  {parent || (i.kind === '任务' && w.items.some((x) => x.parent === i.id)) ? (
                    <Hierarchy issue={i} />
                  ) : (
                    <>
                      <I.Hash />
                      {i.kind}
                      <span className="vline" />
                      <span className="ell">{i.type}</span>
                    </>
                  )}
                  {version && (
                    <>
                      <I.CaretRight />
                      <button className="ell" onClick={() => app().go('版本', { v: version.id })}>
                        {version.name}
                      </button>
                    </>
                  )}
                </div>
                <div className="wrap">
                  <h2 data-tip={i.title}>
                    {i.id} {i.title}
                  </h2>
                  <IconButton
                    small
                    icon={I.PencilSimpleLine}
                    label={'编辑' + i.kind + '基本信息'}
                    onClick={edit}
                  />
                  <Status value={i.status} />
                  {version && (
                    <span className="status status-blue">提交分支 · {currentBranch(version)}</span>
                  )}
                  {late(i) && !isDone && <Status value="已逾期" />}
                </div>
              </div>
              <div className="row g12 item-actions">
                <span
                  className="row g4"
                  data-tip={isSet(i) ? '按已完成子任务占比计算进度' : '按已完成工单占比计算进度'}
                >
                  <Donut
                    size={24}
                    thickness={4}
                    segments={[
                      { label: '进度', value: score, color: '#1fc768' },
                      { label: '剩余', value: 100 - score, color: '#dedfee' },
                    ]}
                  />
                  {score}%
                </span>
                {!isDone && <Remind issue={i} />}
                <IssueAction
                  issue={i}
                  primary
                  ticket={t && ready(i, t) ? t.id : undefined}
                  output={draftFor(t && ready(i, t) ? t : current(i))}
                />
              </div>
            </div>
            {i.tickets.length > 0 && (
              <div
                className={cx(
                  'detail-flow col g12',
                  isSet(i) && tab === '子任务' && !t && 'group-child-flow',
                )}
                ref={flow}
              >
                <Workflow
                  issue={i}
                  tickets={i.tickets}
                  selected={t?.id}
                  onSelect={switchWork}
                  onEdit={
                    i.kind === '任务' && !isDone && !isSet(i)
                      ? () => configure(true)
                      : i.kind === '管线实例'
                        ? edit
                        : undefined
                  }
                />
                {process && (
                  <FlowEditor
                    value={asNodes(i.tickets)}
                    issue={i}
                    close={() => configure(false)}
                    form={i.form}
                    art={(i.mode ?? i.type) === '美术资产任务'}
                  />
                )}

                {t && (tab === first || full) && (
                  <TicketCard
                    issue={i}
                    key={t.id}
                    t={t}
                    output={draftFor(t) ?? t.output ?? ''}
                    set={(v) =>
                      setOutputs((prev) => ({ ...prev, [t.id]: { value: v, original: t.output } }))
                    }
                    onClose={() => switchWork(undefined)}
                  />
                )}
              </div>
            )}
            <div
              ref={bottom}
              className={cx('detail-bottom', tab === '动态' && !full && 'feed-selected')}
            >
              <Tabs
                items={tabs}
                value={full && tab === '动态' ? first : tab}
                set={(value) => {
                  if (full && value === '动态') {
                    bottom.current?.scrollIntoView({ block: 'start' })
                    return
                  }
                  select(value)
                  if (!full)
                    requestAnimationFrame(() => {
                      const area = bottom.current?.parentElement
                      if (value !== first && area && area.clientHeight >= 760) area.scrollTop = 0
                      else bottom.current?.scrollIntoView({ block: 'nearest' })
                    })
                }}
                label="详情栏目"
              />
              {(tab !== '动态' || full) && (
                <div className="detail-tab-body" key={tab}>
                  {tab === first || tab === '动态' ? (
                    <Properties issue={i} />
                  ) : tab === '工单列表' ? (
                    <Grid
                      small
                      className="ticket-board"
                      label="全部工单"
                      rows={i.tickets}
                      rowKey={(row) => row.id}
                      columns={[
                        {
                          key: 'title',
                          label: '工单名称',
                          size: 178,
                          render: (r) => (
                            <button
                              className={cx('work-title ell', r.id === (t ?? current(i))?.id && 'blue')}
                              data-tip={
                                r.id + ' · ' + ticketStatus(i, r) + ' · 实际工时 ' + r.actual + ' 小时'
                              }
                              onClick={() => switchWork(r.id)}
                            >
                              {r.name || '未命名工单'}
                            </button>
                          ),
                          flex: true,
                        },
                        {
                          key: 'owner',
                          label: '负责人',
                          size: 264,
                          render: (r) => (
                            <EditableCell row={{ i, t: r }} column="owner" title="工单负责人">
                              <Person id={r.owner} size={22} />
                            </EditableCell>
                          ),
                        },
                        {
                          key: 'range',
                          label: '计划排期',
                          size: 260,
                          render: (r) => (
                            <EditableCell row={{ i, t: r }} column="plan" title="计划排期">
                              {r.unscheduled ? '未排期' : range(r.start, r.end)}
                            </EditableCell>
                          ),
                        },
                        {
                          key: 'hours',
                          label: '计划工时',
                          size: 164,
                          render: (r) => (
                            <EditableCell row={{ i, t: r }} column="planned" title="计划工时">
                              {r.planned ? r.planned + ' 小时' : <span className="muted">暂未填写</span>}
                            </EditableCell>
                          ),
                        },
                      ]}
                    />
                  ) : (
                    <Relations
                      key={tab}
                      issue={i}
                      child={tab === '子任务'}
                      kind={tab === '关联缺陷' ? '缺陷' : tab === '关联反馈' ? '反馈' : '任务'}
                    />
                  )}
                </div>
              )}
            </div>
            <Conversation issue={i} work={t?.id} visible={full || tab === '动态'} reveal={reveal} />
          </>
        )}
      </div>
    </Modal>
  )
}

export default function Detail({ id }: { id: string }) {
  const w = useData()
  const item = w.items.find((x) => x.id === id)
  return item ? (
    <DetailBody key={id} issue={item} />
  ) : (
    <Modal title="事项详情" onClose={() => app().detail()}>
      <Empty title="当前演示空间没有此事项" note="新增数据只在创建它的浏览器内可见。">
        <Button onClick={() => app().detail()}>返回列表</Button>
      </Empty>
    </Modal>
  )
}
