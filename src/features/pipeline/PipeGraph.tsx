import { useRef, type CSSProperties } from 'react'
import { graphColumns } from '../../components/Network'
import type { WorkNode } from '../../domain/types'

const pitch = 52,
  gap = 48,
  capWidth = 50
type Point = { left: number; top: number; width: number }

function layout(nodes: WorkNode[]) {
  const { prior, columns } = graphColumns(nodes)
  const height = Math.max(...columns.map((c) => c.length), 1) * pitch
  const start = { left: 16, top: height / 2 - 14, width: capWidth }
  let x = start.left + capWidth + gap
  const points: Point[] = []
  for (const col of columns) {
    // One shared width per column. Short labels stay compact and long titles retain a tooltip.
    const width = Math.min(
      156,
      Math.max(
        80,
        ...col.map((k) =>
          Array.from(nodes[k].name).reduce((w, c) => w + (c.charCodeAt(0) <= 255 ? 7 : 12), 26),
        ),
      ),
    )
    col.forEach((k, r) => {
      points[k] = { left: x, top: (height - col.length * pitch) / 2 + r * pitch + 12, width }
    })
    x += width + gap
  }
  const end = { ...start, left: x }
  const lines: string[] = []
  function connect(a: Point, b: Point) {
    const from = a.left + a.width,
      to = b.left,
      y = a.top + 14,
      z = b.top + 14,
      mid = (from + to) / 2
    lines.push('M' + from + ' ' + y + ' C' + mid + ' ' + y + ' ' + mid + ' ' + z + ' ' + to + ' ' + z)
  }
  const feeds = new Set(prior.flat())
  prior.forEach((sources, index) => {
    if (!sources.length) connect(start, points[index])
    sources.forEach((k) => connect(points[k], points[index]))
    if (!feeds.has(index)) connect(points[index], end)
  })
  return { height, width: end.left + end.width + 16, points, lines, start, end }
}

export function PipeGraph({
  nodes,
  selected,
  onSelect,
}: {
  nodes: WorkNode[]
  selected?: string
  onSelect: (id: string) => void
}) {
  const drag = useRef<{ left: number; top: number } | undefined>(undefined)
  const { width, height, points, lines, start, end } = layout(nodes)
  return (
    <div
      className="bp-graph with-scroll"
      tabIndex={0}
      role="region"
      aria-label="工作流程预览"
      onPointerDown={(e) => {
        if (e.pointerType === 'touch' || e.button !== 0 || (e.target as Element).closest('button'))
          return
        const b = e.currentTarget
        b.setPointerCapture(e.pointerId)
        drag.current = { left: b.scrollLeft + e.clientX, top: b.scrollTop + e.clientY }
      }}
      onPointerMove={(e) => {
        if (drag.current)
          e.currentTarget.scrollTo(drag.current.left - e.clientX, drag.current.top - e.clientY)
      }}
      onLostPointerCapture={() => {
        drag.current = undefined
      }}
    >
      <div
        className="bp-graph-canvas"
        style={{ width, height, '--graph-height': height + 'px' } as CSSProperties}
      >
        <svg aria-hidden width={width} height={height}>
          <path d={lines.join(' ')} />
        </svg>
        <span style={start}>开始</span>
        {nodes.map((node, k) => (
          <button
            type="button"
            key={node.id}
            style={points[k]}
            onClick={() => onSelect(node.id)}
            data-tip={node.name + (node.check ? ' · 审核单' : '')}
            aria-pressed={selected === node.id}
          >
            <span className="ell">{node.name}</span>
          </button>
        ))}
        <span style={end}>结束</span>
      </div>
    </div>
  )
}
