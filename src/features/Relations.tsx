import { useState } from 'react'
import { app, useApp, useData } from '../store'
import type { Issue, Kind } from '../domain/types'
import { textMatch } from '../domain/utils'
import { Button, Empty, IconButton, Modal, Person, Search, Status } from '../components/ui'
import { Grid } from '../components/Grid'
import { ItemLink } from '../components/Issues'
import * as I from '../icons'
export function Relations({
  issue: i,
  kind,
  child = false,
}: {
  issue: Issue
  kind: Kind
  child?: boolean
}) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const [list, open] = useState(false),
    [query, search] = useState('')
  const items = w.items.filter(
    (x) => x.kind === kind && (child ? x.parent === i.id : i.linked.includes(x.id)),
  )
  const options = w.items.filter(
    (x) => x.kind === kind && x.id !== i.id && !i.linked.includes(x.id) && textMatch(x, query),
  )
  const label = child ? '子任务' : kind
  const create = () =>
    app().edit({ kind, ...(child ? { parent: i.id } : { linkedTo: i.id }), version: i.version })
  async function link(x: Issue, remove = false) {
    if (
      await app().send(
        { type: 'link', id: i.id, other: x.id, remove },
        remove ? '已取消关联' : '已关联' + x.kind,
      )
    ) {
      open(false)
      search('')
    }
  }
  return (
    <div className="col g12 relations">
      {items.length > 0 ? (
        <Grid
          small
          label={child ? '子任务' : '关联' + kind}
          rowKey={(x) => x.id}
          rows={items}
          columns={[
            { key: 'id', label: '编号', size: 95, render: (x) => x.id },
            {
              key: 'title',
              label: kind + '名称',
              size: 180,
              flex: true,
              render: (x) => <ItemLink issue={x} />,
            },
            {
              key: 'owner',
              label: '负责人',
              size: 120,
              render: (x) => <Person id={x.owner} size={24} />,
            },
            {
              key: 'status',
              label: '状态',
              size: 112,
              render: (x) => <Status value={x.status} pill={kind === '反馈'} />,
            },
            {
              key: 'action',
              label: '操作',
              size: 92,
              hide: child,
              render: (x) => (
                <Button small variant="link" onClick={() => link(x, true)}>
                  取消关联
                </Button>
              ),
            },
          ]}
        />
      ) : (
        kind !== '反馈' && <Empty title={'暂无' + (child ? label : '关联' + kind)} />
      )}
      <div className="row g16">
        {(!child || i.status !== '已完成') && (
          <Button variant="link" icon={I.PlusCircle} onClick={create}>
            {kind === '反馈' ? '添加反馈' : '新建' + label}
          </Button>
        )}
        {!child && (
          <Button variant="link" icon={I.Link} onClick={() => open(true)}>
            关联已有{kind}
          </Button>
        )}
      </div>
      {list && (
        <Modal onClose={() => open(false)} title={'关联' + label}>
          <div className="dialog-body col g12">
            <Search value={query} set={search} placeholder={'按' + kind + '编号或名称查找'} autoFocus />
            {options.map((x) => (
              <div key={x.id} className="row">
                <small className="muted">{x.id}</small>
                <span className="ell grow" title={x.title}>
                  {x.title}
                </span>
                <Status value={x.status} />
                <IconButton
                  label={'关联 ' + x.id}
                  disabled={pending}
                  icon={I.Plus}
                  onClick={() => link(x)}
                />
              </div>
            ))}
            {!options.length && <Empty title={'暂无可关联的' + kind} />}
          </div>
        </Modal>
      )}
    </div>
  )
}
