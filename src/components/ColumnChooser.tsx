import { useState } from 'react'
import { Button, Check, IconButton, Modal, Search, cx } from './ui'
import * as I from '../icons'
import { useReorder } from './OrderHandle'
export type HeaderOption = { id: string; label: string; custom?: boolean }
export function ColumnChooser({
  locked,
  fields,
  value,
  onClose,
  onApply,
}: {
  locked: string[]
  fields: HeaderOption[]
  value: string[]
  onClose: () => void
  onApply: (ids: string[]) => void
}) {
  const [selected, set] = useState(value.filter((id) => fields.some((o) => o.id === id)))
  const [q, search] = useState('')
  const visible = fields.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase()))
  const found = locked.filter((s) => s.includes(q.trim()))
  const { handle, target } = useReorder(selected, set)
  const all = !!visible.length && visible.every((o) => selected.includes(o.id))
  const names = new Map(fields.map((f) => [f.id, f.label]))
  const remove = (id: string) => set(selected.filter((k) => k !== id))
  return (
    <Modal
      width={800}
      className="columns-dialog"
      title="选择表头"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" onClick={() => onApply(selected)}>
            确定
          </Button>
        </>
      }
    >
      <div className="columns-content">
        <div className="columns-pick">
          <Search value={q} set={search} autoFocus />
          <div className="between">
            <span className="secondary">共 {found.length + visible.length} 项</span>
            <Check
              checked={all}
              mixed={!all && !!visible.length && visible.some((o) => selected.includes(o.id))}
              disabled={!visible.length}
              onChange={(on) =>
                set(
                  on
                    ? [...new Set([...selected, ...visible.map((o) => o.id)])]
                    : selected.filter((id) => !visible.some((o) => o.id === id)),
                )
              }
            >
              全选
            </Check>
          </div>
          <div className="columns-pick-scroll">
            {[false, true].map((custom) => {
              const options = visible.filter((f) => !!f.custom === custom)
              const none = !options.length && (custom || !found.length)
              return (
                <section key={String(custom)}>
                  <h4>{custom ? '自定义字段' : '系统字段'}</h4>
                  <div className="columns-options">
                    {!custom &&
                      found.map((s) => (
                        <Check key={s} checked disabled onChange={() => {}}>
                          {s}
                        </Check>
                      ))}
                    {options.map(({ id, label }) => (
                      <Check
                        key={id}
                        checked={selected.includes(id)}
                        onChange={(on) => (on ? set([...selected, id]) : remove(id))}
                      >
                        <span className="ell" data-tip={label}>
                          {label}
                        </span>
                      </Check>
                    ))}
                  </div>
                  {none && <p>暂无符合搜索条件的字段</p>}
                </section>
              )
            })}
          </div>
        </div>
        <div className="columns-result">
          <p className="secondary">
            已选 <span className="blue">{locked.length + selected.length}</span> 项
          </p>
          <div data-order-list className="columns-picked">
            {locked.map((s) => (
              <div key={s} className="row locked-column">
                <I.DotsSixVertical size={14} />
                {s}
              </div>
            ))}
            {selected.map((id, i) => (
              <div key={id} className={cx('row', 'column-change')} {...target(i)}>
                {handle(i, names.get(id)!)}
                <span data-tip={names.get(id)} className="ell grow">
                  {names.get(id)}
                </span>
                <IconButton label={'移除列 ' + names.get(id)} small onClick={() => remove(id)}>
                  <I.XCircle weight="fill" size={17} />
                </IconButton>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  )
}
