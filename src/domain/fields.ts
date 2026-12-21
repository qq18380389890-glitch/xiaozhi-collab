import dayjs from 'dayjs'
import {
  type Config,
  type FieldSpec,
  type FieldTarget,
  type FieldValues,
  type Ticket,
  type Workspace,
  type Member,
  dateUnits,
} from './types'
import { memberTeams } from './access'
import { who } from './utils'

/** Earlier workspaces stored just the single-select options and their display name. */
export function spec(f: Config): FieldSpec {
  return f.field || { target: '任务', kind: f.options.length ? '单选' : '单行文本', visible: true }
}
export function customFields(w: Workspace, target: string, ticket?: Ticket, form: Config[] = []) {
  return [...w.configs, ...form, ...(ticket?.outputs ?? [])]
    .filter((f) => f.category === '字段管理' && f.active && spec(f).target === target)
    .map((f) => (ticket?.requiredFields?.includes(f.id) ? { ...f, required: true } : f))
}
export function initialValues(fields: Config[]): FieldValues {
  return Object.fromEntries(
    fields.filter((f) => !!spec(f).defaultValue).map((f) => [f.id, spec(f).defaultValue!]),
  )
}
export function asList(raw: string): string[] {
  if (!raw) return []
  try {
    const a: unknown = JSON.parse(raw)
    return Array.isArray(a) && a.every((x) => typeof x === 'string') ? a : []
  } catch {
    return []
  }
}
export function packList(values: string[]) {
  return values.length ? JSON.stringify([...new Set(values)]) : ''
}
export function displayField(w: Workspace, f: Config, value: string) {
  if (!value) return ''
  switch (spec(f).kind) {
    case '人员单选':
      return who(w, value)
    case '人员多选':
      return asList(value)
        .map((id) => who(w, id))
        .join('、')
    case '多选':
      return asList(value).join('、')
    case '日期区间':
      return value.split('|').join(' 至 ')
    case 'CheckBox':
      return value === '1' ? '已勾选' : '未勾选'
    default:
      return value
  }
}
export function inGroups(m: Member, groups?: string[]) {
  return (
    !groups?.length ||
    groups.some((g) => g === 'group:' + m.group || memberTeams(m).some((t) => g === 'team:' + t))
  )
}
// With “显示所有成员” the chosen groups are recommendations, not an access rule.
export function fieldMembers(w: Workspace, field: FieldSpec) {
  const preferred: Member[] = [],
    others: Member[] = []
  for (const m of w.members) {
    if (m.removed) continue
    if (inGroups(m, field.groups)) preferred.push(m)
    else if (field.showAll) others.push(m)
  }
  return preferred.concat(others)
}
export function validStamp(s: string, unit = dateUnits[0] as FieldSpec['unit']) {
  const date = s.slice(0, 10)
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || dayjs(date).format('YYYY-MM-DD') !== date) return false
  const rest = s.slice(10)
  return unit === dateUnits[0]
    ? rest === ''
    : unit === dateUnits[1]
      ? /^ (?:上午|下午)$/.test(rest)
      : /^ (?:[01]\d|2[0-3]):[0-5]\d$/.test(rest)
}
export function fieldError(w: Workspace, f: Config, raw = '', must = f.required): string {
  const s = spec(f)
  const { kind, unit, minimum = 0, maximum = Number.MAX_SAFE_INTEGER } = s
  if (kind === '说明') return ''
  if (!raw.trim() || (kind === 'CheckBox' && raw === '0')) {
    return must ? '请' + (kind === 'CheckBox' ? '勾选' : '填写') + '「' + f.name + '」' : ''
  }
  const invalid = '请检查「' + f.name + '」的值'
  const candidates = kind.startsWith('人员') ? new Set(fieldMembers(w, s).map((m) => m.id)) : undefined
  switch (kind) {
    case '单行文本':
      return raw.length <= 260 && !/[\r\n]/.test(raw) ? '' : invalid
    case '富文本':
      return raw.length <= 2000 ? '' : invalid
    case '数字': {
      const n = Number(raw)
      if (!/^\d+$/.test(raw) || !Number.isSafeInteger(n)) return '数值只能为非负整数'
      return n >= minimum && n <= maximum ? '' : '输入值超出允许范围'
    }
    case '单选':
      return f.options.includes(raw) ? '' : invalid
    case '人员单选':
      return candidates?.has(raw) ? '' : '请选择范围内的项目成员'
    case '多选':
    case '人员多选': {
      const choices = asList(raw)
      return choices.length &&
        new Set(choices).size === choices.length &&
        choices.every((v) => (kind === '多选' ? f.options.includes(v) : candidates?.has(v)))
        ? ''
        : invalid
    }
    case '日期':
      return validStamp(raw, unit) ? '' : '请选择有效的日期和时间'
    case '日期区间': {
      const pair = raw.split('|')
      return pair.length === 2 && pair.every((v) => validStamp(v, unit)) && pair[0] <= pair[1]
        ? ''
        : '请检查日期区间的开始和结束时间'
    }
    case 'CheckBox':
      return raw === '1' ? '' : invalid
  }
}
export function boundsError({ minimum, maximum }: FieldSpec): string {
  if ([minimum, maximum].some((n) => n !== undefined && (n < 0 || !Number.isSafeInteger(n))))
    return '数值只能为非负整数'
  if (minimum !== undefined && maximum !== undefined && minimum > maximum) return '最大值不可小于最小值'
  return ''
}

export function definitionError(w: Workspace, f: Config) {
  const s = spec(f)
  if (!f.name.trim() || f.name.length > 100) return '标题请填写 1 至 100 个字符'
  if (s.kind === '说明' && !s.hint?.trim()) return '请输入说明'
  if (s.groups && !s.groups.length) return '请选择至少一个分组'
  const badBounds = boundsError(s)
  if (badBounds) return badBounds
  if (s.kind === '单选' || s.kind === '多选') {
    const all = f.options.map((o) => o.trim())
    if (!all.length || all.some((o) => !o)) return '请补全选项'
    if (new Set(all).size !== all.length) return '选项内容不可重复'
  }
  if (s.labels && s.labels.some((label) => !label.trim())) return '请补全开始和结束节点名称'
  return fieldError(w, f, s.defaultValue, false)
}
export function valuesError(
  w: Workspace,
  target: FieldTarget,
  values: FieldValues = {},
  ticket?: Ticket,
  prev?: FieldValues,
  partial = false,
  form?: Config[],
) {
  const fields = customFields(w, target, ticket, form)
  for (const key of Object.keys(values)) {
    if (!fields.some((f) => f.id === key) && values[key] !== prev?.[key]) return '所选字段已停用或不存在'
  }
  for (const f of fields) {
    if (partial && values[f.id] === prev?.[f.id]) continue
    const err = fieldError(w, f, values[f.id])
    if (err) return err
  }
  return ''
}
