import { dateStr, ended, late, who } from './utils'
import { dateUnits, type Version, type Workspace, type Config } from './types'
import { validStamp } from './fields'

export const reportNames = [
  '版本名称',
  '版本负责人',
  '状态',
  '版本描述',
  '计划开始时间',
  '计划结束时间',
  '实际开始时间',
  '实际结束时间',
  '锁定任务移入时间',
  '锁定任务移出时间',
  '全部任务',
  '全部缺陷',
  '已完成任务',
  '所有任务',
  '任务完成率',
  '逾期任务数',
  '锁定后移入任务数',
  '锁定后移出任务数',
  '移入率',
  '移出率',
] as const
export type VersionKey = (typeof reportNames)[number]
export const reportHint: Partial<Record<VersionKey, string>> = {
  计划开始时间: '版本计划周期的第一天',
  计划结束时间: '版本计划周期的最后一天',
  实际开始时间: '版本切换为进行中时记录的时间',
  实际结束时间: '版本完成时记录的时间',
  锁定任务移入时间: '首次锁定移入时间，未锁定时显示计划时间',
  锁定任务移出时间: '首次锁定移出时间，未锁定时显示计划时间',
  全部任务: '当前属于该版本的任务数量',
  全部缺陷: '当前属于该版本的缺陷数量',
  已完成任务: '封版时已完成的任务数，未封版时按当前进度计算',
  所有任务: '封版时全部任务数，未封版时按当前范围计算',
  任务完成率: '已完成任务数 ÷ 所有任务数。封版后按快照计算。',
  逾期任务数: '已逾期但未完成的任务和完工逾期的任务总数',
  锁定后移入任务数: '锁定移入后，在保留的变更记录中移入的不同任务数',
  锁定后移出任务数: '锁定移出后，在保留的变更记录中移出的不同任务数',
  移入率: '锁定后移入任务数 ÷ 当前全部任务数',
  移出率: '锁定后移出任务数 ÷（当前全部任务数 + 锁定后移出任务数）',
}
export const defaultReport =
  '$版本名称$（$状态$）\n负责人：$版本负责人$\n本次迭代从 $计划开始时间$ 到 $计划结束时间$。\n\n$版本描述$\n\n任务进度　$已完成任务$ / $所有任务$，完成率 $任务完成率$\n累计缺陷　$全部缺陷$ 项\n逾期任务　$逾期任务数$ 项'
// Present the former built-in cycle note as a report. Keep user-authored text unchanged.
export const reportTemplates = (w: Workspace) =>
  w.configs
    .filter((c) => c.category === '版本模版配置')
    .map((c): Config =>
      c.id === 'vt1' &&
      c.name === '常规迭代' &&
      c.description === '两周版本周期' &&
      c.options.join(',') === 'Weekly,Milestone'
        ? { ...c, description: defaultReport }
        : c,
    )
export const reportOptions = (w: Workspace) => reportTemplates(w).filter((c) => c.active)
export const percentage = (n: number, total: number) =>
  total ? Math.round((n * 100) / total) + '%' : '—'
