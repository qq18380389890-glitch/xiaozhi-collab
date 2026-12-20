import { Fragment, useRef, useState, type ReactElement } from 'react'
import { app, useApp, useData } from '../store'
import { priorities, type Issue, type BatchRule } from '../domain/types'
import {
  changeFields,
  describeValue,
  frequencyOptions,
  invalidRule,
  previewBatch,
  severityOptions,
  type ChangeField,
} from '../domain/batch'
import {
  Button,
  Check,
  cx,
  DateRange,
  Field,
  IconButton,
  Input,
  MemberSelect,
  Modal,
  Popover,
  Select,
} from '../components/ui'
import { CustomInput } from '../components/CustomField'
import * as I from '../icons'
import '../styles/matrix.css'

function Value({ field, value, set }: { field: ChangeField; value: string; set: (v: string) => void }) {
  const w = useData()
  const label = '变更为'
  if (field.config) return <CustomInput field={field.config} value={value} set={set} label={label} />
  if (field.key === 'schedule') {
    const [start = '', end = ''] = value.split('|')
    return <DateRange start={start} end={end} set={(a, b) => set(a + '|' + b)} label={label} />
  }
  if (field.key === 'planned')
    return (
      <Input
        aria-label={label}
        inputMode="decimal"
        placeholder="请输入计划工时"
        value={value}
        onChange={(e) => set(e.target.value)}
        maxLength={7}
      />
    )
  if (['owner', 'pm', 'qa'].includes(field.key))
    return <MemberSelect value={value} onChange={set} label={label} />
  return (
    <Select
      label={label}
      value={value}
      onChange={set}
      options={
        field.key === 'priority'
          ? priorities
          : field.key === 'version'
            ? w.versions.map((v) => ({
                value: v.id,
                label: v.name + (v.lockIn ? '（已锁定）' : ''),
                disabled: v.lockIn || v.status === '已完成',
              }))
            : field.key === 'severity'
              ? severityOptions
              : frequencyOptions
      }
    />
  )
}
type RuleProps = {
  fields: ChangeField[]
  initial?: BatchRule
  save: (rule: BatchRule) => void
  remove?: () => void
  children: ReactElement
}
function ChangeControl({ children, initial, save, remove, fields }: RuleProps) {
  const w = useData()
  const [draft, edit] = useState<{
    key: string
    action: BatchRule['action'] | ''
    value: string
    reason?: string
  }>()
  const field = fields.find((f) => f.key === draft?.key)
  const rule = draft && draft.action ? { ...draft, action: draft.action } : undefined
  const error = rule && field ? invalidRule(w, field, rule) : ''
  const large = field?.key === 'schedule' || field?.config?.field?.kind === '富文本'
  const close = () => edit(undefined)
  return (
    <Popover
      width={large ? 332 : 240}
      side={initial ? 'top' : 'left'}
      align="end"
      open={!!draft}
      onChange={(open) => edit(open ? initial || { key: '', action: '', value: '' } : undefined)}
      className="matrix-editor"
      content={
        draft && (
          <>
            <div className="col">
              <Field label={initial ? '编辑变更字段' : '添加变更字段'}>
                <Select
                  label="变更字段"
                  value={draft.key}
                  onChange={(key) => edit({ key, value: '', action: '' })}
                  options={fields.map((f) => ({ label: f.label, value: f.key }))}
                  searchable={fields.length > 10}
                />
              </Field>
              <Field label="变更行为">
                <Select
                  label="变更行为"
                  disabled={!field}
                  value={draft.action}
                  onChange={(action) => edit({ ...draft, action, value: '' })}
                  options={field?.clearable ? ['变更', '清空'] : ['变更']}
                />
              </Field>
              {draft.action !== '清空' && (
                <Field
                  label="变更为"
                  error={!!draft.value && field?.key !== 'version' ? error : undefined}
                >
                  {field && draft.action ? (
                    <Value
                      field={field}
                      value={draft.value}
                      set={(value) => edit({ ...draft, value })}
                    />
                  ) : (
                    <Select label="变更为" options={[]} disabled value="" onChange={() => {}} />
                  )}
                </Field>
              )}
              {field?.key === 'version' && (
                <Field label="变更原因" required>
                  <textarea
                    aria-label="变更原因"
                    placeholder="请填写变更原因"
                    maxLength={300}
                    value={draft.reason || ''}
                    onChange={(e) => edit({ ...draft, reason: e.target.value })}
                  />
                </Field>
              )}
            </div>
            <footer className="row">
              {remove && (
                <IconButton
                  small
                  className="red"
                  icon={I.Trash}
                  label="删除变更字段"
                  onClick={() => {
                    remove()
                    close()
                  }}
                />
              )}
              <Button className="push" small onClick={close}>
                取消
              </Button>
              <Button
                small
                variant="primary"
                disabled={!field || !rule || !!error}
                onClick={() => {
                  if (rule) save(rule)
                  close()
                }}
              >
                确定
              </Button>
            </footer>
          </>
        )
      }
    >
      {children}
    </Popover>
  )
}
export default function ChangeMatrix({
  rows,
  close,
  applied,
}: {
  rows: Issue[]
  close: () => void
  applied: () => void
}) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const [ids, select] = useState(() => rows.map((i) => i.id)),
    [rules, configure] = useState<BatchRule[]>([])
  const grid = useRef<HTMLDivElement>(null)
  const selected = new Set(ids)
  const fields = changeFields(w, rows)
  const plan = previewBatch(w, rows, rules)
  const columns = rules.map((rule) => fields.find((f) => f.key === rule.key))
  const available = fields.filter((f) => !rules.some((r) => r.key === f.key))
  const counts = rules.map(
    (_, k) =>
      plan.changes.filter(({ issue, cells }) => selected.has(issue.id) && cells[k]?.state === '可变更')
        .length,
  )
  const total = counts.reduce((a, b) => a + b, 0)
  const affected = plan.affected.filter(({ issue }) => selected.has(issue.id)).length
  const kind = rows[0]?.kind || '任务'
  const max = rules.length >= 24 || !available.length
  function add(rule: BatchRule) {
    configure([...rules, rule])
    requestAnimationFrame(() => {
      if (grid.current) grid.current.scrollLeft = grid.current.scrollWidth
    })
  }
  async function save() {
    if (!total || plan.error) return
    const result = await app().send(
      {
        type: 'batch',
        ids: rows.filter((i) => selected.has(i.id)).map((i) => i.id),
        rules: rules.filter((_, k) => counts[k] > 0),
        expected: total,
      },
      '已变更 ' + affected + ' 项，共 ' + total + ' 处',
    )
    if (result) {
      close()
      applied()
    }
  }
  return (
    <Modal
      title="批量变更"
      width={1720}
      className="matrix-dialog version-dialog"
      onClose={close}
      footer={
        <>
          {plan.error ? (
            <span className="red grow" role="alert">
              {plan.error}
            </span>
          ) : (
            rules.length > 0 && (
              <small className="secondary grow" aria-live="polite">
                将变更 {affected} 项，共 {total} 处
                {total < ids.length * rules.length ? '。仅提交可变更的字段。' : ''}
              </small>
            )
          )}
          <Button onClick={close}>取消</Button>
          <Button
            variant="primary"
            busy={pending}
            disabled={!total || !!plan.error || ids.length > 250}
            onClick={save}
          >
            确定
          </Button>
        </>
      }
    >
      <div className="dialog-body">
        <div className="matrix-layout">
          <div className="matrix-grid" ref={grid}>
            <table aria-label="批量变更预览">
              <colgroup>
                <col className="m-select" />
                <col className="m-id" />
                <col className="m-title" />
                {rules.map((r) => (
                  <Fragment key={r.key}>
                    <col className="m-value" />
                    <col className="m-state" />
                  </Fragment>
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th rowSpan={2} className="m-pin first">
                    <Check
                      label="选择全部变更项"
                      checked={!!rows.length && ids.length === rows.length}
                      mixed={!!ids.length && ids.length < rows.length}
                      onChange={(on) => select(on ? rows.map((i) => i.id) : [])}
                    />
                  </th>
                  <th rowSpan={2} className="m-pin second">
                    编号
                  </th>
                  <th rowSpan={2} className="m-pin third">
                    {kind}
                  </th>
                  {rules.map((r, j) => (
                    <Fragment key={r.key}>
                      <th data-tip={columns[j]?.label}>变更字段：{columns[j]?.label}</th>
                      <th>变更行为：{r.action}</th>
                    </Fragment>
                  ))}
                </tr>
                <tr>
                  {rules.map((r, j) => {
                    const next = columns[j] ? describeValue(w, columns[j]!, r) : '—'
                    return (
                      <th colSpan={2} data-tip={r.reason || next} key={r.key}>
                        {r.action === '清空' ? '—' : '变更为：' + next}
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {plan.changes.map(({ issue: i, cells }) => (
                  <tr key={i.id} className={cx(!selected.has(i.id) && 'unchecked')}>
                    <td className="m-pin first">
                      <Check
                        label={'选择变更 ' + i.id}
                        checked={selected.has(i.id)}
                        onChange={(on) => select(on ? [...ids, i.id] : ids.filter((id) => id !== i.id))}
                      />
                    </td>
                    <td className="m-pin second">{i.id}</td>
                    <td className="m-pin third">
                      <button className="blue ell" data-tip={i.title} onClick={() => app().detail(i.id)}>
                        {i.title}
                      </button>
                    </td>
                    {cells.map((cell, j) => (
                      <Fragment key={rules[j].key}>
                        <td data-tip={cell.current}>{cell.current}</td>
                        <td>
                          <span
                            tabIndex={0}
                            className={
                              'status status-' +
                              (cell.state === '可变更'
                                ? 'blue'
                                : cell.state === '无此字段'
                                  ? 'gray'
                                  : 'orange')
                            }
                            data-tip={cell.reason}
                          >
                            {cell.state}
                          </span>
                        </td>
                      </Fragment>
                    ))}
                  </tr>
                ))}
                <tr className="m-fill" aria-hidden>
                  <td className="m-pin first" colSpan={3} />
                  {!!rules.length && <td colSpan={rules.length * 2} />}
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td className="m-pin first" colSpan={3}>
                    已选 <span className="blue">{ids.length}</span> 项
                    {ids.length > 250 && <small className="red"> 最多 250 项</small>}
                  </td>
                  {rules.map((r, k) => (
                    <td key={r.key} colSpan={2}>
                      <div className="row g4">
                        可变更 <span className="blue">{counts[k]}</span> 条
                        <ChangeControl
                          initial={r}
                          fields={fields.filter((f) => f.key === r.key || available.includes(f))}
                          save={(rule) => configure(rules.map((x) => (r === x ? rule : x)))}
                          remove={() => configure(rules.filter((x) => x !== r))}
                        >
                          <IconButton
                            className="push"
                            icon={I.PencilSimpleLine}
                            size={15}
                            small
                            label={'编辑' + columns[k]?.label + '变更'}
                          />
                        </ChangeControl>
                      </div>
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <ChangeControl fields={available} save={add}>
            <button
              className="m-add center"
              disabled={max}
              data-tip={max ? '已添加所有可用字段' : '添加变更字段'}
              aria-label="添加变更字段"
            >
              <I.PlusCircle size={24} />
            </button>
          </ChangeControl>
        </div>
      </div>
    </Modal>
  )
}
