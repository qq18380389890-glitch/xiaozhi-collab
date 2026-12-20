import { useState } from 'react'
import { app, useData } from '../store'
import { dateStr, who } from '../domain/utils'
import { projectMinute } from '../domain/versions'
import type { Log, Version, Workspace } from '../domain/types'
import { Grid, type Column } from '../components/Grid'
import {
  Button,
  Empty,
  Field,
  Modal,
  Person,
  Popover,
  PriorityTag,
  Search,
  Select,
  Tabs,
} from '../components/ui'
import * as I from '../icons'

const actions: Record<Log['action'], string> = {
  system: '版本设置',
  scope: '范围变更',
  update: '工作项变更',
  comment: '评论',
  remind: '提醒',
}
const any = (label: string) => ({ label, value: '' })
const at = (l: Log) => dateStr(projectMinute(Date.parse(l.at)))
const people = (w: Workspace, logs: Log[]) => [
  any('全部操作人'),
  ...Array.from(new Set(logs.map((l) => l.actor))).map((value) => ({ value, label: who(w, value) })),
]
const sorted = (logs: Log[]) => logs.sort((a, b) => b.at.localeCompare(a.at))
const reason = (l: Log) =>
  l.reason || l.text.split('」移至「').at(1)?.split('」，').slice(1).join('」，') || '—'
export function VersionScope({ version }: { version: string }) {
  const w = useData()
  const [kind, set] = useState<'任务' | '缺陷'>('任务'),
    [q, search] = useState(''),
    [actor, person] = useState(''),
    [action, mode] = useState('')
  const index = new Map(w.items.map((i) => [i.id, i]))
  const list = sorted(
    w.logs.filter(
      (l) =>
        l.action === 'scope' &&
        (l.from === version || l.to === version) &&
        l.target.startsWith(kind === '任务' ? 'T' : 'B'),
    ),
  )
  const direction = (l: Log) => (l.to === version ? '移入' : '移出')
  const rows = list.filter(
    (l) =>
      (!actor || actor === l.actor) &&
      (!action || action === direction(l)) &&
      [l.target, index.get(l.target)?.title, who(w, l.actor), l.text]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  )
  const task = kind === '任务'
  const columns: Column<Log>[] = [
    { key: 'id', label: '编号', size: 100, render: (l) => l.target },
    {
      key: 'title',
      label: '名称',
      size: 252,
      flex: true,
      render: (l) => {
        const issue = index.get(l.target)
        return issue ? (
          <button className="blue ell" onClick={() => app().detail(l.target)} data-tip={issue.title}>
            {issue.title}
          </button>
        ) : (
          <span className="muted">工作项已删除</span>
        )
      },
    },
    ...(['owner', 'pm'] as const).map((key) => ({
      key,
      label: key === 'owner' ? '负责人' : '责任PM',
      size: 180,
      hide: !task,
      render: (l: Log) => {
        const id = index.get(l.target)?.[key]
        return id ? <Person id={id} size={26} /> : '—'
      },
    })),
    {
      key: 'priority',
      label: '优先级',
      size: 76,
      hide: !task,
      render: (l) => {
        const p = index.get(l.target)?.priority
        return p ? <PriorityTag value={p} /> : '—'
      },
    },
    { key: 'action', label: '操作', size: 76, render: direction },
    { key: 'at', label: '操作时间', size: 158, render: at },
    {
      key: 'reason',
      label: '变更原因',
      size: 305,
      hide: !task,
      render: (l) => (
        <span className="ell" data-tip={reason(l)}>
          {reason(l)}
        </span>
      ),
    },
    { key: 'actor', label: '操作人', size: 180, render: (l) => <Person id={l.actor} size={26} /> },
  ]
  const reset = () => {
    mode('')
    person('')
  }
  return (
    <div className="version-scope col">
      <div className="scope-tools row wrap">
        <Tabs
          kind="segment"
          label="记录类型"
          items={['任务', '缺陷']}
          value={kind}
          set={(k) => {
            set(k)
            search('')
            reset()
          }}
        />
        <span className="vline" />
        <Search value={q} set={search} />
        <Popover
          width={260}
          content={
            <div className="col g12">
              <Field label="操作">
                <Select
                  label="操作"
                  options={[any('全部操作'), '移入', '移出']}
                  value={action}
                  onChange={mode}
                />
              </Field>
              <Field label="操作人">
                <Select label="操作人" options={people(w, list)} value={actor} onChange={person} />
              </Field>
              <Button variant="link" onClick={reset}>
                重置
              </Button>
            </div>
          }
        >
          <button className={'row g4 ' + (actor || action ? 'blue' : 'secondary')}>
            <I.FunnelSimple size={16} weight="fill" />
            筛选{[actor, action].filter(Boolean).length || ''}
          </button>
        </Popover>
        <span className="vline" />
        <span className="muted">共 {rows.length} 条数据</span>
      </div>
      <Grid
        columns={columns}
        label={kind + '范围变更记录'}
        rows={rows}
        rowKey={(l) => l.id}
        empty={
          <Empty title={list.length ? '暂无匹配记录' : '暂无' + kind + '范围变更记录'}>
            {!!list.length && (
              <Button
                variant="link"
                onClick={() => {
                  search('')
                  reset()
                }}
              >
                重置筛选
              </Button>
            )}
          </Empty>
        }
      />
    </div>
  )
}

export function VersionActivity({ version: v, close }: { version: Version; close: () => void }) {
  const w = useData(),
    index = new Map(w.items.map((i) => [i.id, i]))
  const list = sorted(
    w.logs.filter(
      (l) =>
        l.from === v.id || l.to === v.id || l.target === v.id || index.get(l.target)?.version === v.id,
    ),
  )
  const [category, filter] = useState(''),
    [actor, person] = useState(''),
    [limit, more] = useState(10)
  const rows = list.filter((l) => (!category || category === l.action) && (!actor || l.actor === actor))
  return (
    <Modal drawer title="日志信息" className="version-activity" width={500} onClose={close}>
      <div className="row g16 activity-filters">
        <Select
          label="分类"
          value={category}
          onChange={(value) => {
            filter(value)
            more(10)
          }}
          options={[
            any('全部分类'),
            ...Object.entries(actions).map(([value, label]) => ({ value, label })),
          ]}
          emptyLabel="分类"
        />
        <Select
          label="操作人"
          value={actor}
          onChange={(value) => {
            person(value)
            more(10)
          }}
          options={people(w, list)}
          emptyLabel="操作人"
        />
      </div>
      <div className="with-scroll activity-timeline">
        {rows.length > limit && (
          <button className="blue text-sm" onClick={() => more(limit + 30)}>
            查看更多({rows.length - limit})
          </button>
        )}
        {!rows.length && <Empty title="暂无日志" />}
        {rows
          .slice(0, limit)
          .reverse()
          .map((l) => {
            const issue = index.get(l.target)
            return (
              <div key={l.id} className="version-event row">
                <span className="center">
                  <I.BookBookmark weight="fill" size={16} />
                </span>
                <div className="grow col g4">
                  <div className="row text-sm">
                    {who(w, l.actor)}
                    <span className="vline" />
                    <time className="muted" dateTime={l.at}>
                      {at(l)}
                    </time>
                  </div>
                  <div className="break">{l.text}</div>
                  {issue && (
                    <button
                      className="row g4 muted text-sm"
                      onClick={() => {
                        close()
                        app().detail(l.target, l.work)
                      }}
                    >
                      <I.FileText size={16} />
                      <span className="ell">
                        【{issue.type}】{issue.title}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )
          })}
      </div>
    </Modal>
  )
}
