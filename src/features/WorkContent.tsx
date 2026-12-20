import { useState, type ReactNode } from 'react'
import { useData } from '../store'
import { type FormDef, type WorkNode, type Config, type InputRef, assignments } from '../domain/types'
import { definitionError, spec } from '../domain/fields'
import { upstream } from '../domain/graph'
import { refOptions } from '../domain/workflow'
import {
  Check,
  Button,
  Select,
  MultiSelect,
  Search,
  MemberSelect,
  Modal,
  Input,
  Field,
  IconButton,
  Confirm,
  cx,
} from '../components/ui'
import { RadioGroup } from '../components/Choice'
import { useReorder } from '../components/OrderHandle'
import { Editor } from '../components/Description'
import { blankField, FieldDefinition } from './Fields'
import * as I from '../icons'

type Props = {
  nodes: WorkNode[]
  node: WorkNode
  form: FormDef[]
  locked: boolean
  patch: (value: Partial<WorkNode>) => void
  update: (nodes: WorkNode[]) => void
  remove: () => void
  close: () => void
}
const key = (ref: InputRef) => ref.node + ':' + ref.field
const matches = (r: InputRef, row: { node: string; id: string }) =>
  r.node === row.node && r.field === row.id
function Block({ label, children }: { label: string; children: ReactNode }) {
  const [open, show] = useState(true)
  return (
    <section className="work-block col g12">
      <button className="section-label" aria-expanded={open} onClick={() => show(!open)}>
        {label}
        <I.CaretDown className="blue push" weight="fill" size={12} />
      </button>
      {open && children}
    </section>
  )
}

export function OutputPicker({
  nodes,
  form,
  node,
  close,
  save,
}: {
  nodes: WorkNode[]
  form: FormDef[]
  node?: WorkNode
  close: () => void
  save?: (inputs: InputRef[]) => void
}) {
  const w = useData()
  const [filter, choose] = useState<string[]>([]),
    [q, search] = useState('')
  const [picked, pick] = useState<InputRef[]>(node?.inputs ?? [])
  const ids = node ? upstream(nodes, node.id) : undefined
  const refs = refOptions(
    w,
    nodes.filter((n) => !ids || ids.has(n.id)),
    form,
  ).filter((f) => node || f.node !== 'task')
  const selected = (row: (typeof refs)[number]) => picked.some((r) => matches(r, row))
  const choices = Array.from(
    new Map(refs.map((f) => [f.node, { value: f.node, label: f.source }])).values(),
  )
  const rows = refs.filter(
    (r) =>
      (!filter.length || filter.includes(r.node)) &&
      (r.name + r.source + r.kind).toLowerCase().includes(q.toLowerCase().trim()),
  )
  const checked = rows.filter(selected).length
  const required = (r: (typeof refs)[number]) =>
    (r.node === 'task' ? [...w.configs, ...form] : nodes.find((n) => n.id === r.node)?.outputs)?.find(
      (f) => f.id === r.id,
    )?.required
  function toggle(items: typeof refs, on: boolean) {
    const next = picked.filter((p) => !items.some((x) => matches(p, x)))
    pick(on ? [...next, ...items.map((r) => ({ node: r.node, field: r.id }))] : next)
  }
  return (
    <Modal
      title={node ? '输出列表' : '任务输出汇总'}
      className="work-popup"
      width={560}
      onClose={close}
      footer={
        save ? (
          <>
            <Button onClick={close}>取消</Button>
            <Button variant="primary" onClick={() => save(picked)}>
              确认
            </Button>
          </>
        ) : (
          <Button onClick={close}>关闭</Button>
        )
      }
    >
      <div className="dialog-body col g12">
        <div className="row g12">
          <MultiSelect
            label="选择工单"
            placeholder="请选择工单"
            options={choices}
            tags={2}
            values={filter}
            setValues={choose}
          />
          <Search value={q} set={search} placeholder="搜索" />
        </div>
        <span className="text-sm secondary">
          {node ? '已选择 ' + picked.length + ' 项' : '共 ' + rows.length + ' 项'}
        </span>
        <div className="work-matrix">
          <table>
            <thead>
              <tr>
                {node && (
                  <th style={{ width: 35 }}>
                    <Check
                      checked={!!rows.length && checked === rows.length}
                      mixed={checked > 0 && checked < rows.length}
                      disabled={!rows.length}
                      onChange={(on) => toggle(rows, on)}
                      label="选择本页输出"
                    />
                  </th>
                )}
                <th>内容名称</th>
                <th>内容类型</th>
                <th>引用情况（输出）</th>
                <th style={{ width: 71 }} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.node + '-' + r.id}
                  onClick={() => {
                    if (node) toggle([r], !selected(r))
                  }}
                >
                  {node && (
                    <td onClick={(e) => e.stopPropagation()}>
                      <Check
                        checked={selected(r)}
                        onChange={(on) => toggle([r], on)}
                        label={'引用 ' + r.source + ' ' + r.name}
                      />
                    </td>
                  )}
                  <td data-tip={r.name}>{r.name}</td>
                  <td>{r.kind}</td>
                  <td data-tip={r.source}>{r.source}</td>
                  <td>
                    <span className={cx('output-flag', required(r) && 'mandatory')}>
                      {required(r) ? '必填' : '非必填'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <span className="center muted">暂无匹配的内容</span>}
        </div>
      </div>
    </Modal>
  )
}

