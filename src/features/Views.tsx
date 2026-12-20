import { useRef, useState, type DragEvent } from 'react'
import {
  Button,
  Field,
  IconButton,
  Input,
  Modal,
  Select,
  Popover,
  Fold,
  cx,
  Dropdown,
} from '../components/ui'
import { PeoplePicker } from '../components/PeoplePicker'
import { RadioGroup } from '../components/Choice'
import { SideTitle } from '../components/Shell'
import { useApp, app, useData } from '../store'
import { me, type SavedView, type TrackKind, type ViewNode } from '../domain/types'
import { viewList, publicNodes, insertInto, moveItem } from '../domain/views'
import { includesPerson, who } from '../domain/utils'
import * as I from '../icons'

export function EditView({
  view,
  onClose,
  onChange,
}: {
  view: SavedView
  onClose: () => void
  onChange: (id: string) => void
}) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const kind = view.kind === '任务' ? '任务' : '缺陷'
  const folders = publicNodes(w, kind).filter((g) => g.children)
  const [name, set] = useState(view.name),
    [scope, change] = useState(view.scope)
  const [limited, limit] = useState(!view.id || view.audience?.length ? '部分项目成员' : '全部项目成员')
  const [audience, grant] = useState(view.audience || [])
  const [folder, choose] = useState(folders.find((g) => g.children?.includes(view.id))?.id || '')
  const duplicate = viewList(w, kind).some((v) => v.name === name.trim() && v.id !== view.id)
  const required = scope === '公共' && limited === '部分项目成员'
  async function save() {
    const res = await app().send(
      {
        type: 'view',
        value: { ...view, name: name.trim(), scope, audience: required ? audience : [] },
        folder: scope === '公共' ? folder : undefined,
      },
      '已保存视图',
    )
    if (res?.created) {
      onChange(res.created)
      onClose()
    }
  }
  return (
    <Modal
      title={view.id ? '编辑视图' : '新建视图'}
      width={480}
      className="edit-view"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button
            variant="primary"
            busy={pending}
            disabled={!name.trim() || duplicate || (required && !audience.length)}
            onClick={save}
          >
            确定
          </Button>
        </>
      }
    >
      <div className="dialog-body col">
        <Field required label="视图名称" error={duplicate ? '已有同名视图' : undefined}>
          <div className="name-clear">
            <Input
              placeholder="请填写视图名称"
              maxLength={15}
              value={name}
              aria-label="视图名称"
              onChange={(e) => set(e.target.value)}
            />
            {name && (
              <IconButton label="清空名称" small onClick={() => set('')}>
                <I.XCircle weight="fill" size={16} />
              </IconButton>
            )}
          </div>
        </Field>
        <Field required label="类型">
          <RadioGroup
            vertical
            value={scope}
            onChange={change}
            label="视图类型"
            disabled={!!view.id}
            options={[
              { value: '个人', label: '个人', note: '只有你可以查看这个视图' },
              { value: '公共', label: '公共', note: '管理员/操作员创建，可设置可见范围' },
            ]}
          />
        </Field>
        {scope === '公共' && (
          <>
            <Field required label="设置可见范围">
              <RadioGroup
                vertical
                value={limited}
                onChange={limit}
                label="设置可见范围"
                options={['全部项目成员', '部分项目成员']}
              />
            </Field>
            {required && (
              <Field required label="选择成员">
                <PeoplePicker
                  label="选择成员"
                  values={audience}
                  setValues={grant}
                  tags={4}
                  placeholder="请选择业务组、用户组、用户名"
                />
              </Field>
            )}
            <Field label="所属分组">
              <Select
                label="所属分组"
                value={folder}
                onChange={choose}
                options={[
                  { label: '不分组', value: '' },
                  ...folders.map((v) => ({ value: v.id, label: v.name! })),
                ]}
                emptyLabel="请选择所属分组"
              />
            </Field>
          </>
        )}
      </div>
    </Modal>
  )
}

