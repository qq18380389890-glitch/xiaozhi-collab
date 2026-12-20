import type { Command, Result } from '../domain/types'
import { projectMinute, synchronizeVersions } from '../domain/versions'
import { applyCommand } from '../domain/commands'
import { seed } from '../domain/seed'
import { spaceKey } from './space'
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly field?: string,
  ) {
    super(message)
  }
}
let key = ''
let currentKey = ''
function session() {
  const sessionKey = spaceKey('xz.demo.session.1')
  if (key && currentKey === sessionKey) return key
  currentKey = sessionKey
  key = ''
  try {
    key = localStorage.getItem(sessionKey) || ''
  } catch {
    /* An ephemeral session works with storage disabled. */
  }
  if (!/^[0-9a-f]{64}$/.test(key)) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('')
    try {
      localStorage.setItem(sessionKey, key)
    } catch {
      /* Keep in memory. */
    }
  }
  return key
}
export const localMode = () =>
  import.meta.env.VITE_LOCAL_DEMO === '1' ||
  location.protocol === 'file:' ||
  new URLSearchParams(location.search).get('mode') === 'local'
let temporary: { name: string; workspace: Result['workspace'] } | undefined
export const memoryOnly = () => temporary?.name === spaceKey('xz.local.workspace.1')
function localRequest(rev?: number, command?: Command): Result {
  const storageKey = spaceKey('xz.local.workspace.1')
  let workspace = temporary?.name === storageKey ? temporary.workspace : undefined
  if (!workspace) {
    try {
      const saved = localStorage.getItem(storageKey)
      workspace = saved ? (JSON.parse(saved) as Result['workspace']) : seed()
      if (!Array.isArray(workspace?.items) || !Array.isArray(workspace?.versions)) throw new Error()
    } catch {
      // Some browsers prohibit storage for file URLs. Allow a complete in-memory demo.
      workspace = seed()
      temporary = { name: storageKey, workspace }
    }
  }
  if (!command) return { workspace: synchronizeVersions(workspace, projectMinute()) }
  if (workspace.rev !== rev) throw new ApiError('数据已在其他页面更新，请刷新后重试', 409)
  const result = applyCommand(workspace, command)
  try {
    if (temporary?.name === storageKey) temporary.workspace = result.workspace
    else localStorage.setItem(storageKey, JSON.stringify(result.workspace))
  } catch {
    temporary = { name: storageKey, workspace: result.workspace }
  }
  return result
}
export async function request(rev?: number, command?: Command): Promise<Result> {
  if (localMode()) return localRequest(rev, command)
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 12000)
  try {
    const r = await fetch('./api/' + (command ? 'commands' : 'workspace'), {
      method: command ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-Demo-Session': session() },
      cache: 'no-store',
      signal: controller.signal,
      body: command ? JSON.stringify({ rev, command }) : undefined,
    })
    if (!r.headers.get('content-type')?.includes('application/json'))
      throw new ApiError('接口未返回有效数据，请检查服务状态', r.status)
    const body = await r.json()
    if (!r.ok) throw new ApiError(body.message || '请求失败，请稍后重试', r.status, body.field)
    if (!body.workspace || !Array.isArray(body.workspace.items))
      throw new ApiError('数据结构异常，请重新加载', 500)
    return body
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new ApiError(
      controller.signal.aborted ? '请求超时，请刷新确认结果后再试' : '连接中断，请检查网络后重试',
      0,
    )
  } finally {
    window.clearTimeout(timeout)
  }
}
