import { Fragment, type CSSProperties, type ReactNode } from 'react'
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
}) {
  const cols = columns.filter((c) => !c.hide)
  const widths = cols.map((c) => c.size)
  const endWidth = cols.find((c) => c.frozen === 'end')?.size ?? 0
  const min = widths.reduce((a, b) => a + b, 0)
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
      className: cx(
        'cell-' + c.key,
        c.frozen && 'freeze-' + c.frozen,
        c.frozen === 'start' && cols[idx + 1]?.frozen !== 'start' && 'freeze-last',
      ),
    }
  }
  return (
    <div
      className={cx('grid-box', className, small && 'grid-sm')}
      style={{ '--grid-end': endWidth + 'px' } as CSSProperties}
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table
        aria-label={label}
        className="grid"
        style={{ minWidth: 'calc(' + min + 'px - var(--grid-tighten, 0px))' }}
      >
        <colgroup>
          {cols.map((c) => (
            <col
              key={c.key}
              className={'col-' + c.key}
              style={{ width: c === flex ? 'auto' : c.size }}
            />
          ))}
        </colgroup>
        <thead>
          <tr>
            {cols.map((c, j) => (
              <th scope="col" key={c.key} {...props(c, j)}>
                <div className="cell">{c.label}</div>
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
