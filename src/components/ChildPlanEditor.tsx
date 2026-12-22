import { useState, useRef } from 'react'
import { useData } from '../store'
import {
  priorities,
  type ChildDraft,
  type ChildPlan,
  type FieldValues,
  type Priority,
} from '../domain/types'
import { taskTemplates, modeOf, childTitle, childIssues, graphError } from '../domain/tasks'
import { customFields, fieldError, spec } from '../domain/fields'
import { who } from '../domain/utils'
import { DependencyMap } from './Network'
import { useReorder } from './OrderHandle'
import { CustomInput } from './CustomField'
import {
  Button,
  Check,
  MemberSelect,
  Modal,
  MultiSelect,
  Popover,
  Select,
  Search,
  Input,
  cx,
} from './ui'
import * as I from '../icons'

function ChildFields({
  row,
  save,
  close,
  creating,
}: {
  row: ChildDraft
  save: (values: FieldValues) => void
  close: () => void
  creating: boolean
}) {
  const w = useData()
  const template = taskTemplates(w).find((t) => t.id === row.template)
  const fields = customFields(w, '任务', undefined, template?.task?.form).filter(
    (f) => spec(f).kind !== '说明',
  )
  const [value, set] = useState<FieldValues>(row.fields ?? {})
  const errors = fields.map((f) =>
    value[f.id] === undefined ? '' : fieldError(w, f, value[f.id], creating && f.required),
  )
  return (
    <Modal
      title="配置自定义字段"
      width={480}
      onClose={close}
      className="child-fields"
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button variant="primary" disabled={errors.some(Boolean)} onClick={() => save(value)}>
            确认
          </Button>
        </>
      }
    >
      <div className="dialog-body col g16">
        {!fields.length && <span className="muted center">该任务下暂无自定义字段</span>}
        {fields.map((f, j) => {
          const inherit = !(f.id in value)
          return (
            <div key={f.id} className="col g4">
              <div className="between">
                <span>{f.name}</span>
                <Check
                  checked={inherit}
                  onChange={(v) => {
                    const next = { ...value }
                    if (v) delete next[f.id]
                    else next[f.id] = spec(f).defaultValue ?? ''
                    set(next)
                  }}
                >
                  继承任务集
                </Check>
              </div>
              {!inherit && (
                <CustomInput field={f} value={value[f.id]} set={(s) => set({ ...value, [f.id]: s })} />
              )}
              {errors[j] && (
                <small className="red" role="alert">
                  {errors[j]}
                </small>
              )}
            </div>
          )
        })}
      </div>
    </Modal>
  )
}

export function RowDelete({ onDelete, name }: { onDelete: () => void; name: string }) {
  const [open, toggle] = useState(false)
  return (
    <Popover
      width={184}
      open={open}
      onChange={toggle}
      align="end"
      className="delete-row-menu"
      content={
        <div className="col g12">
          <span>确认删除？</span>
          <div className="row g4">
            <Button className="push" small variant="text" onClick={() => toggle(false)}>
              取消
            </Button>
            <Button
              small
              variant="danger"
              onClick={() => {
                toggle(false)
                onDelete()
              }}
            >
              确认
            </Button>
          </div>
        </div>
      }
    >
      <Button small variant="link" className="red" aria-label={'删除 ' + name}>
        删除
      </Button>
    </Popover>
  )
}

