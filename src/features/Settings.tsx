import { useState } from 'react'
import { app, useApp, useData } from '../store'
import { roles, permNames, type Config, type Role } from '../domain/types'
import { templatePipeline } from '../domain/seed'
import { Button, Check, Confirm, cx, Empty, Field, Input, Modal, Search, Tabs } from '../components/ui'
import { Grid } from '../components/Grid'
import Members from './Members'
import { PipelineEditor } from './PipelineBoard'
import * as I from '../icons'

const settings = [
  '项目成员管理',
  '项目权限管理',
  '字段管理',
  '任务模版管理',
  '管线模版管理',
  '版本模版配置',
] as const
export default function Settings() {
  const route = useApp((s) => s.route)
  const tab = settings.find((x) => x === route.sub) || settings[0]
  return (
    <div className="settings-page">
      <div className="settings-tabs">
        <Tabs items={settings} value={tab} label="项目设置" set={(sub) => app().go('设置', { sub })} />
      </div>
      <div className="panel settings-content">
        {tab === '项目成员管理' ? (
          <Members />
        ) : tab === '项目权限管理' ? (
          <Permissions />
        ) : (
          <Configs key={tab} category={tab} />
        )}
      </div>
    </div>
  )
}

function Permissions() {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const [role, select] = useState<Role>('成员')
  const [values, set] = useState(w.permissions[role])
  const [preview, show] = useState(false)
  function change(r: Role) {
    select(r)
    set(w.permissions[r])
  }
  const members = w.members.filter((m) => !m.removed && m.role === role)
  return (
    <div className="permission-page with-scroll">
      <div className="between wrap">
        <h2>角色权限</h2>
        <Button icon={I.Eye} onClick={() => show(true)}>
          预览角色
        </Button>
      </div>
      <Tabs kind="segment" items={roles} value={role} set={change} label="权限角色" />
      <div className="row wrap">
        {members.length ? (
          members.map((m) => (
            <span className="chip" key={m.id}>
              {m.name}
            </span>
          ))
        ) : (
          <small className="muted">尚未分配此角色</small>
        )}
      </div>
      <div className="access-table">
        {['工作协同', '项目管理'].map((group, j) => (
          <div className="col g16" key={group}>
            <h4 className="section-label">{group}</h4>
            {(j ? permNames.slice(5) : permNames.slice(0, 5)).map((name) => (
              <Check
                key={name}
                checked={values.includes(name)}
                disabled={role === '管理员' || name === '查看项目'}
                onChange={(on) => set(on ? [...values, name] : values.filter((x) => x !== name))}
              >
                {name}
              </Check>
            ))}
          </div>
        ))}
      </div>
      <p className="muted">
        此处演示角色配置和权限预览。当前体验使用管理员身份，配置仅在本演示空间保存。
      </p>
      <div className="row">
        <Button
          variant="primary"
          disabled={
            role === '管理员' || [...values].sort().join() === [...w.permissions[role]].sort().join()
          }
          busy={pending}
          onClick={() => app().send({ type: 'permissions', role, values }, '权限已保存')}
        >
          保存权限
        </Button>
        <Button onClick={() => change(role)}>还原</Button>
      </div>
      {preview && (
        <Modal title={role + ' · 权限预览'} onClose={() => show(false)}>
          <div className="dialog-body col g12">
            {permNames.map((name) => {
              const allowed = values.includes(name)
              return (
                <div className="between" key={name}>
                  {name}
                  <span className={cx('row', allowed ? 'green' : 'muted')}>
                    {allowed ? <I.CheckCircle /> : <I.LockSimple />}
                    {allowed ? '允许' : '受限'}
                  </span>
                </div>
              )
            })}
          </div>
        </Modal>
      )}
    </div>
  )
}

