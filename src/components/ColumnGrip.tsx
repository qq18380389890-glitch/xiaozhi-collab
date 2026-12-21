import { useRef, useState } from 'react'

const min = 86
const max = 800
const bound = (width: number) => Math.min(max, Math.max(min, Math.round(width)))

type Props = {
  label: string
  width: number
  set: (width?: number) => void
}

export function ColumnGrip({ label, width, set }: Props) {
  const drag = useRef<{ x: number; width: number } | null>(null)
  const [delta, move] = useState<number>()
  function cancel() {
    drag.current = null
    move(undefined)
  }
  return (
    <span
      className={delta === undefined ? 'col-grip' : 'col-grip grabbing'}
      role="separator"
      aria-orientation="vertical"
      aria-label={'调整' + label + '列宽'}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuetext={width + ' 像素'}
      data-tip="拖动调整列宽，双击恢复。可用方向键调整，按 Home 恢复"
      tabIndex={0}
      onDoubleClick={() => set()}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        const current = e.currentTarget.parentElement?.getBoundingClientRect().width || width
        drag.current = { x: e.clientX, width: current }
        e.currentTarget.setPointerCapture(e.pointerId)
        move(0)
      }}
      onPointerMove={(e) => {
        const start = drag.current
        if (start) move(bound(start.width + e.clientX - start.x) - start.width)
      }}
      onPointerUp={(e) => {
        const start = drag.current
        if (start && e.clientX !== start.x) set(bound(start.width + e.clientX - start.x))
        cancel()
      }}
      onLostPointerCapture={cancel}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && drag.current) {
          e.stopPropagation()
          cancel()
          return
        }
        if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) return
        e.preventDefault()
        if (e.key === 'Home') set()
        else {
          const current = e.currentTarget.parentElement?.getBoundingClientRect().width || width
          set(bound(current + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 16)))
        }
      }}
    >
      <i style={{ transform: 'translateX(' + (delta || 0) + 'px)' }} />
    </span>
  )
}
