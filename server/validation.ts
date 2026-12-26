import { z } from 'zod'
import {
  kinds,
  commentTextLimit,
  descriptionLimit,
  priorities,
  roles,
  filterFields,
  operations,
  fieldKinds,
  fieldTargets,
  dateUnits,
  taskModes,
  defectResults,
  reviewResults,
  assignments,
} from '../src/domain/types'
import type { Command } from '../src/domain/types'
import { matchesFile, attachmentLimit, commentLimit } from '../src/domain/attachments'
const short = z.string().trim().min(1).max(120)
const id = z
  .string()
  .max(72)
  .regex(/^[A-Za-z0-9_-]+$/)
const optId = z.union([id, z.literal('')])
const desc = z.string().trim().max(descriptionLimit)
const date = z.iso.date()
const hours = z.number().min(0).max(10000).multipleOf(0.5)
const ids = z
  .array(id)
  .min(1)
  .max(250)
  .refine((xs) => new Set(xs).size === xs.length, '请选择不同的数据')
const attach = z
  .object({
    id,
    name: z.string().min(1).max(255),
    bytes: z
      .number()
      .int()
      .positive()
      .max(5 * 1024 * 1024),
    mime: z.string().max(128),
  })
  .refine((f) => matchesFile(f.name, f.mime), '附件类型与名称不匹配')
const fileList = (limit: number) =>
  z
    .array(attach)
    .max(limit)
    .refine((files) => new Set(files.map((f) => f.id)).size === files.length, '请移除重复附件')
const attachments = fileList(attachmentLimit)
const commentAttachments = fileList(commentLimit)
const fields = z
  .record(id, z.string().max(5000))
  .refine((f) => Object.keys(f).length <= 120)
  .optional()
const field = z.object({
  kind: z.enum(fieldKinds),
  target: z.enum(fieldTargets),
  hint: desc.optional(),
  defaultValue: z.string().max(5000).optional(),
  minimum: z.number().int().min(0).optional(),
  maximum: z.number().int().min(0).optional(),
  flat: z.boolean().optional(),
  groups: z.array(short).max(80).optional(),
  showAll: z.boolean().optional(),
  unit: z.enum(dateUnits).optional(),
  labels: z.tuple([short, short]).optional(),
  visible: z.boolean().optional(),
})
const childPlan = z.object({
  prefix: z.boolean(),
  rows: z
    .array(
      z.object({
        id,
        template: id,
        name: z.string().trim().max(120),
        owner: optId.optional(),
        pm: optId.optional(),
        priority: z.enum(priorities).optional(),
        version: optId.optional(),
        after: z.array(id).max(32),
        fields,
      }),
    )
    .max(32),
})
const def = z.object({
  summaryOrder: z.number().int().min(0).max(1023).optional(),
  id,
  name: short,
  category: z.literal('字段管理'),
  description: desc,
  options: z.array(short).max(32),
  active: z.boolean(),
  required: z.boolean(),
  field,
})
const workContent = {
  description: desc.optional(),
  after: z.array(id).max(32).optional(),
  inputs: z
    .array(z.object({ node: id, field: id }))
    .max(60)
    .optional(),
  outputs: z.array(def).max(32).optional(),
  assign: z
    .object({
      source: z.enum(assignments),
      member: optId.optional(),
      field: optId.optional(),
      manager: z.boolean().optional(),
      sync: z.boolean().optional(),
    })
    .optional(),
}
const nodes = z
  .array(
    z.object({
      ...workContent,
      id,
      name: short,
      check: z.boolean(),
      planned: hours,
      after: z.array(id).max(32),
      source: z.boolean(),
      sink: z.boolean(),
      x: z.number().min(0).max(10000).optional(),
      y: z.number().min(0).max(10000).optional(),
    }),
  )
  .max(32)
const task = z.object({
  mode: z.enum(taskModes),
  children: childPlan.optional(),
  steps: nodes.optional(),
  form: z.array(def).max(60).optional(),
  managers: z.array(id).max(90).optional(),
  audience: z.array(short).max(120).optional(),
  pms: z.array(id).max(90).optional(),
  rules: z
    .object({
      startAt: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
      startFirst: z.boolean().optional(),
      finish: z.boolean().optional(),
      syncDates: z.boolean().optional(),
      syncChildren: z.boolean().optional(),
      blockChildren: z.boolean().optional(),
    })
    .optional(),
})
const tickets = z
  .array(
    z.object({
      id,
      name: short,
      ...workContent,
      owner: id,
      planned: hours,
      actual: hours,
      start: date,
      end: date,
      check: z.boolean(),
      fields,
      requiredFields: z.array(id).max(60).optional(),
      unscheduled: z.boolean().optional(),
      began: date.optional(),
      finished: date.optional(),
      output: desc.optional(),
    }),
  )
  .max(32)
