import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ANON_TTL, handleAPI } from '../server/api'
import { businessDay } from '../src/domain/utils'
import { sqliteStorage } from '../server/local'
import { seed } from '../src/domain/seed'
import type { Result } from '../src/domain/types'

const now = Date.parse('2026-12-17T17:00:00Z')
const session = 'a'.repeat(64)
const other = 'b'.repeat(64)
const change = { type: 'patch', ids: ['T32931', 'T32932'], patch: { priority: 'P0' } }
let ctx: ReturnType<typeof sqliteStorage>
beforeEach(() => {
  ctx = sqliteStorage()
})
afterEach(() => {
  ctx.db.close()
  vi.restoreAllMocks()
})
function make(path: string, raw?: string, token = session, contentType = 'application/json') {
  return new Request('https://example.test/api/' + path, {
    method: raw === undefined ? 'GET' : 'POST',
    headers: { 'X-Demo-Session': token, 'Content-Type': contentType },
    body: raw,
  })
}
const send = (command: unknown = change, rev = 0, token = session, ms = now) =>
  handleAPI(make('commands', JSON.stringify({ command, rev }), token), ctx.storage, ms)
const read = async (token = session, ms = now) => {
  const r = await handleAPI(make('workspace', undefined, token), ctx.storage, ms)
  return ((await r.json()) as Result).workspace
}
describe('接口约定与访问边界', () => {
  it('健康检查可匿名调用，空间请求校验会话和方法', async () => {
    for (const [req, code] of [
      [make('health', undefined, ''), 200],
      [make('workspace', undefined, 'x'), 401],
      [make('commands'), 405],
      [make('missing'), 404],
      [make('commands', '{}', session, 'text/plain'), 415],
      [make('commands', '{'), 400],
    ] as const) {
      const res = await handleAPI(req, ctx.storage, now)
      expect(res.status).toBe(code)
      expect(res.headers.get('Cache-Control')).toBe('no-store')
      expect(res.headers.get('Content-Type')).toContain('application/json')
    }
  })
  it('按北京时间建立演示排期，浏览时不写入数据库', async () => {
    expect(businessDay(now)).toBe('2026-12-18')
    const w = await read()
    expect(w.items[1].start).toBe('2026-12-18')
    expect(ctx.db.prepare('SELECT count(*) AS n FROM workspaces').get()?.n).toBe(0)
  })
  it('会话各自持久化，数据库只存摘要，重置不影响另一位访问者', async () => {
    expect((await send()).status).toBe(200)
    const key = ctx.db.prepare('SELECT sid FROM workspaces').get()?.sid
    expect(key).toHaveLength(64)
    expect(key).not.toBe(session)
    expect((await read()).items[0].priority).toBe('P0')
    expect((await read(other)).items[0].priority).toBe('P1')
    expect((await send(change, 0, other)).status).toBe(200)
    expect((await send({ type: 'reset' }, 1)).status).toBe(200)
    expect((await read()).items[0].priority).toBe('P1')
    expect((await read(other)).items[0].priority).toBe('P0')
  })
  it('过期后回到全新示例，拒绝过期页面的旧版提交', async () => {
    await send()
    expect((await read(session, now + ANON_TTL - 1)).rev).toBe(1)
    expect((await read(session, now + ANON_TTL)).rev).toBe(0)
    expect((await send(change, 1, session, now + ANON_TTL)).status).toBe(409)
    expect((await send(change, 0, session, now + ANON_TTL)).status).toBe(200)
  })
  it('并发的首写和更新各只有一次成功，刷新后可重试', async () => {
    for (const rev of [0, 1]) {
      const both = await Promise.all([
        send(change, rev),
        send({ type: 'comment', ids: ['T32931'], text: '并行编辑' }, rev),
      ])
      expect(both.map((x) => x.status).sort()).toEqual([200, 409])
      expect((await read()).rev).toBe(rev + 1)
    }
    expect((await send(change, 0)).status).toBe(409)
    expect((await send(change, 2)).status).toBe(200)
  })
  it('SQL 版本条件能拒绝基于同一次读取的并发覆盖', async () => {
    const w = { ...seed(), rev: 1 }
    expect(await ctx.storage.write(session, w, 0, now, now + ANON_TTL)).toBe(true)
    expect(await ctx.storage.write(session, w, 0, now, now + ANON_TTL)).toBe(false)
    expect(await ctx.storage.write(session, { ...w, rev: 2 }, 1, now, now + ANON_TTL)).toBe(true)
    expect(await ctx.storage.write(session, { ...w, rev: 2 }, 1, now, now + ANON_TTL)).toBe(false)
  })
  it('创建任务返回 201，服务端分配编号', async () => {
    const issue = { ...seed().items[1], title: '接口测试', reason: '纳入本次验证' }
    const response = await send({ type: 'create', issue })
    const body: Result = await response.json()
    expect(response.status).toBe(201)
    expect(body.created).toBe(body.workspace.items[0].id)
    expect(body.created).not.toBe(issue.id)
    expect(body.workspace.items[0].title).toBe('接口测试')
  })
  it.each([
    ['不可直接改状态', { ...change, patch: { status: '已完成' } }],
    ['空标题', { ...change, patch: { title: ' ' } }],
    ['重复编号', { ...change, ids: ['T32931', 'T32931'] }],
    ['工时粒度', { ...change, patch: { actual: 0.1 } }],
    ['无效日期', { ...change, patch: { start: '2026-02-30' } }],
    [
      '附件类型',
      {
        ...change,
        patch: { attachments: [{ id: 'x', name: 'unknown', mime: 'text/html', bytes: 300 }] },
      },
    ],
    ['退回无原因', { type: 'advance', id: 'T32931', action: '不通过' }],
    ['锁定移入', { ...change, patch: { version: 'v4' }, reason: '本期' }],
    ['不存在的记录', { ...change, ids: ['T32931', 'missing'] }],
  ])('拒绝%s，原始数据保持不变', async (_name, command) => {
    const res = await send(command)
    expect(res.status).toBe(422)
    expect((await res.json()).message).toBeTruthy()
    expect((await read()).rev).toBe(0)
  })
  it('按实际字节数限制请求，包括没有声明长度的流', async () => {
    const res = await handleAPI(make('commands', '字'.repeat(33000)), ctx.storage, now)
    expect(res.status).toBe(413)
  })
  it('存储故障返回可恢复提示，不泄露原始错误或请求信息', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(ctx.storage, 'read').mockRejectedValueOnce(new Error('internal details'))
    const res = await send()
    expect(res.status).toBe(503)
    expect(await res.text()).not.toContain('internal details')
    expect((await send()).status).toBe(200)
  })
})
it('组合筛选、工单条件和自定义列可通过 API 保存，排序条件上限为三条', async () => {
  const order = [
    { field: '优先级', direction: 'asc' },
    { field: '状态', direction: 'desc' },
    { field: '创建时间', direction: 'desc' },
  ]
  const prefs = {
    type: 'savePreferences',
    key: 'task_open',
    value: {
      query: '',
      mode: '工单列表',
      match: 'all',
      conditions: [
        { field: '计划开始时间', value: '今日（当前日期）', op: '等于', logic: 'any', group: 'g1' },
      ],
      workConditions: [{ field: '状态', op: '等于', value: '已完成' }],
      headers: { 工单列表: ['负责人', '状态'] },
      order,
    },
  }
  expect((await send(prefs)).status).toBe(200)
  expect((await read()).viewPreferences?.task_open).toEqual(prefs.value)
  const invalid = await send({ ...prefs, value: { ...prefs.value, order: [...order, order[0]] } }, 1)
  expect(invalid.ok).toBe(false)
  expect((await read()).rev).toBe(1)
})
it('补齐工单必填输出与审核原子提交，校验失败后状态和字段均保持原样', async () => {
  const id = 'T101367',
    cmd = { type: 'advance', id, action: '通过', hours: 2 }
  const incomplete = {
    qaText: '确认拖动区间',
    qaDates: '2026-12-20|2026-12-18',
    qaSummary: '核验冲突提醒',
    qaConfirm: '1',
  }
  expect((await send(cmd)).status).toBe(422)
  expect((await send({ ...cmd, ticketFields: incomplete })).status).toBe(422)
  const before = await read()
  expect(before.rev).toBe(0)
  expect(before.items.find((i) => i.id === id)?.tickets[1].fields).toBeUndefined()
  const ticketFields = { ...incomplete, qaDates: '2026-12-18|2026-12-20' }
  const res = await send({ ...cmd, ticketFields })
  expect(res.status).toBe(200)
  const ticket = (await read()).items.find((i) => i.id === id)?.tickets[1]
  expect(ticket).toMatchObject({ fields: ticketFields, actual: 2, finished: businessDay(now) })
})
it('字段配置限定任务类型、取值与人员范围，已保存的字段不允许直接更改内容类型', async () => {
  const value = {
    category: '字段管理',
    name: '复核设计师',
    description: '',
    active: true,
    required: false,
    id: '',
    options: [],
    field: { kind: '人员单选', target: '任务', groups: ['group:设计组'] },
  }
  const result = await send({ type: 'config', value })
  expect(result.status).toBe(200)
  const id = ((await result.json()) as Result).created!
  const write = (owner: string) =>
    send({ type: 'patch', ids: ['T32931'], patch: { fields: { [id]: owner } } }, 1)
  expect((await write('u5')).status).toBe(422)
  expect(
    (
      await send(
        { type: 'config', value: { ...value, id, field: { kind: '单行文本', target: '任务' } } },
        1,
      )
    ).status,
  ).toBe(422)
  expect((await write('u1')).status).toBe(200)
  expect((await read()).items[0].fields?.[id]).toBe('u1')
  const showAll = { ...value, id, field: { ...value.field, showAll: true } }
  expect((await send({ type: 'config', value: showAll }, 2)).status).toBe(200)
  const assign = (owner: string) =>
    send({ type: 'patch', ids: ['T32931'], patch: { fields: { [id]: owner } } }, 3)
  expect((await assign('unknown')).status).toBe(422)
  expect((await assign('u5')).status).toBe(200)
  expect((await read()).items[0].fields?.[id]).toBe('u5')
})
it('锁定中的版本只接受管理员逐项确认且有原因的调整，已完成版本无法覆盖', async () => {
  const w = await read()
  const v = w.versions[0]
  expect((await send({ type: 'version', value: { ...v, lockOut: true } })).status).toBe(200)
  const move = { type: 'patch', ids: ['T32931'], patch: { version: 'v2' }, reason: '转入角色版本联调' }
  expect((await send(move, 1)).status).toBe(422)
  expect((await send({ ...move, confirmScope: true, reason: '' }, 1)).status).toBe(422)
  expect((await send({ ...move, confirmScope: true, ids: ['T32931', 'T32932'] }, 1)).status).toBe(422)
  expect((await send({ ...move, confirmScope: true, patch: { version: 'v4' } }, 1)).status).toBe(422)
  expect((await send({ ...move, confirmScope: true }, 1)).status).toBe(200)
  const updated = await read()
  expect(updated.versions[0].lockOut).toBe(true)
  expect(updated.logs[0].text).toMatch(/确认锁定范围变更.*转入角色版本联调/)
})
it('超长评论、修改和附件错误返回对应的上限，不写入无效操作', async () => {
  const text = '核'.repeat(201)
  const cmd = { type: 'comment', ids: ['T32931'], text }
  for (const payload of [cmd, { type: 'reviseComment', id: 'l2', text }]) {
    const response = await send(payload)
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ message: '评论最多 200 字', field: 'command.text' })
  }
  const attachments = Array.from({ length: 7 }, (_, i) => ({
    id: 'demo' + i,
    mime: 'text/plain',
    name: i + '.txt',
    bytes: 12,
  }))
  for (const [payload, count] of [
    [{ ...cmd, text: '走查', attachments }, 6],
    [{ type: 'patch', ids: ['T32931'], patch: { attachments } }, 5],
  ] as const) {
    const response = await send(payload)
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ message: '最多可添加 ' + count + ' 个附件' })
  }
  expect((await read()).rev).toBe(0)
  expect((await send({ ...cmd, text: text.slice(1) })).status).toBe(200)
  expect((await read()).logs[0].text).toBe(text.slice(1))
})
it('评论与工单绑定，校验回复、附件和编辑权限', async () => {
  const work = (await read()).items.find((x) => x.id === 'T32931')!.tickets[1].id
  const image = { id: 'art', bytes: 1024, name: '标注.png', mime: 'image/png' }
  const add = { type: 'comment', ids: ['T32931'], text: '', work, replyTo: 'l2', attachments: [image] }
  for (const payload of [
    { ...add, work: 'missing' },
    { ...add, replyTo: 'l0' },
    { ...add, text: '字'.repeat(201) },
    { ...add, attachments: [] },
    { ...add, attachments: [image, image] },
    { ...add, attachments: [{ ...image, name: 'bad.exe' }] },
    { type: 'reviseComment', id: 'l2', text: '无权限' },
    { type: 'removeComment', id: 'l1' },
  ])
    expect((await send(payload)).status).toBe(422)
  expect((await send(add)).status).toBe(200)
  const comment = (await read()).logs[0]
  expect(comment).toMatchObject({ replyTo: 'l2', work, attachments: [image] })
  const id = comment.id
  expect((await send({ type: 'reviseComment', id, text: '附件标注已更新' }, 1)).status).toBe(200)
  expect((await read()).logs[0]).toMatchObject({
    text: '附件标注已更新',
    editedAt: new Date(now).toISOString(),
    attachments: [image],
  })
  expect((await send({ type: 'removeComment', id }, 2)).status).toBe(200)
  expect((await read()).logs.some((l) => l.id === id)).toBe(false)
})
it('评论与事项分别校验附件上限，拒绝超额输入且保留原文', async () => {
  const attachments = Array.from({ length: 6 }, (_, i) => ({
    id: 'proof' + i,
    name: i + '.webp',
    mime: 'image/webp',
    bytes: 100,
  }))
  expect((await send({ type: 'patch', ids: ['T32931'], patch: { attachments } }, 0)).status).toBe(422)
  expect(
    (await send({ type: 'comment', ids: ['T32931'], text: '示例评审', attachments }, 0)).status,
  ).toBe(200)
  const first = (await read()).logs[0]
  expect(first.attachments).toHaveLength(6)
  const extra = { id: 'proof6', name: '7.mp4', mime: 'video/mp4', bytes: 1000 }
  expect(
    (
      await send(
        { type: 'reviseComment', id: first.id, text: '七份附件', attachments: [...attachments, extra] },
        1,
      )
    ).status,
  ).toBe(422)
  expect((await read()).logs[0].text).toBe('示例评审')
})
