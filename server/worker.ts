import staticSite from '../worker/index.js'
import { handleAPI, type Storage } from './api'
import { readSQL, writeSQL, params, cleanupSQL } from './queries'
type Statement = {
  bind: (...values: (string | number)[]) => Statement
  first: () => Promise<{ data: string } | null>
  run: () => Promise<{ meta: { changes: number } }>
}
type Env = {
  DB: { prepare: (sql: string) => Statement }
  ASSETS: { fetch: (r: Request) => Promise<Response> }
}
export function d1Storage(db: Env['DB']): Storage {
  return {
    async read(key, now) {
      const row = await db.prepare(readSQL).bind(key, now).first()
      return row ? JSON.parse(row.data) : null
    },
    async write(key, w, rev, now, expires) {
      const command = db
        .prepare(writeSQL)
        .bind(...params(key, w.rev, expires, JSON.stringify(w), rev, now))
      const result = await command.run()
      return result.meta.changes === 1
    },
  }
}
export default {
  async fetch(request: Request, env: Env, ctx: { waitUntil: (p: Promise<unknown>) => void }) {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) {
      const response = await handleAPI(request, d1Storage(env.DB))
      if (request.method === 'POST' && response.ok && env.DB)
        ctx.waitUntil(env.DB.prepare(cleanupSQL).bind(Date.now()).run())
      return response
    }
    const response = await staticSite.fetch(request, env)
    const out = new Response(response.body, response)
    out.headers.set('X-Content-Type-Options', 'nosniff')
    out.headers.set('Referrer-Policy', 'no-referrer')
    if (out.headers.get('content-type')?.includes('text/html'))
      out.headers.set('Cache-Control', 'no-cache')
    return out
  },
}
