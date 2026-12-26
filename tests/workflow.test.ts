import { describe, expect, it } from 'vitest'
import { applyCommand } from '../src/domain/commands'
import { bend, changeWire, layoutWorkflow, loopLinks } from '../src/domain/canvas'
import { seed } from '../src/domain/seed'
import type { Command, IssueDraft, Workspace } from '../src/domain/types'
import { current, ticketStatus } from '../src/domain/utils'
import { asNodes, runnable, includedTickets, insertTicketAfter } from '../src/domain/graph'
import { dropOutput, outputRows, setOutput, sortOutputs } from '../src/domain/workOutputs'
import { workflowIssues, readRef } from '../src/domain/workflow'
const at = '2026-12-16T10:00:00Z'
const id = 'T101366'
const get = (w: Workspace) => w.items.find((i) => i.id === id)!
const run = (w: Workspace, c: Command) => applyCommand(w, c, at).workspace
describe('工单编排与流转', () => {
  it('并行分支独立办理，退回只重开指定前置节点，两路完成后启用汇合节点', () => {
    const w = seed(at.slice(0, 10))
    const [p, a, b, last] = get(w).tickets
    expect(runnable(get(w)).map((t) => t.id)).toEqual([a.id, b.id])
    const approved = run(w, { type: 'advance', id, ticket: b.id, action: '通过', note: '视觉已验收' })
    expect(ticketStatus(get(approved), last)).toBe('未激活')
    expect(() => run(approved, { type: 'advance', id, action: '完成', ticket: last.id })).toThrow(
      '不能操作',
    )
    expect(() =>
      run(approved, {
        type: 'advance',
        id,
        action: '不通过',
        ticket: a.id,
        returnTo: b.id,
        note: '不可跳到兄弟节点',
      }),
    ).toThrow('前置')
    const back = run(approved, {
      type: 'advance',
      id,
      action: '不通过',
      ticket: a.id,
      returnTo: p.id,
      note: '补录',
    })
    expect(current(get(back))).toMatchObject({ id: p.id, returnedFrom: a.id, returns: 1 })
    expect(get(back).tickets[2].finished).toBeTruthy()
    const fixed = run(back, { type: 'advance', id, action: '完成', ticket: p.id })
    expect(current(get(fixed))?.id).toBe(a.id)
    const joined = run(fixed, { type: 'advance', id, action: '通过', ticket: a.id, note: '交互已验收' })
    const t = current(get(joined))!
    expect(t.id).toBe(last.id)
    expect(t.inputs?.map((r) => readRef(joined, get(joined), r))).toEqual(['交互已验收', '视觉已验收'])
    expect(get(run(joined, { type: 'advance', id, action: '完成' })).status).toBe('已完成')
  })
  it('二次编排锁定正在办理和已完成节点，并校验缺线、回环和无效引用', () => {
    const w = seed(at.slice(0, 10)),
      i = get(w),
      nodes = asNodes(i.tickets)
    expect(workflowIssues(w, nodes)).toHaveLength(0)
    const bad = structuredClone(nodes)
    bad[0].source = false
    expect(workflowIssues(w, bad)[0].category).toBe('缺少输入/输出')
    bad[0].after = [bad[3].id]
    expect(workflowIssues(w, bad)[0].category).toBe('构成回环')
    expect(() => run(w, { type: 'workflow', id, steps: nodes.slice(0, 3) })).toThrow('输出')
    const patch = structuredClone(nodes)
    patch[1].name = '重命名进行中节点'
    expect(() => run(w, { type: 'workflow', id, steps: patch })).toThrow('已开始')
    nodes[3].name = '汇总检查'
    expect(get(run(w, { type: 'workflow', id, steps: nodes })).tickets[3].name).toBe('汇总检查')
    nodes[3].inputs = [{ node: nodes[3].id, field: 'output' }]
    expect(workflowIssues(w, nodes)[0].category).toBe('无效引用')
  })
  it('跨列依赖绕开中间卡片，新增回路只标出闭环边并保留节点顺序', () => {
    const steps = ['起草', '验收', '发布', '校验'].map((name, i) => ({
      name,
      id: String(i),
      source: i === 0,
      sink: i === 3,
      after: i ? [String(i - 1)] : [],
      check: false,
      planned: 1,
    }))
    const nodes = changeWire(steps, { from: '1', to: '3' })
    const { boxes } = layoutWorkflow(nodes)
    const cards = [...boxes.values()]
    const direct = bend(boxes.get('1')!, boxes.get('2')!, cards)
    const jump = bend(boxes.get('1')!, boxes.get('3')!, cards)
    expect(direct.match(/V/g)).toHaveLength(1)
    expect(jump.match(/V/g)).toHaveLength(2)
    const lane = Number(jump.match(/V([\d.]+)/)?.[1])
    const middle = boxes.get('2')!
    expect(lane < middle.y || lane > middle.y + middle.h).toBe(true)
    const cycle = changeWire(nodes, { from: '2', to: '1' })
    expect(loopLinks(cycle)).toEqual(
      new Map([
        ['2', new Set(['1'])],
        ['1', new Set(['2'])],
      ]),
    )
    expect(layoutWorkflow(cycle).boxes).toEqual(boxes)
    expect(changeWire(cycle, { from: '2', to: '1' }, true)).toEqual(nodes)
  })
  it('在一个分支插入工单不改动另一分支，移除后复原汇合关系与输入引用', () => {
    const tickets = get(seed(at.slice(0, 10))).tickets
    const [first, a, b, join] = tickets
    const extra = { ...a, id: 'new-review', name: '验收补录', inputs: undefined }
    const next = insertTicketAfter(tickets, a.id, extra)
    expect(next.map((t) => t.id)).toEqual([first.id, a.id, extra.id, b.id, join.id])
    expect(next[2].after).toEqual([a.id])
    expect(next[3]).toEqual(b)
    expect(next[4].after).toEqual([extra.id, b.id])
    expect(next[4].inputs).toEqual(join.inputs)
    const restored = includedTickets(next, [extra.id])
    expect(restored).toEqual(tickets)
    const fork = insertTicketAfter(tickets, first.id, extra)
    expect(fork.slice(2, 4).map((t) => t.after)).toEqual([[extra.id], [extra.id]])
    expect(fork[4]).toEqual(join)
  })
  it('复制任务重映射全部连线和输入引用，删除工单穿透前置依赖', () => {
    const w = seed(at.slice(0, 10)),
      i = get(w)
    const { tickets, title, type, owner, pm, qa, parent, priority, description, planned, start, end } = i
    const item: IssueDraft = {
      kind: '任务',
      tickets,
      title,
      type,
      owner,
      pm,
      qa,
      parent,
      priority,
      description,
      planned,
      start,
      end,
      version: '',
      attachments: [],
    }
    const copy = run(w, { type: 'create', issue: item }).items[0]
    expect(copy.tickets[1].id).not.toBe(tickets[1].id)
    expect(copy.tickets[3].inputs?.[0].node).toEqual(copy.tickets[1].id)
    expect(copy.tickets[3].after).toEqual(copy.tickets.slice(1, 3).map((t) => t.id))
    const next = includedTickets(copy.tickets, [copy.tickets[1].id])
    expect(next[2].after).toContain(copy.tickets[0].id)
    expect(next[2].inputs).toHaveLength(1)
  })
})
it('里程碑验收等待四条分支，引用依次保留各工单结果', () => {
  const target = 'T101360'
  const find = (w: Workspace) => w.items.find((item) => item.id === target)!
  let data = seed(at.slice(0, 10))
  const selected = find(data)
  expect(asNodes(selected.tickets).at(-1)?.after).toHaveLength(4)
  expect(selected.tickets.filter((t) => !!t.finished)).toHaveLength(3)
  const branches = runnable(selected)
  expect(branches.map((t) => t.name)).toEqual(['前端状态同步', '版本数据核对'])
  for (const ticket of branches)
    data = run(data, {
      type: 'advance',
      id: target,
      ticket: ticket.id,
      action: '完成',
      note: ticket.name + '已完成',
    })
  const review = current(find(data))!
  expect(review.name).toBe('联调验收')
  expect(review.inputs?.map((ref) => readRef(data, find(data), ref))).toEqual([
    '已核对工作台和任务详情的进度显示。',
    '前端状态同步已完成',
    '已覆盖完成、退回与重新提交三条路径。',
    '版本数据核对已完成',
  ])
})
describe('画布右侧的任务输出配置', () => {
  const initial = () => seed(at.slice(0, 10))
  const task = (w: Workspace) => w.items.find((i) => i.id === 'T32932')!
  it('按工单与字段匹配引用，删除一个输出不影响同名字段或其他引用', () => {
    const w = initial()
    const nodes = asNodes(task(w).tickets)
    const rows = outputRows(nodes)
    expect(rows[0].consumers.map((n) => n.name)).toEqual(['UI 验收', '发布就绪'])
    const copy = setOutput(nodes, nodes[2].id, rows[0].field)
    const left = dropOutput(copy, nodes[0].id, rows[0].field.id)
    expect(left[2].outputs).toHaveLength(2)
    expect(left[1].inputs?.map((r) => r.field)).toEqual(['compatible'])
    expect(nodes[1].inputs).toHaveLength(2)
    expect(workflowIssues(w, left)).toEqual([])
  })
  it('汇总排序、创建时的默认值与改变输出类型后清理旧值可以跨保存保留', () => {
    const w = initial()
    const nodes = asNodes(task(w).tickets)
    const ordered = sortOutputs(nodes, outputRows(nodes).reverse())
    const [dev] = ordered
    const updated = setOutput(ordered, dev.id, {
      ...dev.outputs![0],
      field: { kind: '单行文本', target: '工单', defaultValue: '待确认' },
    })
    const result = run(w, { type: 'workflow', id: task(w).id, steps: updated })
    const saved = task(result).tickets
    expect(saved[0].fields?.compatible).toBe('待确认')
    expect(outputRows(asNodes(saved)).map((r) => r.field.id)).toEqual([
      'branch',
      'verdict',
      'compatible',
      'build',
    ])
    expect(saved[0].outputs?.map((o) => o.id)).toEqual(['compatible', 'build'])
    const dropped = dropOutput(asNodes(saved), dev.id, 'compatible')
    const after = run(result, { type: 'workflow', id: task(w).id, steps: dropped })
    expect(task(after).tickets[0].fields?.compatible).toBeUndefined()
  })
})
