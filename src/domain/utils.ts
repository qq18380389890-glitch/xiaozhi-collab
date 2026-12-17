import dayjs from 'dayjs'
import type { Workspace, Issue, State, Action, Condition, Ticket, Kind } from './types'
import { me } from './types'
// Project calendar days use China Standard Time, even in a different browser or server time zone.
export const businessDay = (ms: number) => new Date(ms + 8 * 3600_000).toISOString().slice(0, 10)
export const today = () => businessDay(Date.now())
export const addDays = (n: number, base = today()) => dayjs(base).add(n, 'day').format('YYYY-MM-DD')
export const diffDays = (a: string, b: string) => dayjs(a).diff(dayjs(b), 'day')
export const dateStr = (s?: string) => (s ? s.replaceAll('-', '/') : '—')
export const range = (a?: string, b?: string) =>
  a ? dateStr(a) + ' - ' + (b ? dateStr(b) : '至今') : '暂未开始'
export const person = (w: Workspace, id: string) => w.members.find((m) => m.id === id)
export const who = (w: Workspace, id: string) => person(w, id)?.name || '未分配'
export const verName = (w: Workspace, id: string) =>
  w.versions.find((v) => v.id === id)?.name || '待规划'
export const ended = (i: Issue) => ['已完成', '关闭', '已处理'].includes(i.status)
export const late = (i: Issue, now = today()) => !!i.end && i.end < (i.finished || now)
export const current = (i: Issue) => i.tickets.find((t) => !t.finished)
export const progress = (i: Issue) =>
  ended(i)
    ? 100
    : i.tickets.length
      ? Math.round((i.tickets.filter((t) => t.finished).length / i.tickets.length) * 100)
      : ({ 进行中: 50, 回归验证中: 75, 缺陷处理中: 35, 处理中: 50 } as Partial<Record<State, number>>)[
          i.status
        ] || 0
export function ticketStatus(i: Issue, t: Ticket) {
  return t.finished
    ? '已完成'
    : t.id === current(i)?.id
      ? i.status === '待启动'
        ? '待启动'
        : '进行中'
      : '未激活'
}
export function nextAction(i: Issue): Action | undefined {
  switch (i.status) {
    case '待启动':
      return '启动'
    case '进行中':
      return current(i)?.check ? '通过' : '完成'
    case '打开':
    case '待处理':
      return '开始处理'
    case '缺陷处理中':
      return '提交修复'
    case '回归验证中':
      return '验证通过'
    case '处理中':
      return '结束处理'
    case '暂时搁置':
      return '恢复'
  }
}
export function relevant(i: Issue) {
  return i.owner === me || current(i)?.owner === me || (i.kind === '缺陷' && i.qa === me)
}
export const textMatch = (i: Issue, q: string) =>
  !q.trim() ||
  [i.id, i.title, i.description, i.type, ...i.tickets.map((t) => t.name)].some((v) =>
    v.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()),
  )
export function matches(w: Workspace, i: Issue, conditions: Condition[], match: 'all' | 'any' = 'all') {
  const values: Record<Condition['field'], string> = {
    状态: i.status,
    优先级: i.priority,
    负责人: i.owner,
    所属版本: i.version,
    任务类型: i.type,
    名称: i.title,
    是否逾期: late(i) && !ended(i) ? '是' : '否',
    业务组: person(w, i.owner)?.group || '',
  }
  const test = ({ field, op, value }: Condition) =>
    op === '包含'
      ? values[field].toLowerCase().includes(value.toLowerCase())
      : op === '等于'
        ? values[field] === value
        : values[field] !== value
  return !conditions.length || (match === 'all' ? conditions.every(test) : conditions.some(test))
}
export function statesOf(k: Kind): State[] {
  if (k === '缺陷') return ['打开', '缺陷处理中', '回归验证中', '关闭']
  if (k === '反馈') return ['待处理', '处理中', '暂时搁置', '已处理']
  return ['待启动', '进行中', '已完成']
}
export const total = (ts: Ticket[], field: 'planned' | 'actual') =>
  ts.reduce((sum, t) => sum + t[field], 0)
export function dateShift<T extends { start: string; end: string }>(row: T, n: number): T {
  return { ...row, start: addDays(n, row.start), end: addDays(n, row.end) }
}
export const formatSize = (n: number) =>
  n < 1024 ? n + ' B' : n < 1048576 ? Math.ceil(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB'
