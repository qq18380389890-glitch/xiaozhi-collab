import { useState, type ReactNode } from 'react'
import { app, useData } from '../../store'
import {
  fieldKinds,
  type Pipeline,
  type InputRef,
  type FormDef,
  type FieldKind,
  type Config,
} from '../../domain/types'
import { pipeSources, matchesRef } from '../../domain/blueprint'
import { definitionError, spec } from '../../domain/fields'
import { upstream } from '../../domain/graph'
import { useReorder } from '../../components/OrderHandle'
import { Modal, Button, Check, Input, Select, Search, Field, IconButton, cx } from '../../components/ui'
import { blankField, FieldDefinition } from '../Fields'
import * as I from '../../icons'

export function PipeSection({ title, children }: { title: string; children: ReactNode }) {
  const [open, show] = useState(true)
  return (
    <section className="pipe-section">
      <button className="section-label" aria-expanded={open} onClick={() => show(!open)}>
        {title}
        <I.CaretDown className="push blue" size={12} weight="fill" />
      </button>
      {open && children}
    </section>
  )
}

type InputProps = {
  value: Pipeline
  stage: number
  node: string
  inputs: InputRef[]
  write: (items: InputRef[]) => void
}
function FieldType({ kind }: { kind: FieldKind }) {
  const Icon = kind.startsWith('日期')
    ? I.CalendarBlank
    : kind === '数字'
      ? I.Hash
      : kind === '多选' || kind === 'CheckBox'
        ? I.CheckSquare
        : kind === '单选'
          ? I.CheckCircle
          : kind.startsWith('人员')
            ? I.User
            : kind === '富文本'
              ? I.TextAlignLeft
              : I.TextT
  return (
    <span className="row g4 secondary push">
      <Icon size={15} />
      {kind}
    </span>
  )
}
function ReferencePicker({
  value: p,
  node,
  stage,
  inputs,
  write,
  close,
}: InputProps & { close: () => void }) {
  const [part, setPart] = useState(''),
    [role, setRole] = useState(''),
    [step, choose] = useState(''),
    [gate, mark] = useState(false)
  const [q, search] = useState(''),
    [pending, select] = useState<InputRef[]>([])
  const sources = pipeSources(p),
    links = sources.map((s) => ({ id: s.id, after: s.inputs.map((i) => i.node) }))
  const valid = sources.filter(
    (s) => s.id !== node && s.stage === Number(part) && !upstream(links, s.id).has(node),
  )
  const marker = valid.find((s) => !s.role)
  const roles = [...new Set(valid.map((s) => s.role).filter(Boolean))]
  const source = gate ? marker : valid.find((s) => s.id === step)
  const fields = source?.outputs || []
  const ref = (f: FormDef) => ({ node: source!.id, field: f.id })
  const has = (values: InputRef[], f: FormDef) => values.some((v) => matchesRef(v, ref(f)))
  const rows = fields
    .filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(has(inputs, a)) - Number(has(inputs, b)))
  const fresh = rows.filter((f) => !has(inputs, f)),
    count = fresh.filter((f) => has(pending, f)).length
  function toggle(list: FormDef[], checked: boolean) {
    const items = pending.filter((v) => !list.some((f) => matchesRef(v, ref(f))))
    const next = checked ? [...items, ...list.map(ref)] : items
    if (next.length + inputs.length > 60) return app().notify('每个节点最多引用 60 项内容', 'error')
    select(next)
  }
  return (
    <Modal
      className="version-dialog pipe-reference"
      title="添加引用"
      width={480}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button
            variant="primary"
            disabled={!pending.length}
            onClick={() => {
              write([...inputs, ...pending])
              close()
              app().notify('添加成功')
            }}
          >
            确认
          </Button>
        </>
      }
    >
      <div className="dialog-body col">
        <div className="col g8">
          <div className="pipe-ref-selectors">
            <Field label="阶段">
              <Select
                label="阶段"
                value={part}
                options={p.stages
                  .slice(0, stage + 1)
                  .map((s, j) => ({ value: String(j), label: s.name }))}
                onChange={(v) => {
                  setPart(v)
                  setRole('')
                  choose('')
                  mark(false)
                  search('')
                }}
              />
            </Field>
            <Field label="职能">
              <Select
                label="职能"
                value={role}
                disabled={!part || gate}
                options={roles}
                onChange={(v) => {
                  setRole(v)
                  choose('')
                  search('')
                }}
              />
            </Field>
            <Field label="任务">
              <Select
                label="任务"
                value={step}
                disabled={!role || gate}
                options={valid
                  .filter((s) => s.role === role && s.role)
                  .map((s) => ({ value: s.id, label: s.label }))}
                onChange={(v) => {
                  choose(v)
                  search('')
                }}
              />
            </Field>
          </div>
          <Check
            checked={gate}
            label="引用当前阶段节点的表单"
            disabled={!part || !marker}
            onChange={(v) => {
              mark(v)
              search('')
            }}
          >
            <span className="ell">
              引用当前阶段节点{part && marker ? '（' + marker.label + '）' : ''}的表单
            </span>
          </Check>
        </div>
        <div className="col g8 pipe-ref-body">
          <div className="between">
            <div className="col">
              <b>内容列表</b>
              <small className="secondary" aria-live="polite">
                已选择 {pending.length} 项
              </small>
            </div>
            <Search value={q} set={search} placeholder="搜索内容名称" />
          </div>
          <div className="pipe-ref-options with-scroll">
            {rows.length ? (
              <>
                <div className="row">
                  <Check
                    label="选择全部可用内容"
                    checked={!!count && count === fresh.length}
                    mixed={count > 0 && count < fresh.length}
                    disabled={!fresh.length}
                    onChange={(on) => toggle(fresh, on)}
                  >
                    内容名称
                  </Check>
                  <span className="push">类型</span>
                </div>
                {rows.map((f) => (
                  <div className="row" key={f.id}>
                    <Check
                      label={f.name}
                      disabled={has(inputs, f)}
                      checked={has(inputs, f) || has(pending, f)}
                      onChange={(on) => toggle([f], on)}
                    >
                      <span className="ell" data-tip={f.name}>
                        {f.name}
                      </span>
                    </Check>
                    <FieldType kind={f.field.kind} />
                  </div>
                ))}
              </>
            ) : (
              <span className="center muted">暂无可引用内容</span>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}

export function References(props: InputProps) {
  const { value, inputs, write } = props
  const [add, open] = useState(false)
  const order = useReorder(inputs, write)
  const sources = pipeSources(value)
  const button = (
    <Button
      icon={I.Plus}
      variant="link"
      disabled={inputs.length >= 60}
      className={inputs.length ? '' : 'bp-dashed'}
      onClick={() => open(true)}
    >
      添加引用
    </Button>
  )
  return (
    <>
      <div className="pipe-inset">
        <div className="between">引用表单{!!inputs.length && button}</div>
        <small>可引用其他任务或阶段节点下的表单（用户仅可读）</small>
        {!inputs.length && button}
      </div>
      {!!inputs.length && (
        <div className="pipe-refs" data-order-list>
          <div>
            <span />
            <span>阶段</span>
            <span>职能</span>
            <span>来源</span>
            <span>引用内容名称</span>
          </div>
          {inputs.map((i, j) => {
            const s = sources.find((v) => v.id === i.node),
              field = s?.outputs.find((f) => f.id === i.field)
            return (
              <div key={i.node + i.field} {...order.target(j)}>
                {order.handle(j, field?.name || '引用')}
                {[s && value.stages[s.stage]?.name, s?.role || '-', s?.label, field?.name].map(
                  (v, k) => (
                    <span className="ell" key={k} data-tip={v}>
                      {v || '已失效'}
                    </span>
                  ),
                )}
                <IconButton
                  small
                  icon={I.XCircle}
                  label={'移除引用 ' + (field?.name || j + 1)}
                  onClick={() => write(inputs.filter((f) => f !== i))}
                />
              </div>
            )
          })}
        </div>
      )}
      {add && <ReferencePicker {...props} close={() => open(false)} />}
    </>
  )
}

function OutputConfig({
  value,
  write,
  close,
}: {
  value: FormDef
  write: (f: FormDef) => void
  close: () => void
}) {
  const w = useData()
  const [draft, update] = useState<Config>({ ...value, id: '' })
  const error = definitionError(w, draft)
  function save() {
    write({
      ...draft,
      id: value.id,
      category: '字段管理',
      field: spec(draft),
      name: draft.name.trim(),
      options: draft.options.map((s) => s.trim()),
    })
    close()
  }
  return (
    <Modal
      className="version-dialog pipe-config"
      title="内容配置"
      width={480}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button variant="primary" disabled={!!error} onClick={save}>
            保存
          </Button>
        </>
      }
    >
      <div className="dialog-body">
        <FieldDefinition typeLabel="类型" field={draft} write={update} />
        {error && (
          <small className="red" role="alert">
            {error}
          </small>
        )}
      </div>
    </Modal>
  )
}
function newOutput(task: boolean, kind: FieldKind = '单行文本', base?: FormDef): FormDef {
  const blank = blankField(task ? '任务' : '工单', kind)
  return {
    ...blank,
    id: base?.id || 'out' + crypto.randomUUID(),
    category: '字段管理',
    field: spec(blank),
    name: base?.name || '',
    description: base?.description || '',
    required: kind !== '说明' && !!base?.required,
  }
}
export function PipeOutputs({
  task,
  outputs,
  write,
}: {
  task: boolean
  outputs: FormDef[]
  write: (value: FormDef[]) => void
}) {
  const w = useData(),
    [editing, select] = useState<FormDef>()
  const order = useReorder(outputs, write)
  const insert = (j: number) => write([...outputs.slice(0, j), newOutput(task), ...outputs.slice(j)])
  const change = (v: FormDef) => write(outputs.map((o) => (o.id === v.id ? v : o)))
  return (
    <div className="pipe-inset">
      <div>创建表单</div>
      <small>可在{task ? '任务' : '阶段节点'}中创建表单（支持用户读写）</small>
      {!outputs.length ? (
        <Button icon={I.Plus} className="bp-dashed" variant="link" onClick={() => insert(0)}>
          添加内容
        </Button>
      ) : (
        <div data-order-list className="pipe-defs">
          <div className="pipe-def secondary">
            <span />
            内容名称<span>类型</span>
          </div>
          {outputs.map((o, j) => {
            const error = definitionError(w, o)
            return (
              <div key={o.id} {...order.target(j)}>
                <div className="pipe-def">
                  {order.handle(j, o.name || '内容' + (j + 1))}
                  <div className="bp-clear">
                    <Input
                      value={o.name}
                      aria-label={'内容名称 ' + (j + 1)}
                      placeholder="表单名称（必填）"
                      maxLength={100}
                      onChange={(e) => change({ ...o, name: e.target.value })}
                    />
                    {o.name && (
                      <button
                        className="center"
                        aria-label={'清空名称 ' + (j + 1)}
                        onClick={() => change({ ...o, name: '' })}
                      >
                        <I.XCircle weight="fill" />
                      </button>
                    )}
                  </div>
                  <Select
                    label={'类型 ' + (j + 1)}
                    options={fieldKinds}
                    value={o.field.kind}
                    onChange={(k) => {
                      if (k !== o.field.kind) change(newOutput(task, k, o))
                    }}
                  />
                  <Check
                    label={'必填 ' + (j + 1)}
                    disabled={o.field.kind === '说明'}
                    checked={o.required}
                    onChange={(required) => change({ ...o, required })}
                  >
                    必填
                  </Check>
                  <IconButton
                    small
                    className={cx(error && o.name && 'red')}
                    icon={I.Gear}
                    size={18}
                    label={'配置 ' + (o.name || j + 1)}
                    onClick={() => select(o)}
                  />
                  <IconButton
                    small
                    icon={I.MinusCircle}
                    size={18}
                    label={'删除内容 ' + (o.name || j + 1)}
                    onClick={() => write(outputs.filter((f) => f !== o))}
                  />
                </div>
                {error && o.name && <small className="red">{error}</small>}
                {outputs.length < 32 && (
                  <button
                    className="bp-insert center"
                    aria-label={'在第 ' + (j + 1) + ' 行后添加内容'}
                    onClick={() => insert(j + 1)}
                  >
                    <I.PlusCircle size={20} weight="fill" />
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
      {editing && <OutputConfig value={editing} write={change} close={() => select(undefined)} />}
    </div>
  )
}
