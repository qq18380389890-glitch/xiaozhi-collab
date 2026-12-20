import { Fragment, useState, useRef, useEffect, type CSSProperties, type ReactElement } from 'react'
import { app, useData } from '../../store'
import { type Pipeline, type Issue, type PipelineStep } from '../../domain/types'
import { arrangeSteps, firstDay, pipelineDays, roleColors, rolesOf } from '../../domain/pipeline'
import { stageId, stepId, dropNode, availableRoles, type Focus } from '../../domain/blueprint'
import { diffDays, ended, late, today } from '../../domain/utils'
import { useReorder } from '../../components/OrderHandle'
import { Button, cx, Input, Popover, Search } from '../../components/ui'
import * as I from '../../icons'
import '../../styles/blueprint.css'

export type Editing = {
  update: (value: Pipeline) => void
  create: (stage: number, role: string, offset: number) => void
  remove: (focus: Focus) => void
}
type Props = {
  value: Pipeline
  editing?: Editing
  instance?: Issue
  active?: Focus
  select: (f: Focus) => void
  compact?: boolean
}

function AddStage({ p, write }: { p: Pipeline; write: Editing['update'] }) {
  const [open, show] = useState(false),
    [name, title] = useState(''),
    [days, length] = useState('')
  const number = Number(days)
  const invalid = p.stages.some((s) => s.name === name.trim())
    ? '该名称与其他阶段重名'
    : days && (!Number.isInteger(number) || number < 1 || number > 90)
      ? '阶段时长需为 1 至 90 个整天'
      : ''
  function submit() {
    if (invalid || !name.trim() || !number) return
    write({
      ...p,
      stages: [
        ...p.stages,
        { id: 's' + crypto.randomUUID(), name: name.trim(), days: number, milestone: '' },
      ],
    })
    show(false)
    app().notify('添加成功')
  }
  return (
    <Popover
      open={open}
      onChange={(on) => {
        title('')
        length('')
        show(on)
      }}
      width={240}
      className="bp-add-stage"
      content={
        <>
          <div className="col">
            <label>
              阶段名称
              <Input
                value={name}
                placeholder="请输入阶段名称"
                aria-label="阶段名称"
                maxLength={20}
                onChange={(e) => title(e.target.value)}
              />
            </label>
            <label>
              阶段时长
              <span className="row g12">
                <Input
                  placeholder="请输入阶段时长"
                  aria-label="阶段时长"
                  value={days}
                  inputMode="numeric"
                  maxLength={3}
                  onChange={(e) => length(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submit()
                  }}
                />
                天
              </span>
            </label>
            {invalid && (
              <small className="red" role="alert">
                {invalid}
              </small>
            )}
          </div>
          <footer className="row">
            <Button small onClick={() => show(false)}>
              取消
            </Button>
            <Button
              small
              variant="primary"
              disabled={!number || !name.trim() || !!invalid}
              onClick={submit}
            >
              确定
            </Button>
          </footer>
        </>
      }
    >
      <button className="bp-new-stage center" disabled={p.stages.length >= 16}>
        <I.Plus size={16} />
        添加阶段
      </button>
    </Popover>
  )
}
function AddRole({ p, write }: { p: Pipeline; write: Editing['update'] }) {
  const [open, show] = useState(false),
    [q, search] = useState('')
  const w = useData(),
    roles = rolesOf(p)
  const options = availableRoles(w).filter(
    (r) => !roles.includes(r) && r.toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <Popover
      open={open}
      onChange={(v) => {
        show(v)
        search('')
      }}
      width={160}
      className="bp-roles-list"
      content={
        <>
          <Search value={q} set={search} placeholder="搜索" autoFocus />
          <div className="with-scroll">
            {options.map((name) => (
              <button
                key={name}
                onClick={() => {
                  write({ ...p, roles: [...roles, name] })
                  show(false)
                  app().notify('添加成功')
                }}
              >
                {name}
              </button>
            ))}
            {!options.length && <span className="muted center">暂无可添加职能</span>}
          </div>
        </>
      }
    >
      <button className="bp-new-role center" disabled={roles.length >= 48}>
        <I.Plus size={16} />
        添加职能
      </button>
    </Popover>
  )
}
function RemoveMenu({
  remove,
  children,
  label,
}: {
  remove?: () => void
  children: ReactElement
  label: string
}) {
  const [open, show] = useState(false)
  if (!remove) return children
  return (
    <div
      className="bp-menu-anchor"
      onContextMenu={(e) => {
        e.preventDefault()
        show(true)
      }}
    >
      <Popover
        width={104}
        className="bp-menu"
        open={open}
        onChange={show}
        align="end"
        content={
          <button
            onClick={() => {
              show(false)
              remove()
            }}
          >
            删除
          </button>
        }
      >
        <button className="bp-menu-trigger" aria-label={label + '菜单'} data-tip="更多操作">
          <I.DotsThree size={16} />
        </button>
      </Popover>
      {children}
    </div>
  )
}
function RemoveStep({ name, remove }: { name: string; remove: () => void }) {
  const [open, show] = useState(false)
  return (
    <Popover
      width={185}
      open={open}
      onChange={show}
      align="center"
      className="bp-remove-task"
      content={
        <>
          <p className="break">是否确认删除【{name}】？</p>
          <footer className="row">
            <Button variant="text" small onClick={() => show(false)}>
              取消
            </Button>
            <Button
              variant="danger"
              small
              onClick={() => {
                show(false)
                remove()
              }}
            >
              确认
            </Button>
          </footer>
        </>
      }
    >
      <button className="bp-step-remove center" aria-label={'删除任务 ' + name}>
        <I.X size={12} weight="bold" />
      </button>
    </Popover>
  )
}
export const tint = (name: string, index: number) =>
  (
    ({
      策划: '#9166fb',
      IP: '#0aae21',
      测试: '#e66c2a',
      设计: '#9069f9',
      研发: '#07ae2a',
      导演: '#ec742c',
      模型: '#ec742c',
      美术: '#08aa23',
    }) as Record<string, string>
  )[name] || roleColors[index % roleColors.length]

