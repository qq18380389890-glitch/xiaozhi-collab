import { useState } from 'react'
import { app, useApp, useData } from '../store'
import { roles, groups, me, type Member } from '../domain/types'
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
  Person,
  Search,
  Select,
} from '../components/ui'
import { Grid } from '../components/Grid'
import * as I from '../icons'

export default function Members() {
  const w = useData()
  const active = w.members.filter((m) => !m.removed)
  const [filter, view] = useState(''),
    [search, set] = useState(''),
    [selected, choose] = useState<string[]>([]),
    [editor, edit] = useState<Member>(),
    [remove, ask] = useState<string[]>([])
  const [folded, fold] = useState<string[]>([]),
    [group, manage] = useState<string>()
  const userGroups = [...new Set([...active.map((x) => x.dept), ...(w.userGroups || [])])]
  const team = [...new Set([...groups, ...active.map((x) => x.group)])]
  const groupAll = [...userGroups.map((n) => 'u:' + n), ...team.map((n) => 'b:' + n)]
  const filtered = active.filter(
    (m) =>
      (!filter || filter === 'u:' + m.dept || filter === 'b:' + m.group) &&
      m.name.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const eligible = filtered.filter((x) => x.id !== me)
  const selectedNow = eligible.map((m) => m.id).filter((id) => selected.includes(id))
  function show(v: string) {
    view(v)
    choose([])
    set('')
  }
  function section(title: string, list: string[], code: string) {
    const open = !folded.includes(title)
    return (
      <div className="group-section">
        <div className="row">
          <Fold
            open={open}
            toggle={() => fold(open ? [...folded, title] : folded.filter((k) => k !== title))}
          >
            {code === 'u:' ? (
              <I.TreeStructure size={18} weight="fill" />
            ) : (
              <I.Folder size={18} weight="fill" />
            )}
            {title}
          </Fold>
          {code === 'u:' && (
            <IconButton label="新建用户组" icon={I.Plus} className="push" onClick={() => manage('')} />
          )}
        </div>
        {open &&
          list.map((name) => (
            <div className={cx('row g4 member-sub', filter === code + name && 'active')} key={name}>
              <button title={name} className="ell grow" onClick={() => show(code + name)}>
                {name}
              </button>
              {code === 'u:' && (
                <IconButton
                  label={'编辑用户组 ' + name}
                  small
                  icon={I.DotsThree}
                  onClick={() => manage(name)}
                />
              )}
            </div>
          ))}
      </div>
    )
  }
  const newMember = () =>
    edit({
      id: '',
      name: '',
      role: '成员',
      dept: filter.startsWith('u:') ? filter.slice(2) : userGroups[0],
      group: filter.startsWith('b:') ? filter.slice(2) : groups[1],
      avatar: active.length % 9,
    })
  return (
    <div className="member-page">
      <aside className="member-nav">
        <button className={cx('side-item', !filter && 'active')} onClick={() => show('')}>
          <I.Users weight="fill" size={18} />
          全部成员
        </button>
        {section('用户组', userGroups, 'u:')}
        {section('业务组', team, 'b:')}
      </aside>
      <div className="member-list">
        <div className="wrap member-toolbar">
          <Select
            className="group-select"
            label="筛选分组"
            options={[
              { label: '全部成员', value: '' },
              ...groupAll.map((value) => ({
                label: (value.startsWith('u:') ? '用户组 · ' : '业务组 · ') + value.slice(2),
                value,
              })),
            ]}
            value={filter}
            onChange={show}
          />
          <IconButton
            label="管理用户组"
            className="manage-group"
            icon={I.FolderSimplePlus}
            onClick={() => manage(filter.startsWith('u:') ? filter.slice(2) : '')}
          />
          <Search
            placeholder="搜索姓名"
            value={search}
            set={(n) => {
              set(n)
              choose([])
            }}
          />
          <span className="grow" />
          <Button variant="primary" onClick={newMember}>
            添加成员
          </Button>
        </div>
        <Grid
          label="项目成员"
          rows={filtered}
          rowKey={(m) => m.id}
          className="members-grid"
          rowClass={(m) => (selectedNow.includes(m.id) ? 'selected' : '')}
          onRow={edit}
          empty={
            <Empty title="未找到成员">
              <Button small onClick={() => show('')}>
                查看全部成员
              </Button>
            </Empty>
          }
          columns={[
            {
              key: 'select',
              size: 46,
              label: (
                <Check
                  label="选择全部成员"
                  checked={eligible.length > 0 && selectedNow.length === eligible.length}
                  mixed={selectedNow.length > 0 && selectedNow.length < eligible.length}
                  disabled={!eligible.length}
                  onChange={(on) => choose(on ? eligible.map((m) => m.id) : [])}
                />
              ),
              render: (m) => (
                <Check
                  label={'选择 ' + m.name}
                  disabled={m.id === me}
                  checked={selectedNow.includes(m.id)}
                  onChange={(on) =>
                    choose(on ? [...selectedNow, m.id] : selectedNow.filter((id) => id !== m.id))
                  }
                />
              ),
            },
            {
              key: 'name',
              label: '姓名',
              size: 174,
              render: (m) => (
                <button title={'编辑成员 ' + m.name} onClick={() => edit(m)}>
                  <Person id={m.id} />
                </button>
              ),
              frozen: 'start',
            },
            {
              key: 'role',
              label: '角色',
              size: 208,
              render: (m) => (
                <Dropdown
                  items={roles.map((label) => ({
                    label,
                    active: label === m.role,
                    disabled: m.id === me || m.role === label,
                    onClick: () =>
                      void app().send({ type: 'member', value: { ...m, role: label } }, '角色已更新'),
                  }))}
                >
                  <button disabled={m.id === me} className="chip">
                    {m.role}
                    {m.id !== me && <I.CaretDown size={10} />}
                  </button>
                </Dropdown>
              ),
            },
            {
              key: 'dept',
              label: '用户组',
              size: 216,
              flex: true,
              render: (m) => (
                <button title="修改用户组" className="chip ell" onClick={() => edit(m)}>
                  {m.dept}
                </button>
              ),
            },
            {
              key: 'group',
              label: '业务组',
              size: 195,
              render: (m) => (
                <button className="chip" onClick={() => edit(m)}>
                  {m.group}
                </button>
              ),
            },
            {
              key: 'action',
              label: '操作',
              size: 100,
              frozen: 'end',
              render: (m) =>
                m.id === me ? (
                  <small className="muted">当前账号</small>
                ) : (
                  <Button variant="link" className="red" onClick={() => ask([m.id])}>
                    移除
                  </Button>
                ),
            },
          ]}
        />
        <div className="mobile-members">
          {filtered.length > 0 ? (
            <Check
              label="全选可移除成员"
              checked={!!eligible.length && selectedNow.length === eligible.length}
              disabled={!eligible.length}
              mixed={selectedNow.length > 0 && selectedNow.length < eligible.length}
              onChange={(on) => choose(on ? eligible.map((m) => m.id) : [])}
            >
              全选
            </Check>
          ) : (
            <Empty title="未找到成员">
              <Button onClick={() => show('')}>查看全部</Button>
            </Empty>
          )}
          {filtered.map((m) => (
            <article key={m.id} className={cx('mobile-issue', selectedNow.includes(m.id) && 'selected')}>
              <div className="row">
                <Check
                  checked={selectedNow.includes(m.id)}
                  disabled={m.id === me}
                  label={'勾选 ' + m.name}
                  onChange={(on) =>
                    choose(on ? [...selectedNow, m.id] : selectedNow.filter((x) => x !== m.id))
                  }
                />
                <Person id={m.id} />
                <Button className="push" variant="link" onClick={() => edit(m)}>
                  编辑
                </Button>
                {m.id !== me && (
                  <Button className="red" variant="link" onClick={() => ask([m.id])}>
                    移除
                  </Button>
                )}
              </div>
              <div className="wrap">
                {[m.role, m.dept, m.group].map((x, j) => (
                  <span key={j} className="chip">
                    {x}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
        <div className="member-bottom row">
          <Button small disabled={!selectedNow.length} className="red" onClick={() => ask(selectedNow)}>
            批量移除
          </Button>
          {selectedNow.length > 0 && <small className="secondary">已选 {selectedNow.length} 人</small>}
        </div>
      </div>
      {editor && (
        <MemberEdit
          initial={editor}
          userGroups={userGroups}
          close={() => edit(undefined)}
          done={() => {
            edit(undefined)
            show('')
          }}
        />
      )}
      {!!remove.length && (
        <Confirm
          danger
          title="移除项目成员"
          label="移除"
          onClose={() => ask([])}
          onConfirm={async () => {
            if (await app().send({ type: 'removeMembers', ids: remove }, '成员移除成功')) {
              ask([])
              choose([])
            }
          }}
        >
          将移除{' '}
          {active
            .filter((m) => remove.includes(m.id))
            .map((m) => m.name)
            .join('、')}
          。仍负责事项的成员需要先完成工作交接，历史记录保留。
        </Confirm>
      )}
      {group !== undefined && (
        <GroupEditor
          group={group}
          close={() => manage(undefined)}
          done={(value) => {
            show(value ? 'u:' + value : '')
            manage(undefined)
          }}
        />
      )}
    </div>
  )
}

function MemberEdit({
  initial,
  userGroups,
  close,
  done,
}: {
  initial: Member
  userGroups: string[]
  close: () => void
  done: () => void
}) {
  const [m, set] = useState(initial)
  const pending = useApp((s) => s.pending)
  const update = (p: Partial<Member>) => set({ ...m, ...p })
  const valid = m.name.trim() && m.dept.trim()
  return (
    <Modal
      title={m.id ? '编辑成员' : '添加成员'}
      width={450}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button
            variant="primary"
            busy={pending}
            disabled={!valid}
            onClick={async () => {
              if (
                await app().send(
                  { type: 'member', value: { ...m, name: m.name.trim(), dept: m.dept.trim() } },
                  m.id ? '成员信息已更新' : '成员添加成功',
                )
              )
                done()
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
            onChange={(e) => update({ name: e.target.value })}
          />
        </Field>
        <Field label="角色" required>
          <Select
            label="角色"
            value={m.role}
            onChange={(role) => update({ role })}
            options={roles}
            disabled={m.id === me}
          />
        </Field>
        <Field label="用户组" required>
          <Select
            label="用户组"
            value={m.dept}
            onChange={(dept) => update({ dept })}
            options={userGroups}
          />
        </Field>
        <Field label="业务组" required>
          <Select
            label="业务组"
            options={groups}
            value={m.group}
            onChange={(group) => update({ group })}
          />
        </Field>
        <small className="muted">成员仅用于本演示空间内的任务指派，不会创建外部账号或发送邀请。</small>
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
  const w = useData(),
    used = w.members.some((m) => !m.removed && m.dept === group)
  async function send(remove = false) {
    if (
      await app().send(
        { type: 'group', previous: group || undefined, name: remove ? group : name.trim(), remove },
        remove ? '已移除空组' : '已保存用户组',
      )
    )
      done(remove ? '' : name.trim())
  }
  return (
    <Modal
      title={group ? '编辑用户组' : '新建用户组'}
      width={430}
      onClose={close}
      footer={
        <>
          {group && (
            <Button disabled={used} className="red" onClick={() => send(true)}>
              删除空组
            </Button>
          )}
          <div className="grow" />
          <Button onClick={close}>取消</Button>
          <Button variant="primary" disabled={!name.trim()} onClick={() => send()}>
            保存
          </Button>
        </>
      }
    >
      <div className="dialog-body col g12">
        <Field label="用户组名称" required>
          <Input
            aria-label="用户组名称"
            value={name}
            onChange={(e) => set(e.target.value)}
            maxLength={20}
            data-autofocus
          />
        </Field>
        {used && <small className="muted">更名会同步更新组内成员。移出全部成员后才可删除此组。</small>}
      </div>
    </Modal>
  )
}
