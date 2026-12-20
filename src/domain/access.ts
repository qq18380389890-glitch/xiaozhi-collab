import { me, roles, permNames, type Member, type Workspace, type Role } from './types'

export const roleNames: Record<Role, string> = {
  管理员: '项目管理员',
  项目负责人: '项目操作员',
  成员: '项目成员',
  访客: '访客',
}
export const memberRoles = (m: Member) => m.roles ?? [m.role]
export const memberTeams = (m: Member) => m.teams ?? [m.dept]
export const groupNames = (w: Workspace) => [
  ...new Set([...(w.userGroups ?? []), ...w.members.filter((m) => !m.removed).flatMap(memberTeams)]),
]
export const memberUid = (m: Member) => String(210000 + Number(m.id.replace(/\D/g, '')))
export const roleOptions = roles.map((value) => ({ value, label: roleNames[value] }))

// Existing sessions may still have one primary role and one department.
export function setRoles(m: Member, values: Role[]): Member {
  const selected = roles.filter((r) => values.includes(r))
  return { ...m, roles: selected, role: selected[0] ?? '访客' }
}
export function setTeams(m: Member, values: string[]): Member {
  const selected = [...new Set(values)]
  return { ...m, teams: selected, dept: selected[0] || '未分组' }
}
const contacts = [
  ['沈一宁', '体验设计', '设计组'],
  ['陆遥', '产品策划', '策划组'],
  ['方禾', '客户端', '前端组'],
  ['叶时安', '质量保障', '测试组'],
  ['赵星沅', '角色美术', '美术组'],
  ['苏景', '服务端', '后端组'],
  ['周南', '产品策划', '策划组'],
  ['秦悦', '体验设计', '设计组'],
  ['乔嘉', '服务端', '后端组'],
  ['柏航', '客户端', '前端组'],
  ['邵云', '产品策划', '策划组'],
  ['李文清', '质量保障', '测试组'],
  ['刘向东', '客户端', '前端组'],
  ['何晏', '体验设计', '设计组'],
  ['林安然', '产品策划', '策划组'],
  ['江悦', '角色美术', '美术组'],
]
export function directory(w: Workspace): Member[] {
  const active = w.members.filter((m) => !m.removed)
  const groups = groupNames(w)
  const removed = w.members.filter((m) => m.removed && !active.some((a) => a.name === m.name))
  const fresh = contacts
    .map(([name, dept, group], index): Member => ({
      id: 'dir' + (1001 + index),
      name,
      dept,
      group,
      role: '成员',
      avatar: (index + 1) % 9,
      teams: groups.includes(dept) ? [dept] : [],
    }))
    .filter((m) => !w.members.some((x) => x.name === m.name || x.id === m.id))
  return [
    ...removed.map((m) => ({
      ...setRoles(m, ['成员']),
      removed: false,
      teams: memberTeams(m).filter((t) => groups.includes(t)),
    })),
    ...fresh,
  ]
}
export function canDropRole(m: Member, role: Role) {
  return !(m.id === me && role === '管理员')
}

export const permissionGroups = [
  {
    name: '项目设置',
    groups: [
      {
        name: '项目管理',
        points: [
          '查看项目',
          '修改项目设置',
          '管理成员',
          '管理权限',
          '管理模版',
          '管理字段',
          '管理公共视图',
        ],
      },
    ],
  },
  {
    name: '任务',
    groups: [
      {
        name: '任务管理',
        points: [
          '新建任务',
          '变更任务',
          '删除任务',
          '添加子任务',
          '管理关联',
          '调整优先级',
          '变更负责人',
          '编辑任务描述',
        ],
      },
      {
        name: '工作单管理',
        points: [
          '编辑工单名称',
          '启动/完成工单',
          '工单审核',
          '填写工单输出',
          '变更工单排期',
          '分配工单',
        ],
      },
    ],
  },
  {
    name: '管线',
    groups: [
      { name: '管线管理', points: ['发起管线', '配置管线模板', '下发管线任务'] },
      {
        name: '阶段节点管理',
        points: [
          '变更阶段名称',
          '完成阶段节点',
          '修改阶段计划排期',
          '修改阶段负责人',
          '修改阶段描述',
          '配置阶段输入输出',
          '填写阶段输入输出',
        ],
      },
    ],
  },
  {
    name: '缺陷',
    groups: [
      { name: '缺陷管理', points: ['新建缺陷', '处理缺陷', '回归验证', '删除缺陷'] },
      { name: '缺陷集管理', points: ['审核反馈', '反馈建单'] },
    ],
  },
  { name: '版本', groups: [{ name: '版本管理', points: ['管理版本', '调整版本任务', '配置里程碑'] }] },
  { name: '人力', groups: [{ name: '排期管理', points: ['查看排期', '调整排期'] }] },
]
export const ruleText: Record<string, string> = {
  查看项目: '进入项目并查看已公开的项目内容。',
  管理成员: '添加、分组及移除项目成员。',
  管理权限: '维护项目角色和各角色的权限。',
  管理模版: '创建、编辑和停用项目模板。',
  管理公共视图: '编辑所有成员共享的视图和文件夹。',
  管理字段: '配置字段显示、默认值和可选范围。',
  变更任务: '编辑任务基础信息和计划排期。',
  工作单管理: '调整工作单配置并执行对应操作。',
  工单审核: '通过审核，或填写原因并退回到上一工单。',
  处理缺陷: '接手打开的缺陷并提交处理结果。',
  反馈建单: '为已审核通过的反馈创建关联缺陷单。',
  下发管线任务: '将编排中的工作下发为可独立办理的项目任务。',
  管理版本: '新建、编辑、封版和完成项目版本。',
  调整版本任务: '移入、移出和跨版本变更任务范围。',
  调整排期: '拖动任务或修改成员的计划排期。',
}
export const canChangePoint = (role: Role, point: string) =>
  role !== '管理员' &&
  point !== '查看项目' &&
  point !== '管理权限' &&
  !(role === '访客' && ['管理成员', '修改项目设置'].includes(point))
export function permissionsFor(w: Workspace, role: Role) {
  return role === '管理员'
    ? [...permNames]
    : [...new Set(['查看项目', ...w.permissions[role].filter((p) => canChangePoint(role, p))])]
}
export function checkedPermissions(w: Workspace, m: Member) {
  return [...new Set(['查看项目', ...memberRoles(m).flatMap((r) => permissionsFor(w, r))])]
}
export function renameTeamReferences(w: Workspace, from: string, to: string) {
  const key = (v: string) => (v === 'team:' + from ? 'team:' + to : v)
  for (const m of w.members) {
    if (m.dept === from) m.dept = to
    if (m.teams) m.teams = m.teams.map((v) => (v === from ? to : v))
  }
  for (const view of [...w.views, ...Object.values(w.viewPreferences ?? {})]) {
    for (const c of [...view.conditions, ...(view.workConditions ?? [])]) {
      c.value = key(c.value)
      if (c.extra) c.extra = c.extra.map(key)
    }
  }
  for (const view of w.views) if (view.audience) view.audience = view.audience.map(key)
  for (const def of [
    ...w.configs,
    ...w.configs.flatMap((v) => v.task?.form ?? []),
    ...w.items.flatMap((i) => i.form ?? []),
  ]) {
    if (def.field?.groups) def.field.groups = def.field.groups.map(key)
    if ('task' in def && def.task?.audience) def.task.audience = def.task.audience.map(key)
  }
}