const pipeContent = {
  description: desc.optional(),
  inputs: workContent.inputs,
  outputs: workContent.outputs,
}
const pipeline = z.object({
  name: short,
  roles: z.array(short).max(48).optional(),
  folder: z.string().max(250).optional(),
  managers: task.shape.managers,
  audience: task.shape.audience,
  pms: task.shape.pms,
  ownerIds: z.array(id).min(1).max(90).optional(),
  templateId: optId.optional(),
  requireAll: z.boolean().optional(),
  prefix: z.boolean().optional(),
  stages: z
    .array(
      z.object({
        id: id.optional(),
        name: short,
        days: z.number().int().min(1).max(90),
        milestone: z.string().max(40),
        description: desc.optional(),
        goal: desc.optional(),
        gate: z.object({ ...pipeContent, days: z.number().int().min(0).max(90) }).optional(),
      }),
    )
    .min(1)
    .max(16),
  steps: z
    .array(
      z.object({
        id: id.optional(),
        ...pipeContent,
        workflow: nodes.optional(),
        name: short,
        role: short,
        owner: id,
        stage: z.number().int().nonnegative(),
        days: z.number().int().min(1).max(90),
        offset: z.number().int().nonnegative(),
      }),
    )
    .max(120),
})
const reviewRows = z
  .array(
    z.object({
      id,
      name: short,
      description: desc,
      owner: id,
      qa: id,
      result: z.enum(reviewResults).optional(),
      note: desc.optional(),
      defectId: id.optional(),
    }),
  )
  .max(60)
const base = z.object({
  unscheduled: z.boolean().optional(),
  defectPlan: z
    .array(z.object({ name: short, owner: id, start: date.optional(), end: date.optional() }))
    .min(2)
    .max(16)
    .optional(),
  followers: z.array(id).max(90).optional(),
  title: short,
  type: short,
  description: desc,
  owner: id,
  pm: id,
  qa: id,
  priority: z.enum(priorities),
  start: date,
  end: date,
  planned: hours,
  version: optId,
  parent: optId,
  tickets,
  attachments,
  severity: short.optional(),
  frequency: short.optional(),
  fields,
  following: z.boolean().optional(),
  autoStart: z.boolean().optional(),
  pipeline: pipeline.optional(),
})
const cond = z.object({
  field: z.enum(filterFields),
  op: z.enum(operations),
  value: z.string().max(160),
  extra: z.array(short).max(100).optional(),
  group: id.optional(),
  logic: z.enum(['all', 'any']).optional(),
})
const prefs = z.object({
  conditions: z.array(cond).max(30),
  match: z.enum(['all', 'any']),
  query: z.string().max(120),
  workConditions: z.array(cond).max(30).optional(),
  workMatch: z.enum(['all', 'any']).optional(),
  order: z
    .array(z.object({ field: z.enum(filterFields), direction: z.enum(['asc', 'desc']) }))
    .max(3)
    .optional(),
  expand: z.boolean().optional(),
  mode: z.enum(['任务列表', '工单列表', '甘特图']).optional(),
  headers: z
    .partialRecord(z.enum(['任务列表', '工单列表', '甘特图']), z.array(short).max(120))
    .optional(),
})
const layout = z
  .array(z.object({ id, name: short.optional(), children: z.array(id).max(150).optional() }))
  .max(150)
