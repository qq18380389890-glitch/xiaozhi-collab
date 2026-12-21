import { useState, type ReactNode } from 'react'
import { EditableCell } from './EditableCell'
import { taskTree, type TaskLine } from '../domain/taskTree'
import { customFields } from '../domain/fields'
import { Grid, type Column } from './Grid'
import { defectStage } from '../domain/defects'
import { Check, Empty, HoursCell, IconButton, IssueAction, Person, PriorityTag, Status, cx } from './ui'
import { app, openItem, useData } from '../store'
import type { Issue, Ticket, Kind } from '../domain/types'
import { ready, runnable } from '../domain/graph'
import { current, dateStr, late, today, range, ticketStatus, verName, who } from '../domain/utils'
import * as I from '../icons'
export function ItemLink({
  issue,
  ticket,
  children,
}: {
  issue: Issue
  ticket?: Ticket
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      className="table-link ell"
      data-tip={ticket?.name || issue.title}
      onClick={() => openItem(issue, ticket)}
    >
      {children ?? ticket?.name ?? issue.title}
    </button>
  )
}
type Row = TaskLine & { t?: Ticket }
export type Selection = { ids: string[]; set: (ids: string[]) => void }
type Props = {
  items: Issue[]
  kind: Kind
  home?: boolean
  singleHome?: boolean
  work?: boolean
  hidden?: string[]
  headers?: string[]
  allowed?: Set<string>
  selection?: Selection
  empty?: ReactNode
  expanded?: boolean
  compact?: boolean
  versionTickets?: boolean
}
export const taskCols = [
  '负责人',
  '状态',
  '当前工单',
  '优先级',
  '所属版本',
  '计划排期',
  '实际运行',
  '计划工时',
  '实际工时',
  '责任PM',
]
export const bugCols = [
  '缺陷类型',
  '状态',
  '当前节点',
  '处理结果',
  '缺陷处理人',
  '回归验证负责人',
  '优先级',
  '严重程度',
  '复现概率',
  '跟进QA',
  '关联任务',
  '所属版本',
]
export function Issues({
  items,
  kind,
  home = false,
  singleHome = false,
  selection,
  work = false,
  hidden = [],
  headers,
  allowed,
  empty,
  expanded = false,
  compact = false,
  versionTickets = false,
}: Props) {
  const w = useData()
  const [offset, setOffset] = useState<string[]>(() =>
    home && kind === '任务' && items[0] ? [items[0].id] : [],
  )
  const [parents, setParents] = useState<string[]>([])
  const open = (id: string) => offset.includes(id)
  const closed = (id: string) => expanded === parents.includes(id)
  const rows: Row[] = []
  const tasks = kind === '任务',
    bugs = kind === '缺陷',
    pipeline = kind === '管线实例'
  const ids = items.map((i) => i.id)
  const multiple = !!selection && !home
  const selected = selection?.ids || []
  const some = selected.some((x) => ids.includes(x)),
    all = !!items.length && items.every((x) => selected.includes(x.id))
  function toggle(i: Issue) {
    selection?.set(selected.includes(i.id) ? selected.filter((id) => id !== i.id) : [...selected, i.id])
  }
  const hasKids = (i: Issue) => tasks && !home && items.some((child) => child.parent === i.id)
  const lines: TaskLine[] =
    tasks && !home && !work
      ? taskTree(items, headers ? w.items : [], closed)
      : items.map((i) => ({ i, level: 0 }))
  for (const line of lines) {
    const { i, level, group } = line
    if (!work) rows.push(line)
    if (!group && tasks && (work || (!home && !versionTickets && open(i.id)))) {
      i.tickets
        .filter((t) => !work || !allowed || allowed.has(i.id + ':' + t.id))
        .forEach((t) => rows.push({ i, t, level: work ? 0 : level + 1 }))
    }
  }
  const fold = (id: string) =>
    setParents((a) => (a.includes(id) ? a.filter((v) => v !== id) : [...a, id]))
  function sourceName(i: Issue, group: NonNullable<TaskLine['group']>) {
    const hidden = closed(i.id)
    const progress = group.done + '/' + group.total
    return (
      <div className="name-cell source-name row g4">
        <IconButton
          label={(hidden ? '展开管线 ' : '收起管线 ') + i.id}
          aria-expanded={!hidden}
          icon={hidden ? I.CaretCircleRight : I.CaretCircleDown}
          size={16}
          onClick={() => fold(i.id)}
        />
        <ItemLink issue={i} />
        {group.total > 0 && (
          <small className="muted push" data-tip={'已完成阶段 ' + progress}>
            {progress}
          </small>
        )}
      </div>
    )
  }
  const col = (
    key: string,
    label: string,
    size: number,
    render: (row: Row) => ReactNode,
  ): Column<Row> => ({ key, label, size, render, hide: hidden.includes(label) })
  const columns: Column<Row>[] = []
  const selectable = (value: string, issue?: Issue) =>
    multiple ? (
      <div className={cx('id-slot', some && 'with-check')}>
        <span>{value}</span>
        {issue ? (
          <Check
            label={'选择 ' + issue.id}
            checked={selected.includes(issue.id)}
            onChange={() => toggle(issue)}
          />
        ) : (
          <Check
            checked={all}
            mixed={some && !all}
            label="选择全部"
            onChange={(on) => selection.set(on ? ids : [])}
          />
        )}
      </div>
    ) : (
      value
    )
  columns.push({
    key: 'id',
    label: selectable('编号'),
    size: home
      ? tasks
        ? 140
        : 102
      : work
        ? 140
        : bugs
          ? 98
          : items.some((i) => i.id.length > 7)
            ? 94
            : 86,
    render: ({ i, t }) => t?.id || selectable(i.id, i),
    frozen: compact ? undefined : 'start',
  })
  function title({ i, t, level }: Row) {
    const kids = hasKids(i)
    return (
      <div className="name-cell row g4" style={{ paddingLeft: level * 18 }}>
        {kids && !t ? (
          <IconButton
            label={closed(i.id) ? '展开子任务' : '收起子任务'}
            icon={closed(i.id) ? I.CaretRight : I.CaretDown}
            size={13}
            aria-expanded={!closed(i.id)}
            onClick={() => fold(i.id)}
          />
        ) : null}
        {tasks && !singleHome && !t && home && current(i) ? (
          <IconButton
            label={(offset.includes(i.id) ? '收起当前工单 ' : '展开当前工单 ') + i.id}
            aria-expanded={offset.includes(i.id)}
            icon={offset.includes(i.id) ? I.CaretDown : I.CaretRight}
            size={13}
            onClick={() =>
              setOffset((a) => (a.includes(i.id) ? a.filter((id) => id !== i.id) : [...a, i.id]))
            }
          />
        ) : null}
        {(singleHome || (work && expanded)) && tasks && t ? (
          <div className="row split-name">
            <ItemLink issue={i} />
            <I.CaretRight size={13} />
            <ItemLink issue={i} ticket={t} />
          </div>
        ) : (
          <ItemLink issue={i} ticket={t} />
        )}
        {(singleHome || work) && tasks && (t ? t.end < (t.finished || today()) : late(i)) && (
          <span className="push">
            <Status value="逾期" />
          </span>
        )}
        {kids && !t && (
          <small className="muted push">
            {items.filter((x) => x.parent === i.id && x.status === '已完成').length}/
            {items.filter((x) => x.parent === i.id).length}
          </small>
        )}
      </div>
    )
  }
  const titleLabel = bugs
    ? '缺陷名称'
    : kind === '反馈'
      ? '反馈名称'
      : pipeline
        ? home
          ? '名称'
          : '管线实例名称'
        : '名称'
  columns.push({
    ...col(
      'name',
      titleLabel,
      bugs ? (home ? 385 : 350) : home ? (singleHome && tasks ? 345 : 290) : work ? 345 : 305,
      title,
    ),
    flex: true,
    frozen: (home && !tasks) || compact ? undefined : 'start',
  })
  const status = col('status', '状态', bugs ? 107 : home ? 94 : 86, ({ i, t }) =>
    bugs && home ? (
      i.status
    ) : (
      <Status value={t ? ticketStatus(i, t) : i.status} pill={kind === '反馈'} />
    ),
  )
  const owner = col('owner', '负责人', home && tasks ? 104 : tasks ? 120 : 128, ({ i, t }) =>
    home && tasks ? who(w, t?.owner || i.owner) : <Person id={t?.owner || i.owner} />,
  )
  const priority = col('priority', '优先级', 82, ({ i }) => <PriorityTag value={i.priority} />)
  const version = col('version', '所属版本', home ? 146 : 220, ({ i }) =>
    i.version ? (
      <button
        className="ell"
        data-tip={verName(w, i.version)}
        onClick={() => app().go('版本', { v: i.version })}
      >
        {verName(w, i.version)}
      </button>
    ) : (
      '待规划'
    ),
  )
  const act: Column<Row> = {
    ...col('action', '操作', 92, ({ i, t }) =>
      !t || ready(i, t) ? <IssueAction issue={i} ticket={t?.id} /> : null,
    ),
    frozen: 'end',
  }
  const rel = col('linked', '关联任务', 176, ({ i }) => {
    const x = w.items.find((r) => r.kind === '任务' && i.linked.includes(r.id))
    return x ? (
      <ItemLink issue={x}>
        {x.id} {x.title}
      </ItemLink>
    ) : (
      '—'
    )
  })
  const res = col('result', '处理结果', 105, ({ i }) => i.resolution || '—')
  if (pipeline && home) {
    columns.push(
      { ...status, size: 83 },
      { ...priority, size: 77 },
      col('plan', '计划排期', 222, ({ i }) => (i.unscheduled ? '未排期' : range(i.start, i.end))),
      col('run', '实际运行', 222, ({ i }) => range(i.began, i.finished)),
    )
  } else if (singleHome && kind === '反馈') {
    columns.push(
      { ...owner, size: 142 },
      col('desc', '反馈描述', 292, ({ i }) => <span data-tip={i.description}>{i.description}</span>),
      status,
      priority,
      { ...res, size: 240 },
      col('source', '来源', 248, rel.render),
    )
  } else if (tasks || pipeline) {
    if (work) columns.push(col('task', '所属任务', 208, ({ i }) => <ItemLink issue={i} />))
    if (!home || !singleHome || !tasks) columns.push(owner)
    columns.push(home ? { ...status, size: 84 } : status)
    if ((!home && !work) || pipeline)
      columns.push(
        col('node', pipeline ? '当前阶段' : '当前工单', 220, ({ i, t }) => {
          const active = current(i)
          return t || !i.tickets.length ? (
            '—'
          ) : (
            <div className="row g4">
              {active ? <ItemLink issue={i} ticket={active} /> : <span className="muted">全部完成</span>}
              {!pipeline && !work && (
                <IconButton
                  label={(open(i.id) ? '收起工单 ' : '展开工单 ') + i.id}
                  className="push ticket-more"
                  aria-expanded={open(i.id)}
                  icon={open(i.id) ? I.MinusSquare : I.PlusSquare}
                  size={15}
                  onClick={() =>
                    setOffset((a) => (a.includes(i.id) ? a.filter((id) => id !== i.id) : [...a, i.id]))
                  }
                />
              )}
            </div>
          )
        }),
      )
    if (!home) columns.push(priority, version)
    columns.push(
      col('plan', '计划排期', 222, ({ i, t }) =>
        (t || i).unscheduled ? '未排期' : range((t || i).start, (t || i).end),
      ),
      col('run', '实际运行', 218, ({ i, t }) => (
        <span className={!(t || i).began ? 'muted' : ''}>
          {range((t || i).began, (t || i).finished)}
        </span>
      )),
    )
    for (const key of ['planned', 'actual'] as const)
      columns.push(
        col(
          key,
          key === 'planned' ? '计划工时' : '实际工时',
          home
            ? singleHome
              ? key === 'planned'
                ? 214
                : 180
              : 164
            : work
              ? key === 'planned'
                ? 126
                : 190
              : 112,
          ({ i, t }) => (
            <HoursCell
              value={(t || i)[key]}
              placeholder={home ? '暂未填写' : undefined}
              label={(key === 'planned' ? '计划工时' : '实际工时') + ' ' + (t?.id || i.id)}
              onSave={async (n) =>
                !!(await app().send(
                  t
                    ? { type: 'ticket', id: i.id, ticket: t.id, patch: { [key]: n } }
                    : { type: 'patch', ids: [i.id], patch: { [key]: n } },
                  '工时已更新',
                ))
              }
            />
          ),
        ),
      )
    if (!home) columns.push(col('pm', '责任PM', 140, ({ i }) => <Person id={i.pm} />))
    columns.push(act)
  } else if (bugs) {
    if (!home) columns.push(col('type', '缺陷类型', 95, ({ i }) => i.type))
    columns.push(status)
    if (!home) columns.push(col('stage', '当前节点', 108, ({ i }) => defectStage(i)))
    columns.push(
      res,
      col('bugOwner', home ? '缺陷处理负责人' : '缺陷处理人', 142, ({ i }) => <Person id={i.owner} />),
      col('validator', '回归验证负责人', 143, ({ i }) => <Person id={i.qa} />),
      priority,
    )
    if (!home)
      columns.push(
        col('severity', '严重程度', 98, ({ i }) => i.severity),
        col('frequency', '复现概率', 105, ({ i }) => i.frequency),
      )
    columns.push(
      col('qa', '跟进QA', 124, ({ i }) => <Person id={i.qa} />),
      rel,
      version,
    )
    if (!home) columns.push({ ...act, size: 112 })
  } else {
    columns.push(
      col('desc', '反馈描述', 200, ({ i }) => <span data-tip={i.description}>{i.description}</span>),
      status,
      owner,
      priority,
      res,
      col('source', '来源', 165, rel.render),
      col('creator', '提交人', 126, ({ i }) => <Person id={i.creator} />),
      col('created', '提交时间', 128, ({ i }) => dateStr(i.created)),
    )
  }
  if (headers) {
    const append = (key: string, label: string, width: number, render: Column<Row>['render']) => {
      if ((key.startsWith('field_') || !columns.some((c) => c.label === label)) && headers.includes(key))
        columns.push(col(key, label, width, render))
    }
    append('任务类型', '任务类型', 148, ({ i }) => i.type)
    append('创建人', '创建人', 135, ({ i }) => <Person id={i.creator} />)
    append('创建时间', '创建时间', 136, ({ i }) => dateStr(i.created))
    append('描述', '描述', 260, ({ i }) => <span data-tip={i.description}>{i.description}</span>)
    append('关注人', '关注人', 126, ({ i }) => (i.following ? <Person id="u1" /> : '—'))
    append('责任PM', '责任PM', 130, ({ i }) => <Person id={i.pm} />)
    append('跟进QA', '跟进QA', 130, ({ i }) => <Person id={i.qa} />)
    append('关联任务', '关联任务', 204, rel.render)
    append('计划排期', '计划排期', 222, ({ i }) => (i.unscheduled ? '未排期' : range(i.start, i.end)))
    append('实际运行', '实际运行', 222, ({ i }) => range(i.began, i.finished))
    for (const f of customFields(w, work ? '工单' : kind)) {
      append('field_' + f.id, f.name, 184, () => '')
    }
    const fixed = columns.filter((c) => c.key === 'select' || c.key === 'id' || c.key === 'name')
    const middle = headers
      .map((h) => columns.find((c) => c.label === h || c.key === h))
      .filter((c): c is Column<Row> => !!c && !fixed.includes(c) && c.key !== 'action')
    columns.splice(
      0,
      columns.length,
      ...fixed,
      ...new Set(middle),
      ...columns.filter((c) => c.key === 'action'),
    )
    for (const c of columns) {
      if (c.key === 'id' || c.key === 'action' || typeof c.label !== 'string') continue
      const render = c.render,
        title = c.label
      c.render = (r) => (
        <EditableCell row={r} column={c.key} title={title}>
          {c.key === 'planned' || c.key === 'actual' ? (r.t || r.i)[c.key] || '' : render(r)}
        </EditableCell>
      )
    }
  }
  if (lines.some((r) => r.group)) {
    for (const c of columns) {
      const render = c.render
      c.render = (r) => {
        if (!r.group) return render(r)
        if (c.key === 'id') return r.i.id
        if (c.key === 'name') return sourceName(r.i, r.group)
        if (c.key === 'action' && r.i.status === '待启动') return <IssueAction issue={r.i} />
        return null
      }
    }
  }
  const drawn =
    home && tasks
      ? rows.flatMap((r) => {
          if (!singleHome && !offset.includes(r.i.id)) return [r]
          return [r, ...runnable(r.i).map((t) => ({ ...r, t, level: singleHome ? 0 : 1 }))]
        })
      : rows
  return (
    <>
      <Grid
        className={cx(
          'issue-grid',
          home && tasks && 'work-task-grid',
          multiple && tasks && !work && !hidden.length && 'tracker-task-grid',
        )}
        label={work ? '工单列表' : kind + '列表'}
        rows={drawn}
        resizable={!!headers && !compact}
        columns={columns}
        rowKey={({ i, t }) => i.id + (t?.id || '')}
        empty={empty}
        onRow={({ i, t }) => openItem(i, t)}
        rowDetails={
          versionTickets && !work && tasks
            ? ({ i, group }) =>
                !group && open(i.id) && !!i.tickets.length && <VersionTickets issue={i} />
            : undefined
        }
        rowClass={({ i, t, group }) =>
          cx(group && 'source-row', t && !work && 'ticket-row', selected.includes(i.id) && 'selected')
        }
      />
      <div className="mobile-issues">
        {multiple && items.length > 0 && (
          <Check
            label="移动端全选"
            checked={all}
            mixed={some && !all}
            onChange={(on) => selection.set(on ? ids : [])}
          >
            全选
          </Check>
        )}
        {rows.map(({ i, t, group }) => {
          if (group)
            return (
              <div className="mobile-issue" key={i.id}>
                <small className="muted">{i.id}</small>
                {sourceName(i, group)}
              </div>
            )
          const active = home && tasks && i.status === '进行中' ? runnable(i) : []
          return (
            <div
              key={i.id + (t?.id ?? '')}
              className={cx('mobile-issue', selected.includes(i.id) && 'selected')}
            >
              <div className="row">
                {multiple && (!t || work) && (
                  <Check
                    label={'选中 ' + i.id}
                    checked={selected.includes(i.id)}
                    onChange={() => toggle(i)}
                  />
                )}
                <small className="muted">{t?.id || i.id}</small>
                <PriorityTag value={i.priority} />
                <span className="push" />
                <Status value={t ? ticketStatus(i, t) : i.status} />
              </div>
              <ItemLink issue={i} ticket={t} />
              {work && <small className="muted ell">{i.title}</small>}
              <div className="row">
                <Person id={t?.owner || i.owner} size={21} />
                <small className="secondary">{(t || i).end.slice(5).replace('-', '/')} 截止</small>
                <span className="push" />
                {!active.length && (!t || ready(i, t)) ? <IssueAction issue={i} ticket={t?.id} /> : null}
              </div>
              {active.map((ticket) => (
                <div className="mobile-ticket row g4" key={ticket.id}>
                  <I.ArrowElbowDownRight size={14} />
                  <ItemLink issue={i} ticket={ticket} />
                  <small className="muted push">{who(w, ticket.owner)}</small>
                  <IssueAction issue={i} ticket={ticket.id} />
                </div>
              ))}
            </div>
          )
        })}
        {!drawn.length && (empty ?? <Empty />)}
      </div>
    </>
  )
}
function VersionTickets({ issue: i }: { issue: Issue }) {
  function field(
    key: string,
    name: string,
    size: number,
    render: (t: Ticket) => ReactNode,
  ): Column<Ticket> {
    return {
      key,
      label:
        name === '负责人' || name === '责任PM' ? (
          <>
            {name}
            <span className="required"> *</span>
          </>
        ) : (
          name
        ),
      size,
      render: (t) => (
        <EditableCell row={{ i, t }} title={name} column={key}>
          {render(t)}
        </EditableCell>
      ),
    }
  }
  const columns: Column<Ticket>[] = [
    {
      ...field('name', '工单名', 172, (t) => <ItemLink issue={i} ticket={t} />),
      flex: true,
      frozen: 'start',
    },
    field('owner', '负责人', 126, (t) => <Person id={t.owner} />),
    field('pm', '责任PM', 126, () => <Person id={i.pm} />),
    field('status', '状态', 92, (t) => <Status value={ticketStatus(i, t)} />),
    field('plan', '计划排期', 218, (t) => (t.unscheduled ? '未排期' : range(t.start, t.end))),
    field('run', '实际运行', 218, (t) => (
      <span className={t.began ? '' : 'muted'}>{range(t.began, t.finished)}</span>
    )),
    field('planned', '计划工时', 92, (t) => t.planned || <span className="muted">暂未填写</span>),
    field('actual', '实际工时', 100, (t) => t.actual || <span className="muted">暂未填写</span>),
    {
      key: 'action',
      label: '操作',
      size: 88,
      frozen: 'end',
      render: (t) => (ready(i, t) ? <IssueAction issue={i} ticket={t.id} /> : null),
    },
  ]
  return (
    <div className="version-ticket-wrap">
      <Grid
        className="version-tickets"
        label={i.id + ' 工单明细'}
        rows={i.tickets}
        rowKey={(t) => t.id}
        columns={columns}
        onRow={(t) => openItem(i, t)}
      />
    </div>
  )
}
