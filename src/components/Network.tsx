import { useId, useRef, useState, type ReactNode } from 'react'
import type { Issue } from '../domain/types'
import { who } from '../domain/utils'
import { useData } from '../store'
import { cx, IconButton, Modal } from './ui'
import * as I from '../icons'

export type ChartNode = {
  id: string
  label: string
  note?: string
  state?: string
  check?: boolean
  after: string[]
  back?: string
  flag?: number
  disabled?: boolean
  tools?: ReactNode
}
type Point = { x: number; y: number; w: number; h: number }
export function graphColumns(nodes: Pick<ChartNode, 'id' | 'after'>[]) {
  const ranks: number[] = []
  const prior = nodes.map((x) =>
    x.after.map((id) => nodes.findIndex((n) => n.id === id)).filter((index) => index >= 0),
  )
  function depth(index: number): number {
    if (ranks[index] !== undefined) return ranks[index]
    // Defensive fallback for old drafts, validated before persistence.
    ranks[index] = 0
    return (ranks[index] = 1 + Math.max(-1, ...prior[index].map(depth)))
  }
  nodes.forEach((_, k) => depth(k))
  const columns = Array.from({ length: Math.max(0, ...ranks) + 1 }, (_, level) =>
    ranks.flatMap((r, k) => (level === r ? [k] : [])),
  )
  return { prior, columns }
}
function arrange(nodes: ChartNode[], card: number, caps: boolean) {
  const { prior, columns } = graphColumns(nodes)
  const h = 52,
    gap = caps ? 64 : 56,
    pitch = 66,
    cap = caps ? 112 : 0
  const height = Math.max(1, ...columns.map((c) => c.length)) * pitch + 20
  const width = (card + gap) * columns.length - gap + 2 * cap
  const pos: Point[] = Array(nodes.length)
  columns.forEach((column, j) =>
    column.forEach((index, k) => {
      const mid = (k - (column.length - 1) / 2) * pitch + height / 2
      pos[index] = { x: cap + j * (card + gap), y: mid - h / 2, w: card, h }
    }),
  )
  const start = { x: 0, y: height / 2 - 24, w: 48, h: 48 }
  const end = { ...start, x: width - 48 }
  const edges: { a: Point; b: Point; back?: boolean }[] = []
  prior.forEach((sources, k) => {
    if (!sources.length && caps) edges.push({ a: start, b: pos[k] })
    for (const j of sources) edges.push({ a: pos[j], b: pos[k] })
    if (caps && !prior.some((ps) => ps.includes(k))) edges.push({ a: pos[k], b: end })
    const target = nodes.findIndex((n) => n.id === nodes[k].back)
    if (target >= 0) edges.push({ a: pos[k], b: pos[target], back: true })
  })
  return { width, height, pos, start, end, edges }
}
function path(a: Point, b: Point, back = false) {
  if (back) {
    const x = a.x + a.w / 2,
      y = b.x + b.w / 2,
      level = Math.min(a.y, b.y) - 11
    return 'M' + x + ' ' + a.y + 'V' + level + 'H' + y + 'V' + (b.y - 2)
  }
  const x = a.x + a.w,
    y = a.y + a.h / 2,
    u = b.x - 2,
    v = b.y + b.h / 2
  const mid = (x + u) / 2,
    s = Math.sign(v - y)
  if (!s) return 'M' + x + ' ' + y + 'H' + u
  return (
    'M' +
    x +
    ' ' +
    y +
    'H' +
    (mid - 7) +
    'Q' +
    mid +
    ' ' +
    y +
    ' ' +
    mid +
    ' ' +
    (y + 7 * s) +
    'V' +
    (v - 7 * s) +
    'Q' +
    mid +
    ' ' +
    v +
    ' ' +
    (mid + 7) +
    ' ' +
    v +
    'H' +
    u
  )
}
export function Graph({
  nodes,
  onSelect,
  selected,
  zoom = 1,
  card = 154,
  caps = true,
  dashed = false,
}: {
  nodes: ChartNode[]
  onSelect: (id: string) => void
  selected?: string
  zoom?: number
  card?: number
  caps?: boolean
  dashed?: boolean
}) {
  const key = useId().replaceAll(':', '')
  const { width, height, pos, start, end, edges } = arrange(nodes, card, caps)
  const xy = ({ x, y, w, h }: Point) => ({ left: x, top: y, width: w, height: h })
  return (
    <div className="flow-center" style={{ minWidth: width * zoom + 64, minHeight: height * zoom + 22 }}>
      <div className="node-graph" style={{ width, height, transform: 'scale(' + zoom + ')' }}>
        <svg width={width} height={height} aria-hidden>
          <defs>
            {['#959eb6', '#fa3454'].map((color, j) => (
              <marker
                key={j}
                id={key + j}
                markerWidth="8"
                markerHeight="8"
                refX="6"
                refY="4"
                orient="auto"
                markerUnits="userSpaceOnUse"
              >
                <path d="M0 0 L7 4 L0 8Z" fill={color} />
              </marker>
            ))}
          </defs>
          {edges.map(({ a, b, back }, idx) => (
            <path
              key={idx}
              d={path(a, b, back)}
              fill="none"
              markerEnd={'url(#' + key + (back ? 1 : 0) + ')'}
              stroke={back ? '#fa3454' : '#a2a8bd'}
              strokeDasharray={dashed || back ? '4 4' : undefined}
            />
          ))}
        </svg>
        {caps && (
          <>
            <span className="flow-cap" style={xy(start)}>
              开始
            </span>
            <span className="flow-cap" style={xy(end)}>
              结束
            </span>
          </>
        )}
        {nodes.map((n, k) => (
          <div
            className={cx('node-wrap', n.state && 'node-' + n.state, n.disabled && 'draft-removed')}
            key={n.id}
            style={xy(pos[k])}
          >
            <button
              type="button"
              disabled={n.disabled}
              onClick={() => onSelect(n.id)}
              aria-pressed={selected === n.id}
              className={cx('flow-card', n.state && 'node-' + n.state)}
              data-tip={[n.label, n.note, n.state].filter(Boolean).join(' · ')}
            >
              <span className="ell">{n.label}</span>
              {n.note && <small className="ell secondary">{n.note}</small>}
              {n.check && <span className="flow-audit">审</span>}
              {!!n.flag && <span className="flow-return">{n.flag}</span>}
            </button>
            {n.tools}
          </div>
        ))}
      </div>
    </div>
  )
}
export function StateLegend() {
  return (
    <div className="row state-legend">
      {['未激活', '待启动', '进行中', '已完成', '打回单'].map((state) => (
        <span key={state} className={'row g4 node-' + state}>
          <i />
          {state}
        </span>
      ))}
    </div>
  )
}
export function Network({
  childrenIssues,
  onSelect,
}: {
  childrenIssues: Issue[]
  onSelect: (id: string) => void
}) {
  const w = useData()
  const nodes = childrenIssues.map((x) => ({
    id: x.id,
    label: x.title,
    note: who(w, x.owner),
    state: x.status,
    after: x.predecessors || [],
  }))
  // Keep connected work grouped together before isolated items in the first column.
  const ids = new Set(nodes.map((node) => node.id))
  const connected = new Set<string>()
  for (const node of nodes)
    for (const id of node.after)
      if (ids.has(id)) {
        connected.add(node.id)
        connected.add(id)
      }
  nodes.sort((a, b) => Number(connected.has(b.id)) - Number(connected.has(a.id)))
  return <DependencyMap nodes={nodes} onSelect={onSelect} />
}
export function DependencyMap({
  nodes,
  onSelect,
  large = false,
  draft = false,
  workflow = false,
  selected,
}: {
  nodes: ChartNode[]
  onSelect: (id: string) => void
  large?: boolean
  draft?: boolean
  workflow?: boolean
  selected?: string
}) {
  const [open, max] = useState(false)
  const view = useRef<HTMLDivElement>(null)
  const drag = useRef<{ left: number; top: number } | undefined>(undefined)
  return (
    <div className={cx('flow flow-detail dependency', draft && 'draft-map', large && 'flow-large')}>
      <div className="row flow-bar">
        {!draft && <StateLegend />}
        <div className="flow-instruct row">
          <kbd>空格</kbd>+
          <kbd>
            <I.Mouse size={16} />
          </kbd>
          按住空格可拖动画板
        </div>
        {!large && (
          <IconButton
            className="push"
            icon={I.CornersOut}
            label={workflow ? '放大工作流程' : '放大依赖图'}
            small
            onClick={() => max(true)}
          />
        )}
      </div>
      <div
        className="flow-pane"
        tabIndex={0}
        aria-label={workflow ? '工作流程' : '子任务依赖图'}
        role="region"
        ref={view}
        onPointerDown={(e) => {
          if (e.pointerType === 'touch' || (e.target as HTMLElement).closest('button')) return
          const el = e.currentTarget
          el.setPointerCapture(e.pointerId)
          drag.current = { left: el.scrollLeft + e.clientX, top: el.scrollTop + e.clientY }
        }}
        onPointerMove={(e) => {
          if (drag.current)
            e.currentTarget.scrollTo(drag.current.left - e.clientX, drag.current.top - e.clientY)
        }}
        onLostPointerCapture={() => {
          drag.current = undefined
        }}
      >
        <Graph
          selected={selected}
          card={draft || workflow ? 120 : 180}
          nodes={nodes}
          caps={workflow}
          dashed={!workflow}
          onSelect={onSelect}
        />
      </div>
      {open && (
        <Modal
          className="flow-max"
          title={workflow ? '工作流程' : '子任务依赖图'}
          onClose={() => max(false)}
        >
          <DependencyMap
            large
            draft={draft}
            workflow={workflow}
            selected={selected}
            nodes={nodes}
            onSelect={(id) => {
              max(false)
              onSelect(id)
            }}
          />
        </Modal>
      )}
    </div>
  )
}
