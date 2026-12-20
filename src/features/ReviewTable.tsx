import { useRef, useState } from 'react'
import { reviewResults, type Issue, type ReviewRow } from '../domain/types'
import { Button, cx, IconButton, MemberSelect, Modal, Select, Person } from '../components/ui'
import { Description, Editor } from '../components/Description'
import { app } from '../store'
import * as I from '../icons'

const resultOptions = reviewResults.map((value, j) => ({
  value,
  label: value,
  badge: 'review-pill r-' + j,
}))
type Props = {
  issue: Issue
  rows: ReviewRow[]
  record: boolean
  readonly: boolean
  write: (rows: ReviewRow[]) => void
}

function ResultPicker({
  row,
  index,
  change,
  locked,
}: {
  row: ReviewRow
  index: number
  change: (v: Partial<ReviewRow>) => void
  locked: boolean
}) {
  const option = resultOptions.find((o) => o.value === row.result)
  if (locked)
    return option ? (
      <span className={option.badge}>{option.label}</span>
    ) : (
      <span className="muted">—</span>
    )
  return (
    <div className={cx('review-result', option && 'has-value')}>
      <Select<NonNullable<ReviewRow['result']> | ''>
        label={'审核结果 ' + index}
        value={row.result || ''}
        options={resultOptions}
        onChange={(v) => change({ result: v || undefined })}
        minWidth={150}
      />
      {option && (
        <IconButton
          label={'清空审核结果 ' + index}
          icon={I.X}
          onClick={() => change({ result: undefined })}
          small
          size={13}
        />
      )}
    </div>
  )
}

export function ReviewTable({ issue: i, rows, record, readonly, write }: Props) {
  const [expanded, edit] = useState<{ row: string; text: string; locked: boolean }>()
  const scroller = useRef<HTMLDivElement>(null)
  const change = (id: string, patch: Partial<ReviewRow>) =>
    write(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  function add() {
    const id = 'review' + crypto.randomUUID()
    write([...rows, { id, name: '', description: '', owner: i.owner, qa: i.qa }])
    requestAnimationFrame(() => {
      const box = scroller.current
      if (!box) return
      box.scrollTo(0, box.scrollHeight)
      box.querySelector<HTMLInputElement>('tbody tr:last-child input')?.focus({ preventScroll: true })
    })
  }
  return (
    <div className="review-scroll" ref={scroller}>
      <table className={cx('review-table', record && 'recording')} aria-label="反馈记录">
        <colgroup>
          <col style={{ width: 84 }} />
          <col style={{ width: 295 }} />
          <col style={{ width: 295 }} />
          {!record && (
            <>
              <col style={{ width: 150 }} />
              <col style={{ width: 240 }} />
            </>
          )}
          <col style={{ width: 142 }} />
          <col style={{ width: 142 }} />
          {!record && <col style={{ width: 124 }} />}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">序号</th>
            <th scope="col">
              反馈名称 <span className="required">*</span>
            </th>
            <th scope="col">反馈描述</th>
            {!record && (
              <>
                <th scope="col">审核结果</th>
                <th scope="col">审核意见</th>
              </>
            )}
            <th scope="col">缺陷处理人</th>
            <th scope="col">回归验证人</th>
            {!record && <th scope="col">关联缺陷</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, j) => {
            const locked = readonly || !!r.defectId,
              k = j + 1
            const patch = (p: Partial<ReviewRow>) => change(r.id, p)
            return (
              <tr key={r.id}>
                <th scope="row">
                  <span>{k}</span>
                  {!locked && (
                    <IconButton
                      small
                      label={'删除反馈 ' + k}
                      size={15}
                      icon={I.Trash}
                      className="clear-review red"
                      onClick={() => write(rows.filter((item) => item.id !== r.id))}
                    />
                  )}
                </th>
                <td>
                  <input
                    className="review-line"
                    readOnly={locked}
                    aria-label={'反馈名称 ' + k}
                    maxLength={120}
                    placeholder="请填写反馈名称"
                    value={r.name}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </td>
                <td>
                  <div className="row review-copy">
                    <button
                      type="button"
                      className={cx('ell', !r.description && 'muted')}
                      aria-label={'反馈描述 ' + k}
                      onClick={() => edit({ row: r.id, text: r.description, locked })}
                    >
                      {r.description || (locked ? '—' : '请填写反馈描述')}
                    </button>
                    <IconButton
                      small
                      icon={locked || record ? I.ArrowsOut : I.PencilSimple}
                      label={(locked ? '查看' : '编辑') + '反馈描述 ' + k}
                      onClick={() => edit({ row: r.id, text: r.description, locked })}
                    />
                  </div>
                </td>
                {!record && (
                  <>
                    <td className={locked ? 'locked-result' : ''}>
                      <ResultPicker locked={locked} index={k} row={r} change={patch} />
                    </td>
                    <td>
                      <input
                        className="review-line"
                        readOnly={locked}
                        aria-label={'审核意见 ' + k}
                        maxLength={2000}
                        placeholder="请输入审核意见"
                        value={r.note || ''}
                        onChange={(e) => patch({ note: e.target.value })}
                      />
                    </td>
                  </>
                )}
                {(['owner', 'qa'] as const).map((key) => (
                  <td key={key}>
                    {locked ? (
                      <Person id={r[key]} size={26} />
                    ) : (
                      <MemberSelect
                        label={(key === 'owner' ? '缺陷处理人' : '回归验证人') + ' ' + k}
                        value={r[key]}
                        onChange={(v) => patch({ [key]: v })}
                      />
                    )}
                  </td>
                ))}
                {!record && (
                  <td>
                    {r.defectId ? (
                      <button className="link" onClick={() => app().detail(r.defectId)}>
                        {r.defectId}
                      </button>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
        {!readonly && (
          <tfoot>
            <tr>
              <th>
                <IconButton
                  label="添加反馈"
                  icon={I.Plus}
                  size={18}
                  disabled={rows.length >= 60}
                  onClick={add}
                />
              </th>
              <td colSpan={record ? 4 : 7}>{rows.length >= 60 && '已达到 60 条反馈上限'}</td>
            </tr>
          </tfoot>
        )}
      </table>
      {!rows.length && readonly && <div className="pick-empty">暂无反馈记录</div>}
      {expanded && (
        <Modal
          title="反馈描述"
          width={600}
          onClose={() => edit(undefined)}
          footer={
            expanded.locked ? (
              <Button onClick={() => edit(undefined)}>关闭</Button>
            ) : (
              <>
                <Button onClick={() => edit(undefined)}>取消</Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    change(expanded.row, { description: expanded.text })
                    edit(undefined)
                  }}
                >
                  确定
                </Button>
              </>
            )
          }
        >
          <div className="dialog-body">
            {expanded.locked ? (
              <Description value={expanded.text} />
            ) : (
              <Editor
                label="编辑反馈描述"
                value={expanded.text}
                set={(v) => edit({ ...expanded, text: v })}
              />
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
