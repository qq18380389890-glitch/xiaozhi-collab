import { useState } from 'react'
import { app, useApp, useData } from '../store'
import { groups, me, type Member, type Role } from '../domain/types'
import {
  memberTeams,
  memberRoles,
  roleNames,
  roleOptions,
  setTeams,
  setRoles,
  groupNames,
  checkedPermissions,
  memberUid,
} from '../domain/access'
import {
  Button,
  cx,
  Check,
  Confirm,
  Dropdown,
  Empty,
  Field,
  Fold,
  IconButton,
  Input,
  Modal,
  MultiSelect,
  Person,
  Search,
  Select,
} from '../components/ui'
import { Grid } from '../components/Grid'
import { AddMembers, RemoveMembers } from '../components/Directory'
import * as I from '../icons'

function RoleTags({ member: m, set }: { member: Member; set: (v: Member) => void }) {
  return (
    <MultiSelect
      label={'角色 ' + m.name}
      options={roleOptions.map((o) => ({ ...o, disabled: m.id === me && o.value === '管理员' }))}
      tags={3}
      values={memberRoles(m)}
      setValues={(v) => set(setRoles(m, v as Role[]))}
      placeholder="请选择角色"
    />
  )
}

export default function Members() {
  const w = useData()
  const active = w.members.filter((m) => !m.removed)
  const [filter, view] = useState(''),
    [search, set] = useState(''),
    [selected, choose] = useState<string[]>([]),
    [editor, edit] = useState<Member>(),
    [adding, add] = useState(false)
  const [folded, fold] = useState<string[]>([]),
    [group, manage] = useState<string>(),
    [removing, remove] = useState<string>(),
    [business, info] = useState(false)
  const userGroups = groupNames(w)
  const teams = [...new Set([...groups, ...active.map((x) => x.group)])]
  const team = filter.startsWith('u:') ? filter.slice(2) : undefined
  const readonly = filter.startsWith('b:')
  const filtered = active.filter(
    (m) =>
      (!team || memberTeams(m).includes(team)) &&
      (!readonly || filter === 'b:' + m.group) &&
      m.name.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const eligible = filtered.filter((m) => team || m.id !== me)
  const selectedNow = eligible.map((m) => m.id).filter((id) => selected.includes(id))
  function show(v: string) {
    view(v)
    choose([])
    set('')
  }
  function section(title: string, list: string[], code: string) {
    const open = !folded.includes(title),
      users = code === 'u:'
    return (
      <div className="group-section">
        <div className="row">
          <Fold
            open={open}
            toggle={() => fold(open ? [...folded, title] : folded.filter((k) => k !== title))}
          >
            {users ? <I.TreeStructure size={17} weight="fill" /> : <I.Flag size={17} weight="fill" />}
            {title}
          </Fold>
          {users ? (
            <IconButton label="新建用户组" icon={I.Plus} className="push" onClick={() => manage('')} />
          ) : (
            <IconButton
              label="查看业务组"
              icon={I.ArrowSquareOut}
              className="push"
              onClick={() => info(true)}
            />
          )}
        </div>
        {open &&
          list.map((name) => (
            <div className={cx('row g4 member-sub', filter === code + name && 'active')} key={name}>
              <button className="ell grow" data-tip={name} onClick={() => show(code + name)}>
                {name}
              </button>
              {users && (
                <Dropdown
                  align="start"
                  items={[
                    { label: '编辑', onClick: () => manage(name) },
                    { label: '删除', danger: true, onClick: () => remove(name) },
                  ]}
                >
                  <IconButton label={'管理用户组 ' + name} small icon={I.DotsThree} />
                </Dropdown>
              )}
            </div>
          ))}
      </div>
    )
  }
  const clear = () => choose([])
  const checked = (m: Member) => (
    <Check
      label={'选择 ' + m.name}
      disabled={!team && m.id === me}
      checked={selectedNow.includes(m.id)}
      onChange={(on) => choose(on ? [...selectedNow, m.id] : selectedNow.filter((v) => v !== m.id))}
    />
  )
  const checkAll = (label: string) => (
    <Check
      label={label}
      checked={!!eligible.length && selectedNow.length === eligible.length}
      mixed={!!selectedNow.length && selectedNow.length < eligible.length}
      disabled={!eligible.length}
      onChange={(on) => choose(on ? eligible.map((m) => m.id) : [])}
    />
  )
  const drop = (m: Member) =>
    !team && m.id === me ? (
      <span className="muted">—</span>
    ) : (
      <RemoveMembers ids={[m.id]} team={team} done={clear}>
        <Button aria-label={'移除 ' + m.name} variant="link" className="red">
          移除
        </Button>
      </RemoveMembers>
    )
  const update = (value: Member) => void app().send({ type: 'member', value }, '成员信息已更新')
  const shutdown = () => {
    edit(undefined)
    add(false)
  }
  const newMember = () => {
    add(false)
    edit({
      id: '',
      name: '',
      role: '成员',
      dept: userGroups[0] || '未分组',
      teams: userGroups.slice(0, 1),
      group: groups[1],
      avatar: active.length % 9,
    })
  }
  return (
    <div className="member-page directory-page">
      <aside className="member-nav">
        <button type="button" className={cx('side-item', !filter && 'active')} onClick={() => show('')}>
          <I.Users weight="fill" size={18} />
          全部成员
        </button>
        {section('用户组', userGroups, 'u:')}
        {section('业务组', teams, 'b:')}
      </aside>
      <div className="member-list">
        <div className="wrap member-toolbar">
          <Select
            label="筛选分组"
            className="group-select"
            options={[
              { label: '全部成员', value: '' },
              ...userGroups.map((label) => ({ label, value: 'u:' + label, section: '用户组' })),
              ...teams.map((label) => ({ label, value: 'b:' + label, section: '业务组' })),
            ]}
            value={filter}
            onChange={show}
          />
          <Dropdown
            items={[
              { label: '新建用户组', onClick: () => manage('') },
              !!team && { label: '编辑', onClick: () => manage(team) },
              !!team && { label: '删除', danger: true, onClick: () => remove(team) },
            ]}
          >
            <IconButton label="管理用户组" className="manage-group" icon={I.FolderSimplePlus} />
          </Dropdown>
          <Search
            placeholder="搜索姓名"
            value={search}
            set={(q) => {
              set(q)
              clear()
            }}
          />
          <span className="grow" />
          {!readonly && (
            <Button variant="primary" onClick={() => add(true)}>
              添加成员
            </Button>
          )}
        </div>
        {!filtered.length ? (
          <Empty title="暂无内容" />
        ) : (
          <>
            <Grid
              key={filter}
              label="项目成员"
              rows={filtered}
              className="members-grid"
              rowKey={(m) => m.id}
              onRow={readonly ? undefined : edit}
              columns={[
                {
                  key: 'select',
                  label: checkAll('选择全部成员'),
                  size: 47,
                  hide: readonly,
                  render: checked,
                },
                {
                  key: 'name',
                  label: '姓名',
                  size: 177,
                  render: (m) =>
                    readonly ? (
                      <Person id={m.id} />
                    ) : (
                      <button aria-label={'编辑成员 ' + m.name} onClick={() => edit(m)}>
                        <Person id={m.id} />
                      </button>
                    ),
                },
                {
                  key: 'role',
                  label: '角色',
                  size: 459,
                  render: (m) =>
                    readonly ? (
                      <Tags items={memberRoles(m).map((r) => roleNames[r])} />
                    ) : (
                      <RoleTags member={m} set={update} />
                    ),
                },
                {
                  key: 'dept',
                  label: '用户组',
                  size: 459,
                  render: (m) =>
                    readonly ? (
                      <Tags items={memberTeams(m)} />
                    ) : (
                      <MultiSelect
                        label={'用户组 ' + m.name}
                        values={memberTeams(m)}
                        setValues={(values) => update(setTeams(m, values))}
                        options={userGroups}
                        tags={4}
                      />
                    ),
                },
                {
                  key: 'group',
                  label: '业务组',
                  size: 235,
                  flex: true,
                  render: (m) => <span className="chip">{m.group}</span>,
                },
                {
                  key: 'action',
                  size: 60,
                  label: '操作',
                  hide: readonly,
                  align: 'center',
                  render: drop,
                },
              ]}
            />
            <div className="mobile-members">
              {!readonly && checkAll('全选可移除成员')}
              {filtered.map((m) => (
                <article key={m.id} className="mobile-issue">
                  <div className="row">
                    {!readonly && checked(m)}
                    <Person id={m.id} />
                    {!readonly && (
                      <>
                        <Button className="push" variant="link" onClick={() => edit(m)}>
                          编辑
                        </Button>
                        {drop(m)}
                      </>
                    )}
                  </div>
                  <div className="wrap">
                    <Tags
                      items={[...memberRoles(m).map((r) => roleNames[r]), ...memberTeams(m), m.group]}
                    />
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        {!!selectedNow.length && (
          <div className="member-bottom row">
            <RemoveMembers ids={selectedNow} team={team} done={clear} batch>
              <Button small className="red">
                批量删除
              </Button>
            </RemoveMembers>
          </div>
        )}
      </div>
      {editor && <MemberEdit key={editor.id} initial={editor} close={shutdown} />}
      {adding && <AddMembers team={team} close={shutdown} create={newMember} />}
      {group !== undefined && (
        <GroupEditor
          group={group}
          close={() => manage(undefined)}
          done={(name) => {
            manage(undefined)
            show('u:' + name)
          }}
        />
      )}
      {removing && (
        <Confirm
          title="删除用户组"
          label="确定"
          danger
          onClose={() => remove(undefined)}
          onConfirm={async () => {
            if (await app().send({ type: 'group', name: removing, remove: true }, '分组删除成功')) {
              if (team === removing) show('')
              remove(undefined)
            }
          }}
        >
          确定要删除用户组“{removing}”吗？组内成员需先移出，项目成员及历史记录会保留。
        </Confirm>
      )}
      {business && (
        <Modal title="业务组" width={500} onClose={() => info(false)}>
          <div className="dialog-body col g12">
            <small className="secondary">按业务组查看项目成员</small>
            {teams.map((name) => (
              <button
                key={name}
                className="side-item"
                onClick={() => {
                  info(false)
                  show('b:' + name)
                }}
              >
                <I.Flag />
                {name}
                <span className="push">{active.filter((m) => m.group === name).length} 人</span>
                <I.CaretRight />
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}

function Tags({ items }: { items: string[] }) {
  return (
    <span className="row g4" data-tip={items.join('、')}>
      {items.slice(0, 4).map((s, k) => (
        <span key={k} className="chip ell">
          {s}
        </span>
      ))}
      {items.length > 4 && <span className="chip">+{items.length - 4}</span>}
      {!items.length && '—'}
    </span>
  )
}

function MemberEdit({ initial, close }: { initial: Member; close: () => void }) {
  const [m, set] = useState(initial)
  const w = useData(),
    pending = useApp((s) => s.pending)
  const teams = groupNames(w)
  return (
    <Modal
      title={m.id ? '编辑成员' : '新建演示成员'}
      width={500}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button
            variant="primary"
            busy={pending}
            disabled={!m.name.trim()}
            onClick={async () => {
              if (
                await app().send(
                  { type: 'member', value: { ...m, name: m.name.trim() } },
                  m.id ? '成员信息已更新' : '成员添加成功',
                )
              )
                close()
            }}
          >
            保存
          </Button>
        </>
      }
    >
      <div className="dialog-body col g16">
        <Field label="姓名" required>
          <Input
            aria-label="姓名"
            maxLength={16}
            data-autofocus
            placeholder="请输入示例姓名"
            value={m.name}
            onChange={(e) => set({ ...m, name: e.target.value })}
          />
        </Field>
        <Field label="角色">
          <RoleTags member={m} set={set} />
        </Field>
        <Field label="用户组">
          <MultiSelect
            label="用户组"
            options={teams}
            values={memberTeams(m)}
            setValues={(v) => set(setTeams(m, v))}
          />
        </Field>
        <Field label="业务组" required>
          <Select
            label="业务组"
            value={m.group}
            options={groups}
            onChange={(group) => set({ ...m, group })}
          />
        </Field>
        {m.id && (
          <details>
            <summary>UID {memberUid(m)} · 权限预览</summary>
            <p className="muted">{checkedPermissions(w, m).join('、')}</p>
          </details>
        )}
        <small className="muted">成员仅用于当前演示空间，不会注册外部账号或发送邀请。</small>
      </div>
    </Modal>
  )
}

function GroupEditor({
  group,
  close,
  done,
}: {
  group: string
  close: () => void
  done: (value: string) => void
}) {
  const [name, set] = useState(group)
  const pending = useApp((s) => s.pending)
  async function save() {
    if (!name.trim() || pending) return
    if (
      await app().send(
        { type: 'group', name: name.trim(), previous: group || undefined },
        group ? '分组编辑成功' : '分组新建成功',
      )
    )
      done(name.trim())
  }
  return (
    <Modal
      width={480}
      title={group ? '编辑分组' : '新建分组'}
      className="group-modal"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button
            variant="primary"
            busy={pending}
            disabled={!name.trim() || group === name.trim()}
            onClick={save}
          >
            确认
          </Button>
        </>
      }
    >
      <div className="dialog-body">
        <Input
          data-autofocus
          value={name}
          onChange={(e) => set(e.target.value)}
          aria-label="分组名称"
          placeholder="分组名称"
          maxLength={20}
          onKeyDown={(e) => {
            if (!e.nativeEvent.isComposing && e.key === 'Enter') void save()
          }}
        />
      </div>
    </Modal>
  )
}
