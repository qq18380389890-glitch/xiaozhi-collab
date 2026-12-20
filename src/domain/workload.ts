import { addDays, diffDays } from './utils'
import type { Issue } from './types'

// Sample capacity shown in the workload display, independent of recorded working hours.
export const planningHours = 5.5
type Assignment = Pick<Issue, 'start' | 'end' | 'planned'>
// Work is spread evenly over inclusive calendar days. Only simultaneous assignments add up.
function dailyPeak(rows: Assignment[], from: string, until: string, byCount: boolean) {
  const events = new Map<string, number>()
  const add = (date: string, hours: number) => events.set(date, (events.get(date) ?? 0) + hours)
  for (const row of rows) {
    if (row.start > until || row.end < from) continue
    const perDay = byCount ? 1 : row.planned / Math.max(1, diffDays(row.end, row.start) + 1)
    add(row.start < from ? from : row.start, perDay)
    if (row.end < until) add(addDays(1, row.end), -perDay)
  }
  let peak = 0,
    current = 0
  for (const date of [...events.keys()].sort()) {
    current += events.get(date)!
    peak = Math.max(current, peak)
  }
  return Math.round(peak * 10000) / 10000
}
export const peakDailyHours = (rows: Assignment[], from: string, until: string) =>
  dailyPeak(rows, from, until, false)
export const peakConcurrent = (rows: Assignment[], from: string, until: string) =>
  dailyPeak(rows, from, until, true)
