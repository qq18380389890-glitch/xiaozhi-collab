import { useState } from 'react'
import { app, useApp, useData } from '../store'
import { type Config } from '../domain/types'
import { VersionTemplates } from './Reports'
import { Permissions } from './Permissions'
import '../styles/access.css'
import { Button, Confirm, cx, Empty, Search, Tabs } from '../components/ui'
import { Grid } from '../components/Grid'
import { TaskTemplate } from './TaskTemplate'
import Members from './Members'
import { FieldManager } from './Fields'
import { PipelineLibrary } from './pipeline/Library'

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
        <Tabs
          items={settings.map((value) => ({ value, label: value.replace('模版', '模板') }))}
          value={tab}
          label="项目设置"
          set={(sub) => app().go('设置', { sub })}
        />
      </div>
      <div className="panel settings-content">
        {tab === '项目成员管理' ? (
          <Members />
        ) : tab === '项目权限管理' ? (
          <Permissions />
        ) : tab === '字段管理' ? (
          <FieldManager />
        ) : tab === '版本模版配置' ? (
          <VersionTemplates />
        ) : tab === '管线模版管理' ? (
          <PipelineLibrary />
        ) : (
          <TaskConfigs />
        )}
      </div>
    </div>
  )
}

function TaskConfigs() {
  const category = '任务模版管理'
  const w = useData()
  const [q, search] = useState(''),
    [editing, edit] = useState<Config>(),
    [remove, del] = useState<Config>()
  const label = '任务模版'
  const list = w.configs.filter((c) => c.category === category && c.name.includes(q.trim()))
  function create() {
    edit({
      id: '',
      category,
      name: '',
      description: '',
      options: ['制作', '验收'],
      active: true,
      required: false,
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
            render: (c) => <span data-tip={c.description}>{c.description || '—'}</span>,
          },
          {
            key: 'details',
            size: 234,
            label: '工单流程',
            flex: true,
            render: (c) => (
              <span data-tip={c.options.join(' / ')}>
                {c.task?.mode === '任务集'
                  ? '任务集 · ' + (c.task.children?.rows.length || 0) + ' 个子任务'
                  : c.options.join(' → ') || '文本输入'}
              </span>
            ),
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
      {editing && <TaskTemplate value={editing} close={() => edit(undefined)} />}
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
