import { useState } from 'react'
import { app, useApp, useData } from '../store'
import {
  type Config,
  type FieldTarget,
  type FieldKind,
  type FieldSpec,
  fieldTargets,
  fieldKinds,
  dateUnits,
} from '../domain/types'
import { asList, boundsError, definitionError, fieldError, packList, spec } from '../domain/fields'
import { CustomInput } from '../components/CustomField'
import { RadioGroup } from '../components/Choice'
import { Editor, Description } from '../components/Description'
import {
  Button,
  Check,
  Confirm,
  Dropdown,
  Field,
  IconButton,
  Input,
  Modal,
  MultiSelect,
  Search,
  Select,
  cx,
} from '../components/ui'
import { Grid } from '../components/Grid'
import { useReorder } from '../components/OrderHandle'
import { groupNames } from '../domain/access'
import * as I from '../icons'

export function blankField(target: FieldTarget, kind: FieldKind = '单行文本'): Config {
  const choice = kind === '单选' || kind === '多选'
  return {
    id: '',
    category: '字段管理',
    name: '',
    description: '',
    options: choice ? ['', ''] : [],
    active: true,
    required: false,
    field: {
      target,
      kind,
      visible: true,
      hint: choice || kind.startsWith('人员') ? '请选择' : '',
      ...(kind === '日期区间' ? { labels: ['开始时间', '结束时间'] } : {}),
      ...(kind === 'CheckBox' ? { defaultValue: '0' } : {}),
    },
  }
}
export function builtins(target: FieldTarget): Config[] {
  const work = target === '工单'
  const rows: [string, FieldKind, boolean?, string[]?][] = [
    [target + '名称', '单行文本', true],
    [target === '缺陷' ? '缺陷处理负责人' : '负责人', '人员单选', true],
    ...(work
      ? []
      : ([
          ['优先级', '单选', true, ['P0', 'P1', 'P2', 'P3']],
          ['所属版本', '单选'],
          ['责任PM', '人员单选', true],
        ] as typeof rows)),
    ['计划排期', '日期区间', true],
    [work ? '工单输出' : target + '描述', '富文本', !work],
    ...(target === '缺陷'
      ? ([
          ['回归验证负责人', '人员单选', true],
          ['复现概率', '单选', true, ['必定复现', '偶现', '无法复现']],
        ] as typeof rows)
      : ([
          ['计划工时', '数字'],
          ['实际工时', '数字'],
        ] as typeof rows)),
  ]
  return rows.map(([name, kind, required = false, options = []], i) => ({
    ...blankField(target, kind),
    id: 'base_' + i,
    name,
    options,
    required,
  }))
}
export function FieldManager() {
  const w = useData()
  const [target, choose] = useState<FieldTarget>('任务')
  const [q, search] = useState('')
  const [opened, show] = useState<Config>()
  const create = () => show(blankField(target))
  const rows = [
    ...builtins(target),
    ...w.configs.filter((c) => c.category === '字段管理' && spec(c).target === target),
  ].filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div className="member-page field-manager">
      <aside className="member-nav">
        <h3>字段类型</h3>
        {fieldTargets.map((t) => (
          <button
            type="button"
            className={cx('side-item', t === target && 'active')}
            key={t}
            onClick={() => {
              choose(t)
              search('')
            }}
          >
            {t}
          </button>
        ))}
      </aside>
      <div className="member-list">
        <div className="member-toolbar row">
          <Select
            className="group-select"
            label="字段类型"
            options={fieldTargets}
            value={target}
            onChange={choose}
          />
          <Search value={q} set={search} placeholder="搜索字段" />
          <Button className="push" variant="primary" onClick={create}>
            增加自定义字段
          </Button>
        </div>
        <Grid
          rows={rows}
          className="field-grid"
          small
          rowKey={(c) => c.id}
          label={target + '字段'}
          onRow={show}
          columns={[
            {
              key: 'field-name',
              label: '字段名称',
              size: 240,
              flex: true,
              render: (f) => {
                const sys = f.id.startsWith('base_')
                return (
                  <button
                    type="button"
                    className={cx('row field-link', sys && 'muted')}
                    onClick={() => show(f)}
                  >
                    <span className="ell" data-tip={f.name}>
                      {f.name}
                    </span>
                    {sys && <span>系统字段</span>}
                    {!f.active && <small className="muted">已停用</small>}
                  </button>
                )
              },
            },
            { key: 'field-kind', label: '类型', size: 102, render: (f) => spec(f).kind },
            {
              key: 'field-required',
              label: '是否必填',
              size: 91,
              render: (f) => (f.required ? '是' : '否'),
            },
            {
              key: 'field-default',
              label: '是否默认',
              size: 91,
              render: (f) => (spec(f).visible ? '是' : '否'),
            },
          ]}
        />
      </div>
      {opened && <FieldDrawer value={opened} close={() => show(undefined)} />}
    </div>
  )
}
type Props = {
  field: Config
  write: (f: Config) => void
  disabled?: boolean
  compact?: boolean
  typeLabel?: string
}
function FieldOptions({ field: f, write, disabled, compact }: Props) {
  const s = spec(f)
  const setOptions = (options: string[]) => {
    const allowed = options.map((x) => x.trim())
    const old = s.defaultValue || ''
    const next =
      s.kind === '多选'
        ? packList(asList(old).filter((v) => allowed.includes(v)))
        : allowed.includes(old)
          ? old
          : ''
    write({ ...f, options, field: { ...s, defaultValue: next } })
  }
  const { target, handle } = useReorder(f.options, setOptions)
  return (
    <Field label="选项" required>
      <div className="options-list" data-order-list>
        {f.options.map((option, j) => {
          const dup =
            !!option.trim() && f.options.some((other, k) => k !== j && other.trim() === option.trim())
          return (
            <div key={j} className="row" {...target(j)}>
              {!disabled && handle(j, option || '选项' + (j + 1))}
              <Input
                disabled={disabled}
                aria-label={'选项 ' + (j + 1)}
                aria-invalid={dup || (!option.trim() && f.options.some((o) => o.trim())) || undefined}
                data-tip={dup ? '选项内容不可重复' : !option.trim() ? '请填写选项' : undefined}
                placeholder="请输入"
                value={option}
                onChange={(e) => setOptions(f.options.map((v, k) => (k === j ? e.target.value : v)))}
                maxLength={100}
              />
              {!disabled && (
                <IconButton
                  label={'删除选项 ' + (j + 1)}
                  disabled={f.options.length <= 1}
                  onClick={() => setOptions(f.options.filter((_, n) => n !== j))}
                >
                  <I.XCircle weight="fill" size={16} />
                </IconButton>
              )}
            </div>
          )
        })}
        {!disabled && (
          <button
            type="button"
            disabled={f.options.length >= 32}
            className={cx('add-field-option', compact && 'text-add')}
            aria-label="添加选项"
            onClick={() => setOptions([...f.options, ''])}
          >
            {compact ? (
              <>
                <I.Plus /> 添加选项
              </>
            ) : (
              <I.PlusCircle weight="fill" size={20} />
            )}
          </button>
        )}
      </div>
    </Field>
  )
}

