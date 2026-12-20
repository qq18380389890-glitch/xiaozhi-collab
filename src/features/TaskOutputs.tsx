import { useState } from 'react'
import { fieldKinds, type Config, type FormDef, type WorkNode, type FieldKind } from '../domain/types'
import { definitionError } from '../domain/fields'
import { dropOutput, outputRows, setOutput, sortOutputs, type OutputRow } from '../domain/workOutputs'
import { useData } from '../store'
import { Button, Check, Confirm, IconButton, Input, Select } from '../components/ui'
import { useReorder } from '../components/OrderHandle'
import { blankField } from './Fields'
import { OutputField, OutputPicker } from './WorkContent'
import * as I from '../icons'

type Props = {
  nodes: WorkNode[]
  form: FormDef[]
  selected: string
  locked: Set<string>
  update: (nodes: WorkNode[]) => void
  select: (id: string) => void
  close: () => void
}
export function TaskOutputs({ nodes, form, selected, locked, update, select, close }: Props) {
  const w = useData()
  const [editing, edit] = useState<{ field: Config; owner?: string }>()
  const [deleting, ask] = useState<OutputRow>()
  const [listing, list] = useState(false)
  const rows = outputRows(nodes)
  const available = nodes
    .filter((n) => !locked.has(n.id) && (n.outputs?.length ?? 0) < 32)
    .map((n) => ({ value: n.id, label: n.name || '未命名工单' }))
  const reorder = useReorder(rows, (ordered) => update(sortOutputs(nodes, ordered)))
  const sortable = rows.length > 1 && !rows.some((r) => locked.has(r.node.id))
  function changeKind(row: OutputRow, kind: FieldKind) {
    const o = row.field
    if (o.field.kind === kind) return
    const blank = blankField('工单', kind)
    const field = {
      ...o,
      options: blank.options,
      field: blank.field!,
      required: kind === '说明' ? false : o.required,
    }
    if (definitionError(w, field)) edit({ owner: row.node.id, field })
    else update(setOutput(nodes, row.node.id, field))
  }
  return (
    <section className="work-properties task-output" aria-label="任务输出配置">
      <div className="work-title row">
        任务输出配置
        <div className="grow" />
        <IconButton small icon={I.ListBullets} label="查看输出列表" onClick={() => list(true)} />
        <IconButton small icon={I.X} label="收起任务输出配置" onClick={close} />
      </div>
      <div className="work-scroll">
        <div className="work-block">
          <h4 className="section-label row g4">
            任务输出
            <span className="blue row" data-tip="工单节点可引用任务输出">
              <I.Question size={15} />
            </span>
          </h4>
          <Button
            icon={I.PlusCircle}
            variant="link"
            disabled={!available.length}
            onClick={() => edit({ field: blankField('工单') })}
          >
            新增输出
          </Button>
          {rows.length > 0 ? (
            <div data-order-list>
              <div className="summary-line secondary" aria-hidden>
                <span>内容名称</span>
                <span>内容类型</span>
              </div>
              {rows.map((row, j) => {
                const { node, field, consumers } = row
                const blocked = locked.has(node.id) || consumers.some((n) => locked.has(n.id))
                const disabled = blocked || field.field.kind === '说明'
                const error = definitionError(w, field)
                const change = (patch: Partial<FormDef>) =>
                  update(setOutput(nodes, node.id, { ...field, ...patch }))
                return (
                  <div className="output-item" key={node.id + ':' + field.id} {...reorder.target(j)}>
                    <div className="summary-line">
                      {sortable && <span className="summary-grip">{reorder.handle(j, field.name)}</span>}
                      <Input
                        aria-label={'输出名称 ' + (j + 1)}
                        value={field.name}
                        placeholder="内容名称（必填）"
                        maxLength={100}
                        disabled={blocked}
                        onChange={(e) => change({ name: e.target.value })}
                        aria-invalid={!!error}
                      />
                      <Select<FieldKind>
                        label={'输出类型 ' + (j + 1)}
                        value={field.field.kind}
                        options={fieldKinds}
                        disabled={blocked}
                        onChange={(kind) => changeKind(row, kind)}
                      />
                      <Check
                        label={'必填 ' + (j + 1)}
                        checked={field.required}
                        disabled={disabled}
                        onChange={(required) => change({ required })}
                      >
                        必填
                      </Check>
                      <div className="summary-ops row g4">
                        <IconButton
                          small
                          icon={I.Gear}
                          disabled={blocked}
                          label={'配置 ' + field.name}
                          onClick={() => edit({ owner: node.id, field })}
                        />
                        <IconButton
                          small
                          icon={I.MinusCircle}
                          disabled={blocked}
                          label={'删除 ' + field.name}
                          onClick={() => ask(row)}
                        />
                      </div>
                    </div>
                    {error && (
                      <div role="alert" className="red">
                        {error}
                      </div>
                    )}
                    <div className="summary-refs">
                      作为以下工单的输入
                      <span>
                        {consumers.length
                          ? consumers.map((n) => (
                              <button key={n.id} onClick={() => select(n.id)}>
                                {n.name || '未命名工单'}
                              </button>
                            ))
                          : '暂无'}
                      </span>
                    </div>
                    <div className="summary-refs">
                      作为以下工单的输出
                      <span>
                        <button onClick={() => select(node.id)}>{node.name || '未命名工单'}</button>
                      </span>
                    </div>
                    {blocked && <small className="muted">关联工单已启动，输出配置已锁定</small>}
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="summary-empty muted">暂无自定义输出</div>
          )}
        </div>
      </div>
      {editing && (
        <OutputField
          field={editing.field}
          owners={editing.owner ? undefined : available}
          initialOwner={available.find((o) => o.value === selected)?.value}
          close={() => edit(undefined)}
          apply={(value, owner) => {
            update(setOutput(nodes, editing.owner ?? owner, value))
            edit(undefined)
          }}
        />
      )}
      {listing && <OutputPicker nodes={nodes} form={form} close={() => list(false)} />}
      {deleting && (
        <Confirm
          danger
          title="确认删除？"
          label="确认"
          onClose={() => ask(undefined)}
          onConfirm={() => {
            update(dropOutput(nodes, deleting.node.id, deleting.field.id))
            ask(undefined)
          }}
        >
          删除「{deleting.field.name}」任务输出将同步移除所有相关引用。确认继续吗？
        </Confirm>
      )}
    </section>
  )
}
