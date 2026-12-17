import { z } from 'zod'
import { kinds, priorities, roles } from '../src/domain/types'
import type { Command } from '../src/domain/types'
const short = z.string().trim().min(1).max(120)
const id = z
  .string()
  .max(72)
  .regex(/^[A-Za-z0-9_-]+$/)
const optId = z.union([id, z.literal('')])
const desc = z.string().trim().max(2000)
const date = z.iso.date()
const hours = z.number().min(0).max(10000).multipleOf(0.5)
const ids = z
  .array(id)
  .min(1)
  .max(250)
  .refine((xs) => new Set(xs).size === xs.length, '请选择不同的数据')
const attach = z.object({
  id,
  name: z.string().min(1).max(255),
  bytes: z
    .number()
    .int()
    .positive()
    .max(5 * 1024 * 1024),
  mime: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain', 'text/csv']),
})
const tickets = z
  .array(
    z.object({
      id,
      name: short,
      owner: id,
      planned: hours,
      actual: hours,
      start: date,
      end: date,
      check: z.boolean(),
      began: date.optional(),
      finished: date.optional(),
      output: desc.optional(),
    }),
  )
  .max(32)
const pipeline = z.object({
  name: short,
  stages: z
    .array(
      z.object({ name: short, days: z.number().int().min(1).max(90), milestone: z.string().max(40) }),
    )
    .min(1)
    .max(16),
  steps: z
    .array(
      z.object({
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
const base = z.object({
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
  attachments: z.array(attach).max(5),
  severity: short.optional(),
  frequency: short.optional(),
  fields: z.record(id, z.string().max(260)).optional(),
  following: z.boolean().optional(),
  pipeline: pipeline.optional(),
})
const cond = z.object({
  field: z.enum(['状态', '优先级', '负责人', '所属版本', '任务类型', '名称', '是否逾期', '业务组']),
  op: z.enum(['等于', '不等于', '包含']),
  value: z.string().max(120),
})
const config = z.object({
  id: optId,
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
})
const version = z.object({
  id: optId,
  name: short,
  milestone: short,
  owner: id,
  description: desc,
  start: date,
  end: date,
  freeze: date,
  lockIn: z.boolean(),
  lockOut: z.boolean(),
  status: z.enum(['未开始', '进行中', '已完成']),
  branch: short,
})
const view = z.object({
  id: optId,
  name: short,
  kind: z.enum(kinds),
  conditions: z.array(cond).max(10),
  match: z.enum(['all', 'any']),
  scope: z.enum(['个人', '公共']),
  query: z.string().max(120),
})
const remove = z.boolean().optional()
const command: z.ZodType<Command> = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('create'),
    issue: base.extend({ kind: z.enum(kinds), linkedTo: optId.optional(), reason: desc.optional() }),
  }),
  z.object({
    type: z.literal('patch'),
    ids,
    patch: base.partial().extend({ actual: hours.optional() }).strict(),
    reason: desc.optional(),
  }),
  z.object({
    type: z.literal('advance'),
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
    hours: hours.optional(),
  }),
  z.object({ type: z.literal('comment'), ids, text: desc.min(1) }),
  z.object({ type: z.literal('remind'), ids, text: desc.min(1) }),
  z.object({
    type: z.literal('publishSteps'),
    id,
    indices: z.array(z.number().int().min(0).max(119)).min(1).max(120),
  }),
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
        start: date,
        end: date,
      })
      .partial()
      .strict(),
  }),
  z.object({ type: z.literal('view'), value: view, remove }),
  z.object({ type: z.literal('version'), value: version, seal: z.boolean().optional() }),
  z.object({ type: z.literal('member'), value: member }),
  z.object({ type: z.literal('group'), name: short, previous: short.optional(), remove }),
  z.object({ type: z.literal('removeMembers'), ids }),
  z.object({ type: z.literal('permissions'), role: z.enum(roles), values: z.array(short).max(24) }),
  z.object({ type: z.literal('config'), value: config, remove }),
  z.object({ type: z.literal('reset') }),
])
export const body = z.object({ rev: z.number().int().min(0), command })