export const projectMinute = (ms = Date.now()) =>
  new Date(ms + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ')
export const currentBranch = (v: Version) => (v.frozen ? v.afterBranch || 'Release' : v.branch)
export function versionStats(w: Workspace, v: Version) {
  const tasks = w.items.filter((i) => i.kind === '任务' && i.version === v.id)
  const bugs = w.items.filter((i) => i.kind === '缺陷' && i.version === v.id)
  const logs = w.logs.filter((l) => l.action === 'scope' && l.target.startsWith('T'))
  function movement(inbound: boolean) {
    const since = inbound ? v.inSince : v.outSince
    if (!since) return 0
    return new Set(
      logs
        .filter((l) => (inbound ? l.to : l.from) === v.id && projectMinute(Date.parse(l.at)) >= since)
        .map((l) => l.target),
    ).size
  }
  const incoming = movement(true),
    outgoing = movement(false)
  const count = v.frozen?.total ?? tasks.length,
    done = v.frozen?.done ?? tasks.filter(ended).length
  return { tasks, bugs, count, done, incoming, outgoing }
}
export function reportValues(w: Workspace, v: Version): Record<VersionKey, string> {
  const { tasks, bugs, count, done, incoming, outgoing } = versionStats(w, v)
  return {
    版本名称: v.name,
    版本负责人: who(w, v.owner),
    状态: v.status,
    版本描述: v.description || '—',
    计划开始时间: dateStr(v.start),
    计划结束时间: dateStr(v.end),
    实际开始时间: dateStr(v.actualStart),
    实际结束时间: dateStr(v.actualEnd),
    锁定任务移入时间: dateStr(v.inSince || v.lockInAt),
    锁定任务移出时间: dateStr(v.outSince || v.lockOutAt),
    全部任务: String(tasks.length),
    全部缺陷: String(bugs.length),
    已完成任务: String(done),
    所有任务: String(count),
    任务完成率: percentage(done, count),
    逾期任务数: String(tasks.filter((i) => late(i)).length),
    锁定后移入任务数: String(incoming),
    锁定后移出任务数: String(outgoing),
    移入率: percentage(incoming, tasks.length),
    移出率: percentage(outgoing, tasks.length + outgoing),
  }
}
export const tokens = new RegExp('(\\$(?:' + reportNames.join('|') + ')\\$)', 'g')
export function renderReport(w: Workspace, v: Version, body: string) {
  const values = reportValues(w, v)
  return body.replace(tokens, (match) => values[match.slice(1, -1) as VersionKey])
}

export function invalidVersion(v: Version) {
  if (!v.name.trim()) return '请填写版本名称'
  if (!v.owner) return '请选择版本负责人'
  if (!v.branch.trim()) return '请选择封版前提交分支'
  if (!v.start || !v.end || v.start > v.end) return '请检查版本计划周期'
  if (!v.freeze || v.freeze < v.start || v.freeze > v.end) return '封版日期应在版本周期内'
  for (const stamp of [v.lockInAt, v.lockOutAt, v.sealAt]) {
    if (stamp && !validStamp(stamp, dateUnits[2])) return '请填写有效的日期和时间'
    if (stamp && (stamp.slice(0, 10) < v.start || stamp.slice(0, 10) > v.end))
      return '锁定及封版时间须在计划周期内'
  }
  if (v.sealAt && v.sealAt.slice(0, 10) !== v.freeze) return '封版时间与封版日期不一致'
  return ''
}
export function freezeVersion(w: Workspace, v: Version, when: string) {
  if (v.frozen) return
  const rows = w.items.filter((i) => i.version === v.id && i.kind === '任务')
  const day = when.slice(0, 10)
  v.sealedAt = day
  v.lockIn = v.lockOut = true
  v.inSince ??= when
  v.outSince ??= when
  v.frozen = {
    total: rows.length,
    done: rows.filter(ended).length,
    openLate: rows.filter((i) => late(i, day) && !ended(i)).length,
    finishedLate: rows.filter((i) => late(i, day) && ended(i)).length,
  }
}
// Evaluate due milestones on reads and before writes. This keeps server, SQLite and offline sessions consistent.
export function synchronizeVersions(w: Workspace, now: string) {
  for (const v of w.versions) {
    if (v.status === '已完成') continue
    if (v.lockInAt && v.lockInAt <= now) {
      v.lockIn = true
      v.inSince ??= v.lockInAt
    }
    if (v.lockOutAt && v.lockOutAt <= now) {
      v.lockOut = true
      v.outSince ??= v.lockOutAt
    }
    if (v.sealAt && v.sealAt <= now && !v.frozen) freezeVersion(w, v, v.sealAt)
  }
  return w
}
