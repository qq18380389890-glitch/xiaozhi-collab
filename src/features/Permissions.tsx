import { useState } from 'react'
import { app, useApp, useData } from '../store'
import { roles, type Role } from '../domain/types'
import {
  memberRoles,
  memberUid,
  canDropRole,
  roleOptions,
  roleNames,
  permissionGroups,
  ruleText,
  canChangePoint,
  permissionsFor,
} from '../domain/access'
import { Button, Check, cx, Empty, IconButton, Modal, Search, Select, Tabs } from '../components/ui'
import { Grid } from '../components/Grid'
import { AddMembers, RemoveMembers } from '../components/Directory'
import { Pagination } from '../components/Pagination'
import * as I from '../icons'

function RoleMembers({ role }: { role: Role }) {
  const w = useData()
  const [q, set] = useState(''),
    [choices, choose] = useState<string[]>([]),
    [adding, add] = useState(false)
  const [num, go] = useState(1),
    [limit, resize] = useState(20)
  const filtered = w.members.filter(
    (m) =>
      !m.removed && memberRoles(m).includes(role) && (m.name + ' ' + memberUid(m)).includes(q.trim()),
  )
  const page = Math.max(1, Math.min(num, Math.ceil(filtered.length / limit)))
  const rows = filtered.slice((page - 1) * limit, page * limit)
  const eligible = rows.filter((m) => canDropRole(m, role)).map((m) => m.id)
  const checked = choices.filter((id) => eligible.includes(id))
  const clear = () => choose([])
  return (
    <div className={cx('member-list role-members', checked.length && 'with-batch')}>
      <div className="row member-toolbar">
        <Search
          value={q}
          set={(s) => {
            set(s)
            clear()
            go(1)
          }}
          placeholder="搜索姓名/UID"
        />
        <Button className="push" variant="primary" onClick={() => add(true)}>
          添加成员
        </Button>
      </div>
      {filtered.length ? (
        <Grid
          label="角色成员管理"
          rows={rows}
          rowKey={(m) => m.id}
          columns={[
            {
              key: 'select',
              size: 47,
              label: (
                <Check
                  label="选择本页全部成员"
                  checked={!!eligible.length && checked.length === eligible.length}
                  mixed={!!checked.length && checked.length !== eligible.length}
                  disabled={!eligible.length}
                  onChange={(v) => choose(v ? eligible : [])}
                />
              ),
              render: (m) => (
                <Check
                  label={'选择 ' + m.name}
                  checked={checked.includes(m.id)}
                  disabled={!eligible.includes(m.id)}
                  onChange={(v) => choose(v ? [...checked, m.id] : checked.filter((id) => id !== m.id))}
                />
              ),
            },
            { key: 'name', size: 240, label: '姓名', render: (m) => m.name },
            { key: 'uid', size: 220, label: 'UID', render: (m) => memberUid(m) },
            {
              key: 'roles',
              size: 380,
              label: '角色',
              flex: true,
              render: (m) => (
                <span
                  data-tip={memberRoles(m)
                    .map((r) => roleNames[r])
                    .join('、')}
                >
                  {memberRoles(m)
                    .map((r) => roleNames[r])
                    .join('、')}
                </span>
              ),
            },
            {
              key: 'action',
              label: '操作',
              size: 94,
              align: 'center',
              render: (m) =>
                canDropRole(m, role) ? (
                  <RemoveMembers ids={[m.id]} role={role} done={clear}>
                    <Button variant="link" className="red" aria-label={'移除 ' + m.name}>
                      移除
                    </Button>
                  </RemoveMembers>
                ) : (
                  '—'
                ),
            },
          ]}
        />
      ) : (
        <Empty title="暂无内容" />
      )}
      {checked.length ? (
        <div className="member-bottom row">
          <RemoveMembers ids={checked} role={role} done={clear} batch>
            <Button small className="red">
              批量删除
            </Button>
          </RemoveMembers>
        </div>
      ) : (
        !!filtered.length && (
          <Pagination
            total={filtered.length}
            page={page}
            limit={limit}
            go={(p) => {
              go(p)
              clear()
            }}
            resize={resize}
          />
        )
      )}
      {adding && <AddMembers role={role} close={() => add(false)} />}
    </div>
  )
}

