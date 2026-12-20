// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from '../src/services/api'
import { draftKey, exampleSpace, spaceLink } from '../src/services/space'
import { seed } from '../src/domain/seed'
const go = (query: string) => window.history.replaceState(null, '', '/demo/' + query + '#/workbench')
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  go('')
})
afterEach(() => {
  vi.unstubAllGlobals()
  go('')
})
describe('案例空间与默认空间', () => {
  it('保留旧版在线会话。新入口独立保存，往返仍能继续原会话', async () => {
    const previous = 'b'.repeat(64)
    localStorage.setItem('xz.demo.session.1', previous)
    const tokens: string[] = []
    vi.stubGlobal('fetch', async (_path: string, options: RequestInit) => {
      tokens.push(new Headers(options.headers).get('X-Demo-Session')!)
      return Response.json({ workspace: seed() })
    })
    await request()
    go('?sample=1')
    await request()
    go('?sample=other')
    await request()
    go('?sample=1')
    await request()
    expect(tokens[0]).toBe(previous)
    expect(tokens[1]).not.toBe(previous)
    expect(tokens[2]).toBe(previous)
    expect(tokens[3]).toBe(tokens[1])
  })
  it('重置案例数据不会重置默认空间的修改，模板草稿分开保留', async () => {
    go('?mode=local')
    const slot = draftKey('管线模版管理')
    sessionStorage.setItem(slot, 'default draft')
    const base = await request(0, { type: 'patch', ids: ['T32931'], patch: { priority: 'P3' } })
    go('?sample=1&mode=local')
    expect((await request()).workspace.rev).toBe(0)
    const example = draftKey('管线模版管理')
    expect(sessionStorage.getItem(example)).toBeNull()
    await request(0, { type: 'reset' })
    go('?mode=local')
    expect((await request()).workspace).toEqual(base.workspace)
    expect(sessionStorage.getItem(slot)).toBe('default draft')
  })
  it('复制链接仅保留演示选项和业务路由，不传递无关查询参数', () => {
    go('?sample=1&mode=local&tracking=123')
    expect(exampleSpace()).toBe(true)
    expect(spaceLink('#/tasks?id=T32931')).toBe(
      location.origin + '/demo/?sample=1&mode=local#/tasks?id=T32931',
    )
    expect(spaceLink('#/workbench', false)).toBe(location.origin + '/demo/?mode=local#/workbench')
  })
})
