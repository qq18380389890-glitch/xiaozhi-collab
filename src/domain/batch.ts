import { current, diffDays, ended, isSet, who, total, verName } from './utils'
import {
  priorities,
  type BatchRule,
  type Config,
  type Issue,
  type Workspace,
  type Patch,
  type Priority,
} from './types'
import { customFields, displayField, fieldError, spec, validStamp } from './fields'
import { isBugSet } from './defects'

export const severityOptions = ['致命', '严重', '一般', '轻微']
export const frequencyOptions = ['必定复现', '经常出现', '偶现', '无法复现']
export type ChangeField = { key: string; label: string; clearable?: boolean; config?: Config }
export const changeFields = (w: Workspace, rows: Issue[]): ChangeField[] => {
  const target = rows[0]?.kind
  const fields: ChangeField[] = [
    { key: 'schedule', label: '计划排期' },
    ...(target === '任务'
      ? [{ key: 'planned', label: '工时', clearable: true }]
      : [
          { key: 'severity', label: '严重程度' },
          { key: 'frequency', label: '复现概率' },
        ]),
    { key: 'owner', label: '负责人' },
    { key: 'pm', label: '责任PM' },
    { key: 'qa', label: '责任QA' },
    { key: 'priority', label: '优先级' },
    { key: 'version', label: '所属版本', clearable: true },
  ]
  const seen = new Set<string>()
  for (const i of rows)
    for (const config of customFields(w, i.kind, undefined, i.form)) {
      if (seen.has(config.id) || spec(config).kind === '说明' || spec(config).visible === false) continue
      seen.add(config.id)
      fields.push({
        key: 'custom:' + config.id,
        label: config.name,
        clearable: !config.required,
        config,
      })
    }
  return fields
}
export function invalidRule(w: Workspace, field: ChangeField, rule: BatchRule) {
  const v = rule.value
  if (rule.action === '清空' && !field.clearable) return '此字段不能清空'
  if (rule.key === 'version' && !rule.reason?.trim()) return '请填写变更原因'
  if (rule.action === '清空') return ''
  if (!v.trim()) return '请填写变更值'
  if (field.config) return fieldError(w, field.config, v, true)
  switch (rule.key) {
    case 'version':
      return w.versions.some((x) => x.id === v) ? '' : '请选择已有版本'
    case 'schedule': {
      const [start, end, extra] = v.split('|')
      return !validStamp(start) ||
        !end ||
        !validStamp(end) ||
        start > end ||
        extra !== undefined ||
        diffDays(end, start) > 730
        ? '请填写两年以内的排期'
        : ''
    }
    case 'planned':
      return /^\d+(?:\.(?:0|5))?$/.test(v) && Number(v) <= 10000
        ? ''
        : '请按 0.5 小时填写，最多 10000 小时'
    case 'priority':
      return priorities.some((x) => x === v) ? '' : '请选择优先级'
    case 'severity':
      return severityOptions.includes(v) ? '' : '请选择严重程度'
    case 'frequency':
      return frequencyOptions.includes(v) ? '' : '请选择复现概率'
    case 'owner':
    case 'pm':
    case 'qa':
      return w.members.some((m) => m.id === v && !m.removed) ? '' : '请选择项目成员'
    default:
      return '该字段不可变更'
  }
}

