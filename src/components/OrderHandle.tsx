import { useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { DotsSixVertical } from '../icons'
import { moveItem } from '../domain/views'

/** Drag by the grip or use the arrow keys while it is focused. */
export function useReorder<T>(rows: T[], set: (r: T[]) => void) {
  const drag = useRef<number>(-1)
  const [over, mark] = useState(-1)
  function clear() {
    drag.current = -1
    mark(-1)
  }
  function move(a: number, b: number) {
    if (a !== b && a >= 0 && b >= 0 && b < rows.length) set(moveItem(rows, a, b))
    clear()
  }
  function handle(i: number, label: string) {
    return (
      <button
        type="button"
        draggable
        className="order-handle"
        aria-label={'调整顺序 ' + label}
        data-tip="拖动或按 ↑ ↓ 调整顺序"
        onDragStart={(e: DragEvent) => {
          drag.current = i
          e.dataTransfer.setData('text/plain', String(i))
          e.dataTransfer.effectAllowed = 'move'
        }}
        onDragEnd={clear}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const next = i + (e.key === 'ArrowDown' ? 1 : -1)
            const box = e.currentTarget.closest('[data-order-list]')
            move(i, next)
            requestAnimationFrame(() =>
              box?.querySelectorAll<HTMLElement>('.order-handle')[next]?.focus(),
            )
          }
        }}
      >
        <DotsSixVertical size={15} weight="bold" />
      </button>
    )
  }
  function target(i: number) {
    return {
      'data-over': i === over || undefined,
      onDragOver: (e: DragEvent) => {
        if (drag.current < 0) return
        e.preventDefault()
        mark(i)
      },
      onDrop: (e: DragEvent) => {
        if (drag.current < 0) return
        e.preventDefault()
        move(drag.current, i)
      },
    }
  }
  return { handle, target }
}
