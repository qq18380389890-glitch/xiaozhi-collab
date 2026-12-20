import { VersionEditor } from './VersionEditor'
import { useState } from 'react'
import { app, useApp, useData } from '../store'
import type { Version } from '../domain/types'
import { dateStr, ended } from '../domain/utils'
import { Button, Confirm, cx, Fold, IconButton, Status, Tabs } from '../components/ui'
import { RecoverSide, SideTitle, Split } from '../components/Shell'
import { VersionScope, VersionActivity } from './VersionActivity'
import { ReportPreview } from './Reports'
import Overview from './Overview'
import { Tracker } from './Tracker'
import * as I from '../icons'
const tabs = ['概览', '任务', '缺陷', '范围变更记录'] as const
type Tab = (typeof tabs)[number]
function VersionSide({ id, go, create }: { id: string; go: (id: string) => void; create: () => void }) {
  const w = useData()
  const [filter, set] = useState(
    w.versions.find((x) => x.id === id)?.status === '已完成' ? '所有版本' : '未完成版本',
  )
  const [folded, collapse] = useState<string[]>([])
  const groups = [...new Set(w.versions.map((v) => v.milestone))]
  const unplanned = w.items.filter((i) => !i.version && (i.kind === '任务' || i.kind === '缺陷')).length
  return (
    <>
      <SideTitle
        title="版本列表"
        action={<IconButton label="新建版本" icon={I.Plus} onClick={create} />}
      />
      <div className="versions-tree with-scroll">
        <button
          className={cx('row backlog', id === 'pending' && 'active')}
          onClick={() => go('pending')}
        >
          <I.Clock weight="fill" size={17} />
          待规划<span className="muted">({unplanned})</span>
        </button>
        {groups.map((label) => {
          const open = !folded.includes(label)
          const members = w.versions.filter(
            (v) =>
              v.milestone === label && (v.id === id || filter === '所有版本' || v.status !== '已完成'),
          )
          if (!members.length) return null
          return (
            <div key={label} className="milestone-group">
              <Fold
                open={open}
                toggle={() => collapse(open ? [...folded, label] : folded.filter((x) => x !== label))}
              >
                <I.Trophy size={17} weight="fill" color="#fd8b03" />
                <span className="ell" data-tip={label || '未关联里程碑'}>
                  {label || '未关联里程碑'}
                </span>
              </Fold>
              {open &&
                members.map((v) => {
                  const rows = w.items.filter((i) => i.kind === '任务' && i.version === v.id)
                  const count = rows.filter(ended).length
                  return (
                    <button
                      className={cx('version-row col', id === v.id && 'active')}
                      key={v.id}
                      data-tip={v.name}
                      onClick={() => go(v.id)}
                    >
                      <span className="row g4">
                        <I.Tag weight="fill" color="var(--blue)" size={16} />
                        <span className="ell grow">{v.name}</span>
                        <Status value={v.status} />
                      </span>
                      <small className="muted row g4">
                        {(v.lockIn || v.lockOut) && <I.LockSimple weight="fill" size={11} />}
                        {dateStr(v.start)}-{dateStr(v.end)}
                      </small>
                      <small className="row g4 muted">
                        <progress
                          max={rows.length || 1}
                          value={count}
                          aria-label={v.name + '任务完成数'}
                        />
                        {count}/{rows.length}
                      </small>
                    </button>
                  )
                })}
            </div>
          )
        })}
      </div>
      <div className="center sidebar-tabs">
        <Tabs kind="small" value={filter} set={set} items={['未完成版本', '所有版本']} />
      </div>
    </>
  )
}
type VersionEvent = 'lockIn' | 'lockOut' | '完成' | '封版' | '启动'
export default function Versions() {
  const w = useData(),
    route = useApp((s) => s.route)
  const v =
    route.v === 'pending'
      ? undefined
      : w.versions.find((x) => x.id === route.v) ||
        w.versions.find((x) => x.status === '进行中') ||
        w.versions[0]
  const id = v?.id || 'pending'
  const [report, preview] = useState(false),
    [nodes, showNodes] = useState(false)
  const [edit, set] = useState<Version | 'create'>(),
    [action, ask] = useState<VersionEvent>()
  const items = v ? tabs : (['任务', '缺陷'] as const)
  const section = items.find((s) => s === route.sub) || items[0]
  const go = (sub: Tab) => app().go('版本', { v: id, sub })
  const open = (next: string) => app().go('版本', { v: next })
  const [logging, showLogs] = useState(false)
  const tasks = w.items.filter((i) => i.kind === '任务' && i.version === id)
  const unfinished = tasks.filter((i) => !ended(i)).length
  const complete = v?.status === '已完成'
  const locks = (['lockIn', 'lockOut'] as const).map((k, j) => {
    const label = (v?.[k] ? '解锁' : '锁定') + (j ? '移出' : '移入')
    return (
      <Button
        key={k}
        small
        icon={v?.[k] ? I.LockSimpleOpen : I.LockSimple}
        disabled={complete}
        onClick={() => ask(k)}
      >
        {label}
      </Button>
    )
  })
  async function persist() {
    if (!v || !action) return
    const value = { ...v }
    if (action === '完成') value.status = '已完成'
    else if (action === '启动') value.status = '进行中'
    else if (action !== '封版') value[action] = !v[action]
    if (await app().send({ type: 'version', value, seal: action === '封版' }, '版本已更新'))
      ask(undefined)
  }
  return (
    <Split
      narrow
      className="version-page"
      sidebar={
        <VersionSide
          id={id}
          go={open}
          create={() => {
            useApp.setState({ mobileSide: false })
            set('create')
          }}
        />
      }
    >
      <div className="panel content-panel version-panel">
        <div className="version-bar row">
          <RecoverSide />
          <strong className="ell" data-tip={v?.name}>
            {v?.name || '待规划'}
          </strong>
          {v && (
            <>
              <IconButton small label="编辑版本" icon={I.PencilSimpleLine} onClick={() => set(v)} />
              <span className="vline" />
              {locks}
            </>
          )}
          <Tabs items={items} value={section} set={go} label="版本栏目" />
          <div className="push version-actions row">
            {v && (
              <IconButton
                small
                icon={I.PresentationChart}
                label="一键生成报告"
                onClick={() => preview(true)}
              />
            )}
            {report && v && <ReportPreview version={v} close={() => preview(false)} />}

            {v && (
              <>
                <span className="vline" />
                <IconButton
                  icon={I.BookBookmark}
                  label="日志信息"
                  small
                  onClick={() => showLogs(true)}
                />
              </>
            )}
          </div>
        </div>
        {section === '概览' && v ? (
          <Overview
            version={v}
            edit={() => set(v)}
            nodes={() => showNodes(true)}
            seal={() => ask('封版')}
            go={go}
            finish={() => ask(v.status === '未开始' ? '启动' : '完成')}
          />
        ) : section === '范围变更记录' ? (
          <VersionScope key={id} version={id} />
        ) : (
          <Tracker version={id} kind={section === '缺陷' ? '缺陷' : '任务'} />
        )}
      </div>
      {logging && v && <VersionActivity version={v} close={() => showLogs(false)} />}
      {nodes && v && <VersionEditor initial={v} nodesOnly close={() => showNodes(false)} />}
      {edit && (
        <VersionEditor
          initial={edit === 'create' ? undefined : edit}
          close={() => set(undefined)}
          open={open}
        />
      )}
      {v && action && (
        <Confirm
          title={
            action === 'lockIn' || action === 'lockOut'
              ? (v[action] ? '解锁' : '锁定') + '任务' + (action === 'lockIn' ? '移入' : '移出')
              : action === '封版'
                ? '确认封版'
                : action + '版本'
          }
          label="确定"
          onClose={() => ask(undefined)}
          onConfirm={persist}
        >
          {action === '启动'
            ? '确认启动「' + v.name + '」吗？'
            : action === '完成'
              ? '当前仍有 ' +
                unfinished +
                ' 项未完成任务。完成后将锁定版本范围，保留任务的实时进度和封版记录。'
              : action === '封版'
                ? '记录当前 ' +
                  tasks.length +
                  ' 项任务的完成与逾期情况，并锁定任务移入和移出。后续变更不会覆盖这份快照。'
                : '这将' +
                  (v[action] ? '允许' : '限制') +
                  '任务和缺陷' +
                  (action === 'lockIn' ? '移入' : '移出') +
                  '「' +
                  v.name +
                  '」。'}
        </Confirm>
      )}
    </Split>
  )
}
