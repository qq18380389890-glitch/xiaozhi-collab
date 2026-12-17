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
