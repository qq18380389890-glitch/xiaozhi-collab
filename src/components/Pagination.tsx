import { useState } from 'react'
import { Select, IconButton, Input, cx } from './ui'
import * as I from '../icons'
export function Pagination({
  total,
  limit,
  page,
  go,
  resize,
}: {
  total: number
  limit: number
  page: number
  go: (p: number) => void
  resize: (n: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / limit))
  const [target, set] = useState('')
  const visible = Array.from({ length: pages }, (_, k) => k + 1).filter(
    (p) =>
      pages < 7 ||
      p === 1 ||
      p === pages ||
      Math.abs(p - page) <= 1 ||
      (page <= 3 && p <= 4) ||
      (page >= pages - 2 && p >= pages - 3),
  )
  const byPage = (p: number) => go(Math.max(1, Math.min(pages, p)))
  const jump = () => {
    if (target) byPage(Number(target))
    set('')
  }
  return (
    <nav className="pager wrap" aria-label="翻页">
      共 {total} 条
      <Select
        label="每页条数"
        value={String(limit)}
        options={[10, 20, 50, 100].map((n) => ({ value: String(n), label: n + '个/页' }))}
        onChange={(v) => {
          resize(Number(v))
          go(1)
        }}
      />
      <div className="row page-buttons">
        <IconButton
          small
          icon={I.CaretLeft}
          label="上一页"
          disabled={page <= 1}
          onClick={() => byPage(page - 1)}
        />
        {visible.map((n, j) => (
          <span className="row" key={n}>
            {j > 0 && n - visible[j - 1] > 1 && <span>...</span>}
            <button
              type="button"
              aria-label={'第' + n + '页'}
              className={cx('page-number', n === page && 'active')}
              aria-current={n === page ? 'page' : undefined}
              onClick={() => byPage(n)}
            >
              {n}
            </button>
          </span>
        ))}
        <IconButton
          small
          icon={I.CaretRight}
          label="下一页"
          disabled={page >= pages}
          onClick={() => byPage(page + 1)}
        />
      </div>
      <label className="row">
        前往
        <Input
          inputMode="numeric"
          aria-label="跳转页数"
          value={target}
          onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 5))}
          onBlur={jump}
          onKeyDown={(e) => {
            if (e.key === 'Enter') jump()
            if (e.key === 'Escape') set('')
          }}
        />
        页
      </label>
    </nav>
  )
}
