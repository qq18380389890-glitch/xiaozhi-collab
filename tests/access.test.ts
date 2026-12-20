import { describe, it, expect } from 'vitest'
import { applyCommand } from '../src/domain/commands'
import { seed } from '../src/domain/seed'
import {
  directory,
  memberTeams,
  memberRoles,
  checkedPermissions,
  groupNames,
  permissionGroups,
} from '../src/domain/access'
import { includesPerson } from '../src/domain/utils'
import { me, permNames, type Workspace, type Command } from '../src/domain/types'
import { body } from '../server/validation'
const init = () => seed('2026-12-18')
const get = (w: Workspace, id: string) => w.members.find((m) => m.id === id)!
const run = (w: Workspace, c: Command) =>
  applyCommand(w, body.parse({ rev: w.rev, command: c }).command, '2026-12-18T05:00:00Z').workspace
describe('成员、用户组和项目角色', () => {
  it('添加通讯录成员后可从角色移除，不影响项目成员身份，重新加入项目不恢复之前的额外权限', () => {
    const w = init()
    const ids = directory(w)
      .slice(0, 2)
      .map((m) => m.id)
    const added = run(w, { type: 'addDirectory', ids })
    expect(added.members.length).toEqual(w.members.length + 2)
    expect(directory(added).some((m) => ids.includes(m.id))).toBe(false)
    expect(() => run(added, { type: 'addDirectory', ids })).toThrow('加入项目')
    const admin = run(added, { type: 'membership', role: '管理员', ids })
    expect(checkedPermissions(admin, get(admin, ids[0]))).toContain('管理权限')
    const kept = run(admin, { type: 'membership', role: '管理员', ids: [ids[0]], remove: true })
    expect(memberRoles(get(kept, ids[0]))).toEqual(['成员'])
    expect(get(kept, ids[0]).removed).toBeFalsy()
    const removed = run(kept, { type: 'removeMembers', ids })
    expect(() => run(removed, { type: 'membership', role: '管理员', ids })).toThrow('项目内')
    const back = run(removed, { type: 'addDirectory', ids })
    expect(memberRoles(get(back, ids[1]))).toEqual(['成员'])
    expect(checkedPermissions(back, get(back, ids[1]))).not.toContain('管理权限')
  })
  it('批量移出管理员时保护当前账号并回滚其他行', () => {
    const w = run(init(), { type: 'membership', ids: ['u2'], role: '管理员' })
    expect(() => run(w, { type: 'membership', ids: ['u2', me], role: '管理员', remove: true })).toThrow(
      '管理员',
    )
    expect(memberRoles(get(w, 'u2'))).toContain('管理员')
  })
  it('用户组多选、重命名和移除同步筛选条件，兼容早期单部门成员', () => {
    const w = init()
    delete w.userGroups
    delete get(w, 'u1').teams
    expect(includesPerson(w, 'u1', 'team:体验设计')).toBe(true)
    const group = run(w, { type: 'group', name: '走查小组' })
    const next = run(group, { type: 'membership', ids: ['u1', 'u3'], team: '走查小组' })
    next.viewPreferences = {
      task_main: {
        conditions: [
          { field: '负责人', op: '等于', value: 'team:走查小组', extra: ['team:走查小组', 'u3'] },
        ],
        match: 'all',
        query: '',
      },
    }
    const renamed = run(next, { type: 'group', previous: '走查小组', name: '提测小组' })
    expect(renamed.viewPreferences?.task_main.conditions[0]).toMatchObject({
      value: 'team:提测小组',
      extra: ['team:提测小组', 'u3'],
    })
    expect(includesPerson(renamed, 'u3', 'team:提测小组')).toBe(true)
    expect(() => run(renamed, { type: 'group', name: '提测小组', remove: true })).toThrow('转移')
    const left = run(renamed, { type: 'membership', ids: ['u1', 'u3'], team: '提测小组', remove: true })
    expect(memberTeams(get(left, 'u1'))).toEqual(['体验设计'])
    expect(groupNames(run(left, { type: 'group', name: '提测小组', remove: true }))).not.toContain(
      '提测小组',
    )
  })
  it('权限矩阵覆盖全部权限点，校验必选权限、受限项及多角色合并', () => {
    const all = permissionGroups.flatMap((a) => a.groups.flatMap((g) => g.points))
    expect([...all].sort()).toEqual([...permNames].sort())
    const w = run(init(), { type: 'permissions', role: '成员', values: ['工单审核', '工单审核'] })
    expect(w.permissions.成员).toEqual(['查看项目', '工单审核'])
    expect(() => run(w, { type: 'permissions', role: '访客', values: ['管理权限'] })).toThrow('权限')
    const extra = run(w, { type: 'membership', role: '项目负责人', ids: ['u2'] })
    expect(checkedPermissions(extra, get(extra, 'u2'))).toEqual(
      expect.arrayContaining(['查看项目', '工单审核', '管理版本']),
    )
  })
})
