import { ColumnGrip } from './ColumnGrip'
import { Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import { cx, Empty } from './ui'
export type Column<T> = {
  key: string
  label: ReactNode
  size: number
  render: (row: T) => ReactNode
  frozen?: 'start' | 'end'
  align?: 'left' | 'center' | 'right'
  hide?: boolean
  flex?: boolean
}
export function Grid<T>({
  rows,
  columns,
  rowKey,
  empty,
  rowClass,
  rowDetails,
  onRow,
  className,
  label,
  small = false,
  resizable = false,
}: {
  rows: T[]
  columns: Column<T>[]
  rowKey: (r: T) => string
  empty?: ReactNode
  rowClass?: (r: T) => string
  rowDetails?: (r: T) => ReactNode
  onRow?: (r: T) => void
  className?: string
  label: string
  small?: boolean
  resizable?: boolean
}) {
  const cols = columns.filter((c) => !c.hide)
  const [sizes, resize] = useState<Record<string, number | undefined>>({})
  const defaults = cols.map((c) => (resizable && !c.frozen ? Math.max(86, c.size) : c.size))
  const widths = cols.map((c, j) => sizes[c.key] ?? defaults[j])
  const endWidth = cols.find((c) => c.frozen === 'end')?.size ?? 0
  const min = widths.reduce((a, b) => a + b, 0)
  // A drag must move the chosen edge, even when the name column fills spare space.
  // Preserve that space and keep the action column pinned to the right.
  const delta = min - defaults.reduce((a, b) => a + b, 0)
  const minimum = min + 'px - var(--grid-tighten, 0px)'
  const gap: Column<T> = { key: 'width-gap', label: null, render: () => null, size: 0 }
  if (delta < 0) {
    const at = cols.length - (endWidth ? 1 : 0)
    cols.splice(at, 0, gap)
    widths.splice(at, 0, 0)
  }
  const flex =
    cols.find((c) => c.flex) ||
    cols.find(
      (c) => !c.frozen && c.size === Math.max(...cols.filter((x) => !x.frozen).map((x) => x.size)),
    )
  function props(c: Column<T>, idx: number) {
    const style: CSSProperties = { textAlign: c.align }
    if (c.frozen === 'start') style.left = widths.slice(0, idx).reduce((a, b) => a + b, 0)
    if (c.frozen === 'end') style.right = 0
    return {
      style,
      'aria-hidden': c === gap || undefined,
      className: cx(
        'cell-' + c.key,
        c.frozen && 'freeze-' + c.frozen,
        c.frozen === 'start' && cols[idx + 1]?.frozen !== 'start' && 'freeze-last',
      ),
    }
  }
  return (
    <div
      className={cx('grid-box', className, small && 'grid-sm', resizable && 'resizable-grid')}
      style={{ '--grid-end': endWidth + 'px' } as CSSProperties}
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table
        aria-label={label}
        className={cx('grid', !!sizes.node && 'has-node-size')}
        style={{
          minWidth: delta > 0 ? 'max(100% + ' + delta + 'px, ' + minimum + ')' : 'calc(' + minimum + ')',
        }}
      >
        <colgroup>
          {cols.map((c, j) => (
            <col
              key={c.key}
              className={'col-' + c.key}
              style={{
                width:
                  c === gap
                    ? 'clamp(0px, 100cqw - (' + minimum + '), ' + -delta + 'px)'
                    : c === flex
                      ? 'auto'
                      : widths[j],
              }}
            />
          ))}
        </colgroup>
        <thead>
          <tr>
            {cols.map((c, j) => (
              <th scope="col" key={c.key} {...props(c, j)}>
                <div className="cell">{c.label}</div>
                {resizable && typeof c.label === 'string' && !c.frozen && c !== flex && (
                  <ColumnGrip
                    label={c.label}
                    width={widths[j]}
                    set={(v) => resize((old) => ({ ...old, [c.key]: v }))}
                  />
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const detail = rowDetails?.(r)
            return (
              <Fragment key={rowKey(r)}>
                <tr
                  className={rowClass?.(r)}
                  onDoubleClick={
                    onRow
                      ? (e) => {
                          if (
                            !(e.target as Element).closest(
                              'button,input,a,select,label,textarea,[data-edit]',
                            )
                          )
                            onRow(r)
                        }
                      : undefined
                  }
                >
                  {cols.map((c, j) => (
                    <td key={c.key} {...props(c, j)}>
                      <div className="cell">{c.render(r)}</div>
                    </td>
                  ))}
                </tr>
                {detail && (
                  <tr className="grid-detail">
                    <td colSpan={cols.length}>{detail}</td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
      {!rows.length && (empty ?? <Empty />)}
    </div>
  )
}
