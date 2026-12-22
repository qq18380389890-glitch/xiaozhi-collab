import { rollUpSets } from './taskTree'
import { commentExamples } from './examples'
import { defaultReport } from './versions'
import type {
  Workspace,
  Issue,
  Version,
  Pipeline,
  Member,
  State,
  Ticket,
  Config,
  FormDef,
} from './types'
import { me, permNames } from './types'
import { addDays, today, diffDays, total } from './utils'

export const standardSteps = ['前端开发', 'UI 验收', '发布就绪', '上线校验']
export const artSteps = ['概念设计', '资产制作', '美术验收', '引擎接入']
export function makeTickets(steps: string[], owner: string, start: string, end: string): Ticket[] {
  const length = Math.max(1, diffDays(end, start) + 1)
  return steps.map((name, j) => ({
    id: 'W' + (j + 1),
    name,
    owner,
    planned: 8,
    actual: 0,
    check: /审核|验收|评审|回归/.test(name),
    start: addDays(Math.floor((j * length) / steps.length), start),
    end: addDays(Math.ceil(((j + 1) * length) / steps.length) - 1, start),
  }))
}
const form = (id: string, name: string, target: '任务' | '工单'): FormDef => ({
  id,
  name,
  category: '字段管理',
  active: true,
  description: '',
  options: [],
  required: false,
  field: { target, kind: '单行文本' },
})
function reviewConfig() {
  const checks = ['布局与间距', '组件与状态', '流程与反馈', '窄屏适配']
  const workflow = [...checks, '汇总评审意见'].map((name, j) => ({
    id: 'review' + j,
    name,
    source: j < checks.length,
    sink: j === checks.length,
    planned: j === checks.length ? 2 : 1.5,
    after: j === checks.length ? checks.map((_, index) => 'review' + index) : [],
    check: j === checks.length,
  }))
  const checked = form('reviewed', '已核对原稿', '任务')
  checked.field = { target: '任务', kind: 'CheckBox', defaultValue: '0' }
  checked.required = true
  return {
    inputs: [
      { node: 'step0', field: 'brief' },
      { node: 'step0', field: 'scope' },
      { node: 'stage0', field: 'decision' },
      { node: 'step7', field: 'artboard' },
      { node: 'step9', field: 'preview' },
    ],
    workflow,
    outputs: [
      checked,
      { ...form('notes', '验收意见', '任务'), required: true },
      form('record', '走查记录链接', '任务'),
    ],
  }
}
export function templatePipeline(art = false): Pipeline {
  const stages = ['需求确认', '方案设计', '制作与开发', '联调验收', '上线发布'].map((name, s) => ({
    name,
    days: [2, 3, 6, 3, 2][s],
    milestone: ['立项', '方案评审', '提测', '封版', '发布'][s],
    id: 'stage' + s,
    ...(s === 0
      ? {
          gate: {
            days: 0,
            outputs: [form('decision', '立项意见', '工单')],
            inputs: [{ node: 'step0', field: 'brief' }],
          },
        }
      : {}),
  }))
  const specs: [string, string, number, number, number, string][] = [
    ['需求分析', '策划', 0, 2, 0, 'u4'],
    ['交互走查', '设计', 0, 1, 1, 'u1'],
    ['功能拆分', '研发', 0, 1, 1, 'u2'],
    ['玩法评审', '策划', 1, 1, 0, 'u4'],
    [art ? '角色初设' : '交互原型', '设计', 1, 2, 0, 'u1'],
    [art ? '配色方案' : '界面规范', '设计', 1, 1, 2, 'u3'],
    ['技术预研', '研发', 1, 2, 1, 'u6'],
    ['高保真界面', '设计', 2, 3, 0, 'u3'],
    ['资源交付', '设计', 2, 1, 3, 'u1'],
    [art ? '角色绑定' : '组件开发', '研发', 2, 4, 0, 'u2'],
    ['接口接入', '研发', 2, 2, 4, 'u6'],
    ['用例编写', '测试', 2, 3, 1, 'u5'],
    ['功能验收', '策划', 3, 1, 2, 'u4'],
    ['UI 验收', '设计', 3, 1, 1, 'u1'],
    ['问题修复', '研发', 3, 3, 0, 'u2'],
    ['回归验证', '测试', 3, 2, 0, 'u5'],
    ['发布公告', '策划', 4, 1, 0, 'u4'],
    ['生产发布', '研发', 4, 1, 0, 'u6'],
    ['线上校验', '测试', 4, 1, 1, 'u5'],
  ]
  return {
    name: art ? '美术资产管线' : '小智任务管线',
    folder: art ? '项目研发/美术资产/角色设计' : '项目研发/产品与设计/功能迭代',
    templateId: art ? 'p1' : 'p0',
    managers: [me],
    pms: ['u4'],
    stages,
    steps: specs.map(([name, role, stage, days, offset, owner], k) => ({
      id: 'step' + k,
      ...(k === 0
        ? { outputs: [form('brief', '需求摘要', '任务'), form('scope', '验收范围', '任务')] }
        : {}),
      ...(k === 4
        ? {
            inputs: [
              { node: 'step0', field: 'scope' },
              { node: 'stage0', field: 'decision' },
            ],
          }
        : {}),
      ...(!art && k === 7 ? { outputs: [form('artboard', '交互稿链接', '任务')] } : {}),
      ...(!art && k === 9 ? { outputs: [form('preview', '体验地址', '任务')] } : {}),
      ...(!art && k === 13 ? reviewConfig() : {}),
      name,
      role,
      stage,
      days,
      offset,
      owner,
    })),
  }
}
export function seed(anchor = today()): Workspace {
  const d = (n: number) => addDays(n, anchor)
  const people = [
    ['林知夏', '设计组', '体验设计', '管理员'],
    ['陈屿', '前端组', '客户端', '成员'],
    ['许清禾', '设计组', '体验设计', '成员'],
    ['梁远', '策划组', '产品策划', '项目负责人'],
    ['陈小满', '测试组', '质量保障', '成员'],
    ['蒋舟', '后端组', '服务端', '成员'],
    ['叶青', '美术组', '角色美术', '成员'],
    ['顾辰', '前端组', '客户端', '成员'],
    ['程云舒', '策划组', '产品策划', '访客'],
  ]
  const members = people.map(
    ([name, group, dept, role], j) =>
      ({ id: 'u' + (j + 1), name, group, dept, role, avatar: j }) as Member,
  )
  members[0].roles = ['管理员', '项目负责人', '成员']
  members[0].teams = ['体验设计', '产品策划', '客户端', '质量保障', '角色美术']
  members[1].teams = ['客户端', '质量保障']
  members[2].teams = ['体验设计', '角色美术']
  members[3].roles = ['项目负责人', '成员']
  members[4].roles = ['成员', '项目负责人']
  members[5].teams = ['服务端', '客户端', '质量保障']
  members[0].leave = [d(3)]
  members[2].leave = [d(-3), d(4)]
  members[5].leave = [d(1)]
  const versions: Version[] = [
    {
      id: 'v1',
      name: '用户反馈跟进',
      milestone: '星港计划 v1.8',
      owner: 'u4',
      description: '优化协作工作台与工时填报，跟进设计走查、功能验证和上线反馈。',
      start: d(-14),
      end: d(7),
      freeze: d(4),
      lockIn: false,
      lockOut: false,
      status: '进行中',
      branch: 'Weekly',
      actualStart: d(-14) + ' 09:00',
      afterBranch: 'Milestone',
      lockInAt: d(1) + ' 18:00',
      lockOutAt: d(2) + ' 18:00',
      sealAt: d(4) + ' 15:00',
    },
    {
      id: 'v2',
      name: '角色动作优化',
      milestone: '星港计划 v1.8',
      owner: 'u7',
      description: '完善角色在移动端的动作衔接，补充场景光照与表现验收。',
      start: d(-8),
      end: d(12),
      freeze: d(9),
      lockIn: false,
      lockOut: false,
      status: '进行中',
      branch: 'Character',
      actualStart: d(-8) + ' 09:00',
    },
    {
      id: 'v3',
      name: '在研项目跟进',
      milestone: '星港计划 v1.8',
      owner: 'u1',
      description: '整理新功能排期，提前确认跨组协作依赖。',
      start: d(5),
      end: d(26),
      freeze: d(23),
      lockIn: false,
      lockOut: false,
      status: '未开始',
      branch: 'Next',
    },
    {
      id: 'v4',
      name: '工作台体验升级',
      milestone: '小智生态 v2.0',
      owner: 'u1',
      description: '上线消息中心、视图管理和常用筛选。',
      start: d(-46),
      end: d(-22),
      freeze: d(-25),
      lockIn: true,
      lockOut: true,
      status: '已完成',
      branch: 'Release',
      actualStart: d(-46) + ' 09:00',
      actualEnd: d(-22) + ' 17:30',
      inSince: d(-26) + ' 09:00',
      outSince: d(-26) + ' 12:00',
      sealedAt: d(-25),
      frozen: { total: 2, done: 2, openLate: 0, finishedLate: 0 },
    },
  ]
  const items: Issue[] = []
  const create = (
    id: string,
    title: string,
    owner: string,
    status: State,
    offset: number,
    duration: number,
    options: Partial<Issue> = {},
  ) => {
    const kind = id.startsWith('B')
      ? '缺陷'
      : id.startsWith('R')
        ? '管线实例'
        : id.startsWith('F')
          ? '反馈'
          : '任务'
    const start = d(offset),
      end = d(offset + duration - 1)
    const complete = ['已完成', '关闭', '已处理'].includes(status)
    const hasStarted = !['待启动', '待处理', '打开'].includes(status)
    const tickets = kind === '任务' ? makeTickets(standardSteps, owner, start, end) : []
    const done = complete
      ? tickets.length
      : status === '待启动'
        ? 0
        : Math.min(3, (items.length % 3) + 1)
    tickets.forEach((t, j) => {
      t.id = 'W' + (31000 + items.length * 10 + j)
      if (j < done || (j === done && hasStarted)) t.began = t.start > anchor ? anchor : t.start
      if (j < done) {
        t.finished = t.end > anchor ? anchor : t.end
        t.actual = j === 0 ? 7 : 4
      }
      if (t.check && owner !== me) t.owner = 'u3'
    })
    const row: Issue = {
      kind,
      id,
      title,
      type: kind === '任务' ? '标准任务' : kind === '缺陷' ? 'Bug 单' : kind,
      owner,
      pm: 'u4',
      qa: 'u5',
      status,
      start,
      end,
      priority: 'P2',
      version: 'v1',
      parent: '',
      created: d(Math.min(-2, offset - 1)),
      creator: 'u4',
      began: hasStarted ? (start > anchor ? anchor : start) : undefined,
      finished: complete ? (end > anchor ? anchor : end) : undefined,
      description: '按本次迭代计划完成「' + title + '」，提交可复现的操作说明和验收结果。',
      following: false,
      planned: kind === '任务' ? 32 : duration * 4,
      actual: total(tickets, 'actual'),
      linked: [],
      tickets,
      attachments: [],
      ...options,
    }
    items.push(row)
    return row
  }
  const first = create('T32931', '任务启动/完成的后端校验', me, '进行中', -3, 5, {
    priority: 'P1',
    following: true,
    description:
      '启动任务前检查负责人和排期，完成时检查必填输出。校验未通过时保留已填信息，并定位到需要补充的字段。',
  })
  // The sample handoff moves from development to design, release coordination and testing.
  first.tickets[0].owner = 'u2'
  first.tickets[1].end = anchor
  first.tickets[2].owner = first.pm
  first.tickets[3].owner = first.qa
  const walkthrough = create('T32932', '版本管理 · 批量变更交互走查', me, '待启动', 0, 4, {
    description: '核对变更预览、锁定版本提示与提交结果，确认窄屏下仍可操作。',
  })
  walkthrough.tickets[0].end = d(1)
  walkthrough.tickets[1].start = d(1)
  const [dev, design, release, verify] = walkthrough.tickets
  dev.outputs = [
    form('build', '构建编号', '工单'),
    {
      ...form('compatible', '已核对小屏布局', '工单'),
      field: { target: '工单', kind: 'CheckBox', defaultValue: '0' },
    },
  ]
  dev.fields = { compatible: '0' }
  design.inputs = [
    { node: dev.id, field: 'build' },
    { node: dev.id, field: 'compatible' },
  ]
  design.outputs = [
    { ...form('verdict', '验收意见', '工单'), field: { target: '工单', kind: '富文本' } },
  ]
  release.inputs = [
    { node: dev.id, field: 'build' },
    { node: design.id, field: 'verdict' },
  ]
  release.outputs = [form('branch', '提交分支', '工单')]
  verify.inputs = [
    { node: release.id, field: 'branch' },
    { node: design.id, field: 'verdict' },
  ]
  const titles = [
    '人力板块数据筛选规则变更',
    '排期拖动时自动校验时间冲突',
    '工单批量提醒与进度回显',
    '工时填报 · 新增工时能力',
    '工时填报 · 表单与校验',
    '工时填报 · 联调验收',
    '工时填报 · 成员权限核对',
    '版本封版后提交分支选择',
    '工单进度与里程碑联动',
    '任务流程图支持画布平移',
    '项目成员选择器优化',
    '缺陷回归验证通知',
    '工作台保存常用视图',
    '资源导入结果预览',
    '美术资产交付流程梳理',
    '场景灯光适配 · 日落码头',
    '角色动作 · 滑步衔接优化',
    '主场景光照烘焙测试',
    '角色展示页 · 模型预览',
    '移动端资源包压缩',
    '工作台快捷搜索',
    '通用审批组件验收',
    '版本任务范围核对',
    '战斗特效素材入库',
    '新增多语言文案检查',
    '活动配置器可用性走查',
    '工时填报 · 交互走查',
    '工时填报 · 接口约定',
  ]
  const owners = ['u2', 'u3', 'u5', 'u6', 'u4', 'u8', 'u7']
  const offsets = [
    -4, -6, -3, -1, 0, 2, 3, -2, -1, -7, -4, -5, -8, -10, -1, 0, 1, -4, -6, 2, -40, -31, 6, 8, 4, 5, -8,
    -6,
  ]
  titles.forEach((title, j) => {
    const version = j >= 20 && j < 22 ? 'v4' : j >= 22 && j < 26 ? 'v3' : j >= 14 && j < 20 ? 'v2' : 'v1'
    const status: State = [9, 10, 11, 12, 13, 18, 20, 21, 26, 27].includes(j)
      ? '已完成'
      : offsets[j] > 0 || j === 4
        ? '待启动'
        : '进行中'
    const t = create(
      'T' + (101368 - j),
      title,
      j === 24 ? me : owners[j % 7],
      status,
      offsets[j],
      [3, 6, 5, 5, 4][j % 5],
      {
        priority: j === 0 || j === 15 ? 'P0' : j % 4 === 0 ? 'P1' : j % 5 === 1 ? 'P3' : 'P2',
        version,
        following: [0, 1, 4, 11, 16, 23, 26].includes(j),
        type: j === 3 ? '任务集' : version === 'v2' ? '美术资产任务' : '标准任务',
        parent: [4, 5, 6, 26, 27].includes(j) ? 'T101365' : '',
        finished: status === '已完成' ? d(Math.min(-1, offsets[j] + (j % 3 ? 2 : 5))) : undefined,
      },
    )
    if (j === 3) {
      t.tickets = []
      t.mode = '任务集'
      t.start = d(-8)
      t.end = d(7)
      t.created = d(-9)
      t.began = t.start
    }
    if (j === 2) {
      const [first, a, b, last] = t.tickets
      first.after = []
      first.finished = first.end < anchor ? first.end : anchor
      first.began = first.start
      first.actual = 7
      Object.assign(a, {
        name: '交互评审',
        check: true,
        after: [first.id],
        began: anchor,
        finished: undefined,
        owner: 'u1',
        actual: 0,
      })
      Object.assign(b, {
        name: '视觉验收',
        check: true,
        after: [first.id],
        began: anchor,
        finished: undefined,
        owner: 'u3',
        actual: 0,
      })
      Object.assign(last, {
        name: '验收汇总',
        check: false,
        after: [a.id, b.id],
        began: undefined,
        finished: undefined,
        actual: 0,
        inputs: [
          { node: a.id, field: 'output' },
          { node: b.id, field: 'output' },
        ],
      })
      t.status = '进行中'
      t.actual = 7
      Object.assign(a, { start: d(-2), end: d(1), planned: 12 })
      last.planned = 4
      t.began = first.start
    }
    // These completed tasks share a reviewer. Keep the four tickets at 32 hours in total.
    const reviewPlans: Record<number, [number, number, number[]]> = {
      9: [-5, -2, [8, 16, 4, 4]],
      10: [-3, -2, [11, 5, 8, 8]],
      11: [-4, -3, [9, 7, 8, 8]],
    }
    if (reviewPlans[j]) {
      const [begin, end, planned] = reviewPlans[j]
      t.tickets.forEach((ticket, k) => {
        ticket.planned = planned[k]
      })
      Object.assign(t.tickets[1], {
        owner: me,
        start: d(begin),
        began: d(begin),
        end: d(end),
        finished: d(end),
      })
      for (const ticket of t.tickets.slice(2)) {
        if (ticket.start < d(end)) ticket.start = d(end)
        if (ticket.end < ticket.start) ticket.end = ticket.start
        ticket.began = ticket.start
        ticket.finished = ticket.end
      }
      t.finished = t.end = t.tickets.at(-1)!.end
    }
    // A four-way review joins at one approval. Each review has its own dates and output.
    if (j === 8) {
      const names = [
        '确认进度口径',
        '交互走查',
        '前端状态同步',
        '测试用例评审',
        '版本数据核对',
        '联调验收',
      ]
      const nodes = makeTickets(names, t.owner, t.start, t.end)
      const ids = nodes.map((_, k) => 'W' + (31100 + k))
      const owners = ['u4', 'u3', 'u2', 'u5', 'u6', 'u4']
      const plans = [4, 6, 8, 4, 4, 6]
      t.tickets = nodes.map((node, k) => ({
        ...node,
        id: ids[k],
        owner: owners[k],
        planned: plans[k],
        after: k === 0 ? [] : k === 5 ? ids.slice(1, 5) : [ids[0]],
        start: k === 0 ? t.start : k === 5 ? d(2) : anchor,
        end: k === 0 ? t.start : k === 5 ? t.end : d(1),
        began: k === 5 ? undefined : k === 0 ? t.start : anchor,
        finished: [0, 1, 3].includes(k) ? (k === 0 ? t.start : anchor) : undefined,
        actual: [3, 4, 0, 4, 0, 0][k],
        output: [
          '验收通过时更新里程碑进度。',
          '已核对工作台和任务详情的进度显示。',
          '',
          '已覆盖完成、退回与重新提交三条路径。',
          '',
          '',
        ][k],
        inputs: k === 5 ? ids.slice(1, 5).map((node) => ({ node, field: 'output' })) : undefined,
      }))
      t.actual = total(t.tickets, 'actual')
      t.predecessors = ['T101358']
      t.linked.push('T101366')
      items.find((x) => x.id === 'T101366')!.linked.push(t.id)
    }
    if (j === 11 || j === 12) t.parent = 'T101360'
    if (j === 5) t.predecessors = ['T101364']
    // The two completed reviews converge on the form. Permissions stay outside the chain.
    if (j === 4) t.predecessors = ['T101367', 'T101342', 'T101341']
    if (j === 1) t.tickets[1].requiredFields = ['qaText', 'qaDates', 'qaSummary', 'qaConfirm']
    if ([4, 5, 7, 22, 24].includes(j) && t.status === '待启动') t.tickets.at(-1)!.unscheduled = true
    if (t.type === '美术资产任务')
      t.tickets.forEach((p, k) => {
        p.name = artSteps[k]
        p.check = k === 2
      })
  })
  const bugs = [
    '人力板块筛选后统计值未更新',
    '切换负责人后排期未同步',
    '移动端适配反馈汇总',
    '工单进度与任务详情不一致',
    '新增角色后权限列表未刷新',
    '回归验证结果未写入动态',
    '周视图跨月日期显示错误',
    '导入重复资源时提示不明确',
    '悬停时显示过期的版本名称',
    '任务详情链接未定位到当前工单',
    '深色场景下轮廓光过强',
    '角色移动时披风穿模',
    '导出表格缺少优先级列',
    '缺陷筛选清空后未显示全部',
    '切换分支后里程碑信息丢失',
    '快速搜索无法匹配工单编号',
    '取消排期后工时仍被占用',
    '工作流程画布缩放后错位',
    '关闭评论后输入框丢失焦点',
    '场景预览偶发黑屏',
  ]
  bugs.forEach((title, j) => {
    const status: State = j >= 15 ? '关闭' : j % 4 === 0 ? '回归验证中' : j % 3 ? '缺陷处理中' : '打开'
    const linked = items[j + 2]
    const i = create('B' + (100339 - j), title, owners[j % 7], status, -2 - (j % 5), 6, {
      version: [10, 11, 19].includes(j) ? 'v2' : 'v1',
      priority: j === 3 ? 'P0' : j % 2 ? 'P1' : 'P2',
      severity: j % 5 ? '一般' : '严重',
      frequency: j % 3 ? '偶现' : '必定复现',
      rejection:
        j === 1
          ? '首次验证未通过。更换负责人后，任务详情已经更新，但人力视图中原负责人的工时占用没有释放。请同时核对个人排期和团队排期。'
          : undefined,
      resultNote: j === 0 ? '已修正切换人员后的统计逻辑，请验证工时合计是否同步更新。' : undefined,
      resolution: status === '回归验证中' || status === '关闭' ? '修复完成' : '',
      qa: j === 0 ? me : 'u5',
      following: j % 5 === 0,
      linked: [linked.id],
      description:
        j === 0
          ? '在人员排期中筛选设计组，再切换到测试组。实际列表已刷新，但工时合计仍显示上一组的数据。预期人员与工时同步更新。'
          : '在测试环境复现「' + title + '」。请核对触发条件、修复结果及相关模块影响。',
    })
    if (j === 5) {
      // Imported defect awaiting its initial triage and scheduling.
      i.description = ''
      i.linked = []
      i.version = ''
      i.unscheduled = true
      delete i.began
      return
    }
    if (j === 2) {
      i.type = '缺陷集'
      i.defectCursor = 1
      i.description = '汇总设计走查中发现的适配问题，审核通过后，由对应模块处理。'
      i.reviews = [
        '批量变更弹窗在小屏下遮挡按钮',
        '长名称在任务表格中换行',
        '窄屏保留当前所在的标签',
        '返回页面时定位到上次选中项',
      ].map((name, k) => ({
        id: 'r' + k,
        name,
        owner: ['u2', 'u3', 'u6', 'u2'][k],
        qa: 'u5',
        description: [
          '小屏设备上确认操作不可见。',
          '任务名较长时希望增加第二行。',
          '横向滚动时标签栏需要保留当前标签。',
          '父级页面已记录滚动位置。',
        ][k],
        result: (['审核通过', '暂不修复', '无需修复', '重复反馈'] as const)[k],
        note: ['本周修复', '待产品确认', '已支持', '与已有反馈一致'][k],
      }))
    }
    linked.linked.push(i.id)
  })
  ;[
    'UI 交互迭代与验收',
    '新增工时能力',
    '发起与运行优化',
    '角色与场景资产交付',
    '管线编排体验优化',
    '版本封版流程验证',
    '场景光照资产入库',
    '用户反馈回流',
    '项目权限走查',
  ].forEach((title, j) => {
    const pipeline = templatePipeline(j === 3 || j === 6)
    const offset = j >= 7 ? -24 : j === 5 ? 3 : -9 + j
    const tickets = makeTickets(
      pipeline.stages.map((s) => s.name),
      j < 2 ? me : 'u4',
      d(offset),
      d(offset + 15),
    )
    let cursor = offset
    tickets.forEach((t, p) => {
      t.id = 'W' + (42000 + j * 10 + p)
      if (pipeline.stages[p].gate?.outputs) t.outputs = pipeline.stages[p].gate?.outputs
      t.start = d(cursor)
      cursor += pipeline.stages[p].days
      t.end = d(cursor - 1)
      if (t.start <= anchor) t.began = t.start
      if (t.end < anchor) {
        t.finished = t.end
        t.actual = 8
      }
    })
    const instance = create(
      'R' + (10702 - j),
      title,
      j < 2 ? me : 'u4',
      j >= 7 ? '已完成' : j === 5 ? '待启动' : '进行中',
      offset,
      16,
      {
        pipeline,
        tickets,
        type: pipeline.name,
        planned: 40,
        actual: total(tickets, 'actual'),
        version: j === 3 || j === 6 ? 'v2' : 'v1',
        following: j === 1 || j === 3,
      },
    )
    if (j === 0) {
      const task = items.find((i) => i.id === 'T101368')!
      pipeline.steps[9] = {
        ...pipeline.steps[9],
        taskId: task.id,
        name: task.title,
        owner: task.owner,
        days: 3,
      }
      instance.linked.push(task.id)
      task.linked.push(instance.id)
    }
  })
  create('F10652', '工时填写支持半小时粒度', me, '待处理', -1, 4, {
    description: '当前工时只能按整数填写，希望增加半小时选项。',
    linked: ['T32931'],
  })
  first.linked.push('F10652')
  create('F10651', '移动端附件预览体验', 'u3', '处理中', -1, 3, { following: true })
  create('F10650', '新建时保留当前版本', me, '已处理', -5, 3)
  const configs: Config[] = [
    ...['标准任务', '美术资产任务', '任务集'].map((name, j) => ({
      id: 'a' + j,
      category: '任务模版管理' as const,
      name,
      description: [
        '适用于产品设计与研发交付',
        '原画、模型与动画资源交付',
        '将相关任务汇总到同一任务集',
      ][j],
      options: j === 0 ? standardSteps : j === 1 ? artSteps : ['拆分任务', '整体验收'],
      active: true,
      required: false,
    })),
    ...[false, true].map((art, j) => {
      const pipeline = templatePipeline(art)
      return {
        id: 'p' + j,
        category: '管线模版管理' as const,
        name: pipeline.name,
        description: '按职能组织跨团队协作',
        options: pipeline.stages.map((s) => s.name),
        active: true,
        required: false,
        pipeline,
      }
    }),
    {
      id: 'cf1',
      category: '字段管理',
      name: '交付平台',
      description: '单选',
      options: ['Web', 'iOS', 'Android', '桌面端'],
      active: true,
      required: false,
    },
    {
      id: 'qaText',
      name: '验收范围',
      category: '字段管理',
      options: [],
      description: '',
      required: false,
      active: true,
      field: { kind: '单行文本', target: '工单' },
    },
    {
      id: 'qaDates',
      name: '验收时间',
      category: '字段管理',
      options: [],
      description: '',
      required: false,
      active: true,
      field: { kind: '日期区间', target: '工单' },
    },
    {
      id: 'qaSummary',
      name: '验收记录',
      category: '字段管理',
      options: [],
      description: '',
      required: false,
      active: true,
      field: { kind: '富文本', target: '工单' },
    },
    {
      id: 'qaConfirm',
      name: '已核对排期冲突',
      category: '字段管理',
      options: [],
      description: '',
      required: false,
      active: true,
      field: { kind: 'CheckBox', target: '工单' },
    },
    {
      id: 'vt2',
      category: '版本模版配置',
      name: '版本范围变更简报',
      description:
        '$版本名称$ · 范围变更\n锁定后移入 $锁定后移入任务数$ 项，移入率 $移入率$。\n锁定后移出 $锁定后移出任务数$ 项，移出率 $移出率$。\n当前范围共 $全部任务$ 项任务。',
      options: [],
      active: true,
      required: false,
    },
    {
      id: 'vt1',
      category: '版本模版配置',
      name: '常规迭代',
      description: defaultReport,
      options: ['Weekly', 'Milestone'],
      active: true,
      required: false,
    },
  ]
  const workspace: Workspace = {
    rev: 0,
    nextId: 102400,
    items,
    members,
    userGroups: [...new Set(members.map((m) => m.dept))],
    versions,
    configs,
    views: [
      {
        id: 'acceptance',
        name: '版本验收跟进',
        kind: '任务',
        scope: '公共',
        audience: ['u1', 'u4', 'u5', 'u2', 'u3', 'u6', 'u8'],
        conditions: [
          { field: '所属版本', op: '等于', value: 'v1' },
          { field: '状态', op: '等于', value: '进行中' },
        ],
        query: '',
        match: 'all',
      },
    ],
    permissions: {
      管理员: [...permNames],
      项目负责人: permNames.filter(
        (v) => !['管理权限', '修改项目设置', '管理成员', '删除任务', '删除缺陷', '管理模版'].includes(v),
      ),
      成员: [
        ...permNames.slice(0, 5),
        '启动/完成工单',
        '填写工单输出',
        '新建缺陷',
        '回归验证',
        '查看排期',
        '编辑任务描述',
        '添加子任务',
      ],
      访客: [permNames[0]],
    },
    logs: [
      {
        id: 'milestone-answer',
        target: 'T101360',
        actor: 'u1',
        action: 'comment',
        at: d(0) + 'T03:48:00Z',
        replyTo: 'milestone-question',
        text: '@陈屿 已核对，退回后保留已登记工时，进度按当前已完成的工单重新计算。',
      },
      {
        id: 'milestone-question',
        target: 'T101360',
        actor: 'u2',
        action: 'comment',
        at: d(0) + 'T03:30:00Z',
        text: '验收退回后，详情进度和版本里程碑需要同步回退吗？',
      },
      {
        id: 'milestone-check',
        target: 'T101360',
        actor: 'u5',
        action: 'update',
        at: d(0) + 'T02:40:00Z',
        text: '完成「测试用例评审」，已覆盖通过、退回与重新提交。',
      },
      {
        id: 'milestone-ui',
        target: 'T101360',
        actor: 'u3',
        action: 'update',
        at: d(0) + 'T02:15:00Z',
        text: '完成「交互走查」，已核对工作台和任务详情的进度显示。',
      },
      {
        id: 'milestone-start',
        target: 'T101360',
        actor: 'u4',
        action: 'update',
        at: d(-1) + 'T08:20:00Z',
        text: '确认进度口径，进入并行评审。',
      },
      {
        id: 'r-comment',
        target: 'R10702',
        actor: 'u2',
        action: 'comment',
        at: d(-1) + 'T08:10:00Z',
        text: '已修复排期筛选后工时未更新的问题，待测试同学回归验证。',
      },
      {
        id: 'r-dispatch',
        target: 'R10702',
        actor: 'u1',
        action: 'update',
        at: d(-4) + 'T02:15:00Z',
        text: '下发「人力板块数据筛选规则变更」至 陈屿 · T101368',
      },
      {
        id: 'r-start',
        target: 'R10702',
        actor: 'u4',
        action: 'update',
        at: d(-9) + 'T01:00:00Z',
        text: '启动管线实例，进入需求确认阶段',
      },
      ...[
        ['T32932', 'u4', '纳入批量变更功能验收'],
        ['B100339', 'u5', '排期数据修复需跟随本期发布'],
        ['B100338', 'u2', '排期修复同步验证'],
        ['B100337', 'u4', '合并适配意见'],
        ['B100336', 'u5', '跟进工单进度差异'],
        ['B100335', 'u4', '与角色权限配置一起发布'],
        ['T101366', 'u2', '增加工单进度验证'],
      ].map(([target, actor, reason], k) => ({
        id: 'ls-extra-' + k,
        target,
        actor,
        at: d(-1 - k) + 'T09:00:00Z',
        text: '从「待规划」移至「用户反馈跟进」，' + reason,
        action: 'scope' as const,
        from: '',
        to: 'v1',
        reason,
      })),
      {
        id: 'ls3',
        target: 'T101365',
        actor: 'u4',
        at: d(-1) + 'T09:23:00Z',
        text: '从「待规划」移至「用户反馈跟进」，纳入本期工时填报改进',
        action: 'scope',
        from: '',
        to: 'v1',
      },
      {
        id: 'ls2',
        target: 'T101353',
        actor: 'u4',
        at: d(-2) + 'T07:50:00Z',
        text: '从「用户反馈跟进」移至「角色动作优化」，统一安排场景联调',
        action: 'scope',
        from: 'v1',
        to: 'v2',
      },
      {
        id: 'ls1',
        target: 'T101368',
        actor: 'u4',
        at: d(-5) + 'T05:31:00Z',
        text: '从「待规划」移至「用户反馈跟进」，优先跟进筛选问题',
        action: 'scope',
        from: '',
        to: 'v1',
      },
      {
        id: 'l3',
        target: 'B100338',
        actor: 'u5',
        at: d(-1) + 'T08:45:00Z',
        text: '复现时先切换负责人，再回到原工单。请同时检查排期是否同步，以下 6 个附件是否保留原有顺序。',
        attachments: commentExamples.map((file) => ({ ...file })),
        action: 'comment',
      },
      {
        id: 'l2',
        target: first.id,
        actor: 'u2',
        at: d(-1) + 'T08:23:00Z',
        text: '前端开发已完成，请检查必填项提示和异常反馈。附上验收清单和五张用于测试预览的图片。',
        attachments: commentExamples.map((file) => ({ ...file })),
        action: 'comment',
      },
      {
        id: 'l1',
        target: first.id,
        actor: 'u2',
        at: d(-1) + 'T08:20:00Z',
        text: '完成「前端开发」，进入「UI 验收」',
        action: 'update',
      },
      {
        id: 'l0',
        target: 'B100339',
        actor: 'u2',
        at: d(-1) + 'T06:05:00Z',
        text: '修复完成，已提交回归验证',
        action: 'update',
      },
    ],
  }
  rollUpSets(workspace)
  return workspace
}
