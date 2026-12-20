import { useState } from 'react'
import { app, useApp, useData } from '../store'
import type { Issue } from '../domain/types'
import { verName } from '../domain/utils'
import { Button, Input, Modal } from './ui'

/** Single, explicit confirmation for the demo administrator. Finished scopes stay closed. */
export function VersionReason({
  issue,
  target,
  close,
}: {
  issue: Issue
  target: string
  close: () => void
}) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const [reason, set] = useState('')
  const from = w.versions.find((v) => v.id === issue.version),
    to = w.versions.find((v) => v.id === target)
  const blocked = [from, to].find((v) => v?.status === '已完成')
  const notes = [
    from?.lockOut ? '原版本目前处于锁定移出状态，请结合实际情况填写移出原因' : '',
    to?.lockIn ? '目标版本目前处于锁定移入状态，请结合实际情况填写移入原因' : '',
  ].filter(Boolean)
  async function save() {
    if (!reason.trim() || blocked) return
    if (
      await app().send(
        {
          type: 'patch',
          ids: [issue.id],
          patch: { version: target },
          reason: reason.trim(),
          confirmScope: !!notes.length,
        },
        '所属版本已变更',
      )
    )
      close()
  }
  return (
    <Modal
      width={560}
      title="版本变更原因"
      className="standard-modal"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button variant="primary" disabled={!reason.trim() || !!blocked} busy={pending} onClick={save}>
            确认
          </Button>
        </>
      }
    >
      <div className="dialog-body col g16">
        {blocked ? (
          <div role="alert" className="form-alert">
            「{blocked.name}」已完成，版本范围已锁定，无法变更。
          </div>
        ) : (
          <>
            <div>
              {notes.length ? (
                <>
                  本次变更版本的操作，由于以下情况，需要填写变更原因：
                  {notes.map((s, j) => (
                    <div key={s}>
                      {j + 1}、{s}
                    </div>
                  ))}
                </>
              ) : (
                <>
                  将「{issue.id}」从「{verName(w, issue.version)}」移至「{verName(w, target)}
                  」，请填写变更原因。
                </>
              )}
            </div>
            <Input
              aria-label="版本变更原因"
              data-autofocus
              placeholder="请输入"
              value={reason}
              maxLength={300}
              onChange={(e) => set(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) void save()
              }}
            />
          </>
        )}
      </div>
    </Modal>
  )
}
