import { defectStage, isBugSet } from '../domain/defects'
import { isSet as isTaskSet } from '../domain/utils'
import { useState } from 'react'
import { app, useApp, useData } from '../store'
import type { Issue, Kind } from '../domain/types'
import { current, ended, range, textMatch, verName, who } from '../domain/utils'
import { ancestors, transferredFrom, predecessors } from '../domain/relations'
import {
  Button,
  Check,
  Empty,
  Fold,
  IconButton,
  Modal,
  Person,
  Popover,
  PriorityTag,
  Search,
  Select,
  Status,
  cx,
} from '../components/ui'
import { Grid, type Column } from '../components/Grid'
import { ItemLink } from '../components/Issues'
import * as I from '../icons'
import { Network } from '../components/Network'

type Relation = '关联' | '子任务' | '前置任务'
export function RelationPicker({
  issue: i,
  kind,
  relation = '关联',
  close,
}: {
  issue: Issue
  kind: Kind
  relation?: Relation
  close: () => void
}) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const [query, search] = useState(''),
    [checked, change] = useState<string[]>([]),
    [expanded, toggle] = useState(true)
  const blocked = new Set([i.id, ...(relation === '子任务' ? ancestors(w, i).map((x) => x.id) : [])])
  const options = w.items.filter((x) => x.kind === kind && !blocked.has(x.id))
  const already = (x: Issue) =>
    relation === '子任务'
      ? x.parent === i.id
      : relation === '前置任务'
        ? i.predecessors?.includes(x.id)
        : i.linked.includes(x.id)
  const locked = options.filter(already)
  const available = options.filter((x) => !already(x) && textMatch(x, query))
  const bound = locked.filter((x) => textMatch(x, query))
  const name = relation === '关联' ? kind : relation
  const single = i.kind === '缺陷' && kind === '任务'
  function row(x: Issue, disabled = false) {
    const old = transferredFrom(w, i, x, relation)
    const id = x.id
    return (
      <div
        className="bind-row"
        key={id}
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest('label') && !disabled)
            change(
              checked.includes(id) ? checked.filter((k) => k !== id) : single ? [id] : [...checked, id],
            )
        }}
      >
        <span className="center">
          <Check
            label={'选择 ' + id}
            checked={disabled || checked.includes(id)}
            disabled={disabled}
            onChange={(on) =>
              change(on ? (single ? [id] : [...checked, id]) : checked.filter((k) => k !== id))
            }
          />
        </span>
        <span>{id}</span>
        <span className="row">
          <span className="ell grow" data-tip={x.title}>
            {x.title}
          </span>
          {!!old.length && (
            <span
              className="status status-blue"
              data-tip={old.map((o) => o.id + ' ' + o.title).join('、')}
            >
              已绑定其他任务
            </span>
          )}
        </span>
      </div>
    )
  }
  return (
    <Modal
      title={'绑定' + name}
      width={800}
      onClose={close}
      className="bind-dialog"
      footer={
        <>
          <div className="grow row muted text-sm">
            <I.Info size={16} />
            {relation === '子任务' || (kind === '缺陷' && i.kind === '任务') || single
              ? '选择“已绑定其他任务”的' + name + '并确认后，会自动解除与原任务的关系'
              : relation === '前置任务'
                ? '前置任务未完成时，启动当前任务需要确认'
                : '选中的事项会同时显示在双方的关联列表中'}
          </div>
          <Button onClick={close}>取消</Button>
          <Button
            variant="primary"
            busy={pending}
            disabled={!checked.length}
            onClick={async () => {
              if (
                await app().send(
                  { type: 'bind', id: i.id, ids: checked, relation },
                  '已绑定 ' + checked.length + ' 项',
                )
              )
                close()
            }}
          >
            确定
          </Button>
        </>
      }
    >
      <div className="dialog-body col">
        <Search value={query} set={search} placeholder={'搜索' + kind + '编号或名称'} />
        <div className="row">
          <strong>{relation === '子任务' ? '内容列表' : '所有' + kind}</strong>
          {relation === '子任务' && (
            <IconButton small label="列表展示内容不包含本任务的父级及以上任务" icon={I.Info} />
          )}
          <span className="push secondary text-sm">
            已选择 <span className="blue">{checked.length + locked.length}</span> 项
          </span>
        </div>
        <div className="bind-box">
          <div className="bind-row bind-head">
            <span />
            <span>编号</span>
            <span>名称</span>
          </div>
          {!!bound.length && (
            <>
              <Fold open={expanded} toggle={() => toggle(!expanded)}>
                已选择{kind} <span className="count">{bound.length}</span>
              </Fold>
              {expanded && bound.map((x) => row(x, true))}
            </>
          )}
          {available.map((x) => row(x))}
          {!available.length && !bound.length && <Empty title={'暂无' + kind} />}
        </div>
      </div>
    </Modal>
  )
}
function BindingId({ issue: i, row: x, relation }: { issue: Issue; row: Issue; relation: Relation }) {
  const [open, set] = useState(false)
  return (
    <span className="binding-id">
      <span>{x.id}</span>
      <Popover
        width={233}
        open={open}
        onChange={set}
        content={
          <div className="col g12">
            <span>
              {relation === '关联' ? '确定要解除此项关联吗？' : '确定解绑此' + relation + '吗？'}
            </span>
            <small className="muted ell">
              {x.id} {x.title}
            </small>
            <div className="row">
              <Button className="push" small onClick={() => set(false)}>
                取消
              </Button>
              <Button
                variant="danger"
                small
                onClick={async () => {
                  if (
                    await app().send(
                      { type: 'bind', relation, id: i.id, ids: [x.id], remove: true },
                      '已解除关联',
                    )
                  )
                    set(false)
                }}
              >
                确定
              </Button>
            </div>
          </div>
        }
      >
        <Button className="release-link" small aria-label={'解绑 ' + x.id}>
          解绑
        </Button>
      </Popover>
    </span>
  )
}
function FeedbackState({ issue: x }: { issue: Issue }) {
  const [open, set] = useState(false),
    [next, choose] = useState(x.status),
    [result, write] = useState('')
  const pending = useApp((s) => s.pending)
  if (ended(x)) return <Status value={x.status} pill />
  return (
    <Popover
      width={360}
      open={open}
      onChange={(show) => {
        set(show)
        choose(x.status)
        write('')
      }}
      align="end"
      content={
        <div className="col g16">
          <strong>状态变更为</strong>
          <div className="row feedback-choices">
            {(['待处理', '处理中', '已处理', '暂时搁置'] as const).map((state) => (
              <Button
                small
                key={state}
                variant={next === state ? 'light' : 'plain'}
                onClick={() => choose(state)}
              >
                {state}
              </Button>
            ))}
          </div>
          {next === '已处理' && (
            <div className="col">
              <span>
                处理结果 <span className="red">*</span>
              </span>
              <Select
                label="处理结果"
                options={['已解决', '已转为缺陷', '无需处理', '重复反馈']}
                onChange={write}
                value={result}
              />
            </div>
          )}
          <div className="row">
            <Button small className="push" onClick={() => set(false)}>
              取消
            </Button>
            <Button
              variant="primary"
              small
              disabled={x.status === next || (next === '已处理' && !result)}
              busy={pending}
              onClick={async () => {
                if (next !== '待处理' && next !== '处理中' && next !== '已处理' && next !== '暂时搁置')
                  return
                if (
                  await app().send(
                    { type: 'feedbackStatus', id: x.id, status: next, result },
                    '状态变更成功',
                  )
                )
                  set(false)
              }}
            >
              确认流转
            </Button>
          </div>
        </div>
      }
    >
      <button type="button" aria-label={'变更反馈状态 ' + x.id}>
        <Status value={x.status} pill />
      </button>
    </Popover>
  )
}
function Table({
  issue: i,
  items,
  relation,
  kind,
}: {
  issue: Issue
  items: Issue[]
  relation: Relation
  kind: Kind
}) {
  const w = useData(),
    task = kind === '任务',
    bug = kind === '缺陷',
    feedback = kind === '反馈',
    child = relation === '子任务'
  const following = bug && isBugSet(i)
  const cols: Column<Issue>[] = [
    {
      key: 'id',
      label: '编号',
      size: following ? 84 : 94,
      frozen: 'start',
      render: (x) => <BindingId issue={i} row={x} relation={relation} />,
    },
    {
      key: 'title',
      label: task ? '任务' : kind + '名称',
      size: child ? 204 : following ? 295 : 245,
      flex: true,
      render: (x) => <ItemLink issue={x} />,
    },
    {
      key: 'priority',
      label: '优先级',
      size: 84,
      hide: !bug || following,
      render: (x) => <PriorityTag value={x.priority} />,
    },
    {
      key: 'status',
      label: '状态',
      size: task ? 88 : following ? 62 : 104,
      hide: feedback,
      render: (x) => (bug ? ended(x) ? '关闭' : '打开' : <Status value={x.status} />),
    },
    {
      key: 'current',
      label: task ? '当前工单' : '当前节点',
      size: child ? 135 : following ? 151 : 184,
      hide: feedback,
      render: (x) => (task ? current(x)?.name || '已完成' : defectStage(x)),
    },
    {
      key: 'solution',
      label: '处理结果',
      size: following ? 108 : 112,
      hide: !bug,
      render: (x) => x.resolution || '–',
    },
    {
      key: 'resolver',
      label: '缺陷处理负责人',
      size: 130,
      hide: !following,
      render: (x) => <Person id={x.owner} size={24} />,
    },
    {
      key: 'owner',
      label: following ? '回归验证负责人' : bug ? '缺陷跟进负责人' : '负责人',
      size: following ? 130 : bug ? 156 : 135,
      render: (x) => <Person id={bug ? x.qa : x.owner} size={24} />,
    },
    {
      key: 'desc',
      label: '反馈描述',
      size: 195,
      hide: !feedback,
      render: (x) => <span data-tip={x.description}>{x.description}</span>,
    },
    {
      key: 'result',
      label: '状态',
      size: 135,
      hide: !feedback,
      render: (x) => <FeedbackState issue={x} />,
    },
    {
      key: 'scheduler',
      label: '计划排期',
      size: 222,
      hide: !child,
      render: (x) => (x.unscheduled ? '未排期' : range(x.start, x.end)),
    },
    { key: 'work', label: '计划工时', size: 106, hide: !child, render: (x) => x.planned + ' 小时' },
    {
      key: 'before',
      label: '前置任务',
      size: 191,
      hide: !child,
      render: (x) =>
        predecessors(w, x)
          .map((p) => p.id + ' ' + p.title)
          .join('、') || '–',
    },
    {
      key: 'task',
      label: '关联任务',
      size: 178,
      hide: !bug || following,
      render: (x) =>
        w.items
          .filter((p) => p.kind === '任务' && x.linked.includes(p.id))
          .map((p) => p.id + ' ' + p.title)
          .join('、') || '–',
    },
    {
      key: 'version',
      label: '所属版本',
      size: 166,
      hide: !bug || following,
      render: (x) => verName(w, x.version),
    },
  ]
  return (
    <Grid
      label={relation === '关联' ? '关联' + kind : relation}
      className="bound-grid"
      rows={items}
      columns={cols}
      rowKey={(x) => x.id}
      onRow={(x) => app().detail(x.id)}
    />
  )
}
function relationStats(kind: Kind, items: Issue[]) {
  const done = items.filter(ended).length
  if (kind === '缺陷')
    return (
      <>
        打开 {items.length - done} 关闭 {done}
      </>
    )
  const waiting = items.filter((x) => x.status === '待启动').length
  return (
    <>
      未开始 {waiting} 进行中 {items.length - done - waiting} 已完成 {done}
    </>
  )
}
export function Relations({
  issue: i,
  kind,
  child = false,
}: {
  issue: Issue
  kind: Kind
  child?: boolean
}) {
  const w = useData()
  const [list, open] = useState<Relation>()
  const items = w.items.filter(
    (x) => x.kind === kind && (child ? x.parent === i.id : i.linked.includes(x.id)),
  )
  const before = predecessors(w, i)
  const label = child ? '子任务' : kind
  const create = () =>
    app().edit({ kind, ...(child ? { parent: i.id } : { linkedTo: i.id }), version: i.version })
  const pending = useApp((s) => s.pending)
  const [draft, set] = useState<{ title: string; owner: string; description: string }>()
  const task = kind === '任务',
    feedback = kind === '反馈',
    bug = kind === '缺陷'
  const isSet = isTaskSet(i) && child
  const external = items.filter(
    (x) => !items.some((y) => y.predecessors?.includes(x.id) || x.predecessors?.includes(y.id)),
  )
  async function submit() {
    if (!draft || !draft.title.trim()) return
    const res = await app().send(
      {
        type: 'create',
        issue: {
          kind: '反馈',
          type: '使用反馈',
          title: draft.title.trim(),
          description: draft.description.trim() || draft.title.trim(),
          owner: draft.owner,
          qa: i.qa,
          pm: i.pm,
          priority: i.priority,
          start: i.start,
          end: i.end,
          version: i.version,
          reason: '工单反馈',
          parent: '',
          linkedTo: i.id,
          tickets: [],
          attachments: [],
          planned: 0,
        },
      },
      '反馈提交成功',
    )
    if (res) set(undefined)
  }
  return (
    <div className={cx('col g12 relations', feedback && 'feedback-section')}>
      {task && !child && i.kind === '任务' && (
        <>
          <div className="row between">
            <h4 className="section-label">前置任务</h4>
            <Button small variant="link" icon={I.Plus} onClick={() => open('前置任务')}>
              添加前置任务
            </Button>
          </div>
          {before.length ? (
            <Table issue={i} kind={kind} items={before} relation="前置任务" />
          ) : (
            <small className="muted">暂无前置任务</small>
          )}
        </>
      )}
      {!feedback && (
        <div className="wrap relation-heading">
          <h4 className="section-label">{child ? label : '关联' + kind}</h4>
          {!child && <small className="secondary">{relationStats(kind, items)}</small>}
          <span className="grow" />
          {(child || bug) && (!child || !ended(i)) && (
            <Button className="blue" onClick={create}>
              新建{label}
            </Button>
          )}
          {(!child || !ended(i)) && (
            <Button variant="primary" onClick={() => open(child ? '子任务' : '关联')}>
              {child ? '添加已有任务' : (isBugSet(i) ? '绑定已有' : '关联已有') + kind}
            </Button>
          )}
        </div>
      )}
      {isSet && !!items.length && (
        <>
          <Network childrenIssues={items} onSelect={(id) => app().detail(id)} />
          {!!external.length && (
            <div className="row secondary">
              <I.Info weight="fill" />
              以下子任务不在依赖链路下：{external.map((x) => x.title).join('、')}
            </div>
          )}
        </>
      )}
      {items.length ? (
        <Table issue={i} items={items} relation={child ? '子任务' : '关联'} kind={kind} />
      ) : (
        !feedback && <Empty title={'暂无' + (child ? label : '关联' + kind)} />
      )}
      {feedback && (
        <>
          {draft ? (
            <div className="wrap add-feedback">
              <input
                className="input"
                aria-label="反馈名称"
                maxLength={120}
                placeholder="请填写反馈名称"
                value={draft.title}
                onChange={(e) => set({ ...draft, title: e.target.value })}
              />
              <Select
                label="反馈负责人"
                value={draft.owner}
                onChange={(owner) => set({ ...draft, owner })}
                options={w.members
                  .filter((m) => !m.removed)
                  .map((m) => ({ value: m.id, label: who(w, m.id) }))}
              />
              <input
                className="input"
                aria-label="反馈描述"
                maxLength={2000}
                placeholder="反馈描述"
                value={draft.description}
                onChange={(e) => set({ ...draft, description: e.target.value })}
              />
              <Button
                small
                onClick={() => {
                  set(undefined)
                  app().notify('未提交的反馈已丢弃', 'info')
                }}
              >
                取消
              </Button>
              <Button
                small
                variant="primary"
                busy={pending}
                disabled={!draft.title.trim()}
                onClick={submit}
              >
                提交
              </Button>
            </div>
          ) : (
            <div className="row">
              <Button
                variant="link"
                small
                icon={I.PlusCircle}
                onClick={() => set({ title: '', owner: i.owner, description: '' })}
              >
                添加反馈
              </Button>
              <Button variant="link" small icon={I.Link} onClick={() => open('关联')}>
                关联已有反馈
              </Button>
            </div>
          )}
        </>
      )}
      {list && <RelationPicker issue={i} kind={kind} relation={list} close={() => open(undefined)} />}
    </div>
  )
}