export function FieldDefinition({
  field: f,
  write,
  disabled = false,
  compact = false,
  typeLabel = '内容类型',
}: Props) {
  const w = useData(),
    s = spec(f),
    kind = s.kind
  const set = (p: Partial<Config>) => write({ ...f, ...p })
  const patch = (p: Partial<FieldSpec>) => set({ field: { ...s, ...p } })
  const number = kind === '数字',
    checkbox = kind === 'CheckBox',
    people = kind.startsWith('人员'),
    choice = kind === '单选' || kind === '多选',
    date = kind.startsWith('日期')
  const [choosingFixed, setChoosingFixed] = useState(false)
  const [showNoteName] = useState(!f.name.trim())
  const fixedRange = compact && kind === '日期区间' && !disabled
  const useFixed = choosingFixed || !!s.defaultValue
  const numberError = number ? fieldError(w, f, s.defaultValue, false) : ''
  const rangeError = number ? boundsError(s) : ''
  const scopes = [
    ...[...new Set(w.members.filter((m) => !m.removed).map((m) => m.group))].map((label) => ({
      value: 'group:' + label,
      label,
      section: '业务组',
    })),
    ...groupNames(w).map((label) => ({ value: 'team:' + label, label, section: '用户组' })),
  ]
  const defaultField = {
    ...f,
    required: false,
    options: f.options.map((v) => v.trim()).filter(Boolean),
    field: { ...s, hint: '', flat: false },
  }
  const updateType = (kind: FieldKind) => {
    const initial = blankField(s.target, kind)
    write({
      ...f,
      options: initial.options,
      required: kind === '说明' ? false : f.required,
      field: { ...initial.field!, visible: s.visible },
    })
  }
  const hint = (label: string) => (disabled ? '空' : label)
  const edit = (
    name: string,
    value: string,
    onChange: (value: string) => void,
    placeholder = '请输入',
  ) => (
    <Input
      aria-label={name}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      maxLength={100}
      placeholder={hint(placeholder)}
      disabled={disabled}
    />
  )
  const hintField = (
    <Field label="默认提示">{edit('默认提示', s.hint || '', (hint) => patch({ hint }))}</Field>
  )
  const options = () => {
    const labels = s.labels || ['开始时间', '结束时间']
    return (
      <>
        <Field label="日期类型">
          <RadioGroup
            options={dateUnits}
            value={s.unit || dateUnits[0]}
            vertical={compact}
            disabled={disabled}
            onChange={(unit) => patch({ unit, defaultValue: '' })}
            label="日期类型"
          />
        </Field>
        {kind === '日期区间' &&
          labels.map((v, j) => {
            const title = j ? '结束节点名称' : '开始节点名称'
            return (
              <Field label={title} key={title} required>
                {edit(title, v, (text) => patch({ labels: j ? [labels[0], text] : [text, labels[1]] }))}
              </Field>
            )
          })}
      </>
    )
  }
  return (
    <div className={cx('field-definition fields-stack', compact && 'compact-definition')}>
      {!compact && (
        <Field label={typeLabel} required>
          <Select
            value={kind}
            label={typeLabel}
            options={fieldKinds}
            disabled={disabled || !!f.id}
            onChange={updateType}
          />
        </Field>
      )}
      {(!compact || kind !== '说明' || showNoteName) && (
        <Field label="标题" required>
          {edit('标题', f.name, (name) => set({ name }))}
        </Field>
      )}
      {kind !== '说明' && (
        <Field label="副标题">
          {edit('副标题', f.description, (description) => set({ description }))}
        </Field>
      )}
      {compact && people && hintField}
      {people && (
        <Field label="选项范围" required>
          <RadioGroup
            options={['全部', '指定组']}
            value={s.groups ? '指定组' : '全部'}
            onChange={(v) => patch({ groups: v === '指定组' ? [] : undefined, defaultValue: '' })}
            disabled={disabled}
            label="选项范围"
          />
          {s.groups && (
            <>
              <MultiSelect
                label="指定组"
                tags={1}
                searchable
                options={scopes}
                values={s.groups}
                setValues={(groups) => patch({ groups, defaultValue: '' })}
                disabled={disabled}
              />
              <Check
                label="是否显示所有成员"
                disabled={disabled}
                checked={!!s.showAll}
                onChange={(showAll) => patch({ showAll })}
              >
                是否显示所有成员{' '}
                <I.Question
                  size={14}
                  tabIndex={0}
                  aria-label="显示所有成员说明"
                  data-tip-side="bottom"
                  data-tip={'所选组的人员将作为推荐优先展示\n仍可选择其他项目成员'}
                />
              </Check>
            </>
          )}
        </Field>
      )}
      {(kind === '多选' || (compact && disabled && kind === '单选')) && (
        <Field label="展示样式">
          <RadioGroup
            value={s.flat ? '平铺' : '下拉'}
            label="展示样式"
            disabled={disabled}
            options={['下拉', { value: '平铺', label: '平铺', disabled: kind === '单选' }]}
            onChange={(v) => patch({ flat: v === '平铺' })}
          />
        </Field>
      )}
      {kind === '说明' ? (
        <Field label="默认提示" required>
          {disabled ? (
            <Description value={s.hint || ''} />
          ) : (
            <Editor
              label="默认提示"
              underline={compact}
              value={s.hint || ''}
              set={(hint) => patch({ hint })}
              placeholder="说明"
            />
          )}
        </Field>
      ) : (
        !checkbox && !(compact && people) && hintField
      )}
      {number && (
        <Field label="设置数值范围" error={rangeError}>
          <div className="row wrap number-bounds">
            {(['minimum', 'maximum'] as const).map((prop, j) => (
              <div key={prop} className="grow row">
                <Input
                  type="number"
                  min="0"
                  step={1}
                  aria-invalid={!!rangeError || undefined}
                  placeholder={j ? '最大数值' : '最小数值'}
                  aria-label={j ? '最大数值' : '最小数值'}
                  value={s[prop] ?? ''}
                  disabled={disabled}
                  onChange={(e) =>
                    patch({ [prop]: e.target.value === '' ? undefined : Number(e.target.value) })
                  }
                />
                {!j && <span>至</span>}
              </div>
            ))}
          </div>
        </Field>
      )}
      {choice && <FieldOptions field={f} write={write} disabled={disabled} compact={compact} />}
      {date && options()}
      {kind !== '说明' && !people && (
        <Field
          label="默认值"
          error={numberError === '输入值超出允许范围' ? '默认值须在数值范围内' : numberError}
        >
          {fixedRange && (
            <Select
              label="日期区间默认值类型"
              options={['不设置', '固定值']}
              value={useFixed ? '固定值' : '不设置'}
              onChange={(v) => {
                setChoosingFixed(v === '固定值')
                if (v === '不设置') patch({ defaultValue: '' })
              }}
            />
          )}
          {checkbox ? (
            <Select
              label="默认值"
              value={s.defaultValue || '0'}
              onChange={(defaultValue) => patch({ defaultValue })}
              options={[
                { value: '0', label: '默认不勾选' },
                { value: '1', label: '默认勾选' },
              ]}
              disabled={disabled}
            />
          ) : compact && kind === '富文本' && !disabled ? (
            <Editor
              label="默认值"
              underline
              value={s.defaultValue || ''}
              placeholder="说明"
              set={(defaultValue) => patch({ defaultValue })}
            />
          ) : (
            (!fixedRange || useFixed) && (
              <CustomInput
                field={defaultField}
                invalid={!!numberError}
                value={s.defaultValue || ''}
                label="默认值"
                disabled={disabled}
                set={(defaultValue) => patch({ defaultValue })}
              />
            )
          )}
        </Field>
      )}
      {kind !== '说明' && (
        <Field label="属性">
          <div className="row">
            <Check disabled={disabled} checked={f.required} onChange={(required) => set({ required })}>
              必填
            </Check>
            {!compact && (
              <Check
                disabled={disabled}
                checked={!!s.visible}
                onChange={(visible) => patch({ visible })}
              >
                默认
              </Check>
            )}
          </div>
        </Field>
      )}
    </div>
  )
}
function FieldDrawer({ value, close }: { value: Config; close: () => void }) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const [f, write] = useState(value),
    [editing, edit] = useState(!value.id),
    [removing, ask] = useState(false)
  const system = value.id.startsWith('base_'),
    creating = !value.id,
    s = spec(f)
  const next = { ...f, field: s, options: f.options.map((o) => o.trim()), name: f.name.trim() }
  const dup = w.configs.some(
    (o) =>
      o.category === '字段管理' &&
      o.id !== value.id &&
      o.name === next.name &&
      spec(o).target === s.target,
  )
  const error = dup ? '已存在相同名称' : definitionError(w, next)
  async function save(remove = false) {
    if ((!remove && error) || system) return
    if (
      await app().send(
        { type: 'config', value: remove ? value : next, remove },
        remove ? '字段已删除' : creating ? '已添加自定义字段' : '字段已保存',
      )
    )
      close()
  }
  function cancel() {
    if (creating) close()
    else {
      edit(false)
      write(value)
    }
  }
  return (
    <Modal
      drawer
      width={530}
      title={
        creating ? (
          '新建字段'
        ) : (
          <span className="ell" data-tip={value.name}>
            {value.name}
          </span>
        )
      }
      className="field-drawer"
      onClose={close}
      top={
        creating || system ? null : (
          <>
            {editing && (
              <small className="muted row g4">
                <I.PencilSimpleLine /> 编辑中
              </small>
            )}
            <Dropdown
              align="end"
              items={[
                {
                  label: f.active ? '停用' : '启用',
                  onClick: async () => {
                    if (
                      await app().send(
                        { type: 'config', value: { ...value, active: !value.active } },
                        '字段状态已更新',
                      )
                    )
                      close()
                  },
                },
                { label: '删除', danger: true, onClick: () => ask(true) },
              ]}
            >
              <IconButton icon={I.DotsThree} size={19} label="更多字段操作" variant="plain" small />
            </Dropdown>
            <IconButton
              icon={I.Gear}
              label="编辑字段"
              variant="plain"
              small
              size={20}
              onClick={() => edit(true)}
              disabled={editing}
            />
          </>
        )
      }
      footer={
        editing && (
          <>
            {error && f.name && error !== '请补全选项' && (
              <small className="field-error grow ell" data-tip={error}>
                {error}
              </small>
            )}
            <Button onClick={cancel}>取消</Button>
            <Button variant="primary" onClick={() => save()} disabled={!!error} busy={pending}>
              确定
            </Button>
          </>
        )
      }
    >
      <div className="dialog-body">
        <FieldDefinition field={f} write={write} disabled={!editing} />
      </div>
      {removing && (
        <Confirm
          title="删除字段"
          danger
          label="删除"
          onClose={() => ask(false)}
          onConfirm={() => save(true)}
        >
          确认删除字段「{value.name}」？既有值将不再显示。
        </Confirm>
      )}
    </Modal>
  )
}
