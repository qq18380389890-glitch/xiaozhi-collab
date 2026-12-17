import type { Workspace, Issue, Version, Pipeline, Member, State, Ticket, Config } from './types'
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
export function templatePipeline(art = false): Pipeline {
  const stages = ['需求确认', '方案设计', '制作与开发', '联调验收', '上线发布'].map((name, s) => ({
    name,
    days: [2, 3, 6, 3, 2][s],
    milestone: ['立项', '方案评审', '提测', '封版', '发布'][s],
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
    ['问题修复', '研发', 3, 2, 1, 'u2'],
    ['回归验证', '测试', 3, 2, 0, 'u5'],
    ['发布公告', '策划', 4, 1, 0, 'u4'],
    ['生产发布', '研发', 4, 1, 0, 'u6'],
    ['线上校验', '测试', 4, 1, 1, 'u5'],
  ]
  return {
    name: art ? '美术资产管线' : '小智任务管线',
    stages,
    steps: specs.map(([name, role, stage, days, offset, owner]) => ({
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
  first.tickets[2].owner = first.pm
  first.tickets[3].owner = first.qa
  create('T32932', '版本管理 · 批量变更交互走查', me, '待启动', 0, 4, {
    description: '核对变更预览、锁定版本提示与提交结果，确认窄屏下仍可操作。',
  })
  const titles = [
    '人力板块数据筛选规则变更',
    '排期拖动时自动校验时间冲突',
    '工单批量提醒与进度回显',
    '工时填报 · 新增工时能力',
    '版本管理 · 版本列表',
    '修复文件预览在小屏下的遮挡',
    '配置角色权限与成员分组',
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
    '项目筛选条件记忆',
    '体验问题整理与复核',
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
        parent: [4, 5].includes(j) ? 'T101365' : '',
        finished: status === '已完成' ? d(Math.min(-1, offsets[j] + (j % 3 ? 2 : 5))) : undefined,
      },
    )
    if (t.type === '美术资产任务')
      t.tickets.forEach((p, k) => {
        p.name = artSteps[k]
        p.check = k === 2
      })
  })
  const bugs = [
    '人力板块筛选后统计值未更新',
    '切换负责人后排期未同步',
    '批量变更弹窗在小屏下遮挡按钮',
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
      resolution: status === '回归验证中' || status === '关闭' ? '修复完成' : '',
      qa: j === 0 ? me : 'u5',
      following: j % 5 === 0,
      linked: [linked.id],
      description:
        j === 0
          ? '在人员排期中筛选设计组，再切换到测试组。实际列表已刷新，但工时合计仍显示上一组的数据。预期人员与工时同步更新。'
          : '在测试环境复现「' + title + '」。请核对触发条件、修复结果及相关模块影响。',
    })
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
      t.start = d(cursor)
      cursor += pipeline.stages[p].days
      t.end = d(cursor - 1)
      if (t.start <= anchor) t.began = t.start
      if (t.end < anchor) {
        t.finished = t.end
        t.actual = 8
      }
    })
    create(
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
      id: 'vt1',
      category: '版本模版配置',
      name: '常规迭代',
      description: '两周版本周期',
      options: ['Weekly', 'Milestone'],
      active: true,
      required: false,
    },
  ]
  return {
    rev: 0,
    nextId: 102400,
    items,
    members,
    versions,
    configs,
    views: [],
    permissions: {
      管理员: [...permNames],
      项目负责人: permNames.slice(0, 7),
      成员: permNames.slice(0, 5),
      访客: [permNames[0]],
    },
    logs: [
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
        id: 'l2',
        target: first.id,
        actor: 'u2',
        at: d(-1) + 'T08:23:00Z',
        text: '前端开发已完成，请检查必填项提示和异常反馈。',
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
}