export function OutputField({
  field,
  close,
  apply,
  owners,
  initialOwner,
}: {
  field: Config
  close: () => void
  apply: (f: FormDef, owner: string) => void
  owners?: { value: string; label: string }[]
  initialOwner?: string
}) {
  const [owner, selectOwner] = useState(initialOwner ?? owners?.[0]?.value ?? '')
  const [value, change] = useState(field),
    w = useData()
  const error = definitionError(w, value)
  return (
    <Modal
      title={field.id ? '编辑内容' : '添加内容'}
      className="work-popup"
      width={480}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button
            variant="primary"
            disabled={!!error || (!!owners && !owner)}
            onClick={() =>
              apply(
                {
                  ...value,
                  category: '字段管理',
                  id: value.id || 'out' + crypto.randomUUID(),
                  field: spec(value),
                  name: value.name.trim(),
                  options: value.options.map((x) => x.trim()),
                },
                owner,
              )
            }
          >
            确认
          </Button>
        </>
      }
    >
      <div className="dialog-body">
        {owners && (
          <Field label="所属工单" required>
            <Select label="所属工单" value={owner} options={owners} onChange={selectOwner} />
          </Field>
        )}
        <FieldDefinition field={value} write={change} />
        {!!value.name && error && (
          <span role="alert" className="red">
            {error}
          </span>
        )}
      </div>
    </Modal>
  )
}

