import { sqliteTable, integer, text, index } from 'drizzle-orm/sqlite-core'

export const workspaces = sqliteTable(
  'workspaces',
  {
    sid: text('sid').primaryKey(),
    revision: integer('revision').notNull(),
    expires: integer('expires').notNull(),
    data: text('data').notNull(),
  },
  (table) => [index('idx_expiry').on(table.expires)],
)
