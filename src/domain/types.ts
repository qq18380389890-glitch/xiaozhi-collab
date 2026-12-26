export const kinds = ['任务', '缺陷', '管线实例', '反馈'] as const
export const commentTextLimit = 200
export const descriptionLimit = 2000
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
  roles?: Role[]
  leave?: string[]
  teams?: string[]
  removed?: boolean
}
export type Attachment = { id: string; name: string; bytes: number; mime: string }
export type Log = {
  id: string
  target: string
  actor: string
  at: string
  text: string
  attachments?: Attachment[]
  replyTo?: string
  editedAt?: string
  work?: string
  reason?: string
  action: 'comment' | 'update' | 'remind' | 'scope' | 'system'
  from?: string
  to?: string
}
export const taskModes = ['标准任务', '任务集', '美术资产任务'] as const
export type TaskMode = (typeof taskModes)[number]
export type ChildDraft = {
  id: string
  template: string
  name: string
  owner?: string
  pm?: string
  priority?: Priority
  version?: string
  after: string[]
  fields?: FieldValues
}
export type ChildPlan = { prefix: boolean; rows: ChildDraft[] }
export const assignments = ['无', '任务负责人', '部门主管', '指定成员', '引用任务字段'] as const
export type InputRef = { node: string; field: string }
export type FormDef = {
  summaryOrder?: number
  id: string
  name: string
  description: string
  category: '字段管理'
  options: string[]
  active: boolean
  required: boolean
  field: FieldSpec
}
export type AssigneeRule = {
  source: (typeof assignments)[number]
  member?: string
  field?: string
  manager?: boolean
  sync?: boolean
}
export type WorkContent = {
  description?: string
  after?: string[]
  inputs?: InputRef[]
  outputs?: FormDef[]
  assign?: AssigneeRule
}
export type WorkNode = WorkContent & {
  id: string
  name: string
  check: boolean
  planned: number
  after: string[]
  source: boolean
  sink: boolean
  x?: number
  y?: number
}
export type Ticket = WorkContent & {
  returnedFrom?: string
  returns?: number
  id: string
  name: string
  fields?: FieldValues
  requiredFields?: string[]
  owner: string
  planned: number
  actual: number
  check: boolean
  start: string
  end: string
  finished?: string
  output?: string
  unscheduled?: boolean
  began?: string
}
export type PipelineContent = { description?: string; inputs?: InputRef[]; outputs?: FormDef[] }
export type Stage = {
  id?: string
  name: string
  days: number
  milestone: string
  description?: string
  goal?: string
  gate?: PipelineContent & { days: number }
}
export type PipelineStep = PipelineContent & {
  id?: string
  workflow?: WorkNode[]
  name: string
  role: string
  stage: number
  days: number
  offset: number
  owner: string
  taskId?: string
}
export type Pipeline = {
  name: string
  stages: Stage[]
  steps: PipelineStep[]
  roles?: string[]
  folder?: string
  managers?: string[]
  audience?: string[]
  pms?: string[]
  templateId?: string
  ownerIds?: string[]
  requireAll?: boolean
  prefix?: boolean
}
export const defectResults = ['修复完成', '无法复现', '设计如此'] as const
export const reviewResults = ['审核通过', '暂不修复', '无需修复', '重复反馈'] as const
export type DefectNode = { name: string; owner: string; start?: string; end?: string }
export type ReviewRow = {
  id: string
  name: string
  description: string
  owner: string
  qa: string
  result?: (typeof reviewResults)[number]
  note?: string
  defectId?: string
}
export type Issue = {
  /** Unscheduled defects keep internal date anchors until the user sets a plan. */
  unscheduled?: boolean
  defectPlan?: DefectNode[]
  followers?: string[]
  defectCursor?: number
  reviews?: ReviewRow[]
  rejection?: string
  resultNote?: string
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
  predecessors?: string[]
  topic?: string
  autoStart?: boolean
  mode?: TaskMode
  rules?: TaskRules
  form?: FormDef[]
  childProgress?: number
  created: string
  creator: string
  tickets: Ticket[]
  attachments: Attachment[]
  severity?: string
  frequency?: string
  resolution?: string
  pipeline?: Pipeline
  fields?: FieldValues
}
export type IssueDraft = Pick<
  Issue,
  | 'kind'
  | 'unscheduled'
  | 'defectPlan'
  | 'followers'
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
  afterBranch?: string
  lockInAt?: string
  lockOutAt?: string
  sealAt?: string
  inSince?: string
  outSince?: string
  actualStart?: string
  actualEnd?: string
  sealedAt?: string
  frozen?: { total: number; done: number; openLate: number; finishedLate: number }
}
export const filterFields = [
  '状态',
  '优先级',
  '负责人',
  '所属版本',
  '任务类型',
  '名称',
  '是否逾期',
  '业务组',
  '编号',
  '当前工单',
  '关注人',
  '责任PM',
  '跟进QA',
  '创建人',
  '计划开始时间',
  '计划结束时间',
  '实际开始时间',
  '实际结束时间',
  '创建时间',
  '计划工时',
  '实际工时',
  '处理结果',
  '严重程度',
  '复现概率',
  '描述',
] as const
export const operations = [
  '等于',
  '不等于',
  '包含',
  '不包含',
  '为空',
  '不为空',
  '晚于',
  '早于',
  '不早于',
  '不晚于',
  '大于',
  '小于',
  '大于等于',
  '小于等于',
] as const
export type Matcher = 'all' | 'any'
export type FieldName = (typeof filterFields)[number]
export type Condition = {
  field: FieldName
  op: (typeof operations)[number]
  value: string
  extra?: string[]
  group?: string
  logic?: Matcher
}
export type SortRule = { field: FieldName; direction: 'asc' | 'desc' }
export type ViewPrefs = {
  conditions: Condition[]
  match: Matcher
  query: string
  workConditions?: Condition[]
  workMatch?: Matcher
  order?: SortRule[]
  expand?: boolean
  mode?: ViewMode
  headers?: Partial<Record<ViewMode, string[]>>
}
export type SavedView = ViewPrefs & {
  id: string
  name: string
  kind: Kind
  scope: '个人' | '公共'
  audience?: string[]
}
export type ViewNode = { id: string; name?: string; children?: string[] }
export type TrackKind = '任务' | '缺陷'
export type FieldValues = Record<string, string>
export const fieldKinds = [
  '单行文本',
  '富文本',
  '数字',
  'CheckBox',
  '单选',
  '多选',
  '人员单选',
  '人员多选',
  '日期',
  '日期区间',
  '说明',
] as const
export type FieldKind = (typeof fieldKinds)[number]
export const fieldTargets = ['任务', '缺陷', '工单'] as const
export type FieldTarget = (typeof fieldTargets)[number]
export const dateUnits = ['年-月-日', '年-月-日 上午/下午', '年-月-日 时:分'] as const
export type FieldSpec = {
  kind: FieldKind
  target: FieldTarget
  hint?: string
  defaultValue?: string
  minimum?: number
  maximum?: number
  flat?: boolean
  groups?: string[]
  showAll?: boolean
  unit?: (typeof dateUnits)[number]
  labels?: [string, string]
  visible?: boolean
}
export type TaskRules = {
  startAt?: string
  startFirst?: boolean
  finish?: boolean
  syncDates?: boolean
  syncChildren?: boolean
  blockChildren?: boolean
}
export type TaskSpec = {
  mode: TaskMode
  children?: ChildPlan
  steps?: WorkNode[]
  form?: FormDef[]
  audience?: string[]
  managers?: string[]
  pms?: string[]
  rules?: TaskRules
}
export type Config = {
  task?: TaskSpec
  field?: FieldSpec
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
  viewLists?: Partial<Record<TrackKind, ViewNode[]>>
  viewPreferences?: Record<string, ViewPrefs>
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
    | 'autoStart'
    | 'following'
    | 'unscheduled'
    | 'defectPlan'
    | 'followers'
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
export type BatchRule = { key: string; action: '变更' | '清空'; value: string; reason?: string }
export type Command =
  | { type: 'batch'; ids: string[]; rules: BatchRule[]; expected: number }
  | { type: 'create'; taskLink?: string; issue: IssueDraft; children?: ChildPlan }
  | {
      type: 'patch'
      pipelineOwners?: string[]
      taskLink?: string
      ids: string[]
      patch: Patch
      reason?: string
      confirmScope?: boolean
    }
  | {
      type: 'advance'
      result?: (typeof defectResults)[number]
      id: string
      action: Action
      ticket?: string
      returnTo?: string
      note?: string
      hours?: number
      fields?: FieldValues
      ticketFields?: FieldValues
      forceStart?: boolean
    }
  | {
      type: 'comment'
      ids: string[]
      text: string
      attachments?: Attachment[]
      replyTo?: string
      work?: string
    }
  | { type: 'remind'; ids: string[]; text: string }
  | { type: 'reviseComment'; id: string; text: string; attachments?: Attachment[] }
  | { type: 'removeComment'; id: string }
  | { type: 'publishSteps'; id: string; indices: number[] }
  | {
      type: 'bind'
      id: string
      ids: string[]
      relation: '子任务' | '关联' | '前置任务'
      remove?: boolean
    }
  | {
      type: 'feedbackStatus'
      id: string
      status: '待处理' | '处理中' | '已处理' | '暂时搁置'
      result?: string
    }
  | {
      type: 'defectReview'
      id: string
      mode: '保存' | '推进' | '建单' | '完成'
      rows: ReviewRow[]
      fields?: FieldValues
    }
  | { type: 'topic'; id: string; channel: string }
  | { type: 'deleteIssue'; id: string }
  | { type: 'link'; id: string; other: string; remove?: boolean }
  | {
      type: 'ticket'
      id: string
      ticket: string
      patch: Partial<
        Pick<
          Ticket,
          'name' | 'planned' | 'actual' | 'owner' | 'output' | 'start' | 'end' | 'unscheduled' | 'fields'
        >
      >
    }
  | { type: 'workflow'; id: string; steps: WorkNode[] }
  | { type: 'view'; value: SavedView; remove?: boolean; folder?: string }
  | { type: 'viewLayout'; kind: TrackKind; nodes: ViewNode[] }
  | { type: 'savePreferences'; key: string; value: ViewPrefs }
  | { type: 'version'; value: Version; seal?: boolean }
  | { type: 'member'; value: Member }
  | { type: 'addDirectory'; ids: string[]; team?: string }
  | { type: 'membership'; ids: string[]; role?: Role; team?: string; remove?: boolean }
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
  '修改项目设置',
  '管理权限',
  '管理字段',
  '删除任务',
  '添加子任务',
  '管理关联',
  '调整优先级',
  '编辑任务描述',
  '变更负责人',
  '编辑工单名称',
  '启动/完成工单',
  '工单审核',
  '填写工单输出',
  '变更工单排期',
  '分配工单',
  '新建缺陷',
  '回归验证',
  '删除缺陷',
  '审核反馈',
  '反馈建单',
  '配置管线模板',
  '下发管线任务',
  '变更阶段名称',
  '完成阶段节点',
  '修改阶段计划排期',
  '修改阶段负责人',
  '修改阶段描述',
  '配置阶段输入输出',
  '填写阶段输入输出',
  '调整版本任务',
  '配置里程碑',
  '查看排期',
  '管理公共视图',
]
export const groups = ['策划组', '设计组', '前端组', '后端组', '测试组', '美术组']