export function WorkContent({ node: n, nodes, form, patch, update, locked, remove, close }: Props) {
  const w = useData()
  const [picker, show] = useState(false),
    [field, edit] = useState<Config>(),
    [deleting, ask] = useState<FormDef>()
  const rule = n.assign ?? { source: '任务负责人' as const }
  const inputs = n.inputs ?? [],
    outputs = n.outputs ?? []
  const refs = refOptions(w, nodes, form)
  const inOrder = useReorder(inputs, (inputs) => patch({ inputs }))
  const outOrder = useReorder(outputs, (outputs) => patch({ outputs }))
  const existing = (f: FormDef) =>
    nodes.filter((x) => x.inputs?.some((i) => i.node === n.id && i.field === f.id)).map((x) => x.name)
  const [view, expand] = useState(!locked)
  function erase(f: FormDef) {
    update(
      nodes.map((x) =>
        x.id === n.id
          ? { ...x, outputs: outputs.filter((o) => o.id !== f.id) }
          : { ...x, inputs: x.inputs?.filter((r) => r.node !== n.id || r.field !== f.id) },
      ),
    )
    ask(undefined)
  }
  return (
    <div className="work-properties">
      <div className="work-title between">
        <span>编辑工作单</span>
        <IconButton small label="收起工单属性" icon={I.X} onClick={close} />
      </div>
      <div className="work-scroll">
        {locked && <div className="form-alert">已开始或已完成的节点仅可查看。</div>}
        <fieldset className="col g20" disabled={locked}>
          <Field label="工作单名称">
            <Input
              aria-label="工作单名称"
              placeholder="未命名工作单"
              maxLength={120}
              value={n.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </Field>
          <Field label="工作单类型">
            <RadioGroup
              label="工作单类型"
              value={n.check ? '审核单' : '执行单'}
              options={['执行单', '审核单']}
              onChange={(v) => patch({ check: v === '审核单' })}
            />
          </Field>
          <Field label="工作单描述">
            <Editor
              label="工作单描述"
              value={n.description || ''}
              set={(description) => patch({ description })}
              placeholder="请填写任务描述"
            />
          </Field>
        </fieldset>
        <Block label="工单默认负责人">
          <RadioGroup
            label="工单默认负责人"
            options={assignments}
            value={rule.source}
            disabled={locked}
            onChange={(source) => patch({ assign: { source } })}
          />
          {rule.source === '指定成员' && (
            <MemberSelect
              value={rule.member || ''}
              label="指定成员"
              disabled={locked}
              onChange={(member) => patch({ assign: { ...rule, member } })}
            />
          )}
          {rule.source === '引用任务字段' && (
            <div className="row g12 assign-options">
              <Field label="引用字段">
                <Select
                  disabled={locked}
                  value={rule.field || ''}
                  label="引用字段"
                  options={refs
                    .filter((r) => r.node === 'task' && r.kind === '人员单选')
                    .map((r) => ({ value: r.id, label: r.name }))}
                  onChange={(field) => patch({ assign: { ...rule, field } })}
                />
              </Field>
              <Field label="取值规则">
                <Select
                  disabled={locked}
                  label="取值规则"
                  value={rule.manager ? '所在部门主管' : '选中成员'}
                  options={['选中成员', '所在部门主管']}
                  onChange={(v) => patch({ assign: { ...rule, manager: v === '所在部门主管' } })}
                />
              </Field>
              <Field label="生效范围">
                <Select
                  disabled={locked}
                  label="生效范围"
                  value={rule.sync ? '随字段更新' : '仅创建时生效'}
                  options={['仅创建时生效', '随字段更新']}
                  onChange={(v) => patch({ assign: { ...rule, sync: v === '随字段更新' } })}
                />
              </Field>
            </div>
          )}
          {rule.source === '无' && (
            <small className="muted">创建时可手动指定，未指定则由任务负责人办理。</small>
          )}
        </Block>
        <Block label="工单输入">
          <div className="between">
            <span>引用表单</span>
            <Button icon={I.Plus} variant="link" disabled={locked} onClick={() => show(true)}>
              添加引用
            </Button>
          </div>
          <small className="secondary">可以引用需求详情或前置工单的输出，办理时只读。</small>
          <div className="work-matrix">
            <table data-order-list>
              <thead>
                <tr>
                  <th>内容名称</th>
                  <th>内容类型</th>
                  <th>引用情况（输出）</th>
                  <th style={{ width: 48 }} />
                </tr>
              </thead>
              <tbody>
                {inputs.map((r, j) => {
                  const ref = refs.find((f) => matches(r, f))
                  return (
                    <tr key={key(r)} {...inOrder.target(j)}>
                      <td>
                        <div className="row g4">
                          {!locked && inOrder.handle(j, ref?.name || '引用')}
                          <span className="ell">{ref?.name || '已失效'}</span>
                        </div>
                      </td>
                      <td>{ref?.kind}</td>
                      <td data-tip={ref?.source}>{ref?.source}</td>
                      <td>
                        <IconButton
                          small
                          disabled={locked}
                          label={'移除引用 ' + (j + 1)}
                          icon={I.MinusCircle}
                          onClick={() => patch({ inputs: inputs.filter((p) => p !== r) })}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!inputs.length && <small className="muted center">暂无引用</small>}
          </div>
        </Block>
        <Block label="工单输出">
          <div>
            <Button
              variant="link"
              icon={I.PlusCircle}
              disabled={locked}
              onClick={() => edit(blankField('工单'))}
            >
              新增输出
            </Button>
          </div>
          {outputs.length > 0 && (
            <div className="row secondary text-sm">
              <span className="grow">内容名称</span>
              <span className="grow">内容类型</span>
            </div>
          )}
          <div data-order-list>
            {outputs.map((o, j) => (
              <div key={o.id} className="output-item col g4" {...outOrder.target(j)}>
                <div className="row g4">
                  {!locked && outOrder.handle(j, o.name)}
                  <Input
                    aria-label={'输出名称 ' + (j + 1)}
                    value={o.name}
                    disabled={locked}
                    onChange={(e) =>
                      patch({
                        outputs: outputs.map((f) => (o === f ? { ...f, name: e.target.value } : f)),
                      })
                    }
                  />
                  <span className="output-type">{o.field.kind}</span>
                  <Check
                    checked={o.required}
                    disabled={locked}
                    onChange={(required) =>
                      patch({ outputs: outputs.map((f) => (o === f ? { ...f, required } : f)) })
                    }
                  >
                    必填
                  </Check>
                  <IconButton
                    small
                    icon={I.Gear}
                    disabled={locked}
                    label={'配置 ' + o.name}
                    onClick={() => edit(o)}
                  />
                  <IconButton
                    small
                    icon={I.MinusCircle}
                    disabled={locked}
                    label={'删除 ' + o.name}
                    onClick={() => ask(o)}
                  />
                </div>
                <small className="muted">作为以下工单的输入：{existing(o).join('、') || '暂无'}</small>
              </div>
            ))}
          </div>
        </Block>
        <button className="between work-extra" onClick={() => expand(!view)}>
          排期与连线 <I.CaretDown />
        </button>
        {view && (
          <fieldset className="col g12" disabled={locked}>
            <Field label="计划工时（小时）">
              <Input
                aria-label="节点计划工时"
                type="number"
                min="0"
                max="10000"
                step="0.5"
                value={n.planned}
                onChange={(e) => patch({ planned: Number(e.target.value) })}
              />
            </Field>
            <Field label="前置工单">
              <MultiSelect
                label="前置工单"
                values={n.after}
                options={nodes.filter((x) => x.id !== n.id).map((x) => ({ value: x.id, label: x.name }))}
                setValues={(after) =>
                  update(
                    nodes.map((x) =>
                      x === n
                        ? { ...n, after, source: after.length === 0 }
                        : after.includes(x.id)
                          ? { ...x, sink: false }
                          : x,
                    ),
                  )
                }
              />
            </Field>
            <div className="row">
              <Check
                checked={n.source}
                onChange={(source) => patch({ source, after: source ? [] : n.after })}
              >
                连接开始
              </Check>
              <Check checked={n.sink} onChange={(sink) => patch({ sink })}>
                连接结束
              </Check>
            </div>
          </fieldset>
        )}
      </div>
      <div className="work-foot row">
        <Button variant="text" onClick={remove} disabled={locked} icon={I.Trash}>
          删除此任务
        </Button>
        <Button variant="primary" className="push" onClick={close}>
          确定
        </Button>
      </div>
      {picker && (
        <OutputPicker
          nodes={nodes}
          form={form}
          node={n}
          close={() => show(false)}
          save={(inputs) => {
            patch({ inputs })
            show(false)
          }}
        />
      )}
      {field && (
        <OutputField
          field={field}
          close={() => edit(undefined)}
          apply={(v) => {
            patch({ outputs: field.id ? outputs.map((o) => (o.id === v.id ? v : o)) : [...outputs, v] })
            edit(undefined)
          }}
        />
      )}
      {deleting && (
        <Confirm
          danger
          title="确认删除？"
          label="确认"
          onClose={() => ask(undefined)}
          onConfirm={() => erase(deleting)}
        >
          删除「{deleting.name}」将同步移除所有相关引用。确认继续吗？
        </Confirm>
      )}
    </div>
  )
}