type Category = Config['category']
const labelOf: Record<Category, string> = {
  字段管理: '字段',
  任务模版管理: '任务模版',
  管线模版管理: '管线模版',
  版本模版配置: '版本模版',
}
function Configs({ category }: { category: Category }) {
  const w = useData()
  const [q, search] = useState(''),
    [editing, edit] = useState<Config>(),
    [remove, del] = useState<Config>()
  const label = labelOf[category]
  const list = w.configs.filter((c) => c.category === category && c.name.includes(q.trim()))
  const pipeline = category === '管线模版管理',
    field = category === '字段管理'
  function create() {
    edit({
      id: '',
      category,
      name: '',
      description: '',
      options:
        category === '任务模版管理' ? ['制作', '验收'] : category === '版本模版配置' ? ['Weekly'] : [],
      active: true,
      required: false,
      pipeline: pipeline ? templatePipeline() : undefined,
    })
  }
  return (
    <div className="config-page">
      <div className="wrap">
        <Search placeholder={'搜索' + label + '名称'} value={q} set={search} />
        <span className="grow" />
        <Button variant="primary" onClick={create}>
          新建{label}
        </Button>
      </div>
      <Grid
        rows={list}
        rowKey={(x) => x.id}
        onRow={edit}
        label={category}
        empty={
          <Empty title={'暂无' + label}>
            <Button variant="link" onClick={create}>
              新建{label}
            </Button>
          </Empty>
        }
        columns={[
          {
            key: 'name',
            size: 180,
            label: label + '名称',
            render: (c) => (
              <button className="table-link ell" onClick={() => edit(c)}>
                {c.name}
              </button>
            ),
          },
          {
            key: 'description',
            size: 200,
            label: '说明',
            render: (c) => <span title={c.description}>{c.description || '—'}</span>,
          },
          {
            key: 'details',
            size: 234,
            label: field
              ? '选项'
              : pipeline
                ? '阶段'
                : category === '版本模版配置'
                  ? '提交分支'
                  : '工单流程',
            flex: true,
            render: (c) => (
              <span title={c.options.join(' / ')}>
                {c.options.join(field ? '、' : ' → ') || '文本输入'}
              </span>
            ),
          },
          {
            key: 'required',
            size: 80,
            label: '必填',
            hide: !field,
            render: (c) => (c.required ? '是' : '否'),
          },
          {
            key: 'status',
            size: 89,
            label: '状态',
            render: (c) => (
              <span className={cx('status', c.active && 'status-green')}>
                {c.active ? '已启用' : '已停用'}
              </span>
            ),
          },
          {
            key: 'action',
            size: 169,
            label: '操作',
            frozen: 'end',
            render: (c) => (
              <div className="row g12">
                <Button variant="link" onClick={() => edit(c)}>
                  编辑
                </Button>
                <Button
                  variant="link"
                  onClick={() =>
                    app().send({ type: 'config', value: { ...c, active: !c.active } }, '状态已更新')
                  }
                >
                  {c.active ? '停用' : '启用'}
                </Button>
                <Button className="red" variant="link" onClick={() => del(c)}>
                  删除
                </Button>
              </div>
            ),
          },
        ]}
      />
      {editing && <ConfigEditor value={editing} close={() => edit(undefined)} />}
      {remove && (
        <Confirm
          danger
          title={'删除' + label}
          label="删除"
          onClose={() => del(undefined)}
          onConfirm={async () => {
            if (await app().send({ type: 'config', value: remove, remove: true }, label + '已删除'))
              del(undefined)
          }}
        >
          确定删除「{remove.name}」吗？新建时将不再提供此{label}。
        </Confirm>
      )}
    </div>
  )
}

function ConfigEditor({ value, close }: { value: Config; close: () => void }) {
  const [c, set] = useState(value),
    [text, change] = useState(value.options.join('\n'))
  const pending = useApp((s) => s.pending)
  const field = c.category === '字段管理',
    task = c.category === '任务模版管理'
  const label = labelOf[c.category]
  const options = c.pipeline
    ? c.pipeline.stages.map((s) => s.name)
    : text
        .split(/\n/)
        .map((s) => s.trim())
        .filter(Boolean)
  const error =
    !options.length && !field
      ? '请至少添加一项内容'
      : options.length > 32
        ? '最多支持 32 项'
        : options.some((s) => s.length > 40)
          ? '请将每项控制在 40 字以内'
          : field && new Set(options).size !== options.length
            ? '选项不能重复'
            : ''
  async function save() {
    if (
      await app().send(
        {
          type: 'config',
          value: {
            ...c,
            name: c.name.trim(),
            options,
            pipeline: c.pipeline ? { ...c.pipeline, name: c.name.trim() } : undefined,
          },
        },
        label + '已保存',
      )
    )
      close()
  }
  return (
    <Modal
      title={(c.id ? '编辑' : '新建') + label}
      width={c.pipeline ? 1350 : 520}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button variant="primary" disabled={!c.name.trim() || !!error} busy={pending} onClick={save}>
            保存
          </Button>
        </>
      }
    >
      <div className="dialog-body col g16">
        <Field label={label + '名称'} required>
          <Input
            data-autofocus
            aria-label={label + '名称'}
            value={c.name}
            maxLength={30}
            onChange={(e) => set({ ...c, name: e.target.value })}
          />
        </Field>
        <Field label="说明">
          <Input
            aria-label="说明"
            maxLength={200}
            value={c.description}
            onChange={(e) => set({ ...c, description: e.target.value })}
          />
        </Field>
        {c.pipeline ? (
          <PipelineEditor value={c.pipeline} onChange={(pipeline) => set({ ...c, pipeline })} />
        ) : (
          <Field
            error={error}
            required={!field}
            label={field ? '选项（留空则为文本字段）' : task ? '工单顺序' : '可选提交分支'}
            hint={<small className="muted push">每行一项</small>}
          >
            <textarea
              aria-label="内容列表"
              value={text}
              maxLength={1600}
              onChange={(e) => change(e.target.value)}
            />
          </Field>
        )}
        <div className="row g16">
          <Check checked={c.active} onChange={(active) => set({ ...c, active })}>
            启用{label}
          </Check>
          {field && (
            <Check checked={c.required} onChange={(required) => set({ ...c, required })}>
              新建任务时必填
            </Check>
          )}
        </div>
        {task && (
          <small className="muted">
            名称中含审核、验收、评审、回归的工单将默认需要审核。新建任务时可单独调整。
          </small>
        )}
      </div>
    </Modal>
  )
}