const config = z.object({
  task: task.optional(),
  id: optId,
  field: field.optional(),
  category: z.enum(['字段管理', '任务模版管理', '管线模版管理', '版本模版配置']),
  name: short,
  description: desc,
  options: z.array(short).max(32),
  active: z.boolean(),
  required: z.boolean(),
  pipeline: pipeline.optional(),
})
const member = z.object({
  id: optId,
  name: short,
  avatar: z.number().int().min(0).max(8),
  group: short,
  dept: short,
  role: z.enum(roles),
  roles: z.array(z.enum(roles)).max(roles.length).optional(),
  leave: z.array(date).max(90).optional(),
  teams: z.array(short).max(40).optional(),
})
const projectTime = z.string().max(16).optional()
const version = z.object({
  id: optId,
  name: short,
  milestone: z.string().trim().max(120),
  owner: id,
  description: desc,
  start: date,
  end: date,
  freeze: date,
  lockIn: z.boolean(),
  lockOut: z.boolean(),
  status: z.enum(['未开始', '进行中', '已完成']),
  branch: short,
  afterBranch: short.optional(),
  lockInAt: projectTime,
  lockOutAt: projectTime,
  sealAt: projectTime,
})
const view = prefs.extend({
  id: optId,
  name: short,
  kind: z.enum(kinds),
  scope: z.enum(['个人', '公共']),
  audience: z.array(short).max(100).optional(),
})
const remove = z.boolean().optional()
const command: z.ZodType<Command> = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('batch'),
    ids,
    expected: z.number().int().min(1).max(6000),
    rules: z
      .array(
        z.object({
          key: short,
          action: z.enum(['变更', '清空']),
          value: z.string().max(2000),
          reason: z.string().trim().max(300).optional(),
        }),
      )
      .min(1)
      .max(24),
  }),
  z.object({ type: z.literal('workflow'), id, steps: nodes }),
  z.object({
    type: z.literal('create'),
    taskLink: optId.optional(),
    children: childPlan.optional(),
    issue: base.extend({ kind: z.enum(kinds), linkedTo: optId.optional(), reason: desc.optional() }),
  }),
  z.object({
    type: z.literal('patch'),
    pipelineOwners: z.array(id).min(1).max(90).optional(),
    taskLink: optId.optional(),
    ids,
    patch: base.partial().extend({ actual: hours.optional() }).strict(),
    confirmScope: z.boolean().optional(),
    reason: desc.optional(),
  }),
  z.object({
    type: z.literal('defectReview'),
    id,
    mode: z.enum(['保存', '推进', '建单', '完成']),
    rows: reviewRows,
    fields,
  }),
  z.object({
    type: z.literal('advance'),
    result: z.enum(defectResults).optional(),
    ticket: id.optional(),
    returnTo: id.optional(),
    id,
    action: z.enum([
      '启动',
      '完成',
      '通过',
      '不通过',
      '提交修复',
      '验证通过',
      '重新打开',
      '开始处理',
      '搁置',
      '恢复',
      '结束处理',
      '开始',
      '完成任务',
    ]),
    note: desc.optional(),
    fields,
    ticketFields: fields,
    forceStart: z.boolean().optional(),
    hours: hours.optional(),
  }),
  z.object({
    type: z.literal('comment'),
    ids,
    text: z.string().trim().max(commentTextLimit),
    attachments: commentAttachments.optional(),
    replyTo: id.optional(),
    work: id.optional(),
  }),
  z.object({
    type: z.literal('reviseComment'),
    id,
    text: z.string().trim().max(commentTextLimit),
    attachments: commentAttachments.optional(),
  }),
  z.object({ type: z.literal('removeComment'), id }),
  z.object({ type: z.literal('remind'), ids, text: desc.min(1) }),
  z.object({
    type: z.literal('publishSteps'),
    id,
    indices: z.array(z.number().int().min(0).max(119)).min(1).max(120),
  }),
  z.object({
    type: z.literal('bind'),
    id,
    ids,
    relation: z.enum(['子任务', '关联', '前置任务']),
    remove,
  }),
  z.object({
    type: z.literal('feedbackStatus'),
    id,
    status: z.enum(['待处理', '处理中', '已处理', '暂时搁置']),
    result: desc.optional(),
  }),
  z.object({ type: z.literal('topic'), id, channel: z.string().trim().max(40) }),
  z.object({ type: z.literal('deleteIssue'), id }),
  z.object({ type: z.literal('link'), id, other: id, remove }),
  z.object({
    type: z.literal('ticket'),
    id,
    ticket: id,
    patch: z
      .object({
        name: short,
        planned: hours,
        actual: hours,
        owner: id,
        output: desc,
        fields,
        unscheduled: z.boolean(),
        start: date,
        end: date,
      })
      .partial()
      .strict(),
  }),
  z.object({ type: z.literal('view'), value: view, remove, folder: optId.optional() }),
  z.object({ type: z.literal('viewLayout'), kind: z.enum(['任务', '缺陷']), nodes: layout }),
  z.object({ type: z.literal('savePreferences'), key: id, value: prefs }),
  z.object({ type: z.literal('version'), value: version, seal: z.boolean().optional() }),
  z.object({ type: z.literal('member'), value: member }),
  z.object({ type: z.literal('addDirectory'), ids, team: short.optional() }),
  z.object({
    type: z.literal('membership'),
    ids,
    team: short.optional(),
    role: z.enum(roles).optional(),
    remove,
  }),
  z.object({ type: z.literal('group'), name: short, previous: short.optional(), remove }),
  z.object({ type: z.literal('removeMembers'), ids }),
  z.object({ type: z.literal('permissions'), role: z.enum(roles), values: z.array(short).max(80) }),
  z.object({ type: z.literal('config'), value: config, remove }),
  z.object({ type: z.literal('reset') }),
])
export const body = z.object({ rev: z.number().int().min(0), command })
