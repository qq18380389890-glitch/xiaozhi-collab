import type { Issue } from './types'

export type TaskLine = {
  i: Issue
  level: number
  group?: { tasks: Issue[]; done: number; total: number }
}

// Only dispatched tasks belong to a pipeline. A generic association does not create a parent.
export function taskTree(items: Issue[], sources: Issue[], closed: (id: string) => boolean): TaskLine[] {
  const ids = new Set(items.map((i) => i.id))
  const origin = new Map<string, Issue>()
  for (const source of sources) {
    if (source.kind !== '管线实例') continue
    for (const step of source.pipeline?.steps ?? []) {
      if (step.taskId && ids.has(step.taskId)) origin.set(step.taskId, source)
    }
  }
  const children = new Map<string, Issue[]>()
  const roots: Issue[] = []
  for (const item of items) {
    // Keep the order of the filtered results, including tasks whose parent was filtered out.
    const source = !ids.has(item.parent) && origin.get(item.id)
    const parent = source ? source.id : ids.has(item.parent) ? item.parent : undefined
    if (!parent) {
      roots.push(item)
      continue
    }
    const siblings = children.get(parent)
    if (siblings) siblings.push(item)
    else {
      children.set(parent, [item])
      if (source) roots.push(source)
    }
  }
  const rows: TaskLine[] = []
  function visit(i: Issue, level: number) {
    const tasks = children.get(i.id) ?? []
    if (i.kind === '管线实例') {
      const done = i.tickets.filter((t) => t.finished).length
      rows.push({ i, level, group: { tasks, done, total: i.tickets.length } })
    } else rows.push({ i, level })
    if (!closed(i.id)) tasks.forEach((task) => visit(task, level + 1))
  }
  roots.forEach((item) => visit(item, 0))
  return rows
}
