import { memberTeams } from './access'
import dayjs from 'dayjs'
import type {
  Workspace,
  Issue,
  State,
  Action,
  Condition,
  Ticket,
  Kind,
  FieldName,
  Matcher,
  SortRule,
} from './types'
import { me } from './types'
import { ready, runnable } from './graph'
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
export const late = (i: Issue, now = today()) => !i.unscheduled && !!i.end && i.end < (i.finished || now)
export const isSet = (i: Issue) => i.kind === '任务' && (i.mode ?? i.type) === '任务集'
export const current = (i: Issue) => runnable(i)[0] as Ticket | undefined
export const progress = (i: Issue) =>
  ended(i)
    ? 100
    : i.type === '缺陷集'
      ? Math.floor((100 * (i.defectCursor || 0)) / (i.defectPlan?.length || 4))
      : (i.childProgress ??
        (i.tickets.length
          ? Math.round((i.tickets.filter((t) => t.finished).length / i.tickets.length) * 100)
          : (
              { 进行中: 50, 回归验证中: 50, 缺陷处理中: 50, 处理中: 50 } as Partial<
                Record<State, number>
              >
            )[i.status] || 0))
export const manualWork = (i: Issue, t: Ticket) =>
  i.rules?.startFirst === false && !t.began && !t.finished && !(t.after?.length ?? i.tickets.indexOf(t))
export const needsChildren = (i: Issue) => !isSet(i) || i.rules?.blockChildren !== false
export function ticketStatus(i: Issue, t: Ticket) {
  return t.finished
    ? '已完成'
    : ready(i, t)
      ? i.status === '待启动' || manualWork(i, t)
        ? '待启动'
        : '进行中'
      : '未激活'
}
export function nextAction(i: Issue, t = current(i)): Action | undefined {
  switch (i.status) {
    case '待启动':
      return '启动'
    case '进行中':
      if (t && manualWork(i, t)) return '开始'
      return t?.check ? '通过' : t ? '完成' : '完成任务'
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
  return (
    i.owner === me ||
    i.pipeline?.ownerIds?.includes(me) ||
    runnable(i).some((t) => t.owner === me) ||
    (i.kind === '缺陷' && i.qa === me)
  )
}
export const textMatch = (i: Issue, q: string) =>
  !q.trim() ||
  [i.id, i.title, i.description, i.type, ...i.tickets.map((t) => t.name)].some((v) =>
    v.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()),
  )
export function fieldValue(w: Workspace, i: Issue, field: FieldName, t?: Ticket): string {
  const row = t || i
  switch (field) {
    case '状态':
      return t ? ticketStatus(i, t) : i.status
    case '优先级':
      return i.priority
    case '负责人':
      return row.owner
    case '所属版本':
      return i.version
    case '任务类型':
      return i.type
    case '名称':
      return t?.name || i.title
    case '是否逾期':
      return !row.finished && row.end < today() && !row.unscheduled ? '是' : '否'
    case '业务组':
      return person(w, row.owner)?.group || ''
    case '编号':
      return row.id
    case '当前工单':
      return current(i)?.name || ''
    case '关注人':
      return i.following ? me : ''
    case '责任PM':
      return i.pm
    case '跟进QA':
      return i.qa
    case '创建人':
      return i.creator
    case '计划开始时间':
      return row.unscheduled ? '' : row.start
    case '计划结束时间':
      return row.unscheduled ? '' : row.end
    case '实际开始时间':
      return row.began || ''
    case '实际结束时间':
      return row.finished || ''
    case '创建时间':
      return i.created
    case '计划工时':
      return String(row.planned)
    case '实际工时':
      return String(row.actual)
    case '严重程度':
      return i.severity || ''
    case '复现概率':
      return i.frequency || ''
    case '处理结果':
      return i.resolution || ''
    case '描述':
      return i.description
  }
}
export const personFields: FieldName[] = ['负责人', '创建人', '跟进QA', '责任PM', '关注人']
export const numberFields: FieldName[] = ['计划工时', '实际工时']
export const textFields: FieldName[] = ['名称', '编号', '当前工单', '描述', '处理结果']
export const dateModes = ['今日（当前日期）', '昨天', '明天', '7天前', '7天后', '指定日期']
export function resolveDate(s: string) {
  const i = dateModes.indexOf(s)
  return i < 0 || i === dateModes.length - 1 ? s : addDays([0, -1, 1, -7, 7][i])
}
export function includesPerson(w: Workspace, id: string, choice: string) {
  const member = person(w, id)
  return (
    choice === id ||
    (choice === 'self' && id === me) ||
    choice === 'group:' + member?.group ||
    (!!member && memberTeams(member).some((t) => choice === 'team:' + t))
  )
}
export function matches(
  w: Workspace,
  i: Issue,
  conditions: Condition[],
  match: Matcher = 'all',
  t?: Ticket,
) {
  function test(c: Condition) {
    const { field, op, value } = c
    const actual = fieldValue(w, i, field, t)
    if (op === '为空' || op === '不为空') return op === '为空' ? !actual : !!actual
    const wanted = field.endsWith('时间') ? resolveDate(value) : value
    if (op === '包含' || op === '不包含') {
      const found = actual.toLocaleLowerCase().includes(wanted.toLocaleLowerCase())
      return op === '包含' ? found : !found
    }
    if (op === '等于' || op === '不等于') {
      const found = [wanted, ...(c.extra || [])].some((x) =>
        personFields.includes(field) ? includesPerson(w, actual, x) : actual === x,
      )
      return op === '等于' ? found : !found
    }
    if (!actual) return false
    const diff = numberFields.includes(field)
      ? Number(actual) - Number(wanted)
      : actual.localeCompare(wanted)
    if (op === '不早于' || op === '大于等于') return diff >= 0
    if (op === '不晚于' || op === '小于等于') return diff <= 0
    return op === '早于' || op === '小于' ? diff < 0 : diff > 0
  }
  if (!conditions.length) return true
  const groups = new Map<string, Condition[]>()
  const results: boolean[] = []
  for (const c of conditions) {
    if (!c.group) results.push(test(c))
    else {
      const group = groups.get(c.group) || []
      group.push(c)
      groups.set(c.group, group)
    }
  }
  for (const group of groups.values())
    results.push(group[0].logic === 'any' ? group.some(test) : group.every(test))
  return match === 'all' ? results.every(Boolean) : results.some(Boolean)
}
export function compareItems(w: Workspace, a: Issue, b: Issue, order: SortRule[]) {
  function sortValue(i: Issue, field: FieldName) {
    const x = fieldValue(w, i, field)
    return personFields.includes(field) ? who(w, x) : field === '所属版本' ? verName(w, x) : x
  }
  for (const { field, direction } of order) {
    const left = sortValue(a, field),
      right = sortValue(b, field)
    if (!left !== !right) return left ? -1 : 1
    const delta = numberFields.includes(field)
      ? Number(left) - Number(right)
      : field === '状态'
        ? statesOf(a.kind).indexOf(a.status) - statesOf(b.kind).indexOf(b.status)
        : left.localeCompare(right, 'zh-CN', { numeric: true })
    if (delta) return direction === 'asc' ? delta : -delta
  }
  return 0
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