function Matrix({
  role,
  draft,
  write,
}: {
  role: Role
  draft?: string[]
  write: (v?: string[]) => void
}) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const [query, set] = useState(''),
    [preview, show] = useState(false)
  const values = draft ?? permissionsFor(w, role)
  const list = permissionGroups
    .map((area) => ({
      ...area,
      groups: area.groups
        .map((g) => ({
          ...g,
          points: g.points.filter((p) => [area.name, g.name, p].some((k) => k.includes(query.trim()))),
        }))
        .filter((g) => g.points.length),
    }))
    .filter((a) => a.groups.length)
  const all = list.flatMap((area) => area.groups.flatMap((g) => g.points))
  const editable = (point: string) => canChangePoint(role, point)
  const selected = (point: string) => values.includes(point)
  const update = (points: string[], on: boolean) => {
    const allowed = points.filter(editable)
    const next = on ? [...new Set([...values, ...allowed])] : values.filter((k) => !allowed.includes(k))
    const original = permissionsFor(w, role)
    write(original.length === next.length && original.every((p) => next.includes(p)) ? undefined : next)
  }
  function groupBox(label: string, points: string[]) {
    const available = points.filter(editable)
    const counted = available.length ? available : points
    const any = counted.some(selected),
      every = counted.every(selected)
    return (
      <Check
        disabled={pending || !points.some(editable)}
        checked={every}
        mixed={any && !every}
        onChange={(on) => update(points, on)}
      >
        {label}
      </Check>
    )
  }
  function tip(point: string) {
    const text = ruleText[point] || '允许该角色' + point + '。'
    return (
      text +
      (editable(point)
        ? ''
        : point === '查看项目'
          ? ' 所有角色必须拥有此权限。'
          : role === '管理员'
            ? ' 项目管理员拥有全部权限。'
            : ' 此角色不能分配此权限。')
    )
  }
  return (
    <div className="member-list permission-points">
      <div className="row member-toolbar">
        <Search placeholder="搜索权限" value={query} set={set} />
        <div className="row push">
          {draft && (
            <>
              <Button onClick={() => write(undefined)}>还原</Button>
              <Button
                variant="primary"
                busy={pending}
                onClick={async () => {
                  if (await app().send({ type: 'permissions', role, values }, '权限已保存'))
                    write(undefined)
                }}
              >
                保存权限
              </Button>
            </>
          )}
          <IconButton icon={I.Eye} label="预览角色" onClick={() => show(true)} />
        </div>
      </div>
      {list.length ? (
        <div className="permission-grid" role="region" aria-label="角色权限管理" tabIndex={0}>
          <table>
            <colgroup>
              <col style={{ width: 160 }} />
              <col style={{ width: 160 }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>{groupBox('操作对象', all)}</th>
                <th>权限分组</th>
                <th>权限点</th>
              </tr>
            </thead>
            {list.map((area) => (
              <tbody key={area.name}>
                {area.groups.map((g, index) => (
                  <tr key={g.name}>
                    {index === 0 && (
                      <th scope="rowgroup" rowSpan={area.groups.length}>
                        {groupBox(
                          area.name,
                          area.groups.flatMap((group) => group.points),
                        )}
                      </th>
                    )}
                    <th scope="row">{groupBox(g.name, g.points)}</th>
                    <td>
                      <div className="permission-cell">
                        <div className="access-points">
                          {g.points.map((p) => (
                            <div
                              key={p}
                              tabIndex={!editable(p) ? 0 : undefined}
                              className={cx(
                                'access-point',
                                !editable(p) && 'locked',
                                !editable(p) && !selected(p) && 'restricted',
                              )}
                              data-tip={tip(p)}
                            >
                              <Check
                                checked={selected(p)}
                                disabled={!editable(p) || pending}
                                onChange={(on) => update([p], on)}
                              >
                                {p}
                              </Check>
                            </div>
                          ))}
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      ) : (
        <Empty title="暂无内容" />
      )}
      {preview && (
        <Modal title={roleNames[role] + ' · 权限预览'} width={620} onClose={() => show(false)}>
          <div className="dialog-body col g16">
            <p className="secondary">
              当前演示账号为项目管理员。此处预览角色配置，演示数据仅保存在当前空间。
            </p>
            {permissionGroups.map((a) => (
              <div key={a.name} className="col g12">
                <h4 className="section-label">{a.name}</h4>
                <div className="wrap">
                  {a.groups
                    .flatMap((g) => g.points)
                    .map((p) => (
                      <span
                        className={cx('row g4', selected(p) ? 'green' : 'muted')}
                        key={p}
                        data-tip={tip(p)}
                      >
                        {selected(p) ? <I.CheckCircle /> : <I.LockSimple />}
                        {p}
                      </span>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
const tabs = ['角色权限管理', '角色成员管理'] as const
export function Permissions() {
  const [drafts, edit] = useState<Partial<Record<Role, string[]>>>({})
  const [role, select] = useState<Role>('管理员')
  const [tab, show] = useState<(typeof tabs)[number]>(tabs[0])
  return (
    <div className={cx('member-page permissions', role === '管理员' && 'fixed-role')}>
      <aside className="member-nav">
        <h4>角色列表</h4>
        {roles.map((r) => (
          <button
            key={r}
            type="button"
            className={cx('side-item', role === r && 'active')}
            aria-pressed={role === r}
            onClick={() => select(r)}
          >
            {roleNames[r]}
            {drafts[r] && <span className="permission-dot" aria-label="尚未保存" />}
          </button>
        ))}
      </aside>
      <section className="role-content">
        <div className="role-tabs row">
          <Select
            className="role-mobile-select"
            label="切换角色"
            value={role}
            options={roleOptions}
            onChange={select}
          />
          <Tabs label="权限分类" value={tab} items={tabs} set={show} />
        </div>
        {tab === tabs[0] ? (
          <Matrix
            key={role}
            role={role}
            draft={drafts[role]}
            write={(v) => edit((old) => ({ ...old, [role]: v }))}
          />
        ) : (
          <RoleMembers key={role} role={role} />
        )}
      </section>
    </div>
  )
}
