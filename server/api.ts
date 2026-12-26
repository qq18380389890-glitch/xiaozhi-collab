import { commentTextLimit, descriptionLimit, type Workspace } from '../src/domain/types'
import { seed } from '../src/domain/seed'
import { businessDay } from '../src/domain/utils'
import { RuleError } from '../src/domain/validate'
import { projectMinute, synchronizeVersions } from '../src/domain/versions'
import { applyCommand } from '../src/domain/commands'
import { body } from './validation'
export type Storage = {
  read(key: string, now: number): Promise<Workspace | null>
  write(key: string, w: Workspace, expected: number, now: number, expires: number): Promise<boolean>
}
export const ANON_TTL = 14 * 86400000
const headers = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
}
const respond = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers })
export async function handleAPI(request: Request, store: Storage, ms = Date.now()) {
  try {
    const endpoint = new URL(request.url).pathname
    if (endpoint === '/api/health') return respond({ ok: true, api: 1 })
    if (!['/api/workspace', '/api/commands'].includes(endpoint))
      return respond({ message: '接口不存在' }, 404)
    if (
      (endpoint === '/api/workspace' && request.method !== 'GET') ||
      (endpoint === '/api/commands' && request.method !== 'POST')
    )
      return respond({ message: '方法不支持' }, 405)
    const token = request.headers.get('X-Demo-Session') || ''
    if (!/^[a-f0-9]{64}$/.test(token)) return respond({ message: '演示会话无效，请刷新' }, 401)
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
    const sid = Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('')
    const anchor = businessDay(ms)
    const w = (await store.read(sid, ms)) ?? seed(anchor)
    if (request.method === 'GET')
      return respond({ workspace: synchronizeVersions(w, projectMinute(ms)) })
    if (!request.headers.get('Content-Type')?.includes('application/json'))
      return respond({ message: '仅支持 JSON 格式' }, 415)
    const tooLarge = () => respond({ message: '请求过大，请减少本次修改内容' }, 413)
    if (Number(request.headers.get('Content-Length')) > 96_000) return tooLarge()
    let length = 0,
      raw = ''
    const reader = request.body?.getReader(),
      decoder = new TextDecoder()
    if (reader)
      for (;;) {
        const part = await reader.read()
        if (part.done) break
        length += part.value.byteLength
        if (length > 96_000) {
          await reader.cancel()
          return tooLarge()
        }
        raw += decoder.decode(part.value, { stream: true })
      }
    raw += decoder.decode()
    let json: unknown
    try {
      json = JSON.parse(raw)
    } catch {
      return respond({ message: '请求格式有误' }, 400)
    }
    const parsed = body.safeParse(json)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const key = String(issue.path.at(-1))
      const limit = issue.code === 'too_big' ? issue.maximum : undefined
      const reason: Record<string, string> = {
        title: '名称请填写 1 至 120 个字符',
        name: '请填写有效名称',
        planned: '计划工时请按 0.5 小时填写',
        actual: '实际工时请按 0.5 小时填写',
        hours: '请按 0.5 小时填写',
        end: '请填写有效的结束日期',
        start: '请填写有效的开始日期',
        attachments: limit
          ? '最多可添加 ' + limit + ' 个附件'
          : issue.code === 'custom'
            ? issue.message
            : '请检查附件列表',
        bytes: '单个附件应大于 0 字节且不超过 5 MB',
        description: '描述不能超过 ' + descriptionLimit + ' 字',
        text:
          limit === commentTextLimit
            ? '评论最多 ' + commentTextLimit + ' 字'
            : '请输入 1 至 ' + descriptionLimit + ' 个字符',
      }
      return respond(
        { message: reason[key] || '请检查输入内容和必填项', field: issue.path.join('.') },
        422,
      )
    }
    const conflict = () => respond({ message: '数据已在其他页面更新，请刷新后重试' }, 409)
    if (w.rev !== parsed.data.rev) return conflict()
    const result = applyCommand(w, parsed.data.command, new Date(ms).toISOString(), anchor)
    if (new TextEncoder().encode(JSON.stringify(result.workspace)).length > 1000000)
      return respond({ message: '演示空间已满，请在帮助中重置数据' }, 413)
    if (!(await store.write(sid, result.workspace, w.rev, ms, ms + ANON_TTL))) return conflict()
    return respond(result, parsed.data.command.type === 'create' ? 201 : 200)
  } catch (err) {
    if (err instanceof RuleError) return respond({ message: err.message }, 422)
    console.error('workspace API failure', err instanceof Error ? err.name : 'unknown')
    return respond({ message: '服务暂时不可用，请稍后重试' }, 503)
  }
}
