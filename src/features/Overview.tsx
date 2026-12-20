import { who } from '../domain/utils'
import { useState } from 'react'
import { app, useData } from '../store'
import type { Issue, Version } from '../domain/types'
import { dateStr, diffDays, ended, late, today } from '../domain/utils'
import { Button, Avatar, cx, Popover, IconButton } from '../components/ui'
import { Donut } from '../components/Donut'
import * as I from '../icons'
import { Description } from '../components/Description'

import { percentage, reportHint, versionStats } from '../domain/versions'
type Page = '任务' | '缺陷' | '范围变更记录' | '概览'
function Progress({ rows, label, open }: { rows: Issue[]; label: '任务' | '缺陷'; open: () => void }) {
  const task = label === '任务'
  const parts = task ? ['已完成', '进行中', '待启动'] : ['关闭', '缺陷处理中', '回归验证中', '打开']
  const colors = task ? ['#2878ff', '#79adff', '#d3e5ff'] : ['#00ae19', '#68d269', '#c9f1c8', '#a9cda3']
  const segments = parts.map((state, j) => ({
    label: state,
    color: colors[j],
    value: rows.filter((x) => x.status === state).length,
  }))
  return (
    <button className="circle-stat" onClick={open}>
      <span className="secondary">{label}进度</span>
      <Donut size={160} thickness={28} segments={segments}>
        <strong>{rows.length}</strong>
        <div className="secondary">全部{label}</div>
      </Donut>
      <div className="legend center wrap">
        {segments.map((s) => (
          <span
            key={s.label}
            className="row g4"
            data-tip={s.label + ' ' + s.value + ' 项（' + percentage(s.value, rows.length) + '）'}
          >
            <I.Circle color={s.color} weight="fill" size={14} />
            {s.label}
          </span>
        ))}
      </div>
    </button>
  )
}
function LateTasks({ version: v, tasks }: { version: Version; tasks: Issue[] }) {
  const values = [
    tasks.filter((i) => !ended(i) && late(i)).length,
    tasks.filter((i) => ended(i) && late(i)).length,
    v.frozen?.openLate,
    v.frozen?.finishedLate,
  ]
  const step = Math.max(1, Math.ceil(Math.max(...values.map((x) => x || 0)) / 4))
  return (
    <div className="late-report">
      <p className="secondary">逾期任务数</p>
      <div className="late-chart">
        {[
          '实时逾期任务数 · 进行中',
          '实时逾期任务数 · 已完成',
          '封版时任务数 · 逾期未完成',
          '封版时任务数 · 逾期已完成',
        ].map((name, k) => {
          const x = values[k],
            wide = x !== undefined && x >= step
          return (
            <div className="late-row" key={name}>
              <span>{name}</span>
              <div className="bar-track">
                <span
                  className="late-bar"
                  style={{
                    backgroundColor: ['#ef0038', '#f66d89', '#fb8800', '#ffb462'][k],
                    width: ((x || 0) * 25) / step + '%',
                  }}
                >
                  {wide && x}
                </span>
                {!wide && <span className="bar-number">{x ?? '待封版'}</span>}
              </div>
            </div>
          )
        })}
        <div className="late-axis">
          {[0, 1, 2, 3, 4].map((n) => (
            <span key={n}>
              <small>{n * step}</small>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
export function Statistics({ version: v, go }: { version: Version; go: (p: Page) => void }) {
  const w = useData()
  const { tasks, bugs, count, done, incoming, outgoing } = versionStats(w, v)
  const stage = v.frozen ? '封版时' : '当前'
  function card(Icon: I.Icon, label: string, n: string | number, tab: Page) {
    return (
      <button className="stat-box col" onClick={() => go(tab)}>
        <Icon size={24} />
        <strong>{n}</strong>
        <small className="muted">{label}</small>
      </button>
    )
  }
  function help(label: string, note: string) {
    return (
      <div className="row secondary g4">
        {label}
        <button className="center" data-tip={note} aria-label={label + '说明'}>
          <I.Info size={16} className="muted" />
        </button>
      </div>
    )
  }
  return (
    <section className="inner-card overview-stats">
      <h4 className="section-label">数据统计</h4>
      <div className="stat-table">
        <Progress rows={tasks} open={() => go('任务')} label="任务" />
        <Progress rows={bugs} open={() => go('缺陷')} label="缺陷" />
        <LateTasks tasks={tasks} version={v} />
        <div className="number-stat">
          {help('移入统计', reportHint.移入率!)}
          <div className="row g16">
            {card(I.ArrowLineDown, '锁定后移入任务数', incoming, '范围变更记录')}
            {card(I.Flag, '移入率', percentage(incoming, tasks.length), '范围变更记录')}
          </div>
        </div>
        <div className="number-stat">
          {help('移出统计', reportHint.移出率!)}
          <div className="row g16">
            {card(I.ArrowLineUp, '锁定后移出任务数', outgoing, '范围变更记录')}
            {card(I.Flag, '移出率', percentage(outgoing, tasks.length + outgoing), '范围变更记录')}
          </div>
        </div>
        <div className="number-stat">
          {help(
            '版本任务完成率',
            v.frozen ? '封版时已完成的任务数/封版时的任务总数' : reportHint.任务完成率!,
          )}
          <div className="row g16">
            {card(I.FileMagnifyingGlass, stage + '任务数-已完成', done, '任务')}
            {card(I.Files, stage + '任务数-所有', count, '任务')}
            {card(I.ChartBar, stage + '任务完成率', percentage(done, count), '任务')}
          </div>
        </div>
      </div>
    </section>
  )
}
export default function Overview({
  version: v,
  go,
  finish,
  seal,
  edit,
  nodes: editNodes,
}: {
  edit: () => void
  nodes: () => void
  version: Version
  go: (p: Page) => void
  finish: () => void
  seal: () => void
}) {
  const w = useData()
  const [ownerOpen, showOwner] = useState(false)
  const days = diffDays(v.end, today())
  const complete = v.status === '已完成'
  const nodes = [
    ['开始时间', dateStr(v.start), v.status !== '未开始'],
    [
      '锁定任务移入时间',
      v.lockIn ? (v.inSince ? dateStr(v.inSince) : '已锁定') : dateStr(v.lockInAt),
      v.lockIn,
    ],
    [
      '锁定任务移出时间',
      v.lockOut ? (v.outSince ? dateStr(v.outSince) : '已锁定') : dateStr(v.lockOutAt),
      v.lockOut,
    ],
    ['封版', dateStr(v.sealedAt || v.sealAt || v.freeze), !!v.frozen],
    ['完成', dateStr(v.actualEnd || v.end), complete],
  ]
  return (
    <div className="overview with-scroll">
      <div className="version-summary">
        <section className="inner-card version-basics">
          <h4 className="section-label">基本信息</h4>
          <Popover
            open={ownerOpen}
            onChange={showOwner}
            width="max-content"
            className="owner-choices"
            content={
              <div className="with-scroll">
                {w.members
                  .filter((m) => !m.removed)
                  .map((m) => (
                    <button
                      key={m.id}
                      className={cx('row g8', m.id === v.owner && 'blue')}
                      onClick={async () => {
                        if (
                          m.id === v.owner ||
                          (await app().send(
                            { type: 'version', value: { ...v, owner: m.id } },
                            '版本负责人已更新',
                          ))
                        )
                          showOwner(false)
                      }}
                    >
                      <Avatar id={m.id} />
                      {m.name}
                      {m.id === v.owner && <I.Check size={16} className="push" />}
                    </button>
                  ))}
              </div>
            }
          >
            <button className="row g8 owner-line" aria-label={'更换版本负责人 ' + who(w, v.owner)}>
              <Avatar size={36} id={v.owner} />
              <span>
                <small className="muted">版本负责人</small>
                <span className="ell">{who(w, v.owner)}</span>
              </span>
            </button>
          </Popover>
          <button className="row meta-line" onClick={edit} aria-label="编辑里程碑和版本状态">
            <div className="row grow">
              <I.Trophy size={21} />
              <div className="grow">
                <small>关联里程碑</small>
                <p className="ell" data-tip={v.milestone}>
                  {v.milestone || '未关联'}
                </p>
              </div>
            </div>
            <div className="row grow">
              <I.ChartPie size={21} />
              <div>
                <small>当前状态</small>
                <p>{v.status}</p>
              </div>
            </div>
          </button>
          <div className="version-desc">
            <button className="muted text-sm" onClick={edit}>
              版本描述
            </button>
            <Description value={v.description || '暂无描述'} />
          </div>
        </section>
        <section className="inner-card milestone-card">
          <h4 className="section-label">
            关键节点
            {!complete && (
              <IconButton small icon={I.PencilSimpleLine} label="编辑关键节点" onClick={editNodes} />
            )}
          </h4>
          <div className="milestone-scroll">
            <div className="milestone-content">
              <div className="branch-row">
                <button onClick={edit} className="status status-blue" data-tip={v.branch}>
                  <span className="ell">封版前提交分支：{v.branch}</span>
                </button>
                <button
                  onClick={edit}
                  className="status status-orange"
                  data-tip={v.afterBranch || 'Release'}
                >
                  <span className="ell">封版后提交分支：{v.afterBranch || 'Release'}</span>
                </button>
              </div>
              <div className="milestones">
                {nodes.map(([name, time, on]) => (
                  <div className={cx('milestone', on && 'hit')} key={String(name)}>
                    <I.Circle weight={on ? 'fill' : 'duotone'} size={18} />
                    <strong>{name}</strong>
                    <small>
                      <span className="long-date">{time}</span>
                      <span className="short-date">
                        {String(time)
                          .replace(/^\d{4}\//, '')
                          .replace(' ', '\n')}
                      </span>
                    </small>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="row milestone-actions">
            <small className="chip muted">
              <I.Hourglass />
              {complete
                ? '版本已完成'
                : days < 0
                  ? '已逾期 ' + Math.abs(days) + ' 天'
                  : days === 0
                    ? '今天到期'
                    : '剩余 ' + days + ' 天'}
            </small>
            <div className="grow" />
            {!complete && !v.frozen && (
              <Button small variant="text" onClick={seal}>
                封版
              </Button>
            )}
            {!complete && (
              <Button small variant="light" onClick={finish}>
                {v.status === '未开始' ? '启动版本' : '版本完成'}
              </Button>
            )}
          </div>
        </section>
      </div>
      <Statistics version={v} go={go} />
    </div>
  )
}
