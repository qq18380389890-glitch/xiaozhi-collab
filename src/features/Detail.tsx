import { Fragment, useRef, useState, type ReactNode } from 'react'
import { app, useApp, useData } from '../store'
import { me, type Issue, type Ticket } from '../domain/types'
import {
  current,
  dateStr,
  diffDays,
  ended,
  late,
  progress,
  range,
  ticketStatus,
  verName,
} from '../domain/utils'
import {
  Avatar,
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
import { ItemLink } from '../components/Issues'
import { Grid } from '../components/Grid'
import { Activity } from '../components/Activity'
import { Description } from '../components/Description'
import { Donut } from '../components/Donut'
import { TicketEditor, ticketChange, Workflow } from '../components/Workflow'
import { Relations } from './Relations'
import * as I from '../icons'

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

  const active = current(i)?.id === t.id
  return (
    <div className="ticket-detail">
      <IconButton className="ticket-close" icon={I.X} label="收起工单信息" onClick={onClose} small />
      <div className="ticket-summary col g16">
        <div className="row">
          <h2 className="ell" title={t.name}>
            {t.id} {t.name}
          </h2>
          <IconButton small label="编辑工单" icon={I.PencilSimpleLine} onClick={() => change(true)} />
          <Status value={ticketStatus(i, t)} />
          <span className="push" />
          {active && (
            <>
              <Remind issue={i} />
              <IssueAction issue={i} primary output={output} />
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
        <Section label="工单描述" start={false}>
          <Description value={i.description} />
        </Section>
        <Section label="工单输入" start={false}>
          {i.tickets.indexOf(t) > 0 ? (
            <p className="break">
              {i.tickets[i.tickets.indexOf(t) - 1]?.output || '上一个工单暂未填写输出'}
            </p>
          ) : (
            <Description value={i.description} />
          )}
        </Section>
        <Section label="工单输出">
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
        {late(i) && <Status value={ended(i) ? '完工逾期' : '已逾期'} />}
      </div>,
    ],
    ['实际运行', range(i.began, i.finished)],
    [i.kind + '类型', i.type],
    [
      '所属版本',
      i.version ? (
        <button className="link" onClick={() => app().go('版本', { v: i.version })}>
          {verName(w, i.version)}
        </button>
      ) : (
        '待规划'
      ),
    ],
    [i.kind + '描述', <Description value={i.description} />],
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
    const f = w.configs.find((x) => x.id === id)
    if (f && val) props.push([f.name, val])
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
    { route, pending, opened } = useApp()
  const [full, max] = useState(false)
  const first = i.kind + '详情'
  const [tab, select] = useState(first),
    [comment, set] = useState('')
  const [hidden, showHidden] = useState(false)
  const [outputs, setOutputs] = useState<
    Record<string, { value?: string; original?: string } | undefined>
  >({})
  const draftFor = (work?: Ticket) => {
    const edited = work && outputs[work.id]
    return edited?.original === work?.output ? edited?.value : undefined
  }
  const ticket = hidden ? undefined : (route.work ?? current(i)?.id)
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
  const logs = w.logs.filter((log) => log.target === i.id)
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
    showHidden(!id)
    app().detail(i.id, id)
    if (id) requestAnimationFrame(() => flow.current?.scrollIntoView({ block: 'start' }))
  }
  async function post() {
    if (!comment.trim()) return
    if (await app().send({ type: 'comment', ids: [i.id], text: comment.trim() }, '评论已发布')) {
      set('')
      select('动态')
      requestAnimationFrame(() => bottom.current?.scrollIntoView({ block: 'start' }))
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href)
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
      className={cx('detail-pane', full && 'detail-full')}
    >
      <div className="detail-head row g4">
        <div className="row detail-tabs grow">
          {opened.map((id) => {
            const x = w.items.find((y) => y.id === id)
            if (!x) return null
            return (
              <div key={id} className={cx('row g4', id === i.id && 'active')}>
                <button title={x.title} onClick={() => app().detail(id)}>
                  {id}
                </button>
                <IconButton icon={I.X} size={12} label={'关闭 ' + id} onClick={() => forget(id)} />
              </div>
            )
          })}
        </div>
        <IconButton icon={I.LinkSimple} label="复制链接" onClick={copy} />
        <IconButton
          icon={full ? I.ArrowsIn : I.ArrowsOut}
          label={full ? '退出全屏详情' : '全屏详情'}
          onClick={() => max(!full)}
        />
        <Dropdown
          align="end"
          items={[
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
                select('关联缺陷')
                requestAnimationFrame(() => bottom.current?.scrollIntoView())
              },
            },
            {
              label: '关闭其他标签',
              icon: I.XCircle,
              onClick: () => useApp.setState({ opened: [i.id] }),
            },
          ]}
        >
          <IconButton label="详情选项" icon={I.DotsThree} size={18} />
        </Dropdown>
        <IconButton variant="plain" icon={I.X} size={20} label="关闭详情" onClick={close} />
      </div>
      <div className="detail-scroll">
        <div className="item-summary row g12">
          <div className="grow col g4">
            <div className="row secondary text-sm">
              {parent ? (
                <>
                  <I.GitBranch />
                  父任务
                  <ItemLink issue={parent} />
                </>
              ) : (
                <>
                  <I.Hash />
                  {i.kind} <span className="vline" />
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
              <h2 title={i.title}>
                {i.id} {i.title}
              </h2>
              <IconButton
                small
                icon={I.PencilSimpleLine}
                label={'编辑' + i.kind + '基本信息'}
                onClick={edit}
              />
              <Status value={i.status} />
              {version && <span className="status status-blue">提交分支 · {version.branch}</span>}
              {late(i) && !isDone && <Status value="已逾期" />}
            </div>
          </div>
          <div className="row g12 item-actions">
            <span className="row g4" title="按已完成工单占比计算进度">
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
            <IssueAction issue={i} primary output={draftFor(current(i))} />
          </div>
        </div>
        {i.tickets.length > 0 && (
          <div className="detail-flow col g12" ref={flow}>
            <Workflow
              issue={i}
              tickets={i.tickets}
              selected={t?.id}
              onSelect={switchWork}
              onEdit={edit}
            />
            {t && (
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
        <div ref={bottom} className="detail-bottom">
          <Tabs items={tabs} value={tab} set={select} label="详情栏目" />
          <div className="detail-tab-body">
            {tab === first ? (
              <Properties issue={i} />
            ) : tab === '动态' ? (
              <Activity logs={logs} />
            ) : tab === '工单列表' ? (
              <Grid
                small
                label="全部工单"
                rows={i.tickets}
                rowKey={(row) => row.id}
                columns={[
                  { key: 'id', label: '编号', size: 109, render: (r) => r.id },
                  {
                    key: 'title',
                    label: '工单名称',
                    size: 150,
                    render: (r) => (
                      <button className="link ell" onClick={() => switchWork(r.id)}>
                        {r.name}
                      </button>
                    ),
                    flex: true,
                  },
                  {
                    key: 'owner',
                    label: '负责人',
                    size: 115,
                    render: (r) => <Person id={r.owner} size={22} />,
                  },
                  {
                    key: 'status',
                    label: '状态',
                    size: 92,
                    render: (r) => <Status value={ticketStatus(i, r)} />,
                  },
                  { key: 'range', label: '计划排期', size: 206, render: (r) => range(r.start, r.end) },
                  {
                    key: 'hours',
                    label: '实际 / 计划工时',
                    size: 125,
                    render: (r) => r.actual + ' / ' + r.planned + ' 小时',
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
        </div>
      </div>
      <div className="discussion row g12">
        <Avatar id={me} />
        <textarea
          aria-label="输入评论"
          placeholder="请输入评论"
          rows={1}
          value={comment}
          onChange={(e) => set(e.target.value)}
          maxLength={2000}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault()
              void post()
            }
          }}
        />
        <Button
          variant={comment ? 'primary' : 'text'}
          icon={I.PaperPlaneTilt}
          disabled={!comment.trim() || pending}
          onClick={post}
          title="Ctrl / Cmd + Enter"
        >
          发送
        </Button>
      </div>
      <div className="watch-line row">
        <span>关注者</span>
        {i.following ? <Person id={me} size={22} /> : <span className="muted">暂无关注者</span>}
        <Button
          variant="text"
          small
          className="push"
          onClick={() => {
            select('动态')
            requestAnimationFrame(() => bottom.current?.scrollIntoView())
          }}
        >
          动态 ({logs.length})
        </Button>
        <Button variant="text" small onClick={follow}>
          <I.Bell weight={i.following ? 'fill' : 'regular'} size={15} />
          {i.following ? '已关注' : '关注'}
        </Button>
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
