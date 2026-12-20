import { useState, type ReactElement } from 'react'
import { app, useApp, useData } from '../store'
import { directory, memberRoles, memberTeams, memberUid, roleNames } from '../domain/access'
import type { Member, Role } from '../domain/types'
import { Avatar, Button, Check, cx, Empty, IconButton, Modal, Popover, Search } from './ui'
import * as I from '../icons'

function Contact({ person: m }: { person: Member }) {
  return (
    <>
      <Avatar id={m.id} size={32} portrait={m.avatar} />
      <span className="col grow">
        <span className="ell">{m.name}</span>
        <small className="secondary ell">
          {m.dept} · {m.group}
        </small>
      </span>
    </>
  )
}
export function AddMembers({
  role,
  team,
  close,
  create,
}: {
  role?: Role
  team?: string
  close: () => void
  create?: () => void
}) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const [selected, select] = useState<string[]>([]),
    [channels, expand] = useState(false),
    [q, search] = useState('')
  const members =
    role || team
      ? w.members.filter(
          (m) =>
            !m.removed &&
            !(role && memberRoles(m).includes(role)) &&
            !(team && memberTeams(m).includes(team)),
        )
      : directory(w)
  const list = members.filter((m) =>
    [m.name, m.dept, m.group, memberUid(m)].some((k) => k.includes(q.trim())),
  )
  const groups = [...new Set(list.map((m) => m.group))]
  const chosen = selected.flatMap((id) => members.filter((m) => id === m.id))
  function toggle(ids: string[], add: boolean) {
    select(add ? [...new Set([...selected, ...ids])] : selected.filter((id) => !ids.includes(id)))
  }
  async function save() {
    if (!selected.length || pending) return
    const done = await app().send(
      role || team
        ? { type: 'membership', ids: selected, role, team }
        : { type: 'addDirectory', ids: selected },
      '成员添加成功',
    )
    if (done) close()
  }
  return (
    <Modal
      width={500}
      title="添加成员"
      className={cx('directory-modal', role && 'in-role')}
      onClose={close}
      top={role ? <small>仅能添加“用户组-全部成员”中的成员</small> : undefined}
      footer={
        <>
          {create && !team && (
            <Button variant="link" small className="add-fictional" onClick={create}>
              新建演示成员
            </Button>
          )}
          <Button onClick={close}>取消</Button>
          <Button disabled={!selected.length} variant="primary" busy={pending} onClick={save}>
            确认
          </Button>
        </>
      }
    >
      <div className="directory-body">
        <div className="directory-left">
          <Search placeholder="搜索" value={q} set={search} />
          {!role && (
            <button
              type="button"
              aria-expanded={channels}
              className="directory-channel row"
              onClick={() => expand(!channels)}
            >
              <I.Compass size={18} color="var(--blue)" />
              按项目频道
              <I.CaretRight size={12} className="push" />
            </button>
          )}
          <div className="directory-list">
            {channels &&
              groups.map((group) => {
                const ids = list.filter((m) => m.group === group).map((m) => m.id)
                const some = ids.some((id) => selected.includes(id)),
                  all = ids.every((id) => selected.includes(id))
                return (
                  <div className="directory-person row" key={group}>
                    <Check
                      label={'选择频道 ' + group}
                      mixed={some && !all}
                      checked={all}
                      onChange={(v) => toggle(ids, v)}
                    >
                      {group}（{ids.length}）
                    </Check>
                  </div>
                )
              })}
            <small>{role ? '全部成员' : '成员'}</small>
            {list.map((m) => (
              <Check
                label={'添加 ' + m.name}
                checked={selected.includes(m.id)}
                onChange={(v) => toggle([m.id], v)}
                key={m.id}
              >
                <Contact person={m} />
              </Check>
            ))}
            {!list.length && <Empty title={q ? '暂无匹配成员' : '暂无可添加的成员'} />}
          </div>
        </div>
        <div className="directory-right">
          <div className="directory-count" aria-live="polite">
            已选：{chosen.length}人，0组
          </div>
          <div className="directory-list">
            {chosen.map((m) => (
              <div className="directory-person row" key={m.id}>
                <Contact person={m} />
                <IconButton
                  label={'取消选择 ' + m.name}
                  icon={I.XCircle}
                  small
                  onClick={() => toggle([m.id], false)}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  )
}

export function RemoveMembers({
  ids,
  role,
  team,
  children,
  done,
  batch = false,
}: {
  ids: string[]
  role?: Role
  team?: string
  children: ReactElement
  done: () => void
  batch?: boolean
}) {
  const [open, show] = useState(false)
  const w = useData(),
    pending = useApp((s) => s.pending)
  const title =
    ids.length === 1 ? w.members.find((m) => m.id === ids[0])?.name : '选中的 ' + ids.length + ' 位成员'
  async function submit() {
    const result = await app().send(
      role || team
        ? { type: 'membership', ids, role, team, remove: true }
        : { type: 'removeMembers', ids },
      '成员删除成功',
    )
    show(false)
    if (result) done()
  }
  return (
    <Popover
      open={open}
      onChange={show}
      side={batch ? 'top' : 'bottom'}
      align={batch ? 'start' : 'end'}
      width={188}
      className="remove-member"
      content={
        <>
          <p>
            {role
              ? '确定要从' + roleNames[role] + '中移除 ' + title + ' 吗？'
              : team
                ? '确定要将 ' + title + ' 移出此用户组吗？'
                : '确定要移除 ' + title + ' 吗？'}
          </p>
          <div className="row">
            <Button variant="link" className="push" small onClick={() => show(false)}>
              取消
            </Button>
            <Button variant="danger" disabled={!ids.length} busy={pending} small onClick={submit}>
              确定
            </Button>
          </div>
        </>
      }
    >
      {children}
    </Popover>
  )
}
