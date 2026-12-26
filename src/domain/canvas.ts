import type { WorkNode } from './types'
import { upstream } from './graph'
export type Position = { x: number; y: number }
export type Block = Position & { id: string; w: number; h: number }
export type Line = { from: string; to: string }
export const entry = '__start',
  exit = '__end'
// An edge A → B belongs to a cycle precisely when B is also upstream of A.
export function loopLinks(nodes: WorkNode[]) {
  const loops = new Map<string, Set<string>>()
  const ancestors = new Map(nodes.map((n) => [n.id, upstream(nodes, n.id)]))
  for (const n of nodes) {
    for (const from of n.after) {
      if (from !== n.id && !ancestors.get(from)?.has(n.id)) continue
      if (!loops.has(from)) loops.set(from, new Set())
      loops.get(from)!.add(n.id)
    }
  }
  return loops
}
export function layoutWorkflow(nodes: WorkNode[], loops = loopLinks(nodes)) {
  // Draw return links without letting them swap the columns of the affected nodes.
  const order = new Map(nodes.map((n, i) => [n.id, i]))
  const level = new Map<string, number>()
  const ranks = (n: WorkNode): number => {
    if (level.has(n.id)) return level.get(n.id)!
    level.set(n.id, 0)
    const prior = nodes.filter(
      (p) =>
        n.after.includes(p.id) && !(loops.get(p.id)?.has(n.id) && order.get(p.id)! >= order.get(n.id)!),
    )
    const r = 1 + Math.max(-1, ...prior.map(ranks))
    level.set(n.id, r)
    return r
  }
  nodes.forEach(ranks)
  const columns = Array.from({ length: Math.max(0, ...level.values()) + 1 }, (_, j) =>
    nodes.filter((n) => level.get(n.id) === j),
  )
  const center = 80 + Math.max(1, ...columns.map((c) => c.length)) * 51
  const boxes = new Map<string, Block>()
  boxes.set(entry, { id: entry, x: 46, y: center - 24, w: 48, h: 48 })
  let right = 210
  columns.forEach((col, j) =>
    col.forEach((n, k) => {
      const x = n.x ?? 152 + j * 202,
        y = n.y ?? center - 18 + (k - (col.length - 1) / 2) * 102
      boxes.set(n.id, { id: n.id, x, y, w: 142, h: 36 })
      right = Math.max(right, x + 142)
    }),
  )
  boxes.set(exit, { id: exit, x: right + 62, y: center - 24, w: 48, h: 48 })
  const lines: Line[] = []
  for (const n of nodes) {
    if (n.source) lines.push({ from: entry, to: n.id })
    if (n.sink) lines.push({ from: n.id, to: exit })
    for (const from of n.after) if (boxes.has(from)) lines.push({ from, to: n.id })
  }
  return {
    boxes,
    lines,
    width: right + 158,
    height: Math.max(center * 2, ...Array.from(boxes.values()).map((b) => b.y + 96)),
  }
}
/** Prefer a short elbow. Detour around cards in intervening columns and on return paths. */
export function bend(a: Block, b: Block, cards: Block[] = []) {
  const x = a.x + a.w,
    y = a.y + a.h / 2,
    toX = b.x - 2,
    toY = b.y + b.h / 2
  const mid = (x + toX) / 2
  const start = 'M' + x + ' ' + y
  const across = (l: number, r: number, row: number) =>
    cards.some(
      (c) =>
        Math.min(l, r) < c.x + c.w + 6 &&
        Math.max(l, r) > c.x - 6 &&
        row > c.y - 6 &&
        row < c.y + c.h + 6,
    )
  const down = (col: number, top: number, bottom: number) =>
    cards.some(
      (c) =>
        Math.min(top, bottom) < c.y + c.h + 6 &&
        Math.max(top, bottom) > c.y - 6 &&
        col > c.x - 6 &&
        col < c.x + c.w + 6,
    )
  if (toX > x + 16 && !across(x + 8, mid, y) && !across(mid, toX - 8, toY) && !down(mid, y, toY)) {
    return start + 'H' + mid + 'V' + toY + 'H' + toX
  }
  const left = x + 18,
    right = toX - 18
  const top = Math.min(a.y, b.y) - 28,
    bottom = Math.max(a.y + a.h, b.y + b.h) + 28
  const rows = new Set([top, bottom])
  for (const c of cards) {
    rows.add(c.y - 20)
    rows.add(c.y + c.h + 20)
  }
  const cost = (v: number) => Math.abs(v - y) + Math.abs(v - toY)
  const lane =
    [...rows]
      .filter((v) => v >= 8)
      .sort((l, r) => cost(l) - cost(r))
      .find((v) => !across(left, right, v) && !down(left, y, v) && !down(right, v, toY)) ??
    Math.max(8, top)
  return start + 'H' + left + 'V' + lane + 'H' + right + 'V' + toY + 'H' + toX
}
export function changeWire(nodes: WorkNode[], line: Line, remove = false) {
  const { from, to } = line
  if (from === to || from === exit || to === entry || (from === entry && to === exit)) return nodes
  return nodes.map((n) => {
    if (n.id === to) {
      if (from === entry) return { ...n, source: !remove, ...(!remove ? { after: [] } : {}) }
      return {
        ...n,
        after: remove ? n.after.filter((id) => id !== from) : [...new Set([...n.after, from])],
        source: false,
      }
    }
    if (n.id === from) {
      if (to === exit) return { ...n, sink: !remove }
      if (!remove) return { ...n, sink: false }
    }
    if (from !== entry && to === exit && !remove && n.after.includes(from))
      return { ...n, after: n.after.filter((a) => a !== from) }
    return n
  })
}
export function addNode(
  nodes: WorkNode[],
  id: string,
  check: boolean,
  after?: string,
  point?: Position,
): WorkNode[] {
  const n: WorkNode = {
    id,
    name: check ? '审核单' : '执行单',
    planned: 8,
    check,
    source: false,
    sink: false,
    after: [],
    ...point,
  }
  if (!after) return [...nodes, n]
  const prev = nodes.find((p) => p.id === after)
  n.sink = !!prev?.sink
  n.after = prev ? [prev.id] : []
  n.source = after === entry
  if (!nodes.length) n.sink = true
  return [
    ...nodes.map((p) => {
      if (p === prev) return { ...p, sink: false }
      if (after === entry && p.source) return { ...p, source: false, after: [id] }
      if (p.after.includes(after))
        return { ...p, after: p.after.map((old) => (old === after ? id : old)) }
      return p
    }),
    n,
  ]
}