function show(w: Workspace, key: string, value: string, config?: Config) {
  if (config) return displayField(w, config, value) || '—'
  if (['owner', 'pm', 'qa'].includes(key)) return who(w, value)
  if (key === 'schedule') return value.replace('|', ' 至 ') || '未排期'
  if (key === 'version') return verName(w, value)
  if (key === 'planned') return Number(value).toFixed(1)
  return value || '—'
}
export function describeValue(w: Workspace, field: ChangeField, rule: BatchRule) {
  if (rule.action === '清空') return '—'
  return show(w, field.key, rule.value, field.config)
}
type Verdict = '可变更' | '不可变更' | '无此字段'
export type ChangeCell = { current: string; state: Verdict; reason: string }
function evaluate(w: Workspace, i: Issue, rule: BatchRule, patch: Patch): ChangeCell {
  const key = rule.key,
    clear = rule.action === '清空',
    value = clear ? '' : rule.value
  const custom = key.startsWith('custom:')
  const config = custom
    ? customFields(w, i.kind, undefined, i.form).find((c) => c.id === key.slice(7))
    : undefined
  const old = custom
    ? i.fields?.[key.slice(7)] || ''
    : key === 'schedule'
      ? i.unscheduled
        ? ''
        : i.start + '|' + i.end
      : String(i[key as keyof Issue] ?? '')
  const cell = (state: Verdict, reason: string): ChangeCell => ({
    current: state === '无此字段' ? '—' : show(w, key, old, config),
    state,
    reason,
  })
  const skip = (reason: string) => cell('不可变更', reason)
  if (
    (custom && (!config || spec(config).visible === false || spec(config).kind === '说明')) ||
    (isBugSet(i) && ['severity', 'frequency'].includes(key)) ||
    (key === 'planned' && (i.kind !== '任务' || isSet(i)))
  )
    return cell('无此字段', '该类型不使用此字段')
  if (old === value || (key === 'planned' && Number(old) === Number(value)))
    return skip('当前值与变更值相同')
  if (ended(i) && key !== 'version') return skip('工作项已经结束')
  if (config) {
    const error = fieldError(w, config, value)
    if (error) return skip(error)
    patch.fields = { ...i.fields, ...patch.fields, [config.id]: value }
  } else
    switch (key) {
      case 'planned': {
        const t = current(i) ?? i.tickets.at(-1)
        const reserved = i.mode === '美术资产任务' ? 0 : total(i.tickets, 'planned') - (t?.planned ?? 0)
        if (Number(value) < reserved) return skip('其他工单已有 ' + reserved + ' 小时')
        patch.planned = Number(value)
        break
      }
      case 'schedule':
        if (isSet(i)) return skip('排期由子任务汇总')
        ;[patch.start, patch.end] = value.split('|')
        break
      case 'version': {
        const from = w.versions.find((v) => v.id === i.version),
          to = w.versions.find((v) => v.id === value)
        if (from?.lockOut || from?.status === '已完成') return skip('来源版本已锁定移出')
        if (to?.lockIn || to?.status === '已完成') return skip('目标版本已锁定移入')
        patch.version = value
        break
      }
      case 'priority':
        patch.priority = value as Priority
        break
      case 'owner':
      case 'pm':
      case 'qa':
      case 'severity':
      case 'frequency':
        patch[key] = value
        break
      default:
        return skip('该字段不支持变更')
    }
  return cell('可变更', clear ? '清空现有值' : '将修改为 ' + show(w, key, value, config))
}

/** The UI and the API use identical rules. The API rebuilds the patch instead of trusting a client preview. */
export function previewBatch(w: Workspace, rows: Issue[], rules: BatchRule[]) {
  const available = changeFields(w, rows)
  const duplicate = new Set(rules.map((r) => r.key)).size !== rules.length
  const error = duplicate
    ? '同一字段不能重复添加'
    : rows.some((i) => !['任务', '缺陷'].includes(i.kind) || i.kind !== rows[0].kind)
      ? '请选择同一种工作项'
      : rules
          .map((r) => {
            const field = available.find((f) => f.key === r.key)
            return field ? invalidRule(w, field, r) : '字段已停用或不存在'
          })
          .find(Boolean) || ''
  const changes = rows.map((issue) => {
    const patch: Patch = {}
    const cells = error ? [] : rules.map((rule) => evaluate(w, issue, rule, patch))
    return { issue, patch, cells }
  })
  const counts = rules.map(
    (_, index) => changes.filter((row) => row.cells[index]?.state === '可变更').length,
  )
  const affected = changes.filter((row) => Object.keys(row.patch).length)
  return { changes, counts, affected, total: counts.reduce((a, b) => a + b, 0), error }
}