export function ChildPlanEditor({
  value,
  set,
  creating = false,
  owner,
  pm,
  templateId,
  fields,
}: {
  value: ChildPlan
  set: (p: ChildPlan) => void
  creating?: boolean
  owner?: string
  pm?: string
  templateId?: string
  fields?: FieldValues
}) {
  const w = useData()
  const [active, edit] = useState(''),
    [adding, show] = useState(false),
    [query, search] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const [showGraph, toggleGraph] = useState(() => window.innerHeight >= 750)
  const { rows, prefix } = value
  const showPriority = !creating || rows.some((r) => r.priority != null)
  const update = (rows: ChildDraft[]) => set({ rows, prefix })
  const order = useReorder(rows, update)
  const patch = (id: string, changes: Partial<ChildDraft>) =>
    update(rows.map((row) => (row.id === id ? { ...row, ...changes } : row)))
  const remove = (id: string) =>
    update(
      rows
        .filter((row) => row.id !== id)
        .map((row) => ({ ...row, after: row.after.filter((prior) => prior !== id) })),
    )
  const templates = taskTemplates(w).filter((x) => modeOf(x) !== '任务集' && x.id !== templateId)
  const options = templates.map((x) => ({ value: x.id, label: x.name }))
  const shown = templates.filter((x) => x.name.toLowerCase().includes(query.trim().toLowerCase()))
  const current = rows.find((x) => x.id === active)
  const nodes = rows.map((x, j) => ({
    id: x.id,
    label:
      j +
      1 +
      '.' +
      childTitle(
        x,
        templates.find((t) => t.id === x.template),
        j,
      ),
    note: x.owner || owner ? who(w, x.owner || owner!) : '无默认负责人',
    after: x.after,
  }))
  const standalone = nodes.filter((x) => !x.after.length && !nodes.some((y) => y.after.includes(x.id)))
  const error = graphError(rows)
  function focusRow(id: string) {
    const input = list.current?.querySelector<HTMLInputElement>('[data-child="' + id + '"] input')
    input?.scrollIntoView({ block: 'nearest', inline: 'center' })
    input?.focus({ preventScroll: true })
  }
  const typeCell = (r: ChildDraft, j: number, err?: string) => (
    <td>
      <div className="row g4">
        <Select
          label={'子任务类型 ' + (j + 1)}
          minWidth={178}
          searchable
          value={r.template}
          onChange={(template) => patch(r.id, { template, fields: undefined })}
          error={err}
          options={
            err
              ? [
                  {
                    value: r.template,
                    label:
                      w.configs.find((t) => t.category === '任务模版管理' && t.id === r.template)
                        ?.name || '已删除',
                    disabled: true,
                  },
                  ...options,
                ]
              : options
          }
        />
      </div>
    </td>
  )
  return (
    <div className="plan-editor col">
      {!creating && (
        <span className="row g4">
          <I.Info size={16} className="muted" />
          <span>此处配置的子任务可在创建任务集时同步生成（可选择只生成部分）</span>
          {!!rows.length && (
            <button
              type="button"
              className="push blue row g4 plan-map-toggle"
              aria-expanded={showGraph}
              onClick={() => toggleGraph(!showGraph)}
            >
              {showGraph ? '收起依赖图' : '展开依赖图'}
              <I.CaretDown size={13} />
            </button>
          )}
        </span>
      )}
      {!!rows.length && (creating || showGraph) && (
        <>
          <DependencyMap nodes={nodes} onSelect={focusRow} draft />
          {!!standalone.length && (
            <span className="secondary row g4">
              <I.Info weight="fill" />
              <span className="ell">
                以下子任务不在依赖链路下：{standalone.map((n) => n.label).join('、')}
              </span>
            </span>
          )}
        </>
      )}
      {error && (
        <span role="alert" className="red">
          {error}
        </span>
      )}
      <div
        key={rows.length ? 'populated' : 'empty'}
        ref={list}
        className={cx('plan-table', !rows.length && 'plan-empty')}
        onFocusCapture={(event) => {
          const cell = event.target.closest('td')
          if (
            !cell ||
            cell === cell.parentElement?.lastElementChild ||
            !event.currentTarget.contains(cell)
          )
            return
          const bounds = event.currentTarget.getBoundingClientRect(),
            box = cell.getBoundingClientRect()
          const sticky = cell.parentElement?.lastElementChild?.getBoundingClientRect()
          const end = sticky?.left ?? bounds.right
          if (box.right > end + 1 || box.left < bounds.left - 1)
            event.currentTarget.scrollBy({
              left: box.right > end ? box.right - end : box.left - bounds.left,
            })
        }}
      >
        <table data-order-list>
          <thead>
            <tr>
              <th style={{ width: 60 }}>序号</th>
              <th style={{ width: creating ? 215 : 'var(--plan-type, 190px)' }}>
                任务类型 <span className="red">*</span>
              </th>
              <th style={{ width: 'var(--plan-title, 268px)' }}>
                任务名
                <Check checked={prefix} onChange={(prefix) => set({ rows, prefix })}>
                  默认添加任务集名作为前缀
                </Check>
              </th>
              {!creating && <th style={{ width: 'var(--plan-after, 222px)' }}>前置任务依赖</th>}
              <th style={{ width: 'var(--plan-owner, 214px)' }}>负责人</th>
              <th style={{ width: 214 }}>责任PM</th>
              {showPriority && <th style={{ width: 196 }}>优先级</th>}
              <th style={{ width: creating ? 190 : 156 }}>所属版本</th>
              {creating && <th style={{ width: 212 }}>前置任务依赖</th>}
              <th style={{ width: 176 }}>
                <div className="row">
                  操作
                  <span className="grow" />
                  <button
                    className="plan-scroll"
                    aria-label="显示任务类型列"
                    data-tip="显示任务类型列"
                    onClick={() => list.current?.scrollTo({ left: 0 })}
                  >
                    <I.CaretLeft />
                  </button>
                  <button
                    className="plan-scroll"
                    aria-label={creating ? '显示前置任务依赖列' : '显示所属版本列'}
                    data-tip={creating ? '显示前置任务依赖列' : '显示所属版本列'}
                    onClick={() => list.current?.scrollTo({ left: list.current.scrollWidth })}
                  >
                    <I.CaretRight />
                  </button>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {!rows.length && (
              <tr>
                <td colSpan={showPriority ? 9 : 8} className="muted blank-row">
                  <span>请从下方添加子任务</span>
                </td>
              </tr>
            )}
            {rows.map((r, j) => {
              const ref = nodes[j].label
              const errors = childIssues(w, r, creating, fields)
              const deps = (
                <td>
                  <MultiSelect
                    label={'前置任务依赖 ' + (j + 1)}
                    values={r.after}
                    setValues={(after) => patch(r.id, { after })}
                    tags={1}
                    options={nodes
                      .filter((x) => x.id !== r.id)
                      .map((x) => ({
                        value: x.id,
                        label: x.label,
                        disabled:
                          !r.after.includes(x.id) &&
                          !!graphError(
                            rows.map((y) => (y === r ? { ...y, after: [...r.after, x.id] } : y)),
                          ),
                      }))}
                  />
                </td>
              )
              const people = (k: 'owner' | 'pm', inherit?: string) => (
                <td>
                  <div className="row g0">
                    <button
                      className={cx('inherit-control', !r[k] && 'blue')}
                      onClick={() => patch(r.id, { [k]: undefined })}
                      aria-label={'继承任务集' + (k === 'pm' ? '责任PM' : '负责人') + ' ' + (j + 1)}
                      data-tip="继承任务集"
                    >
                      <I.TreeStructure size={16} />
                    </button>
                    <MemberSelect
                      value={r[k] || ''}
                      error={errors[k]}
                      label={'子任务' + (k === 'pm' ? '责任PM' : '负责人') + ' ' + (j + 1)}
                      all={inherit ? '继承 · ' + who(w, inherit) : '继承任务集'}
                      onChange={(id) => patch(r.id, { [k]: id || undefined })}
                    />
                  </div>
                </td>
              )
              return (
                <tr key={r.id} {...order.target(j)} data-child={r.id}>
                  <td>
                    <div className="row g4">
                      {order.handle(j, ref)}
                      {j + 1}
                    </div>
                  </td>
                  {typeCell(r, j, errors.template)}
                  <td>
                    <div className="row g4">
                      {prefix && <span>任务集名+</span>}
                      <Input
                        maxLength={90}
                        aria-label={'子任务名称 ' + (j + 1)}
                        placeholder="请输入"
                        value={r.name}
                        onChange={(e) => patch(r.id, { name: e.target.value })}
                      />
                    </div>
                  </td>
                  {!creating && deps}
                  {people('owner', owner)}
                  {people('pm', pm)}
                  {showPriority && (
                    <td>
                      <div className="row g0">
                        <button
                          className={cx('inherit-control', !r.priority && 'blue')}
                          data-tip="继承任务集"
                          aria-label={'继承任务集优先级 ' + (j + 1)}
                          onClick={() => patch(r.id, { priority: undefined })}
                        >
                          <I.TreeStructure size={16} />
                        </button>
                        <Select<Priority | 'inherit'>
                          label={'子任务优先级 ' + (j + 1)}
                          value={r.priority ?? 'inherit'}
                          minWidth={146}
                          options={[{ label: '继承任务集', value: 'inherit' as const }, ...priorities]}
                          onChange={(priority) =>
                            patch(r.id, { priority: priority === 'inherit' ? undefined : priority })
                          }
                        />
                      </div>
                    </td>
                  )}
                  <td>
                    <div className="row g0">
                      <button
                        className={cx('inherit-control', r.version == null && 'blue')}
                        data-tip="继承任务集"
                        aria-label={'继承任务集所属版本 ' + (j + 1)}
                        onClick={() => patch(r.id, { version: undefined })}
                      >
                        <I.TreeStructure size={16} />
                      </button>
                      <Select
                        label={'子任务所属版本 ' + (j + 1)}
                        value={r.version ?? 'inherit'}
                        error={errors.version}
                        minWidth={180}
                        options={[
                          { label: '继承任务集', value: 'inherit' },
                          { label: '待规划', value: '' },
                          ...w.versions.map((v) => ({
                            label: v.name,
                            value: v.id,
                            disabled: v.lockIn || v.status === '已完成',
                          })),
                        ]}
                        onChange={(version) =>
                          patch(r.id, { version: version === 'inherit' ? undefined : version })
                        }
                      />
                    </div>
                  </td>
                  {creating && deps}
                  <td>
                    <div className="row">
                      <Button
                        small
                        variant="link"
                        disabled={!!errors.template}
                        data-tip={errors.fields || errors.template}
                        onClick={() => edit(r.id)}
                      >
                        {errors.fields && (
                          <I.WarningCircle
                            size={16}
                            weight="fill"
                            className="red"
                            aria-label={errors.fields}
                          />
                        )}
                        配置自定义字段
                      </Button>
                      <RowDelete name={ref} onDelete={() => remove(r.id)} />
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div>
        <Popover
          width={178}
          className="add-child-menu"
          open={adding}
          onChange={(v) => {
            show(v)
            search('')
          }}
          content={
            <>
              <Search value={query} set={search} placeholder="搜索" />
              <div className="col">
                {shown.map((t) => (
                  <button
                    key={t.id}
                    className="menu-item"
                    onClick={() => {
                      const id = 'C' + crypto.randomUUID()
                      update([...rows, { id, template: t.id, after: [], name: '' }])
                      show(false)
                      requestAnimationFrame(() => focusRow(id))
                    }}
                  >
                    <span className="ell">{t.name}</span>
                  </button>
                ))}
                {!shown.length && <small className="muted center">暂无可用任务类型</small>}
              </div>
            </>
          }
        >
          <Button className="plan-add" variant="link" disabled={rows.length >= 32}>
            <I.PlusCircle size={16} weight="fill" />
            添加子任务
          </Button>
        </Popover>
      </div>
      {current && (
        <ChildFields
          row={current}
          creating={creating}
          close={() => edit('')}
          save={(fields) => {
            patch(active, { fields })
            edit('')
          }}
        />
      )}
    </div>
  )
}
