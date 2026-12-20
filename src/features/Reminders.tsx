import { useState } from 'react'
import type { Issue } from '../domain/types'
import { who } from '../domain/utils'
import { app, toHash, useData } from '../store'
import { Button, Check, Modal, cx } from '../components/ui'

const parts = ['编号', '名称', '链接']
const targets = {
  负责人: 'owner',
  责任PM: 'pm',
  跟进QA: 'qa',
  缺陷处理负责人: 'owner',
  回归验证负责人: 'qa',
} as const
const taskRoles = ['负责人', '责任PM'] as const
const bugRoles = ['跟进QA', '缺陷处理负责人', '回归验证负责人'] as const
function toggle(items: string[], v: string) {
  return items.includes(v) ? items.filter((x) => x !== v) : [...items, v]
}
function ShareOptions({
  name,
  items,
  chosen,
  select,
}: {
  name: string
  items: readonly string[]
  chosen: string[]
  select: (v: string[]) => void
}) {
  return (
    <div className="row reminder-options" role="group" aria-label={name}>
      <b>{name}：</b>
      {items.map((opt) => (
        <Check key={opt} checked={chosen.includes(opt)} onChange={() => select(toggle(chosen, opt))}>
          {opt}
        </Check>
      ))}
    </div>
  )
}
export default function Reminders({ rows, close }: { rows: Issue[]; close: () => void }) {
  const w = useData(),
    bugs = rows[0].kind === '缺陷'
  const roles = bugs ? bugRoles : taskRoles
  const [to, recipients] = useState<string[]>([roles[0]])
  const [fields, choose] = useState(bugs ? parts.slice(0, 2) : parts)
  const [removed, skip] = useState<string[]>([]),
    [fallback, show] = useState('')
  const entries = rows.map((i) => {
    const link = toHash({ area: bugs ? '缺陷' : '任务', id: i.id })
    const url =
      location.protocol === 'file:'
        ? link
        : location.origin +
          location.pathname +
          (new URLSearchParams(location.search).get('mode') === 'local' ? '?mode=local' : '') +
          link
    const text = [fields.includes('编号') ? i.id : '', fields.includes('名称') ? i.title : '']
      .filter(Boolean)
      .join(' ')
    const href = fields.includes('链接') ? url : ''
    const mentions = [...new Set(roles.filter((k) => to.includes(k)).map((k) => i[targets[k]]))]
      .map((id) => '@' + who(w, id))
      .join(' ')
    return { id: i.id, text, href, mentions, excluded: removed.includes(i.id) }
  })
  const active = entries.filter((e) => !e.excluded)
  const preview = active.map((e) => [e.text, e.href, e.mentions].filter(Boolean).join(' ')).join('\n')
  async function copy() {
    try {
      await navigator.clipboard.writeText(preview)
      app().notify('已复制到剪贴板')
    } catch {
      show(preview)
    }
  }
  return (
    <Modal
      title="批量提醒"
      className="reminders dialog-wide"
      onClose={close}
      footer={
        <>
          <span className="secondary grow" aria-live="polite">
            共计提醒条数：{active.length}条
          </span>
          <Button onClick={close}>取消</Button>
          <Button
            variant="primary"
            disabled={!active.length || !fields.length || !to.length}
            onClick={copy}
          >
            复制到剪贴板
          </Button>
        </>
      }
    >
      <div className="reminders-body">
        <h3>提醒设置</h3>
        <div className="row reminder-settings">
          <ShareOptions name="提醒内容" items={parts} chosen={fields} select={choose} />
          <ShareOptions name="提醒对象" items={roles} chosen={to} select={recipients} />
        </div>
        <h3>提醒内容预览</h3>
        <div className="grid-box reminder-table">
          <table className="grid" aria-label="提醒内容预览">
            <colgroup>
              <col />
              <col className="col-mentions" />
              <col style={{ width: 80 }} />
            </colgroup>
            <thead>
              <tr>
                <th>提醒内容</th>
                <th>提醒对象</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(({ id, text, href, mentions, excluded }) => (
                <tr key={id} className={cx(excluded && 'excluded')}>
                  <td>
                    <div className="cell" data-tip={text + ' ' + href}>
                      {text}
                      {href && <span className="blue"> {href}</span>}
                    </div>
                  </td>
                  <td className="blue">
                    <div className="cell" data-tip={mentions}>
                      {mentions}
                    </div>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={excluded ? 'blue' : 'danger'}
                      aria-label={(excluded ? '恢复 ' : '移除 ') + id}
                      onClick={() => skip(toggle(removed, id))}
                    >
                      {excluded ? '恢复' : '移除'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {fallback && (
        <Modal
          title="复制提醒内容"
          width={560}
          onClose={() => show('')}
          footer={
            <Button variant="primary" onClick={() => show('')}>
              完成
            </Button>
          }
        >
          <div className="dialog-body col g12">
            <span>当前浏览器限制了剪贴板访问，请复制下方选中的内容。</span>
            <textarea
              aria-label="待复制提醒"
              data-autofocus
              rows={8}
              readOnly
              value={fallback}
              onFocus={(e) => e.currentTarget.select()}
            />
          </div>
        </Modal>
      )}
    </Modal>
  )
}
