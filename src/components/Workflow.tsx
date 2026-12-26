import { priorIds } from '../domain/graph'
import { Graph, StateLegend } from './Network'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Issue, Ticket } from '../domain/types'
import { ticketStatus, who } from '../domain/utils'
import { app, useData } from '../store'
import {
  cx,
  DateRange,
  Field,
  Fold,
  IconButton,
  Input,
  MemberSelect,
  Modal,
  Popover,
  Button,
  Check,
} from './ui'
import * as I from '../icons'
export function Workflow({
  tickets,
  issue,
  selected,
  onSelect,
  onEdit,
  top,
  draft,
  full = false,
}: {
  tickets: Ticket[]
  issue?: Issue
  selected?: string
  onSelect: (id: string) => void
  onEdit?: () => void
  top?: ReactNode
  draft?: {
    removed: Set<string>
    toggle: (id: string) => void
    insertAfter: (id: string) => void
  }
  full?: boolean
}) {
  const w = useData()
  const [zoom, scale] = useState(1),
    [open, toggle] = useState(true),
    [large, max] = useState(false)
  const [space, hold] = useState(false)
  const el = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | undefined>(undefined)
  const center = useCallback(() => {
    const box = el.current
    if (!box) return
    const target = box.querySelector<HTMLElement>('[aria-pressed=true]')
    if (target) {
      const rect = target.getBoundingClientRect(),
        view = box.getBoundingClientRect()
      box.scrollBy({
        left: rect.x + rect.width / 2 - view.x - view.width / 2,
        top: rect.y + rect.height / 2 - view.y - view.height / 2,
      })
    } else
      box.scrollTo({
        left: issue || full ? (box.scrollWidth - box.clientWidth) / 2 : 0,
        top: (box.scrollHeight - box.clientHeight) / 2,
      })
  }, [issue, full])
  useEffect(() => {
    const timer = requestAnimationFrame(center)
    return () => cancelAnimationFrame(timer)
  }, [zoom, selected, open, tickets.length, center])
  const detail = !!issue
  const count = tickets.length - (draft?.removed.size ?? 0)
  function tools(t: Ticket) {
    if (!draft) return null
    const removed = draft.removed.has(t.id)
    const label = (removed ? '恢复工单 ' : '删除工单 ') + t.name
    return (
      <>
        <button
          type="button"
          className={cx('draft-action', removed && 'restore')}
          disabled={removed ? count >= 32 : count <= 1}
          data-tip={label}
          aria-label={label}
          onClick={() => draft.toggle(t.id)}
        >
          {removed ? <I.ArrowCounterClockwise size={14} weight="bold" /> : <I.Trash size={14} />}
        </button>
        {!removed && (
          <button
            type="button"
            className="draft-insert"
            aria-label={'在' + t.name + '后添加工单'}
            data-tip="在此节点后添加工单"
            disabled={count >= 32}
            onClick={() => draft.insertAfter(t.id)}
          >
            <I.Plus weight="bold" size={10} />
          </button>
        )}
      </>
    )
  }
  const nodes = tickets.map((t) => ({
    id: t.id,
    label: t.name || '未命名工单',
    note: t.owner ? who(w, t.owner) : '无负责人',
    state: issue ? (t.returnedFrom ? '打回单' : ticketStatus(issue, t)) : '',
    check: t.check,
    disabled: draft?.removed.has(t.id),
    tools: tools(t),
    after: priorIds(tickets, t),
    flag: t.returnedFrom ? t.returns || 1 : 0,
    back: tickets.find((k) => k.returnedFrom === t.id && k !== t)?.id,
  }))
  return (
    <div className={cx('flow', detail && 'flow-detail', full && 'flow-large')}>
      <div className="flow-bar row g4">
        {top}
        {detail && !full && (
          <Fold open={open} toggle={() => toggle(!open)}>
            <strong>工作流程</strong>
          </Fold>
        )}
        {detail && (
          <Popover
            align="center"
            width={102}
            className="step-key"
            content={
              <>
                <div className="secondary">工单状态</div>
                <StateLegend />
              </>
            }
          >
            <IconButton label="工单状态说明" small icon={I.Info} />
          </Popover>
        )}
        {open && (
          <>
            <span className="row g4 flow-instruct">
              <kbd>空格</kbd>
              <I.Plus size={12} />
              <kbd>
                <I.Mouse size={17} />
              </kbd>
              按住空格可拖动画板
            </span>
            <span className="grow" />
            <IconButton
              label="缩小"
              icon={I.Minus}
              disabled={zoom <= 0.5}
              small
              onClick={() => scale((z) => Math.max(0.5, z - 0.25))}
            />
            <button className="text-sm" data-tip="恢复原始大小" onClick={() => scale(1)}>
              {Math.round(zoom * 100)}%
            </button>
            <IconButton
              label="放大"
              icon={I.Plus}
              disabled={zoom >= 1.75}
              small
              onClick={() => scale((z) => Math.min(1.75, z + 0.25))}
            />
            <IconButton icon={I.Target} label="居中定位" small onClick={center} />
            {onEdit && (
              <IconButton icon={I.PencilSimpleLine} small label="编辑工作流程" onClick={onEdit} />
            )}
            {!full && (
              <IconButton icon={I.CornersOut} small label="放大工作流程" onClick={() => max(true)} />
            )}
          </>
        )}
      </div>
      {open && (
        <div
          className={cx('flow-pane', space && 'pan-ready')}
          role="region"
          aria-label="工作流程画布"
          tabIndex={0}
          ref={el}
          onKeyDown={(e) => {
            if (e.code === 'Space' && e.target === e.currentTarget) {
              e.preventDefault()
              hold(true)
            }
          }}
          onKeyUp={(e) => {
            if (e.code === 'Space') hold(false)
          }}
          onBlur={() => hold(false)}
          onPointerDown={(e) => {
            if (
              e.pointerType === 'touch' ||
              e.button !== 0 ||
              (!space && (e.target as HTMLElement).closest('button'))
            )
              return
            const b = e.currentTarget
            b.focus({ preventScroll: true })
            b.setPointerCapture(e.pointerId)
            drag.current = { x: e.clientX, y: e.clientY, left: b.scrollLeft, top: b.scrollTop }
            b.classList.add('panning')
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (!d) return
            e.currentTarget.scrollTo(d.left + d.x - e.clientX, d.top + d.y - e.clientY)
          }}
          onLostPointerCapture={(e) => {
            drag.current = undefined
            e.currentTarget.classList.remove('panning')
          }}
        >
          <Graph
            nodes={nodes}
            selected={selected}
            zoom={zoom}
            card={issue && full ? 152 : 120}
            onSelect={(id) => {
              onSelect(id)
              max(false)
            }}
          />
        </div>
      )}
      {large && (
        <Modal className="flow-max" title="工作流程" onClose={() => max(false)}>
          <Workflow
            tickets={tickets}
            draft={draft}
            issue={issue}
            selected={selected}
            onSelect={(id) => {
              max(false)
              onSelect(id)
            }}
            full
          />
        </Modal>
      )}
    </div>
  )
}
export function TicketEditor({
  ticket,
  change,
  onClose,
  draft = false,
  saveLabel = '保存',
}: {
  ticket: Ticket
  change: (value: Ticket) => void
  onClose: () => void
  draft?: boolean
  saveLabel?: string
}) {
  const [value, set] = useState(ticket)
  function patch(p: Partial<Ticket>) {
    set({ ...value, ...p })
  }
  const error = !value.name.trim()
    ? '请填写工单名称'
    : !value.owner
      ? '请选择负责人'
      : !value.start || !value.end || value.start > value.end
        ? '请检查工单起止日期'
        : [value.actual, value.planned].some((n) => n < 0 || n > 10000 || n % 0.5)
          ? '工时范围为 0 至 10000 小时，最小单位 0.5 小时'
          : ''
  return (
    <Modal
      title={saveLabel === '添加' ? '添加工单' : '编辑工单'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button
            disabled={!!error}
            variant="primary"
            onClick={() => change({ ...value, name: value.name.trim() })}
          >
            {saveLabel}
          </Button>
        </>
      }
    >
      <div className="dialog-body col g16">
        <Field label="工单名称" required>
          <Input
            data-autofocus
            aria-label="工单名称"
            value={value.name}
            maxLength={40}
            onChange={(e) => patch({ name: e.target.value })}
            placeholder="输入工单名称"
          />
        </Field>
        <Field label="负责人" required>
          <MemberSelect label="工单负责人" value={value.owner} onChange={(owner) => patch({ owner })} />
        </Field>
        <Field label="计划排期" required>
          <DateRange
            start={value.start}
            end={value.end}
            label="工单排期"
            set={(start, end) => patch({ start, end })}
          />
        </Field>
        <div className="row g16">
          {(draft ? (['planned'] as const) : (['planned', 'actual'] as const)).map((key) => {
            const label = key === 'planned' ? '计划工时' : '实际工时'
            return (
              <Field key={key} label={label + '（小时）'} className="grow">
                <Input
                  aria-label={label}
                  type="number"
                  step={0.5}
                  value={value[key]}
                  onChange={(e) => patch({ [key]: Number(e.target.value) })}
                />
              </Field>
            )
          })}
          {draft && (
            <Check checked={value.check} onChange={(check) => patch({ check })}>
              需要审核
            </Check>
          )}
        </div>
        {!draft && (
          <Field label="工单输出">
            <textarea
              aria-label="工单输出"
              maxLength={2000}
              value={value.output || ''}
              onChange={(e) => patch({ output: e.target.value })}
            />
          </Field>
        )}
        {error && (
          <small role="alert" className="red">
            {error}
          </small>
        )}
      </div>
    </Modal>
  )
}
export function ticketChange(i: Issue, t: Ticket) {
  const { name, owner, start, end, actual, planned, output } = t
  return app().send(
    {
      type: 'ticket',
      id: i.id,
      ticket: t.id,
      patch: { name, owner, start, end, actual, planned, output },
    },
    '工单已更新',
  )
}
