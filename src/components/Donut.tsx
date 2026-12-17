import { useEffect, useRef, type ReactNode } from 'react'
import { arc, pie, type PieArcDatum } from 'd3-shape'
export type Segment = { label: string; value: number; color: string }
export function Donut({
  segments,
  size = 166,
  thickness = 24,
  children,
}: {
  segments: Segment[]
  size?: number
  thickness?: number
  children?: ReactNode
}) {
  const el = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = el.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return
    const scale = Math.max(window.devicePixelRatio || 1, 1)
    canvas.width = canvas.height = size * scale
    context.scale(scale, scale)
    context.translate(size / 2, size / 2)
    const data = segments.some((s) => s.value > 0)
      ? segments.filter((s) => s.value > 0)
      : [{ label: '空', value: 1, color: '#eceff4' }]
    const sectors = pie<Segment>()
      .value((s) => s.value)
      .sort(null)
      .padAngle(data.length > 1 && size > 36 ? 0.012 : 0)(data)
    const render = arc<PieArcDatum<Segment>>()
      .innerRadius(size / 2 - thickness)
      .outerRadius(size / 2)
      .context(context)
    for (const s of sectors) {
      context.beginPath()
      context.fillStyle = s.data.color
      render(s)
      context.fill()
    }
  }, [size, segments, thickness])
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <canvas
        ref={el}
        role="img"
        style={{ width: size, height: size }}
        aria-label={segments.map((s) => s.label + ' ' + s.value).join('，')}
      />
      {children && <div>{children}</div>}
    </div>
  )
}
