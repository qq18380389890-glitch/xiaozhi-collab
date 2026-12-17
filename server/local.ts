import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Connect } from 'vite'
import { handleAPI, type Storage } from './api'
import { readSQL, writeSQL, params, cleanupSQL } from './queries'
export function sqliteStorage(path = ':memory:') {
  const db = new DatabaseSync(path)
  db.exec('CREATE TABLE IF NOT EXISTS local_migrations(id TEXT PRIMARY KEY)')
  for (const file of readdirSync(resolve('drizzle'))
    .filter((n) => n.endsWith('.sql'))
    .sort()) {
    if (db.prepare('SELECT id FROM local_migrations WHERE id=?').get(file)) continue
    db.exec('BEGIN')
    db.exec(readFileSync(resolve('drizzle', file), 'utf8'))
    db.prepare('INSERT INTO local_migrations VALUES (?)').run(file)
    db.exec('COMMIT')
  }
  const storage: Storage = {
    async read(key, now) {
      const row = db.prepare(readSQL).get(key, now)
      return row ? JSON.parse(String(row.data)) : null
    },
    async write(key, w, rev, now, expires) {
      db.prepare(cleanupSQL).run(now)
      return (
        db.prepare(writeSQL).run(...params(key, w.rev, expires, JSON.stringify(w), rev, now)).changes ===
        1
      )
    },
  }
  return { storage, db }
}
export function middleware(): Connect.NextHandleFunction {
  mkdirSync('.local', { recursive: true })
  const { storage } = sqliteStorage('.local/demo.sqlite')
  return async (req, res, next) => {
    if (!req.url?.startsWith('/api/')) return next()
    try {
      const bytes: Buffer[] = []
      let size = 0
      for await (const part of req) {
        size += part.length
        if (size > 96000) {
          res.writeHead(413, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ message: '请求过大' }))
          return
        }
        bytes.push(part)
      }
      const request = new Request('http://localhost' + req.url, {
        method: req.method,
        headers: req.headers as Record<string, string>,
        body: bytes.length ? Buffer.concat(bytes) : undefined,
      })
      const result = await handleAPI(request, storage)
      res.writeHead(result.status, Object.fromEntries(result.headers))
      res.end(await result.text())
    } catch (e) {
      next(e)
    }
  }
}
