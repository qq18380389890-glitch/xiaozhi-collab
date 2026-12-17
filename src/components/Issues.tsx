import { useState, Fragment, type ReactNode } from 'react'
import { Grid, type Column } from './Grid'
import { Check, Empty, HoursCell, IconButton, IssueAction, Person, PriorityTag, Status, cx } from './ui'
import { app, openItem, useData } from '../store'
import type { Issue, Ticket, Kind } from '../domain/types'
import { current, dateStr, range, ticketStatus, verName, who } from '../domain/utils'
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
      title={ticket?.name || issue.title}
      onClick={() => openItem(issue, ticket)}
    >
      {children ?? ticket?.name ?? issue.title}
    </button>
  )
}
type Row = { i: Issue; t?: Ticket; level: number }
export type Selection = { ids: string[]; set: (ids: string[]) => void }
type Props = {
  items: Issue[]
  kind: Kind
  home?: boolean
  work?: boolean
  hidden?: string[]
  selection?: Selection
  empty?: ReactNode
  expanded?: boolean
  compact?: boolean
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
  selection,
  work = false,
  hidden = [],
  empty,
  expanded = false,
  compact = false,
}: Props) {
  const w = useData()
  const [offset, setOffset] = useState<string[]>([])
  const [parents, setParents] = useState<string[]>([])
  const open = (id: string) => expanded !== offset.includes(id)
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
  const fill = (i: Issue, level = 0) => {
    if (!work) rows.push({ i, level })
    if ((work || (!home && open(i.id))) && tasks)
      i.tickets.forEach((t) => rows.push({ i, t, level: work ? 0 : level + 1 }))
    if (hasKids(i) && !parents.includes(i.id))
      items.filter((x) => x.parent === i.id).forEach((x) => fill(x, level + 1))
  }
  items.filter((i) => !tasks || home || !i.parent || !ids.includes(i.parent)).forEach((i) => fill(i))
  const col = (
    key: string,
    label: string,
    size: number,
    render: (row: Row) => ReactNode,
  ): Column<Row> => ({ key, label, size, render, hide: hidden.includes(label) })
  const columns: Column<Row>[] = []
  if (multiple)
    columns.push({
      key: 'select',
      size: 38,
      label: (
        <Check
          checked={all}
          mixed={some && !all}
          label="选择全部"
          onChange={(on) => selection.set(on ? ids : [])}
        />
      ),
      render: ({ i, t }) =>
        !t || (work && current(i)?.id === t.id) ? (
          <Check label={'选择 ' + i.id} checked={selected.includes(i.id)} onChange={() => toggle(i)} />
        ) : null,
      frozen: 'start',
    })
  columns.push({
    ...col('id', '编号', home ? (tasks ? 140 : 102) : 86, ({ i, t }) => t?.id || i.id),
    frozen: compact ? undefined : 'start',
  })
  function title({ i, t, level }: Row) {
    const kids = hasKids(i)
    return (
      <div className="name-cell row g4" style={{ paddingLeft: level * 18 }}>
        {kids && !t ? (
          <IconButton
            label={parents.includes(i.id) ? '展开子任务' : '收起子任务'}
            icon={parents.includes(i.id) ? I.CaretRight : I.CaretDown}
            size={13}
            onClick={() =>
              setParents((a) => (a.includes(i.id) ? a.filter((id) => id !== i.id) : [...a, i.id]))
            }
          />
        ) : null}
        {(tasks || pipeline) && !t && home && current(i) ? (
          <IconButton
            label={offset.includes(i.id) ? '收起当前工单' : '展开当前工单'}
            icon={offset.includes(i.id) ? I.CaretDown : I.CaretRight}
            size={13}
            onClick={() =>
              setOffset((a) => (a.includes(i.id) ? a.filter((id) => id !== i.id) : [...a, i.id]))
            }
          />
        ) : null}
        <ItemLink issue={i} ticket={t} />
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
        ? '管线实例名称'
        : work
          ? '工单名称'
          : '名称'
  columns.push({
    ...col('name', titleLabel, bugs ? 350 : home ? 290 : 278, title),
    flex: true,
    frozen: (home && !tasks) || compact ? undefined : 'start',
  })
  const status = col('status', '状态', bugs ? 107 : 94, ({ i, t }) =>
    bugs && home ? (
      i.status
    ) : (
      <Status value={t ? ticketStatus(i, t) : i.status} pill={kind === '反馈'} />
    ),
  )
  const owner = col('owner', '负责人', 128, ({ i, t }) =>
    home && tasks ? who(w, t?.owner || i.owner) : <Person id={t?.owner || i.owner} />,
  )
  const priority = col('priority', '优先级', 82, ({ i }) => <PriorityTag value={i.priority} />)
  const version = col('version', '所属版本', 166, ({ i }) =>
    i.version ? (
      <button
        className="ell"
        title={verName(w, i.version)}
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
      !t || current(i)?.id === t.id ? <IssueAction issue={i} /> : null,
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
  if (tasks || pipeline) {
    if (work) columns.push(col('task', '所属任务', 208, ({ i }) => <ItemLink issue={i} />))
    columns.push(owner, status)
    if ((!home && !work) || pipeline)
      columns.push(
        col('node', pipeline ? '当前阶段' : '当前工单', 198, ({ i, t }) => {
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
      col('plan', '计划排期', 222, ({ i, t }) => range((t || i).start, (t || i).end)),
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
          home ? (key === 'planned' ? 190 : 145) : 112,
          ({ i, t }) => (
            <HoursCell
              value={(t || i)[key]}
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
    if (!home)
      columns.push(
        col('stage', '当前节点', 108, ({ i }) =>
          i.status === '回归验证中' ? '回归验证' : i.status === '关闭' ? '已结束' : '缺陷处理',
        ),
      )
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
      col('desc', '反馈描述', 200, ({ i }) => <span title={i.description}>{i.description}</span>),
      status,
      owner,
      priority,
      res,
      col('source', '来源', 165, rel.render),
      col('creator', '提交人', 126, ({ i }) => <Person id={i.creator} />),
      col('created', '提交时间', 128, ({ i }) => dateStr(i.created)),
    )
  }
  const drawn =
    home && (tasks || pipeline)
      ? rows.flatMap((r) => {
          const t = current(r.i)
          return offset.includes(r.i.id) && t ? [r, { ...r, t, level: 1 }] : [r]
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
        columns={columns}
        rowKey={({ i, t }) => i.id + (t?.id || '')}
        empty={empty}
        onRow={({ i, t }) => openItem(i, t)}
        rowClass={({ i, t }) => cx(t && 'ticket-row', selected.includes(i.id) && 'selected')}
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
        {drawn.map(({ i, t }) => (
          <Fragment key={i.id + t?.id}>
            <div className={cx('mobile-issue', selected.includes(i.id) && 'selected')}>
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
                {!t || current(i)?.id === t.id ? <IssueAction issue={i} /> : null}
              </div>
            </div>
          </Fragment>
        ))}
        {!drawn.length && (empty ?? <Empty />)}
      </div>
    </>
  )
}
