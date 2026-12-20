import type { DefectNode, Issue, IssueDraft, ReviewRow, Workspace } from './types'
import { ensure } from './validate'
import { customFields, initialValues, valuesError } from './fields'
import { who } from './utils'

export const bugNames = ['Bug 单', '缺陷集', '体验问题', '兼容性问题', '性能问题']
export const bugSequence = ['缺陷处理', '回归验证']
export const setSequence = ['反馈记录', '反馈审核', '反馈建单', '缺陷跟进']
export const isBugSet = (i: Pick<Issue, 'type' | 'kind'>) => i.kind === '缺陷' && i.type === '缺陷集'
export const defaultDefectPlan = (type: string, owner: string, qa: string): DefectNode[] => {
  const names = type === '缺陷集' ? setSequence : bugSequence
  return names.map((name, j) => ({ name, owner: j === 1 ? qa : owner }))
}
export function defectPlan(i: Issue) {
  return i.defectPlan?.length ? i.defectPlan : defaultDefectPlan(i.type, i.owner, i.qa)
}
export function defectIndex(i: Issue) {
  const count = defectPlan(i).length
  return i.status === '关闭'
    ? count
    : isBugSet(i)
      ? Math.min(count - 1, i.defectCursor ?? 0)
      : i.status === '回归验证中'
        ? 1
        : 0
}
export const defectStage = (i: Issue) => defectPlan(i)[defectIndex(i)]?.name || '已结束'
export function defectChart(w: Workspace, nodes: DefectNode[], i?: Issue) {
  const current = i ? defectIndex(i) : 0
  return nodes.map((node, j) => ({
    id: 'd' + j,
    label: node.name,
    note: node.owner ? who(w, node.owner) : '无负责人',
    after: j ? ['d' + (j - 1)] : [],
    check: node.name === '回归验证',
    state: !i
      ? ''
      : j < current
        ? '已完成'
        : j > current
          ? '未激活'
          : i.status === '打开'
            ? '待启动'
            : '进行中',
  }))
}
export function checkDefect(w: Workspace, i: Issue) {
  const available = (id: string) => w.members.some((m) => m.id === id && !m.removed)
  if (i.followers) ensure(i.followers.every(available), '关注人已移出项目')
  if (!i.defectPlan) return
  ensure(i.kind === '缺陷', '该事项不支持缺陷流程')
  const nodes = i.defectPlan,
    names = nodes.map((n) => n.name)
  const expected = isBugSet(i)
    ? ['反馈记录', ...Array(Math.max(0, nodes.length - 3)).fill('反馈审核'), '反馈建单', '缺陷跟进']
    : bugSequence
  ensure(
    expected.join('|') === names.join('|') && (!isBugSet(i) || nodes.length >= 4),
    '请检查缺陷工作流',
  )
  for (const n of nodes) {
    ensure(available(n.owner), '请指定节点负责人')
    ensure((!n.start && !n.end) || (n.start && n.end && n.start <= n.end), '请检查节点排期')
  }
}
export const needsBuild = (r: ReviewRow) => !r.defectId && r.result === '审核通过'
export function manageReviews(
  w: Workspace,
  i: Issue,
  rows: ReviewRow[],
  mode: '保存' | '推进' | '建单' | '完成',
  today: string,
  create: (value: IssueDraft) => Issue,
) {
  ensure(isBugSet(i) && i.status !== '关闭', '该缺陷集不可再编辑')
  const step = defectStage(i)
  ensure(new Set(rows.map((r) => r.id)).size === rows.length, '反馈编号不能重复')
  const existing = i.reviews || []
  for (const old of existing) {
    if (!old.defectId) continue
    const row = rows.find((r) => r.id === old.id)
    ensure(
      row &&
        (['name', 'owner', 'qa', 'description', 'note', 'defectId', 'result'] as const).every(
          (key) => row[key] === old[key],
        ),
      '已建单反馈不能修改或删除',
    )
  }
  for (const r of rows) {
    ensure(r.name.trim(), '请填写反馈名称')
    ensure(
      !r.defectId || existing.some((e) => e.id === r.id && e.defectId === r.defectId),
      '关联缺陷无效',
    )
    if (!r.defectId)
      ensure(
        [r.qa, r.owner].every((id) => w.members.some((m) => m.id === id && !m.removed)),
        '请指定在职处理人与验证人',
      )
  }
  let message = '保存反馈记录'
  if (mode !== '保存') {
    if (mode !== '完成') ensure(rows.length, '请至少添加一条反馈')
    i.began ??= today
    i.status = '缺陷处理中'
    if (mode === '推进') {
      ensure(['反馈记录', '反馈审核'].includes(step), '请按当前工单操作')
      if (step === '反馈审核')
        ensure(
          rows.every((r) => r.result),
          '请先填写全部审核结果',
        )
      i.defectCursor = defectIndex(i) + 1
      message = '完成「' + step + '」，进入「' + defectStage(i) + '」'
    } else if (mode === '建单') {
      ensure(['反馈建单', '缺陷跟进'].includes(step), '请先完成反馈审核')
      const approved = rows.filter(needsBuild)
      ensure(approved.length, '暂无审核通过且尚未建单的反馈')
      const version = w.versions.find((v) => v.id === i.version)
      const fields = initialValues(customFields(w, '缺陷'))
      const invalid = valuesError(w, '缺陷', fields)
      ensure(!invalid, '自动建单需要补齐缺陷字段默认值。' + invalid)
      for (const row of approved) {
        const child = create({
          kind: '缺陷',
          title: row.name,
          type: 'Bug 单',
          description: row.description || row.note || i.description,
          priority: i.priority,
          owner: row.owner,
          pm: i.pm,
          qa: row.qa,
          unscheduled: i.unscheduled,
          start: i.start,
          end: i.end,
          version: version?.id || '',
          reason: '缺陷集 ' + i.id + ' 审核通过后建单',
          parent: '',
          planned: 8,
          tickets: [],
          attachments: [],
          severity: i.severity || '一般',
          frequency: i.frequency || '偶现',
          linkedTo: i.id,
          fields,
        })
        row.defectId = child.id
      }
      i.defectCursor = defectPlan(i).length - 1
      message = '审核通过的 ' + approved.length + ' 条反馈已生成缺陷单'
    } else {
      ensure(step === '缺陷跟进', '请先完成反馈建单')
      ensure(!rows.some(needsBuild), '还有审核通过的反馈未建单')
      ensure(
        !w.items.some((o) => i.linked.includes(o.id) && o.kind === '缺陷' && o.status !== '关闭'),
        '请先关闭所有关联缺陷',
      )
      i.status = '关闭'
      i.finished = today
      message = '完成缺陷跟进'
    }
  }
  i.reviews = rows
  return message
}
