export const kinds = ['任务', '缺陷', '管线实例', '反馈'] as const
export type Kind = (typeof kinds)[number]
export const priorities = ['P0', 'P1', 'P2', 'P3'] as const
export type Priority = (typeof priorities)[number]
export const states = [
  '待启动',
  '进行中',
  '已完成',
  '打开',
  '缺陷处理中',
  '回归验证中',
  '关闭',
  '待处理',
  '处理中',
  '暂时搁置',
  '已处理',
] as const
export type State = (typeof states)[number]
export const roles = ['管理员', '项目负责人', '成员', '访客'] as const
export type Role = (typeof roles)[number]
export const areas = ['工作台', '管线', '任务', '缺陷', '版本', '人力', '设置'] as const
export type Area = (typeof areas)[number]
export type ViewMode = '任务列表' | '工单列表' | '甘特图'
export type Member = {
  id: string
  name: string
  avatar: number
  group: string
  dept: string
  role: Role
  removed?: boolean
}
export type Attachment = { id: string; name: string; bytes: number; mime: string }
export type Log = {
  id: string
  target: string
  actor: string
  at: string
  text: string
  action: 'comment' | 'update' | 'remind' | 'scope' | 'system'
  from?: string
  to?: string
}
export type Ticket = {
  id: string
  name: string
  owner: string
  planned: number
  actual: number
  check: boolean
  start: string
  end: string
  finished?: string
  output?: string
  began?: string
}
export type Stage = { name: string; days: number; milestone: string }
export type PipelineStep = {
  name: string
  role: string
  stage: number
  days: number
  offset: number
  owner: string
  taskId?: string
}
export type Pipeline = { name: string; stages: Stage[]; steps: PipelineStep[] }
export type Issue = {
  id: string
  kind: Kind
  type: string
  title: string
  description: string
  owner: string
  pm: string
  qa: string
  priority: Priority
  status: State
  start: string
  end: string
  planned: number
  actual: number
  began?: string
  finished?: string
  version: string
  parent: string
  following: boolean
  linked: string[]
  created: string
  creator: string
  tickets: Ticket[]
  attachments: Attachment[]
  severity?: string
  frequency?: string
  resolution?: string
  pipeline?: Pipeline
  fields?: Record<string, string>
}
export type IssueDraft = Pick<
  Issue,
  | 'kind'
  | 'type'
  | 'title'
  | 'description'
  | 'owner'
  | 'pm'
  | 'qa'
  | 'priority'
  | 'start'
  | 'end'
  | 'planned'
  | 'version'
  | 'parent'
  | 'tickets'
  | 'attachments'
  | 'severity'
  | 'frequency'
  | 'pipeline'
  | 'fields'
> & { reason?: string; linkedTo?: string; following?: boolean }
export type Version = {
  id: string
  name: string
  milestone: string
  owner: string
  description: string
  start: string
  end: string
  freeze: string
  lockIn: boolean
  lockOut: boolean
  status: '未开始' | '进行中' | '已完成'
  branch: string
  sealedAt?: string
  frozen?: { total: number; done: number; openLate: number; finishedLate: number }
}
export type Condition = {
  field: '状态' | '优先级' | '负责人' | '所属版本' | '任务类型' | '名称' | '是否逾期' | '业务组'
  op: '等于' | '不等于' | '包含'
  value: string
}
export type SavedView = {
  id: string
  name: string
  kind: Kind
  conditions: Condition[]
  match: 'all' | 'any'
  scope: '个人' | '公共'
  query: string
}
export type Config = {
  id: string
  category: '字段管理' | '任务模版管理' | '管线模版管理' | '版本模版配置'
  name: string
  description: string
  options: string[]
  active: boolean
  required: boolean
  pipeline?: Pipeline
}
export type Workspace = {
  rev: number
  items: Issue[]
  members: Member[]
  userGroups?: string[]
  versions: Version[]
  logs: Log[]
  views: SavedView[]
  configs: Config[]
  permissions: Record<Role, string[]>
  nextId: number
}
export type Patch = Partial<
  Pick<
    Issue,
    | 'title'
    | 'description'
    | 'owner'
    | 'pm'
    | 'qa'
    | 'priority'
    | 'start'
    | 'end'
    | 'planned'
    | 'actual'
    | 'version'
    | 'following'
    | 'severity'
    | 'frequency'
    | 'attachments'
    | 'fields'
    | 'pipeline'
    | 'type'
    | 'parent'
    | 'tickets'
  >
>
export type Action =
  | '启动'
  | '完成'
  | '通过'
  | '不通过'
  | '提交修复'
  | '验证通过'
  | '重新打开'
  | '开始处理'
  | '搁置'
  | '恢复'
  | '结束处理'
  | '开始'
  | '完成任务'
export type Command =
  | { type: 'create'; issue: IssueDraft }
  | { type: 'patch'; ids: string[]; patch: Patch; reason?: string }
  | { type: 'advance'; id: string; action: Action; note?: string; hours?: number }
  | { type: 'comment' | 'remind'; ids: string[]; text: string }
  | { type: 'publishSteps'; id: string; indices: number[] }
  | { type: 'link'; id: string; other: string; remove?: boolean }
  | {
      type: 'ticket'
      id: string
      ticket: string
      patch: Partial<Pick<Ticket, 'name' | 'planned' | 'actual' | 'owner' | 'output' | 'start' | 'end'>>
    }
  | { type: 'view'; value: SavedView; remove?: boolean }
  | { type: 'version'; value: Version; seal?: boolean }
  | { type: 'member'; value: Member }
  | { type: 'group'; name: string; previous?: string; remove?: boolean }
  | { type: 'removeMembers'; ids: string[] }
  | { type: 'permissions'; role: Role; values: string[] }
  | { type: 'config'; value: Config; remove?: boolean }
  | { type: 'reset' }
export type Result = { workspace: Workspace; created?: string }
export const me = 'u1'
export const permNames = [
  '查看项目',
  '新建任务',
  '变更任务',
  '处理缺陷',
  '发起管线',
  '管理版本',
  '调整排期',
  '管理成员',
  '管理模版',
]
export const groups = ['策划组', '设计组', '前端组', '后端组', '测试组', '美术组']
