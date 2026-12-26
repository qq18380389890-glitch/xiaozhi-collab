import type { Issue, Ticket, WorkNode } from './types'
// All edges use stable row ids. Dragging a row does not silently rewire its dependencies.
export function graphError(nodes: { id: string; after: string[] }[]) {
  const ids = new Map(nodes.map((x) => [x.id, x.after]))
  if (ids.size !== nodes.length) return '节点编号重复'
  const visiting = new Set<string>(),
    done = new Set<string>()
  function visit(id: string): string {
    if (done.has(id)) return ''
    if (visiting.has(id)) return '依赖关系存在循环'
    const deps = ids.get(id)
    if (!deps) return '前置节点已不存在'
    if (new Set(deps).size !== deps.length) return '前置节点重复'
    visiting.add(id)
    for (const parent of deps) {
      const error = visit(parent)
      if (error) return error
    }
    visiting.delete(id)
    done.add(id)
    return ''
  }
  for (const row of nodes) {
    const error = visit(row.id)
    if (error) return error
  }
  return ''
}
// Rows saved by the older, linear workflow have no explicit edges.
export function priorIds(tickets: Ticket[], ticket: Ticket) {
  const j = tickets.findIndex((t) => t.id === ticket.id)
  return ticket.after ?? (j > 0 ? [tickets[j - 1].id] : [])
}
export const priorTickets = (i: Issue, t: Ticket) =>
  priorIds(i.tickets, t).flatMap((id) => i.tickets.filter((k) => k.id === id))
export const ready = (i: Issue, t: Ticket) =>
  !t.finished && priorIds(i.tickets, t).every((id) => i.tickets.some((p) => p.id === id && p.finished))
export function runnable(i: Issue) {
  const list = i.tickets.filter((t) => ready(i, t))
  return list.sort((a, b) => Number(!!b.returnedFrom) - Number(!!a.returnedFrom))
}
export const afterSubmit = (i: Issue, t: Ticket) =>
  runnable({ ...i, tickets: i.tickets.map((p) => (p.id === t.id ? { ...p, finished: 'complete' } : p)) })
export function asNodes(ts: Ticket[]): WorkNode[] {
  const links = ts.map((t) => priorIds(ts, t))
  return ts.map((t, j) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    assign: t.assign ?? (t.owner ? { source: '指定成员', member: t.owner } : undefined),
    after: links[j],
    source: !links[j].length,
    sink: !links.some((a) => a.includes(t.id)),
    planned: t.planned,
    check: t.check,
    inputs: t.inputs,
    outputs: t.outputs,
  }))
}
export function upstream(nodes: Pick<WorkNode, 'id' | 'after'>[], id: string) {
  const seen = new Set<string>()
  function visit(key: string) {
    for (const p of nodes.find((n) => n.id === key)?.after || []) {
      if (seen.has(p)) continue
      seen.add(p)
      visit(p)
    }
  }
  visit(id)
  seen.delete(id)
  return seen
}
export function removeNode(nodes: WorkNode[], id: string) {
  const dropped = nodes.find((n) => n.id === id)
  if (!dropped) return nodes
  const remaining = nodes.filter((n) => n.id !== id)
  return remaining.map((n) => {
    const successor = n.after.includes(id)
    const after = Array.from(new Set(n.after.flatMap((x) => (x === id ? dropped.after : [x]))))
    const sink =
      n.sink ||
      (dropped.sink && dropped.after.includes(n.id) && !remaining.some((r) => r.after.includes(n.id)))
    return {
      ...n,
      after,
      source: n.source || (successor && dropped.source && after.length === 0),
      sink,
      inputs: n.inputs?.filter((r) => r.node !== id),
    }
  })
}
// Linear drafts use row order. In an explicit graph only the outgoing edges
// of the chosen ticket move to the new one, preserving parallel inputs.
export function insertTicketAfter(all: Ticket[], anchor: string, ticket: Ticket) {
  const index = all.findIndex((t) => t.id === anchor)
  if (index < 0) return all
  const explicit = all.some((t) => t.after !== undefined)
  const next = explicit
    ? all.map((t) => ({
        ...t,
        after: priorIds(all, t).map((id) => (id === anchor ? ticket.id : id)),
      }))
    : [...all]
  next.splice(index + 1, 0, explicit ? { ...ticket, after: [anchor] } : ticket)
  return next
}
export function includedTickets(all: Ticket[], removed: string[]) {
  if (!all.some((t) => t.after !== undefined)) return all.filter((t) => !removed.includes(t.id))
  const nodes = removed.reduce(removeNode, asNodes(all))
  return nodes.map((n) => ({ ...all.find((t) => t.id === n.id)!, after: n.after, inputs: n.inputs }))
}
export function remapWork<T extends Ticket>(tickets: T[], ids: Map<string, string>) {
  const rename = (id: string) => ids.get(id) ?? id
  return tickets.map((t) => ({
    ...t,
    id: rename(t.id),
    ...(t.after ? { after: t.after.map(rename) } : {}),
    ...(t.inputs ? { inputs: t.inputs.map((x) => ({ ...x, node: rename(x.node) })) } : {}),
  }))
}
