import { useState } from 'react'
import { Button, IconButton, Input, Select, DateField, VersionSelect, cx } from '../components/ui'
import { PeoplePicker, personLabel } from '../components/PeoplePicker'
import { useReorder } from '../components/OrderHandle'
import {
  filterFields,
  priorities,
  type ViewPrefs,
  type Condition,
  type Kind,
  type FieldName,
  type Matcher,
  type SortRule,
  type Workspace,
} from '../domain/types'
import { dateModes, numberFields, personFields, statesOf, textFields, verName } from '../domain/utils'
import { useData } from '../store'
import * as I from '../icons'

export type Rules = Pick<ViewPrefs, 'conditions' | 'match' | 'workConditions' | 'workMatch'>
export function conditionText(w: Workspace, { field, op, value, extra = [] }: Condition) {
  const name = (val: string) =>
    personFields.includes(field) ? personLabel(w, val) : field === '所属版本' ? verName(w, val) : val
  return (
    field + ' ' + op + (op.endsWith('为空') ? '' : ' “' + [value, ...extra].map(name).join('、') + '”')
  )
}
function fieldsOf(kind: Kind, work = false) {
  const fields = work
    ? filterFields.filter((f) =>
        [
          '名称',
          '编号',
          '状态',
          '负责人',
          '是否逾期',
          '业务组',
          '计划开始时间',
          '计划结束时间',
          '实际开始时间',
          '实际结束时间',
          '计划工时',
          '实际工时',
        ].includes(f),
      )
    : filterFields.filter((f) =>
        kind === '缺陷'
          ? !['当前工单', '计划工时', '实际工时'].includes(f)
          : !['严重程度', '复现概率', '处理结果'].includes(f),
      )
  return fields.map((f) => ({
    label:
      f === '任务类型' && kind === '缺陷'
        ? '缺陷类型'
        : f === '创建时间'
          ? kind + f
          : work && ['名称', '编号', '状态', '负责人'].includes(f)
            ? '工单' + f
            : f,
    value: f,
  }))
}
type Group = { id: string; match: Matcher; rows: Draft[] }
type Draft = { field: FieldName | ''; op: Condition['op']; value: string; extra?: string[] }
const blank = (): Draft => ({ field: '', op: '等于', value: '' })
function build(conditions: Condition[]): Group[] {
  const groups: Group[] = []
  for (const c of conditions) {
    const previous = c.group && groups.find((g) => g.id === c.group)
    const row = { field: c.field, op: c.op, value: c.value, extra: c.extra }
    if (previous) previous.rows.push(row)
    else groups.push({ id: c.group || '', match: c.logic || 'all', rows: [row] })
  }
  return groups.length ? groups : [plain()]
}
function plain(): Group {
  return { id: '', rows: [blank()], match: 'all' }
}
function pack(groups: Group[]): Condition[] {
  return groups.flatMap((g) =>
    g.rows.flatMap((c) =>
      c.field ? [{ ...c, field: c.field, ...(g.id ? { group: g.id, logic: g.match } : {}) }] : [],
    ),
  )
}
function valid(c: Condition) {
  return (
    c.op.endsWith('为空') ||
    c.field === '所属版本' ||
    (!!c.value.trim() && (!numberFields.includes(c.field) || Number.isFinite(+c.value)))
  )
}
function RuleLine({
  c,
  change,
  remove,
  index,
  kind,
  work,
  showOperands,
}: {
  c: Draft
  change: (c: Draft) => void
  remove: () => void
  index: number
  kind: Kind
  work: boolean
  showOperands: boolean
}) {
  const w = useData()
  const { field: f, op } = c
  const text = f && textFields.includes(f),
    numeric = f && numberFields.includes(f),
    date = f.endsWith('时间')
  const ops = [
    '等于',
    '不等于',
    ...(text
      ? ['包含', '不包含']
      : date
        ? ['早于', '晚于', '不早于', '不晚于']
        : numeric
          ? ['大于', '小于', '大于等于', '小于等于']
          : []),
    '为空',
    '不为空',
  ]
  const options =
    f === '状态'
      ? work
        ? ['待启动', '进行中', '已完成', '未激活']
        : statesOf(kind)
      : f === '优先级'
        ? priorities
        : f === '是否逾期'
          ? ['是', '否']
          : f === '业务组'
            ? [...new Set(w.members.map((m) => m.group))]
            : [
                ...new Set(
                  w.items
                    .filter((i) => i.kind === kind)
                    .map((i) =>
                      f === '严重程度' ? i.severity : f === '复现概率' ? i.frequency : i.type,
                    )
                    .filter((s): s is string => !!s),
                ),
              ]
  const set = (value: string) => change({ ...c, value })
  const mode = dateModes.includes(c.value) ? c.value : '指定日期'
  return (
    <div className={cx('rule-edit', !f && !showOperands && 'rule-waiting', date && 'rule-with-date')}>
      <Select
        value={f}
        onChange={(field) =>
          change({
            field,
            op: field && textFields.includes(field) ? '包含' : '等于',
            value: field.endsWith('时间') ? dateModes[0] : '',
          })
        }
        options={fieldsOf(kind, work)}
        label={(work ? '工单' : '') + '筛选字段 ' + index}
        placeholder="请选择筛选项"
        searchable={!work}
        minWidth={180}
      />
      {(!!f || showOperands) && (
        <>
          <Select
            label="比较方式"
            disabled={!f}
            value={op}
            onChange={(op) => change({ ...c, op })}
            options={f ? ops : []}
            placeholder="运算符"
          />
          {!op.endsWith('为空') &&
            (!f ? (
              <Select
                disabled
                label="条件值"
                value=""
                options={[]}
                onChange={() => {}}
                placeholder="请选择目标值"
              />
            ) : text || numeric ? (
              <Input
                aria-label={f + '条件'}
                inputMode={numeric ? 'decimal' : 'text'}
                value={c.value}
                maxLength={120}
                placeholder={numeric ? '请输入数字' : '请输入' + f}
                onChange={(e) => set(e.target.value)}
              />
            ) : personFields.includes(f) ? (
              <PeoplePicker
                label={f + '条件'}
                self
                values={c.value ? [c.value, ...(c.extra || [])] : []}
                setValues={(v) => change({ ...c, value: v[0] || '', extra: v.slice(1) })}
                tags={1}
              />
            ) : f === '所属版本' ? (
              <VersionSelect value={c.value} onChange={set} label="筛选版本" />
            ) : date ? (
              <>
                <Select
                  label="日期类型"
                  value={mode}
                  onChange={(val) => set(val === '指定日期' ? '' : val)}
                  options={dateModes}
                />
                <DateField
                  label="筛选日期"
                  value={mode === '指定日期' ? c.value : ''}
                  onChange={set}
                  disabled={mode !== '指定日期'}
                />
              </>
            ) : (
              <Select value={c.value} label="条件值" onChange={set} options={options} minWidth={130} />
            ))}
        </>
      )}
      <button type="button" className="rule-x" aria-label={'删除条件 ' + index} onClick={remove}>
        <I.XCircle size={17} weight="fill" />
      </button>
    </div>
  )
}
function Logic({
  value,
  set,
  inside = false,
}: {
  value: Matcher
  set: (x: Matcher) => void
  inside?: boolean
}) {
  return (
    <button
      className="rule-logic"
      type="button"
      aria-label={(inside ? '组内' : '') + '匹配方式 ' + (value === 'all' ? '且' : '或')}
      data-tip={value === 'all' ? '切换为“或”，满足任一条件' : '切换为“且”，满足全部条件'}
      onClick={() => set(value === 'all' ? 'any' : 'all')}
    >
      <span>
        {value === 'all' ? '且' : '或'}
        <I.ArrowsDownUp size={12} />
      </span>
    </button>
  )
}
function GroupEditor({
  groups,
  set,
  logic,
  switchLogic,
  kind,
  work = false,
  showOperands = work,
}: {
  groups: Group[]
  set: (gs: Group[]) => void
  logic: Matcher
  switchLogic: (s: Matcher) => void
  kind: Kind
  work?: boolean
  showOperands?: boolean
}) {
  const count = groups.reduce((a, g) => a + g.rows.length, 0)
  let index = 0
  function groupAt(j: number, g: Group) {
    set(groups.map((prev, k) => (k === j ? g : prev)))
  }
  function drop(j: number) {
    set(groups.filter((_, k) => k !== j))
  }
  function addGroup() {
    let n = 1
    while (groups.some((g) => g.id === 'g' + n)) n++
    set([...groups, { id: 'g' + n, match: 'all', rows: [blank(), blank()] }])
  }
  return (
    <section className="rule-stage">
      <div className="rule-stack">
        {groups.length > 1 && <Logic value={logic} set={switchLogic} />}
        <div className="rule-lines">
          {groups.map((g, j) => {
            const lines = g.rows.map((c, k) => (
              <RuleLine
                key={k}
                index={++index}
                kind={kind}
                work={work}
                showOperands={showOperands}
                c={c}
                change={(next) =>
                  groupAt(j, { ...g, rows: g.rows.map((prev, i) => (i === k ? next : prev)) })
                }
                remove={() =>
                  g.rows.length === 1
                    ? drop(j)
                    : groupAt(j, { ...g, rows: g.rows.filter((_, i) => i !== k) })
                }
              />
            ))
            return !g.id ? (
              <div className="single-rule" key={'r' + j}>
                {lines}
              </div>
            ) : (
              <div className="rule-outer" key={g.id}>
                <div className="rule-sub">
                  <div className="rule-stack">
                    {g.rows.length > 1 && (
                      <Logic value={g.match} inside set={(match) => groupAt(j, { ...g, match })} />
                    )}
                    <div className="rule-lines">{lines}</div>
                  </div>
                  <button
                    type="button"
                    className="rule-add"
                    disabled={count >= 30}
                    onClick={() => groupAt(j, { ...g, rows: [...g.rows, blank()] })}
                  >
                    <I.PlusCircle weight="fill" />
                    添加筛选条件
                  </button>
                </div>
                <button className="rule-x" type="button" onClick={() => drop(j)} aria-label="删除筛选组">
                  <I.XCircle size={17} weight="fill" />
                </button>
              </div>
            )
          })}
        </div>
      </div>
      <div className="rule-tools row">
        <button
          type="button"
          className="rule-add"
          disabled={count >= 30}
          onClick={() => set([...groups, plain()])}
        >
          <I.PlusCircle weight="fill" />
          添加筛选条件
        </button>
        {!work && (
          <>
            <span className="vline" />
            <button type="button" className="rule-add" disabled={count > 28} onClick={addGroup}>
              <I.PlusCircle weight="fill" />
              添加筛选组条件
            </button>
          </>
        )}
        {(count > 1 || groups.some((g) => g.rows.some((c) => c.field)) || (showOperands && !!count)) && (
          <Button small variant="text" className="push muted" onClick={() => set([])}>
            清空筛选条件
          </Button>
        )}
      </div>
    </section>
  )
}
export function FilterBuilder({
  rules,
  kind,
  onApply,
  onClose,
  work = false,
}: {
  rules: Rules
  kind: Kind
  onApply: (r: Rules) => void
  onClose: () => void
  work?: boolean
}) {
  const [groups, set] = useState(() => build(rules.conditions)),
    [match, mode] = useState(rules.match)
  const [ticketGroups, workSet] = useState(() => build(rules.workConditions || [])),
    [workMatch, workMode] = useState<Matcher>(rules.workMatch || 'all')
  const conditions = pack(groups)
  const workConditions = work ? pack(ticketGroups) : rules.workConditions
  const ready = conditions.every(valid) && (!work || !!workConditions?.every(valid))
  return (
    <div className={cx('query-dialog', work && 'query-double')}>
      <div className="query-scroll">
        <h3>{work ? '任务筛选条件' : '设置筛选条件'}</h3>
        <GroupEditor
          groups={groups}
          set={set}
          kind={kind}
          logic={match}
          switchLogic={mode}
          showOperands={work}
        />
        {work && (
          <>
            <hr />
            <h3>
              工单筛选条件
              <small>
                <I.Info weight="fill" size={15} />
                仅在工单浏览模式下生效
              </small>
            </h3>
            <GroupEditor
              work
              groups={ticketGroups}
              set={workSet}
              kind={kind}
              logic={workMatch}
              switchLogic={workMode}
            />
          </>
        )}
      </div>
      <footer>
        <Button onClick={onClose}>取消</Button>
        <Button
          variant="primary"
          disabled={!ready}
          onClick={() => onApply({ conditions, match, workConditions, workMatch })}
        >
          确定
        </Button>
      </footer>
    </div>
  )
}
export function SortBuilder({
  kind,
  value,
  apply,
  close,
}: {
  kind: Kind
  value: SortRule[]
  apply: (r: SortRule[]) => void
  close: () => void
}) {
  type DraftSort = { field: FieldName | ''; direction: SortRule['direction'] }
  const [rows, set] = useState<DraftSort[]>(value.length ? value : [{ field: '', direction: 'desc' }])
  const { handle, target } = useReorder(rows, set)
  const opts = fieldsOf(kind)
  const change = (i: number, row: DraftSort) => set(rows.map((r, k) => (k === i ? row : r)))
  return (
    <div className="query-dialog sorter">
      <div className="query-scroll">
        <h3>
          设置排序条件
          <IconButton
            data-tip-side="right"
            label="多条件时，根据条件顺序逐层排序"
            icon={I.Question}
            small
          />
        </h3>
        <div className="rule-lines" data-order-list>
          {rows.map((r, i) => {
            const prefix = ['状态', '优先级', '任务类型', '严重程度', '复现概率'].includes(r.field)
              ? '选项'
              : ''
            return (
              <div key={i} className="sort-edit" {...target(i)}>
                {rows.length > 1 && handle(i, r.field || '排序项')}
                <Select
                  label={'排序字段 ' + (i + 1)}
                  value={r.field}
                  options={opts.map((o) => ({
                    ...o,
                    disabled: o.value !== r.field && rows.some((prev) => prev.field === o.value),
                  }))}
                  onChange={(field) => change(i, { ...r, field })}
                  placeholder="请选择排序项"
                />
                {r.field && (
                  <div className="sort-dir">
                    {(['desc', 'asc'] as const).map((direction) => (
                      <button
                        key={direction}
                        type="button"
                        aria-pressed={r.direction === direction}
                        onClick={() => change(i, { ...r, direction })}
                      >
                        {prefix}
                        {direction === 'asc' ? '正序' : '倒序'}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  className="rule-x"
                  type="button"
                  onClick={() => set(rows.filter((_, k) => k !== i))}
                  aria-label={'删除排序 ' + (i + 1)}
                >
                  <I.XCircle size={17} weight="fill" />
                </button>
              </div>
            )
          })}
        </div>
        <button
          type="button"
          className="rule-add"
          onClick={() => set([...rows, { field: '', direction: 'desc' }])}
          disabled={rows.length >= 3}
        >
          <I.PlusCircle weight="fill" />
          添加排序条件
        </button>
      </div>
      <footer>
        <Button onClick={close}>取消</Button>
        <Button variant="primary" onClick={() => apply(rows.filter((r): r is SortRule => !!r.field))}>
          确定
        </Button>
      </footer>
    </div>
  )
}