export function ViewTree({
  kind,
  views,
  active,
  change,
  create,
  duplicate,
  edit,
  remove,
  arrange,
  collapse,
}: {
  collapse?: () => void
  kind: TrackKind
  views: SavedView[]
  active: SavedView
  change: (id: string) => void
  create: () => void
  duplicate: (v: SavedView) => void
  edit: (v: SavedView) => void
  remove: (v: SavedView) => void
  arrange: () => void
}) {
  const w = useData(),
    nodes = publicNodes(w, kind, views)
  const [opened, expand] = useState(() => [
    '公共',
    '个人',
    'sceneViews',
    ...nodes.filter((n) => n.children?.includes(active.id)).map((n) => n.id),
  ])
  const [full, show] = useState(false),
    [menu, pop] = useState(false),
    [sub, showSub] = useState(false)
  function toggle(label: string) {
    expand(opened.includes(label) ? opened.filter((s) => s !== label) : [...opened, label])
  }
  function leaf(id: string) {
    const v = views.find((i) => i.id === id)
    if (
      !v ||
      (!full &&
        v.audience?.length &&
        !v.audience.some((a) => includesPerson(w, me, a)) &&
        v.id !== active.id)
    )
      return null
    return (
      <div key={v.id} className={cx('view-leaf row', active.id === v.id && 'active')}>
        <button
          className="row grow"
          aria-current={active.id === v.id ? 'page' : undefined}
          onClick={() => change(v.id)}
        >
          <I.TextColumns size={15} />
          <span className="ell" data-tip={v.name}>
            {v.name}
          </span>
          {full && !!v.audience?.length && <I.UsersFour size={14} data-tip="部分项目成员可见" />}
        </button>
        <Dropdown
          align="end"
          items={[
            { label: '复制视图', icon: I.CopySimple, onClick: () => duplicate(v) },
            ...(w.views.includes(v)
              ? [
                  { label: '编辑视图', icon: I.NotePencil, onClick: () => edit(v) },
                  { label: '删除视图', icon: I.Trash, onClick: () => remove(v), danger: true },
                ]
              : []),
          ]}
        >
          <IconButton small label={'视图操作 ' + v.name} icon={I.DotsThree} />
        </Dropdown>
      </div>
    )
  }
  const menuContent = (
    <div className="cascade" onPointerLeave={() => showSub(false)}>
      <div>
        <button
          type="button"
          aria-expanded={sub}
          onClick={() => showSub(true)}
          onPointerEnter={() => showSub(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              showSub(true)
              e.preventDefault()
            }
          }}
        >
          设置列表范围
          <I.CaretRight size={14} />
        </button>
        <button
          type="button"
          onPointerEnter={() => showSub(false)}
          onClick={() => {
            pop(false)
            arrange()
          }}
        >
          调整排序
        </button>
      </div>
      {sub && (
        <div>
          {['查看自己可见的', '查看全部'].map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={full === !!i}
              onClick={() => {
                show(!!i)
                pop(false)
              }}
            >
              {label}
              {full === !!i && <I.Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
  return (
    <>
      <SideTitle
        title="视图列表"
        collapse={collapse}
        action={<IconButton label="新建视图" icon={I.Plus} size={18} onClick={create} />}
      />
      <div className="tree-list">
        {['公共', '个人'].map((scope) => (
          <div key={scope} className="tree-group">
            <div className="tree-label row">
              <button
                className="grow"
                aria-expanded={opened.includes(scope)}
                onClick={() => toggle(scope)}
              >
                {scope}
              </button>
              {scope === '公共' ? (
                <Popover
                  width="max-content"
                  open={menu}
                  className="cascade-panel"
                  onChange={(v) => {
                    pop(v)
                    showSub(false)
                  }}
                  content={menuContent}
                >
                  <IconButton label="公共视图选项" icon={I.DotsThree} size={18} />
                </Popover>
              ) : (
                <IconButton
                  label="个人视图选项"
                  icon={opened.includes(scope) ? I.CaretDown : I.CaretRight}
                  size={15}
                  onClick={() => toggle(scope)}
                />
              )}
            </div>
            {opened.includes(scope) &&
              (scope === '个人'
                ? views.filter((v) => v.scope === scope).map((v) => leaf(v.id))
                : nodes.map((n) =>
                    !n.children ? (
                      leaf(n.id)
                    ) : (
                      <div className="view-folder" key={n.id}>
                        <Fold open={opened.includes(n.id)} toggle={() => toggle(n.id)}>
                          <I.Folder weight="fill" size={16} />
                          <span className="ell" data-tip={n.name}>
                            {n.name}
                          </span>
                        </Fold>
                        {opened.includes(n.id) && n.children.map(leaf)}
                      </div>
                    ),
                  ))}
          </div>
        ))}
      </div>
    </>
  )
}

export function ArrangeViews({ kind, onClose }: { kind: TrackKind; onClose: () => void }) {
  const w = useData(),
    pending = useApp((s) => s.pending),
    views = viewList(w, kind)
  const [nodes, set] = useState(() => publicNodes(w, kind)),
    [closed, fold] = useState<string[]>([])
  const [editing, edit] = useState(''),
    [del, ask] = useState('')
  const [over, mark] = useState(''),
    drag = useRef('')
  const names = nodes.filter((n) => n.children).map((g) => g.name?.trim() || '')
  const valid = names.every(Boolean) && new Set(names).size === names.length
  function add() {
    const id = 'folder' + Date.now()
    set([{ id, name: '', children: [] }, ...nodes])
    edit(id)
  }
  function remove(g: ViewNode) {
    set(nodes.flatMap((n) => (n.id === g.id ? (n.children || []).map((id) => ({ id })) : [n])))
    ask('')
  }
  async function save() {
    if (!valid) return
    if (await app().send({ type: 'viewLayout', kind, nodes }, '公共视图顺序已保存')) onClose()
  }
  function arrow(id: string, folder: string, step: number) {
    if (!folder)
      set(
        moveItem(
          nodes,
          nodes.findIndex((n) => n.id === id),
          nodes.findIndex((n) => n.id === id) + step,
        ),
      )
    else
      set(
        nodes.map((n) =>
          n.id === folder && n.children
            ? {
                ...n,
                children: moveItem(n.children, n.children.indexOf(id), n.children.indexOf(id) + step),
              }
            : n,
        ),
      )
  }
  function line(row: ViewNode, folder = '') {
    const { id, children } = row
    const v = views.find((v) => v.id === id)
    const name = row.name ?? v?.name
    const open = !closed.includes(id)
    function drop(e: DragEvent) {
      if (!drag.current) return
      const from = drag.current
      e.preventDefault()
      mark('')
      drag.current = ''
      if (id === from) return
      const movingFolder = nodes.find((n) => n.id === from)?.children
      if (!movingFolder && children) {
        set(insertInto(nodes, from, id))
        fold(closed.filter((k) => k !== id))
      } else if (!movingFolder && folder) {
        const ids = nodes.find((n) => n.id === folder)?.children || []
        set(insertInto(nodes, from, folder, ids.indexOf(id)))
      } else {
        const idx = nodes.findIndex((n) => n.id === (folder || id))
        set(insertInto(nodes, from, '', idx))
      }
    }
    return (
      <div
        key={id}
        className={cx('arrange-row', folder && 'indent')}
        data-over={over === id || undefined}
        onDragOver={(e) => {
          if (drag.current) {
            e.preventDefault()
            mark(id)
          }
        }}
        onDrop={drop}
      >
        <button
          type="button"
          className="order-handle"
          data-tip="拖到分组内或按 ↑ ↓ 排序"
          aria-label={'调整顺序 ' + (name || '新分组')}
          draggable
          onDragStart={(e) => {
            drag.current = id
            e.dataTransfer.setData('text/plain', id)
          }}
          onDragEnd={() => {
            drag.current = ''
            mark('')
          }}
          onKeyDown={(e) => {
            if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
              e.preventDefault()
              arrow(id, folder, e.key === 'ArrowDown' ? 1 : -1)
            }
          }}
        >
          <I.DotsSixVertical size={15} />
        </button>
        {children ? (
          editing === id ? (
            <Input
              autoFocus
              value={name}
              aria-label="分组名称"
              maxLength={30}
              placeholder="输入视图分组标题"
              onChange={(e) => set(nodes.map((n) => (n.id === id ? { ...n, name: e.target.value } : n)))}
              onBlur={() => edit('')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') edit('')
              }}
            />
          ) : (
            <div className="row g4">
              <button
                type="button"
                aria-label={'展开或折叠 ' + name}
                aria-expanded={open}
                onClick={() => fold(open ? [...closed, id] : closed.filter((k) => k !== id))}
              >
                {open ? (
                  <I.CaretDown size={14} weight="fill" />
                ) : (
                  <I.CaretRight size={14} weight="fill" />
                )}
              </button>
              <I.Folder weight="fill" color="#49a3ff" />
              <button
                type="button"
                className="ell"
                aria-label={'编辑分组 ' + name}
                onClick={() => edit(id)}
              >
                {name || '输入视图分组标题'}
              </button>
            </div>
          )
        ) : (
          <div className="row g4">
            <I.TextColumns />
            <span className="ell">{name}</span>
          </div>
        )}
        <span className="ell">
          {w.views.some((v) => v.id === id) || children ? who(w, me) : who(w, 'u4')}
        </span>
        {children && (
          <Popover
            width={190}
            open={del === id}
            onChange={(v) => ask(v ? id : '')}
            align="end"
            content={
              <div className="col g12">
                确定删除？删除分组后，分组下的视图不会被删除
                <div className="row push">
                  <Button small variant="text" onClick={() => ask('')}>
                    取消
                  </Button>
                  <Button small variant="danger" onClick={() => remove(row)}>
                    确认
                  </Button>
                </div>
              </div>
            }
          >
            <IconButton small className="red" label={'删除分组 ' + name} icon={I.Trash} />
          </Popover>
        )}
      </div>
    )
  }
  return (
    <Modal
      title="公共视图分组及排序"
      width={550}
      onClose={onClose}
      className="arrange-view"
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button busy={pending} disabled={!valid} variant="primary" onClick={save}>
            保存
          </Button>
        </>
      }
    >
      <div className="dialog-body">
        <div className="row arrange-note">
          <I.WarningCircle weight="fill" size={16} />
          {valid ? '此排序会同步至项目下所有成员的视图列表' : '分组名不能为空或重复'}
        </div>
        <button className="rule-add" type="button" onClick={add}>
          <I.PlusCircle weight="fill" />
          新建分组
        </button>
        <div className="arrange-list">
          <div className="arrange-row">
            <span />
            视图名称<span>创建人</span>
          </div>
          {nodes.flatMap((n) => [
            line(n),
            ...(closed.includes(n.id) ? [] : n.children || []).map((id) => line({ id }, n.id)),
          ])}
        </div>
      </div>
    </Modal>
  )
}
