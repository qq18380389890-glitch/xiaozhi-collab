import { useRef, useState, useId, type PointerEvent as Pointer } from 'react'
import type { Issue, WorkNode } from '../domain/types'
import {
  entry,
  exit,
  layoutWorkflow,
  bend,
  changeWire,
  addNode,
  type Position,
  type Line,
} from '../domain/canvas'
import { ticketStatus } from '../domain/utils'
import { IconButton, Button, Dropdown, cx } from './ui'
import { StateLegend } from './Network'
import * as I from '../icons'

type PointerDrag = { move?: string; pan?: boolean; wire?: string; initial: Position; offset: Position }
const xy = (e: Pointer) => ({ x: e.clientX, y: e.clientY })
export function ProcessCanvas({
  nodes,
  select,
  selected,
  update,
  invalid,
  locked,
  remove,
  issue,
  art,
  showOutputs,
  showingOutputs,
}: {
  nodes: WorkNode[]
  select: (id: string) => void
  selected: string
  update: (rows: WorkNode[]) => void
  invalid: Set<string>
  locked: Set<string>
  remove: (id: string) => void
  issue?: Issue
  art: boolean
  showOutputs: () => void
  showingOutputs: boolean
}) {
  const token = useId().replaceAll(':', '')
  const area = useRef<HTMLDivElement>(null),
    plane = useRef<HTMLDivElement>(null)
  const [zoom, scale] = useState(1)
  const [edge, choose] = useState<Line>()
  const [menu, show] = useState<Position>()
  const [wire, link] = useState('')
  const [ghost, at] = useState<Position>()
  const drag = useRef<PointerDrag | undefined>(undefined)
  const space = useRef(false)
  const [offset, position] = useState<Position & { id: string }>()
  const { boxes, lines, width, height } = layoutWorkflow(nodes)
  if (offset) Object.assign(boxes.get(offset.id)!, offset)
  const count = nodes.reduce((s, n) => s + (n.outputs?.length ?? 0), 0)
  const chosen = nodes.find((n) => n.id === selected)
  const defaultAnchor = chosen?.id ?? nodes.find((n) => n.sink)?.id ?? entry
  const point = (client: Position) => {
    const box = plane.current!.getBoundingClientRect()
    return {
      x: Math.max(8, Math.min(9800, (client.x - box.left) / zoom)),
      y: Math.max(8, Math.min(9800, (client.y - box.top) / zoom)),
    }
  }
  function clear() {
    show(undefined)
    choose(undefined)
    link('')
    at(undefined)
  }
  function add(check: boolean, after?: string, p?: Position) {
    const id = 'n' + crypto.randomUUID()
    update(addNode(nodes, id, check, after, p))
    clear()
    select(id)
    requestAnimationFrame(() =>
      plane.current
        ?.querySelector<HTMLElement>('[data-block="' + id + '"]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
    )
  }
  function wireTo(to: string) {
    if (!wire || locked.has(to)) return
    if (to !== wire && to !== entry) update(changeWire(nodes, { from: wire, to }))
    clear()
  }
  function erase() {
    if (edge && !locked.has(edge.to)) {
      update(changeWire(nodes, edge, true))
      clear()
    } else if (chosen && !locked.has(chosen.id)) remove(chosen.id)
  }
  function start(e: Pointer<HTMLDivElement>) {
    const el = e.target as HTMLElement
    if (e.button !== 0) return
    const initial = xy(e)
    const out = el.closest<HTMLElement>('[data-output]')?.dataset.output
    if (!space.current && out) {
      clear()
      link(out)
      at(point(initial))
      drag.current = { wire: out, initial, offset: point(initial) }
    } else if (!space.current && el.closest('button:not(.process-node),[data-edge]')) return
    else {
      const id = el.closest<HTMLElement>('[data-block]')?.dataset.block
      const node = id ? boxes.get(id) : undefined
      if (node && id !== entry && id !== exit && !space.current) {
        drag.current = { initial, move: id, offset: { x: node.x, y: node.y } }
      } else {
        if (e.pointerType === 'touch') return
        drag.current = {
          initial,
          pan: true,
          offset: { x: e.currentTarget.scrollLeft, y: e.currentTarget.scrollTop },
        }
      }
    }
    if (drag.current) {
      e.currentTarget.setPointerCapture(e.pointerId)
      e.currentTarget.focus({ preventScroll: true })
    }
  }
  function moving(e: Pointer<HTMLDivElement>) {
    const op = drag.current
    if (!op) return
    const dx = e.clientX - op.initial.x,
      dy = e.clientY - op.initial.y
    if (op.wire) at(point(xy(e)))
    if (op.move && Math.abs(dx) + Math.abs(dy) > 4)
      position({
        id: op.move,
        x: Math.max(10, Math.min(9800, op.offset.x + dx / zoom)),
        y: Math.max(8, Math.min(9800, op.offset.y + dy / zoom)),
      })
    if (op.pan) e.currentTarget.scrollTo(op.offset.x - dx, op.offset.y - dy)
  }
  function finish(e: Pointer<HTMLDivElement>) {
    const op = drag.current
    drag.current = undefined
    if (!op) return
    const moved = Math.hypot(e.clientX - op.initial.x, e.clientY - op.initial.y) > 4
    if (op.wire) {
      const dest = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-block]')
        ?.dataset.block
      if (dest && dest !== op.wire) wireTo(dest)
      else if (moved) clear()
      else at(undefined)
    } else {
      clear()
      if (op.move) {
        if (offset && moved) update(nodes.map((n) => (n.id === offset.id ? { ...n, ...offset } : n)))
        position(undefined)
        select(op.move)
      } else if (!moved) select('')
    }
  }
  function setZoom(z: number) {
    const el = area.current!
    const s = Math.min(2, Math.max(0.25, Math.round(z * 100) / 100))
    scale(s)
    requestAnimationFrame(() =>
      el.scrollTo((el.scrollWidth - el.clientWidth) / 2, (el.scrollHeight - el.clientHeight) / 2),
    )
  }
  function fit() {
    const el = area.current!
    setZoom(Math.min(1, (el.clientWidth - 28) / width, (el.clientHeight - 100) / height))
  }
  const append = (after?: string, p?: Position) => [
    {
      label: '创建执行单',
      icon: I.ClipboardText,
      disabled: nodes.length >= 32 || (art && nodes.some((n) => !n.check)),
      onClick: () => add(false, after, p),
    },
    {
      label: '创建审核单',
      icon: I.User,
      disabled: nodes.length >= 32,
      onClick: () => add(true, after, p),
    },
  ]
  const src = boxes.get(wire)
  return (
    <div className={cx('process-canvas', wire && 'drawing-wire')}>
      <div className="process-top row g4">
        {issue && <StateLegend />}
        <span className="row flow-instruct">
          <kbd>␣</kbd> +{' '}
          <kbd>
            <I.Mouse size={15} />
          </kbd>
          {wire ? '点击目标输入口完成连线' : '按住空格可拖动画板'}
        </span>
        <div className="grow" />
        <Dropdown items={append(defaultAnchor)}>
          <Button small icon={I.Plus}>
            新增节点
          </Button>
        </Dropdown>
        <Button
          small
          icon={I.ListBullets}
          aria-pressed={showingOutputs}
          className="blue"
          onClick={showOutputs}
        >
          任务输出汇总 {count}
        </Button>
      </div>
      <div
        ref={area}
        className="process-scroll"
        role="region"
        aria-label="流程编辑画布"
        tabIndex={0}
        data-escape={wire || menu ? 'local' : undefined}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && (menu || wire || edge)) {
            e.preventDefault()
            clear()
            return
          }
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault()
            erase()
          }
          if (e.key === ' ' && e.currentTarget === e.target) {
            space.current = true
            e.preventDefault()
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ') space.current = false
        }}
        onBlur={() => {
          space.current = false
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          clear()
          const node = (e.target as HTMLElement).closest<HTMLElement>('[data-block]')?.dataset.block
          if (node && nodes.some((n) => n.id === node)) {
            select(node)
            return
          }
          const rect = e.currentTarget.getBoundingClientRect()
          show({
            x: Math.max(4, Math.min(rect.width - 172, e.clientX - rect.x)),
            y: Math.max(4, Math.min(rect.height - 95, e.clientY - rect.y)),
          })
        }}
        onPointerDown={start}
        onPointerMove={moving}
        onPointerUp={finish}
        onPointerCancel={() => {
          drag.current = undefined
          position(undefined)
          clear()
        }}
      >
        <div className="process-frame" style={{ minWidth: width * zoom, minHeight: height * zoom }}>
          <div className="process-sizer" style={{ width: width * zoom, height: height * zoom }}>
            <div
              ref={plane}
              className="process-world"
              style={{ height, width, transform: 'scale(' + zoom + ')' }}
            >
              <svg className="process-lines" width={width} height={height}>
                <defs>
                  {['#9fa8bc', '#2878ff', '#fa3454'].map((color, j) => (
                    <marker
                      key={color}
                      markerWidth="9"
                      markerHeight="9"
                      id={token + j}
                      refX="7"
                      refY="4"
                      orient="auto"
                      markerUnits="userSpaceOnUse"
                    >
                      <path d="M0,0 L8,4 0,8Z" fill={color} />
                    </marker>
                  ))}
                </defs>
                {lines.map((l) => {
                  const from = boxes.get(l.from)!,
                    to = boxes.get(l.to)!
                  const picked = edge?.from === l.from && edge.to === l.to
                  const d = bend(from, to)
                  const cycle = invalid.has(l.to) && invalid.has(l.from)
                  const idx = picked ? 1 : cycle ? 2 : 0
                  return (
                    <g
                      data-edge=""
                      key={l.from + '-' + l.to}
                      className={cx('process-edge', picked && 'picked')}
                      onClick={() => {
                        clear()
                        choose(l)
                        select('')
                      }}
                    >
                      <path
                        d={d}
                        fill="none"
                        stroke={['#a0a8bd', '#2878ff', '#fb344b'][idx]}
                        strokeWidth={picked ? 2 : 1.5}
                        markerEnd={'url(#' + token + idx + ')'}
                      />
                      <path d={d} stroke="transparent" strokeWidth="15" fill="none" />
                    </g>
                  )
                })}
                {src && ghost && (
                  <path
                    d={bend(src, { ...ghost, id: 'temp', w: 0, h: 0 })}
                    stroke="#2878ff"
                    strokeWidth="2"
                    fill="none"
                    markerEnd={'url(#' + token + '1)'}
                  />
                )}
              </svg>
              {Array.from(boxes.values()).map(({ x, y, id, w, h }) => {
                const node = nodes.find((n) => n.id === id)
                const label = node?.name || (id === entry ? '开始' : id === exit ? '结束' : '未命名工单')
                const bad = node
                  ? invalid.has(id)
                  : !nodes.some((n) => (id === entry ? n.source : n.sink))
                const blocked = locked.has(id)
                const ticket = issue?.tickets.find((t) => t.id === id)
                const status = ticket && issue ? ticketStatus(issue, ticket) : undefined
                return (
                  <div
                    key={id}
                    data-block={id}
                    style={{ left: x, top: y, width: w, height: h }}
                    className={cx(
                      'process-box',
                      id === selected && 'active',
                      bad && 'bad',
                      !node && 'endpoint',
                      blocked && 'fixed-node',
                      status && 'node-' + status,
                    )}
                  >
                    <button
                      className="process-node"
                      aria-label={'选择节点 ' + label}
                      aria-pressed={id === selected}
                      onClick={(e) => {
                        if (e.detail === 0 && node) {
                          select(id)
                          clear()
                        }
                      }}
                      data-tip={blocked ? status + '的节点不可删除或改动' : label}
                    >
                      {node && (
                        <span className={cx('process-icon', node.check && 'review')}>
                          {node.check ? (
                            <I.User size={15} weight="fill" />
                          ) : (
                            <I.ClipboardText size={16} weight="fill" />
                          )}
                        </span>
                      )}
                      <span className="ell">{label}</span>
                    </button>
                    {node && id === selected && !blocked && (
                      <button
                        className="process-remove"
                        aria-label="删除节点"
                        data-tip="删除节点"
                        onClick={() => remove(id)}
                      >
                        <I.Trash size={14} />
                      </button>
                    )}
                    {id !== exit && (
                      <button
                        className={cx('port port-out', wire === id && 'from')}
                        data-output={id}
                        data-tip="拖动或点选连接到下一个节点"
                        aria-label={'从' + label + '连线'}
                        onClick={(e) => {
                          if (!e.detail) link(wire === id ? '' : id)
                        }}
                      />
                    )}
                    {id !== entry && !blocked && (
                      <button
                        className="port port-in"
                        data-tip="输入口"
                        aria-label={'连接到' + label}
                        onClick={() => wireTo(id)}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
      {menu && (
        <div className="process-menu flyout" style={{ left: menu.x, top: menu.y }}>
          {append(
            undefined,
            point({
              x: menu.x + area.current!.getBoundingClientRect().left,
              y: menu.y + area.current!.getBoundingClientRect().top,
            }),
          ).map(({ label, onClick, icon: Icon, disabled }) => (
            <button key={label} className="menu-item" onClick={onClick} disabled={disabled}>
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="row process-tools g4">
        {edge && (
          <Button
            small
            variant="text"
            icon={I.Trash}
            className="red"
            disabled={locked.has(edge.to)}
            onClick={erase}
          >
            删除连线
          </Button>
        )}
        {wire && (
          <Button small variant="link" onClick={clear}>
            取消连线
          </Button>
        )}
        <IconButton small label="全览" icon={I.Eye} onClick={fit} />
        <IconButton small label="缩小画布" icon={I.MinusCircle} onClick={() => setZoom(zoom - 0.1)} />
        <button className="zoom-label" aria-label="还原大小" onClick={() => setZoom(1)}>
          {Math.round(zoom * 100)}%
        </button>
        <IconButton small label="放大画布" icon={I.PlusCircle} onClick={() => setZoom(zoom + 0.1)} />
        <span className="vline" />
        <IconButton
          small
          label="整理视图"
          icon={I.ShareNetwork}
          onClick={() => {
            update(nodes.map((n) => ({ ...n, x: undefined, y: undefined })))
            setZoom(1)
          }}
        />
      </div>
    </div>
  )
}
