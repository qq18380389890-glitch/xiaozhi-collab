import { useState } from 'react'
import { app, useApp, useData } from '../store'
import type { Issue } from '../domain/types'
import { autoStartWarnings, ancestors } from '../domain/relations'
import { dateStr, range, verName } from '../domain/utils'
import { draftTickets } from '../domain/tasks'
import {
  Button,
  ComboText,
  Confirm,
  IconButton,
  Input,
  Modal,
  Popover,
  Select,
  Status,
  cx,
} from '../components/ui'
import { VersionReason } from '../components/VersionReason'
import * as I from '../icons'

export function Topic({ issue: i }: { issue: Issue }) {
  const w = useData(),
    [open, set] = useState(false),
    [channel, choose] = useState(''),
    [all, expand] = useState(false)
  const choices = Array.from(
    new Set([
      '项目协作',
      '需求评审',
      '日常反馈',
      ...w.members.filter((m) => !m.removed).map((m) => m.group),
    ]),
  )
  const recent = Array.from(
    new Set([...w.items.map((x) => x.topic || '').filter(Boolean), ...choices]),
  ).slice(0, 5)
  async function save(name: string) {
    if (
      await app().send({ type: 'topic', id: i.id, channel: name }, name ? '已创建话题' : '已解绑话题')
    ) {
      set(false)
      choose('')
    }
  }
  return (
    <Popover
      open={open}
      onChange={set}
      align="end"
      width={i.topic ? 290 : 350}
      content={
        i.topic ? (
          <div className="col g12">
            <div className="row">
              <I.Hash size={18} weight="bold" />
              <strong>{i.topic}</strong>
            </div>
            <p>确认将 {i.id} 与当前已绑定的话题解绑？解绑后可重新创建话题。</p>
            <div className="row">
              <Button small className="push" onClick={() => set(false)}>
                取消
              </Button>
              <Button small variant="primary" onClick={() => save('')}>
                确认解绑
              </Button>
            </div>
          </div>
        ) : (
          <div className="col g12 topic-menu">
            <strong>创建话题</strong>
            <span>为 {i.id} 在小智频道内创建并绑定话题</span>
            <ComboText
              options={choices}
              value={channel}
              label="频道"
              set={choose}
              placeholder="请选择频道"
            />
            <small className="muted">{all ? '项目频道' : '最近选择'}</small>
            <div className="col">
              {(all ? choices : recent).map((name) => (
                <button key={name} className="menu-item" onClick={() => choose(name)}>
                  {name}
                  {name === channel && <I.Check className="push blue" />}
                </button>
              ))}
            </div>
            <button className="between" onClick={() => expand(!all)}>
              {all ? '最近选择' : '选择其他频道'}
              <I.CaretRight />
            </button>
            <div className="row">
              <small className="muted">仅在本演示空间内绑定</small>
              <Button
                small
                variant="primary"
                className="push"
                disabled={!channel.trim()}
                onClick={() => save(channel.trim())}
              >
                创建话题
              </Button>
            </div>
          </div>
        )
      }
    >
      <IconButton
        icon={I.Hash}
        className={i.topic ? 'blue' : ''}
        label={i.topic ? '解绑话题' : '创建话题'}
      />
    </Popover>
  )
}
export function TypeDialog({
  issue: i,
  close,
  mode,
  onRemove,
}: {
  issue: Issue
  close: () => void
  mode: 'type' | 'rename' | 'delete'
  onRemove: () => void
}) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const [value, set] = useState(mode === 'rename' ? i.title : '')
  const templates = w.configs.filter((x) => x.active && x.category === '任务模版管理')
  const options =
    i.kind === '任务'
      ? templates.map((x) => x.name)
      : i.kind === '缺陷'
        ? ['Bug 单', '体验问题', '兼容性问题', '性能问题', '缺陷集']
        : ['使用反馈', '优化建议', '异常反馈']
  if (mode === 'delete')
    return (
      <Confirm
        title={'删除' + i.kind}
        label="确定删除"
        danger
        onClose={close}
        onConfirm={async () => {
          if (await app().send({ type: 'deleteIssue', id: i.id }, '已删除' + i.kind)) {
            close()
            onRemove()
          }
        }}
      >
        确认删除 {i.id}「{i.title}」吗？对应的评论和关联也会移除，删除后无法恢复。
      </Confirm>
    )
  const name = mode === 'rename'
  const label = name ? i.kind + '名称' : '变更类型'
  const chosen = templates.find((x) => x.name === value)
  const changeFlow = !name && i.kind === '任务' && i.status === '待启动' && !!chosen
  async function change() {
    const patch = name
      ? { title: value.trim() }
      : {
          type: value,
          ...(changeFlow ? { tickets: draftTickets(chosen, i.owner, i.start, i.end) } : {}),
        }
    if (await app().send({ type: 'patch', ids: [i.id], patch }, name ? '名称已修改' : '类型已变更'))
      close()
  }
  return (
    <Modal
      width={480}
      title={label}
      className="task-prompt"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button
            variant="primary"
            busy={pending}
            disabled={!value.trim() || value.trim() === (name ? i.title : i.type)}
            onClick={change}
          >
            确认
          </Button>
        </>
      }
    >
      <div className="dialog-body col">
        {name ? (
          <div className="row rename">
            <span className="ell">【{i.type}】</span>
            <Input
              data-autofocus
              aria-label={label}
              maxLength={120}
              value={value}
              onChange={(e) => set(e.target.value)}
            />
            <IconButton label="清空名称" small icon={I.XCircle} onClick={() => set('')} />
          </div>
        ) : (
          <>
            <Select
              label={label}
              placeholder="请选择变更类型"
              options={options.map((o) => ({
                label: o + (i.type === o ? '（当前）' : ''),
                value: o,
                disabled: o === i.type,
              }))}
              onChange={set}
              value={value}
            />
            {value && i.kind === '任务' && (
              <small className="muted">
                {changeFlow ? '将按新类型重新生成待启动的工单' : '保留现有工单、排期和已填写的结果'}
              </small>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
export function Hierarchy({ issue: i }: { issue: Issue }) {
  const w = useData(),
    [open, set] = useState(false)
  const parents = ancestors(w, i)
  const related = [...parents, i, ...w.items.filter((x) => x.parent === i.id)]
  const root = parents.at(-1)
  return (
    <Popover
      open={open}
      onChange={set}
      width={464}
      content={
        <div className="col g4 ancestor-list">
          {related.map((x) => (
            <button
              key={x.id}
              onClick={() => {
                set(false)
                app().detail(x.id)
              }}
              className={cx('menu-item', x === i && 'chosen')}
              style={{ paddingLeft: Math.min(100, 8 + ancestors(w, x).length * 18) }}
            >
              {x.parent ? <I.ArrowElbowDownRight /> : <I.Flag />}
              {x.id} <span className="ell">{x.title}</span>
            </button>
          ))}
        </div>
      }
    >
      <button type="button" className="row g4" aria-label="查看任务层级">
        <I.Flag />{' '}
        <span className="ell">
          {root ? '父任务：' + root.id + ' ' + root.title : '子任务 · ' + (related.length - 1)}
        </span>
        <I.CaretDown size={12} />
      </button>
    </Popover>
  )
}
export function AutoStart({ issue: i }: { issue: Issue }) {
  const w = useData(),
    [open, set] = useState(false)
  const reasons = autoStartWarnings(w, i)
  return (
    <Popover
      open={open}
      onChange={set}
      width={338}
      content={
        <div className="col g12">
          {reasons.length ? (
            <>
              <small className="secondary">自动启动条件不满足：</small>
              <div className="col auto-warnings">
                {reasons.map((r) => (
                  <span key={r}>{r}</span>
                ))}
              </div>
            </>
          ) : (
            <span>计划于 {dateStr(i.start)} 启动，演示空间在到期后的下一次保存时检查并启动。</span>
          )}
          {(!reasons.length || i.autoStart) && (
            <Button
              small
              variant="primary"
              className="push"
              onClick={async () => {
                if (
                  await app().send(
                    { type: 'patch', ids: [i.id], patch: { autoStart: !i.autoStart } },
                    i.autoStart ? '自动启动已取消' : '已设置自动启动',
                  )
                )
                  set(false)
              }}
            >
              {i.autoStart ? '取消自动启动' : '开启自动启动'}
            </Button>
          )}
        </div>
      }
    >
      <button
        type="button"
        className={cx(
          'status',
          reasons.length ? 'status-orange' : i.autoStart ? 'status-blue' : 'status-gray',
        )}
      >
        自动启动
      </button>
    </Popover>
  )
}
export function AssignedVersion({
  issue: i,
  emptyInput = false,
}: {
  issue: Issue
  emptyInput?: boolean
}) {
  const empty = emptyInput && !i.version
  const w = useData(),
    [open, set] = useState(false),
    [target, move] = useState<string>()
  const choose = (id: string) => {
    set(false)
    if (id !== i.version) move(id)
  }
  return (
    <div className="row">
      <Popover
        open={open}
        onChange={set}
        width={Math.min(744, window.innerWidth - 30)}
        className="version-options"
        content={
          <>
            {w.versions.map((v) => (
              <button
                type="button"
                className={cx('row', v.id === i.version && 'selected')}
                key={v.id}
                onClick={() => choose(v.id)}
              >
                <span className="col grow g4">
                  <span className="ell">{v.name}</span>
                  <small className="muted">
                    {range(v.start, v.end)}
                    {v.freeze && ' · 封版 ' + dateStr(v.freeze)}
                  </small>
                </span>
                {v.status === '已完成' ? (
                  <Status value="已完成" />
                ) : v.lockIn ? (
                  <small className="row">
                    <I.LockSimple weight="fill" />
                    已锁定移入
                  </small>
                ) : null}
              </button>
            ))}
            <button type="button" className="row" onClick={() => choose('')}>
              待规划
            </button>
          </>
        }
      >
        <button type="button" className={cx('row', empty && 'input muted')} aria-label="变更所属版本">
          <span className="ell">{empty ? '请选择所属版本' : verName(w, i.version)}</span>
          <I.CaretDown
            size={11}
            weight={empty ? 'fill' : 'regular'}
            className={empty ? 'push' : undefined}
          />
        </button>
      </Popover>
      {i.version && (
        <IconButton
          label="打开所属版本"
          small
          icon={I.ArrowSquareOut}
          onClick={() => app().go('版本', { v: i.version })}
        />
      )}
      {target !== undefined && <VersionReason issue={i} target={target} close={() => move(undefined)} />}
    </div>
  )
}
