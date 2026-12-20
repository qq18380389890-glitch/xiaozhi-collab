import type { Workspace, Condition, SavedView, TrackKind, ViewNode } from './types'
const makeCondition = (
  field: Condition['field'],
  value: string,
  op: Condition['op'] = '等于',
): Condition => ({ field, op, value })
export function presets(kind: '任务' | '缺陷') {
  function view(
    id: string,
    name: string,
    conditions: Condition[] = [],
    scope: SavedView['scope'] = '公共',
  ): SavedView {
    return { id, name, scope, kind, conditions, query: '', match: 'all' }
  }
  return [
    view('all', '全部'),
    view('open', '未完成', [makeCondition('状态', kind === '任务' ? '已完成' : '关闭', '不等于')]),
    ...(kind === '缺陷' ? [view('verify', '回归验收中', [makeCondition('状态', '回归验证中')])] : []),
    view('scenes', '场景视图', [makeCondition('名称', '场景', '包含')]),
    view('lighting', '灯光视图', [makeCondition('名称', kind === '任务' ? '灯光' : '光', '包含')]),
    view('assets', '美术资产', [makeCondition('所属版本', 'v2')]),
    view('critical', '高优先级', [makeCondition('优先级', 'P0')]),
    view(
      'review',
      '走查专用A',
      [makeCondition('状态', kind === '任务' ? '进行中' : '回归验证中')],
      '个人',
    ),
    view('ready', '发布就绪', [makeCondition('状态', kind === '任务' ? '已完成' : '关闭')], '个人'),
  ]
}
export function viewList(w: Workspace, kind: TrackKind) {
  return [...presets(kind), ...w.views.filter((v) => v.kind === kind)]
}
export function publicNodes(w: Workspace, kind: TrackKind, views = viewList(w, kind)): ViewNode[] {
  const all = views.filter((v) => v.scope === '公共').map((v) => v.id)
  const layout = w.viewLists?.[kind] || [
    { id: 'all' },
    { id: 'open' },
    ...(kind === '缺陷' ? [{ id: 'verify' }] : []),
    { id: 'sceneViews', name: '场景视图组', children: ['scenes', 'lighting'] },
    { id: 'artViews', name: '美术视图', children: ['assets', 'critical'] },
  ]
  const seen = new Set<string>()
  const take = (id: string) => {
    if (!all.includes(id) || seen.has(id)) return false
    seen.add(id)
    return true
  }
  const list = layout.flatMap((v): ViewNode[] =>
    v.children ? [{ ...v, children: v.children.filter(take) }] : take(v.id) ? [{ id: v.id }] : [],
  )
  return [...list, ...all.filter(take).map((id) => ({ id }))]
}
export function insertInto(nodes: ViewNode[], id: string, folder: string, index?: number) {
  const moved = nodes.find((n) => n.id === id) || { id }
  const result = nodes
    .filter((n) => n.id !== id)
    .map((n) => (n.children ? { ...n, children: n.children.filter((c) => c !== id) } : n))
  const target = result.find((n) => n.id === folder && n.children)
  if (target?.children && !moved.children) target.children.splice(index ?? target.children.length, 0, id)
  else result.splice(index ?? result.length, 0, moved)
  return result
}
export function moveItem<T>(rows: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= rows.length || to >= rows.length || from === to) return rows
  const next = rows.slice()
  next.splice(to, 0, next.splice(from, 1)[0])
  return next
}
