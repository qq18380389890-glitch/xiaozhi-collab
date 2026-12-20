import { useState } from 'react'
import { type Config, type FieldValues } from '../domain/types'
import { asList, packList, spec, fieldError, inGroups } from '../domain/fields'
import { Avatar, Button, Check, DateRange, Field, Input, Modal, MultiSelect, Select, cx } from './ui'
import { Description, Editor } from './Description'
import { useData } from '../store'
export type CustomProps = {
  field: Config
  value: string
  set: (value: string) => void
  disabled?: boolean
  label?: string
  inline?: boolean
  invalid?: boolean
  dismiss?: (cancel: boolean) => void
}
export function CustomInput({
  field: f,
  value,
  set,
  disabled,
  label = f.name,
  invalid,
  inline,
  dismiss,
}: CustomProps) {
  const w = useData()
  const s = spec(f),
    kind = s.kind
  const inputHint = s.hint || '请输入',
    choiceHint = s.hint || '请选择'
  if (kind === '说明') return <Description value={s.hint || f.description} />
  if (kind === 'CheckBox')
    return (
      <Check
        disabled={disabled}
        label={label}
        checked={value === '1'}
        onChange={(v) => set(v ? '1' : '0')}
      >
        {s.hint || '确认'}
      </Check>
    )
  if (kind === '富文本')
    return disabled ? (
      <Description value={value || '空'} />
    ) : (
      <Editor value={value} label={label} set={set} placeholder={s.hint || '暂无内容'} />
    )
  if (kind === '日期' || kind === '日期区间') {
    const [a = '', b = ''] = value.split('|')
    return (
      <DateRange
        label={label}
        startOpen={inline}
        onDismiss={() => dismiss?.(true)}
        start={a}
        end={b}
        clearable={!f.required}
        single={kind === '日期'}
        unit={s.unit}
        disabled={disabled}
        labels={s.labels}
        set={(start, end) => set(end ? start + '|' + end : start)}
      />
    )
  }
  if (kind === '单行文本' || kind === '数字')
    return (
      <Input
        value={value}
        disabled={disabled}
        aria-label={label}
        aria-invalid={invalid || undefined}
        maxLength={kind === '数字' ? 16 : 260}
        placeholder={inputHint}
        inputMode={kind === '数字' ? 'numeric' : 'text'}
        onChange={(e) => set(e.target.value)}
      />
    )
  const people = kind.startsWith('人员')
  const options = people
    ? w.members
        .filter((m) => !m.removed && (s.showAll || inGroups(m, s.groups)))
        .map((m) => ({
          value: m.id,
          label: m.name,
          icon: <Avatar id={m.id} size={22} />,
          disabled: !inGroups(m, s.groups),
          keywords: m.dept + ' ' + m.group,
        }))
    : f.options.filter(Boolean)
  if (kind === '单选' || kind === '人员单选')
    return (
      <Select
        inline={inline}
        onDismiss={dismiss}
        label={label}
        searchable={people}
        options={f.required ? options : [{ value: '', label: choiceHint }, ...options]}
        emptyLabel={choiceHint}
        placeholder={choiceHint}
        value={value}
        onChange={set}
        disabled={disabled}
      />
    )
  const values = asList(value)
  if (!inline && s.flat && kind === '多选')
    return (
      <div className="row wrap flat-choices">
        {f.options.map((o, j) => (
          <Check
            key={j}
            disabled={disabled}
            checked={values.includes(o)}
            onChange={(on) => set(packList(on ? [...values, o] : values.filter((v) => v !== o)))}
          >
            {o}
          </Check>
        ))}
      </div>
    )
  return (
    <MultiSelect
      inline={inline}
      onDismiss={dismiss}
      label={label}
      placeholder={choiceHint}
      values={values}
      setValues={(v) => set(packList(v))}
      disabled={disabled}
      searchable={people}
      options={options}
      tags={3}
    />
  )
}
export function CustomField(props: CustomProps & { error?: string }) {
  const { field: f, value, error } = props
  const w = useData()
  const [touched, mark] = useState(false)
  const invalid = error || (touched && !!value && fieldError(w, f, value, false)) || undefined
  return (
    <Field
      className={cx('custom-field', spec(f).kind === '说明' && 'field-help')}
      label={props.label || f.name}
      required={f.required}
      error={invalid}
      hint={
        f.description && spec(f).kind !== '说明' ? (
          <small className="muted ell" data-tip={f.description}>
            {f.description}
          </small>
        ) : undefined
      }
    >
      <div onBlur={() => mark(true)}>
        <CustomInput {...props} invalid={!!invalid} />
      </div>
    </Field>
  )
}
export function MissingFields({
  taskFields,
  workFields,
  proceed,
  close,
  action,
}: {
  taskFields: Config[]
  workFields: Config[]
  proceed: (task: FieldValues, work: FieldValues) => void
  close: () => void
  action: string
}) {
  const w = useData()
  const rows = [...taskFields, ...workFields]
  const [values, write] = useState<FieldValues>(() =>
    Object.fromEntries(rows.map((f) => [f.id, spec(f).defaultValue || ''])),
  )
  const invalid = rows.some((f) => fieldError(w, f, values[f.id]))
  const collect = (fields: Config[]) => Object.fromEntries(fields.map((f) => [f.id, values[f.id]]))
  return (
    <Modal
      title="完善必填项"
      onClose={close}
      width={560}
      className="standard-modal missing-modal"
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button
            variant="primary"
            disabled={invalid}
            onClick={() => proceed(collect(taskFields), collect(workFields))}
          >
            继续操作（{action}）
          </Button>
        </>
      }
    >
      <div className="dialog-body fields-stack">
        {rows.map((f) => (
          <CustomField
            key={f.id}
            field={f}
            value={values[f.id]}
            set={(v) => write({ ...values, [f.id]: v })}
          />
        ))}
      </div>
    </Modal>
  )
}
