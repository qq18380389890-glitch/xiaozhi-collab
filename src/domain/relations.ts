import type { Issue, Workspace } from './types'
import { ended, isSet, today } from './utils'
import { ensure } from './validate'

export const predecessors = (w: Workspace, i: Issue) =>
  w.items.filter((x) => i.predecessors?.includes(x.id))
export function blocking(w: Workspace, i: Issue) {
  return predecessors(w, i).filter((x) => !ended(x))
}
export function ancestors(w: Workspace, i: Issue) {
  const chain: Issue[] = []
  let cursor = i
  while (cursor.parent) {
    const p = w.items.find((x) => x.id === cursor.parent)
    if (!p || chain.includes(p)) break
    chain.unshift(p)
    cursor = p
  }
  return chain
}
export function autoStartWarnings(w: Workspace, i: Issue, day = today()) {
  if (i.status !== '待启动') return ['仅待启动的任务可设置自动启动']
  const reasons: string[] = []
  if ((i.start || '') < day) reasons.push('当前已超过计划开始时间')
  if (blocking(w, i).length) reasons.push('尚有未完成的前置任务')
  if (!i.owner || (!i.tickets.length && !isSet(i)) || i.tickets.some((t) => !t.owner))
    reasons.push('启动必填项尚未完成')
  return reasons
}
// Parent completion depends on children, and each dependency can itself have dependencies.
export function checkLinks(w: Workspace) {
  const done = new Set<string>(),
    stack = new Set<string>()
  const walk = (i: Issue) => {
    if (done.has(i.id)) return
    ensure(!stack.has(i.id), '前置任务与父子关系形成循环，请重新选择')
    stack.add(i.id)
    for (const child of w.items)
      if (child.parent === i.id || i.predecessors?.includes(child.id)) walk(child)
    stack.delete(i.id)
    done.add(i.id)
  }
  w.items.forEach(walk)
}
export function transferredFrom(
  w: Workspace,
  i: Issue,
  other: Issue,
  relation: '子任务' | '关联' | '前置任务',
) {
  if (relation === '子任务') return w.items.filter((x) => x.id !== i.id && x.id === other.parent)
  if (
    relation === '关联' &&
    [i.kind, other.kind].includes('缺陷') &&
    [i.kind, other.kind].includes('任务')
  ) {
    const bug = i.kind === '缺陷' ? i : other,
      task = bug === i ? other : i
    return w.items.filter((x) => x.id !== task.id && x.kind === '任务' && bug.linked.includes(x.id))
  }
  return []
}
