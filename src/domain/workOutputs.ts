import type { FormDef, WorkNode } from './types'

export type OutputRow = { node: WorkNode; field: FormDef; consumers: WorkNode[] }
export function outputRows(nodes: WorkNode[]): OutputRow[] {
  const rows = nodes.flatMap((node) =>
    (node.outputs ?? []).map((field) => ({
      node,
      field,
      consumers: nodes.filter((n) => n.inputs?.some((r) => r.node === node.id && r.field === field.id)),
    })),
  )
  return rows.sort((a, b) => (a.field.summaryOrder ?? Infinity) - (b.field.summaryOrder ?? Infinity))
}

// A referenced field is identified by its producing ticket as well as its id.
export function setOutput(nodes: WorkNode[], owner: string, field: FormDef) {
  return nodes.map((n) => {
    if (n.id !== owner) return n
    const fields = n.outputs ?? []
    return {
      ...n,
      outputs: fields.some((f) => f.id === field.id)
        ? fields.map((f) => (f.id === field.id ? field : f))
        : [...fields, field],
    }
  })
}
export function dropOutput(nodes: WorkNode[], owner: string, id: string) {
  return nodes.map((n) => {
    if (n.id === owner) return { ...n, outputs: n.outputs?.filter((f) => f.id !== id) }
    if (!n.inputs?.some((r) => r.node === owner && r.field === id)) return n
    return { ...n, inputs: n.inputs.filter((r) => r.node !== owner || r.field !== id) }
  })
}
export function sortOutputs(nodes: WorkNode[], rows: OutputRow[]) {
  const ranks = new Map(rows.map((row, index) => [row.field, index]))
  return nodes.map((node) => {
    if (!node.outputs?.some((f) => ranks.has(f))) return node
    return {
      ...node,
      outputs: node.outputs
        .map((f) => ({ ...f, summaryOrder: ranks.get(f) ?? f.summaryOrder }))
        .sort((a, b) => (a.summaryOrder ?? Infinity) - (b.summaryOrder ?? Infinity)),
    }
  })
}