export function Blueprint({ value: p, editing, instance, active, select, compact = false }: Props) {
  const w = useData()
  const roles = rolesOf(p),
    empty = !p.stages.length
  const order = useReorder(roles, (roles) => editing?.update({ ...p, roles }))
  const slots = roles.map((role) => arrangeSteps(p, role, 0.32).slots)
  const pitch = compact ? 24 : 36
  const grid: CSSProperties = {
    minWidth:
      'calc(var(--bp-side) + ' + p.stages.length + ' * var(--bp-stage) + ' + (editing ? 120 : 0) + 'px)',
    gridTemplateColumns:
      'var(--bp-side) ' +
      (empty ? '' : 'repeat(' + p.stages.length + ',minmax(var(--bp-stage),1fr)) ') +
      (editing ? '120px' : ''),
    gridTemplateRows:
      '68px ' +
      slots
        .map((group) => Math.max(0, ...group.map((s) => s.row)) * pitch + (compact ? 32 : 48) + 'px')
        .join(' ') +
      (editing ? ' 48px ' : ' ') +
      'minmax(0,1fr)',
  }
  const now = instance ? diffDays(today(), instance.start) : -1
  const live = instance?.tickets.findIndex((t) => !t.finished)
  const viewport = useRef<HTMLDivElement>(null)
  const instanceKey = instance?.id
  const currentStep = active?.kind === 'step' ? active.index : -1
  useEffect(() => {
    const box = viewport.current
    if (!box || !instanceKey || currentStep < 0) return
    function center() {
      if (!box) return
      const target = box.querySelector<HTMLElement>('.bp-step.selected')
      const corner = box.querySelector<HTMLElement>('.bp-corner')
      if (!target || !corner) return
      const rect = target.getBoundingClientRect(),
        view = box.getBoundingClientRect(),
        side = corner.getBoundingClientRect()
      if (rect.left < side.right || rect.right > view.right)
        box.scrollLeft += rect.left + rect.width / 2 - (side.right + view.right) / 2
      if (rect.top < side.bottom || rect.bottom > view.bottom)
        box.scrollTop += rect.top + rect.height / 2 - (side.bottom + view.bottom) / 2
    }
    center()
    if (typeof ResizeObserver === 'undefined') return
    const resize = new ResizeObserver(center)
    resize.observe(box)
    return () => resize.disconnect()
  }, [currentStep, instanceKey])
  const state = (index: number) => {
    const ticket = instance?.tickets[index]
    if (!ticket) return ''
    return ticket.finished ? '已完成' : ticket.began ? '进行中' : '待启动'
  }
  function taskCard(step: PipelineStep, index: number, row: number) {
    const d = p.stages[step.stage].days
    const left = (step.offset / d) * 100,
      width = (step.days / d) * 100
    const item = step.taskId ? w.items.find((x) => x.id === step.taskId) : undefined
    const selected = active?.kind === 'step' && active.index === index
    const lateItem = item && !ended(item) && late(item)
    const label = step.name + ' - ' + step.days + 'D'
    return (
      <div
        key={stepId(step, index)}
        className={cx(
          'bp-step',
          selected && 'selected',
          lateItem && 'late',
          instance && !item && 'undispatched',
          item && ended(item) && 'complete',
        )}
        style={{
          left: 'min(' + left + '%, calc(100% - 55px))',
          top: (compact ? 5 : 10) + row * pitch,
          width: 'min(max(53px, calc(' + width + '% - 4px)), max(54px, ' + (100 - left) + '%))',
        }}
      >
        <button
          onClick={() => select({ kind: 'step', index })}
          className="bp-step-button row"
          aria-label={label + (instance ? ' ' + (item?.status || '未下发') : '')}
          aria-pressed={selected}
          data-tip={label + (item ? ' · ' + item.status : '')}
        >
          {lateItem && <I.Warning size={12} weight="fill" />}
          <span className="ell">{step.name}</span>
          <small>{step.days}D</small>
        </button>
        {editing && (
          <RemoveStep
            name={step.name}
            remove={() => editing.update(dropNode(p, { kind: 'step', index }))}
          />
        )}
      </div>
    )
  }
  return (
    <div
      className={cx(
        'blueprint',
        editing && 'is-design',
        empty && 'is-empty',
        compact && 'compact',
        instance && 'is-instance',
      )}
      ref={viewport}
      role="region"
      aria-label="管线阶段与职能"
      tabIndex={0}
    >
      <div className="bp-grid" style={grid} data-order-list>
        <div className="bp-corner" style={{ gridRow: 1, gridColumn: 1 }}>
          <span>总时长：{pipelineDays(p)}D</span>
          {editing && <small>职能</small>}
        </div>
        <div className="bp-side-bg" style={{ gridColumn: 1, gridRow: '2 / -1' }} />
        {p.stages.map((stage, k) => {
          const skey = stageId(stage, k),
            ticket = instance?.tickets[k],
            delayed = ticket && !ticket.finished && ticket.end < today()
          const highlight =
            active?.kind === 'step'
              ? p.steps[active.index]?.stage === k
              : (active?.index === k && active.kind !== 'role') || (!active && live === k)
          const passed = now - firstDay(p, k)
          return (
            <Fragment key={skey}>
              <div
                className={cx('bp-stage-fill', highlight && 'highlight')}
                style={{ gridRow: '2 / -1', gridColumn: k + 2 }}
              >
                {passed >= 0 && passed < stage.days && instance && !ended(instance) && (
                  <span className="bp-now" style={{ left: ((passed + 0.5) / stage.days) * 100 + '%' }} />
                )}
              </div>
              <div
                className={cx('bp-head', highlight && 'highlight')}
                style={{ gridColumn: k + 2, gridRow: 1 }}
              >
                <RemoveMenu
                  label={stage.name}
                  remove={editing ? () => editing.remove({ kind: 'stage', index: k }) : undefined}
                >
                  <button
                    className="bp-stage row"
                    onClick={() => select({ kind: 'stage', index: k })}
                    data-tip={stage.name + ' - ' + stage.days + 'D' + (state(k) ? ' · ' + state(k) : '')}
                    aria-label={stage.name + ' ' + stage.days + 'D' + (state(k) ? ' ' + state(k) : '')}
                  >
                    <b className="ell">{stage.name}</b>
                    {delayed && <span className="status status-red">延期</span>}
                    {state(k) === '已完成' && <I.CheckCircle weight="fill" color="#03ad1c" />}
                    <span className="push">{stage.days}D</span>
                  </button>
                </RemoveMenu>
                <button
                  className="bp-marker row"
                  onClick={() => select({ kind: 'marker', index: k })}
                  data-tip={(stage.milestone || '阶段节点') + ' - ' + (stage.gate?.days || 0) + 'D'}
                  aria-label={stage.name + ' 阶段节点 ' + (stage.milestone || '未设置')}
                >
                  <I.Flag weight="fill" size={14} />
                  <span className="ell">{stage.milestone || '阶段节点'}</span>
                  {stage.gate?.days ? (
                    <small>{stage.gate.days}D</small>
                  ) : (
                    <I.CaretLeft weight="fill" size={12} />
                  )}
                </button>
              </div>
            </Fragment>
          )
        })}
        {editing && (
          <div className="bp-stage-end" style={{ gridColumn: p.stages.length + 2, gridRow: 1 }}>
            <AddStage p={p} write={editing.update} />
          </div>
        )}
        {roles.map((role, r) => {
          const style = {
            '--lane': tint(role, r),
            gridTemplateColumns: grid.gridTemplateColumns,
            gridRow: r + 2,
            gridColumn: '1 / -1',
          } as CSSProperties
          return (
            <div key={role} className="bp-lane" style={style} {...(editing ? order.target(r) : {})}>
              <div className="bp-cell-label">
                <RemoveMenu
                  label={role}
                  remove={editing ? () => editing.remove({ kind: 'role', index: r }) : undefined}
                >
                  <div className="bp-role row">
                    {editing && order.handle(r, role)}
                    <button
                      onClick={() => select({ kind: 'role', index: r })}
                      data-tip={role}
                      className="row g8"
                    >
                      <i />
                      <span className="ell">{role}</span>
                    </button>
                  </div>
                </RemoveMenu>
              </div>
              {p.stages.map((stage, j) => {
                const tasks = slots[r].filter((s) => s.step.stage === j)
                const end = Math.max(0, ...tasks.map((t) => t.step.days + t.step.offset))
                const base = end >= stage.days ? 0 : end
                return (
                  <div className="bp-lane-cell" key={stageId(stage, j)}>
                    {tasks.map((s) => taskCard(s.step, s.index, s.row))}
                    {editing && (
                      <button
                        className="bp-create center"
                        disabled={p.steps.length >= 120}
                        aria-label={'添加任务 ' + stage.name + ' ' + role}
                        data-tip="添加任务"
                        onClick={() => editing.create(j, role, base)}
                      >
                        <I.Plus size={14} />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )
        })}
        {editing && (
          <div className="bp-role-end" style={{ gridRow: roles.length + 2, gridColumn: 1 }}>
            <AddRole p={p} write={editing.update} />
          </div>
        )}
        {editing && !roles.length && !empty && (
          <span className="bp-guide" style={{ gridColumn: '2 / -2', gridRow: 2 }}>
            请优先添加职能后，可创建任务
          </span>
        )}
      </div>
    </div>
  )
}
