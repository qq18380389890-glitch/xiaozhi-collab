export const readSQL = 'SELECT data FROM workspaces WHERE sid=? AND expires>?'
export const cleanupSQL =
  'DELETE FROM workspaces WHERE sid IN (SELECT sid FROM workspaces WHERE expires<=? LIMIT 20)'
export const writeSQL = `INSERT INTO workspaces(sid,revision,expires,data)
SELECT ?,?,?,? WHERE ?=0 OR EXISTS (SELECT 1 FROM workspaces WHERE sid=? AND revision=? AND expires>?)
ON CONFLICT(sid) DO UPDATE SET revision=excluded.revision,expires=excluded.expires,data=excluded.data
WHERE (workspaces.revision=? AND workspaces.expires>?) OR (workspaces.expires<=? AND ?=0)`
export const params = (
  key: string,
  rev: number,
  expires: number,
  data: string,
  expected: number,
  now: number,
) => [key, rev, expires, data, expected, key, expected, now, expected, now, now, expected]
