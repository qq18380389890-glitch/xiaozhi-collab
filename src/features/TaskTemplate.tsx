import { useRef, useState, type ReactNode } from 'react'
import { useData } from '../store'
import {
  me,
  taskModes,
  type Config,
  type FieldKind,
  type FormDef,
  type TaskSpec,
  type TaskRules,
  type TaskMode,
  type WorkNode,
} from '../domain/types'
import { planOf, modeOf, childError, graphError } from '../domain/tasks'
import { customFields, spec, definitionError, asList } from '../domain/fields'
import { defaultNodes, definitionProblems, workflowIssues } from '../domain/workflow'
import { Button, Check, Field, Search, Select, cx } from '../components/ui'
import { useTemplateDraft, TemplateBasics, TemplateStudio } from '../components/TemplateStudio'
import { useReorder } from '../components/OrderHandle'
import { DependencyMap } from '../components/Network'
import { ChildPlanEditor } from '../components/ChildPlanEditor'
import { FieldDefinition, blankField, builtins } from './Fields'
import { FlowEditor } from './FlowEditor'
import { Description } from '../components/Description'
import * as I from '../icons'

const kinds: [FieldKind, I.Icon][] = [
  ['单选', I.CheckCircle],
  ['多选', I.ListChecks],
  ['CheckBox', I.Square],
  ['单行文本', I.TextT],
  ['富文本', I.TextAlignLeft],
  ['数字', I.Hash],
  ['人员单选', I.User],
  ['人员多选', I.Users],
  ['日期', I.Calendar],
  ['日期区间', I.CalendarDots],
  ['说明', I.Info],
]
const descriptions: Record<TaskMode, string[]> = {
  标准任务: [
    '标准任务可配置专属工作流程，流程中每个节点均会对应一个工单',
    '仅当工作流下所有工单均完成时，才可以完成任务',
    '任务的工时人天是下属所有工单的统计总和',
  ],
  任务集: [
    '任务集下没有工作流程，也不会生成工单，仅作为任务容器存在',
    '任务集可以预配置子任务模版，创建时会同步生成子任务',
    '任务集的工时人天为所有子任务的统计总和',
  ],
  美术资产任务: [
    '美术资产任务是特殊的任务类型，不受标准任务和任务集的高级配置影响',
    '美术资产任务下有工作流程，但有且仅有一个执行节点，可以有多个审核节点',
    '美术资产任务的排期及工时人天和任务下的执行节点绑定更新',
  ],
}
function Preview({ field: f }: { field: Config }) {
  const kind = spec(f).kind
  const value = spec(f).defaultValue
  const choice = kind.includes('选')
  const shown = value && kind === '多选' ? asList(value).join('、') : value
  return (
    <Field label={f.name || kind} required={f.required}>
      {kind === '富文本' ? (
        <div className="preview-editor col">
          <div className="grow">{value && <Description value={value} />}</div>
          <div className="row">
            {[
              I.TextB,
              I.TextItalic,
              I.TextStrikethrough,
              I.ListNumbers,
              I.ListBullets,
              I.Image,
              I.Paperclip,
            ].map((Icon, i) => (
              <Icon key={i} size={18} />
            ))}
          </div>
        </div>
      ) : kind === '说明' ? (
        <Description value={spec(f).hint || f.description} />
      ) : kind === 'CheckBox' ? (
        <span className="row">
          {value === '1' ? <I.CheckSquare weight="fill" className="blue" /> : <I.Square />}
          {spec(f).hint || '确认'}
        </span>
      ) : kind.startsWith('日期') ? (
        <div className="preview-box row">
          <span className="ell grow" style={{ textAlign: 'center' }}>
            {shown?.split('|').join('　至　') ||
              (kind === '日期区间'
                ? (spec(f).labels || ['开始时间', '结束时间']).join('　至　')
                : spec(f).hint || '请选择日期')}
          </span>
          <I.CalendarBlank />
        </div>
      ) : (
        <div className="preview-box row">
          <span className="ell grow">{shown || spec(f).hint || (choice ? '请选择' : '')}</span>
          {choice && <I.CaretDown weight="fill" size={11} />}
        </div>
      )}
    </Field>
  )
}

function FormBuilder({ fields, set }: { fields: FormDef[]; set: (f: FormDef[]) => void }) {
  const w = useData()
  const [q, search] = useState(''),
    [selected, select] = useState(fields.at(-1)?.id || '')
  const box = useRef<HTMLDivElement>(null)
  const order = useReorder(fields, set)
  const system = builtins('任务').filter((x) =>
    ['任务名称', '负责人', '优先级', '计划排期', '任务描述'].includes(x.name),
  )
  const global = customFields(w, '任务')
  const fixed = [...system, ...global]
  const chosen = [...fixed, ...fields].find((f) => f.id === selected)
  const readonly = !!chosen && fixed.some((x) => x.id === chosen.id)
  function add(kind: FieldKind) {
    const blank = blankField('任务', kind)
    const id = 'field' + crypto.randomUUID()
    const names = [...fields, ...fixed].map((f) => f.name)
    let name: string = kind
    for (let j = 2; names.includes(name); j++) name = kind + j
    const next: FormDef = {
      ...blank,
      id,
      name,
      category: '字段管理',
      field: blank.field!,
      options: blank.options.map((_, j) => '选项' + (j + 1)),
    }
    set([...fields, next])
    select(id)
    requestAnimationFrame(() => box.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }))
  }
  const filter = (label: string) => label.toLowerCase().includes(q.trim().toLowerCase())
  function row(f: Config, j: number, locked?: string) {
    const error = !locked && definitionError(w, f)
    return (
      <div
        key={f.id}
        className={cx('form-preview', selected === f.id && 'current', error && 'bad')}
        {...(!locked ? order.target(j) : {})}
      >
        <div
          role="button"
          tabIndex={0}
          aria-label={'配置 ' + (f.name || spec(f).kind)}
          onClick={() => select(f.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              select(f.id)
            }
          }}
        >
          <Preview field={f} />
        </div>
        {error && <small className="red">{error}</small>}
        {locked ? (
          <span className="fixed-field">{locked}</span>
        ) : (
          <>
            {order.handle(j, f.name)}
            <button
              className="remove-field"
              aria-label={'移除字段 ' + f.name}
              onClick={() => {
                set(fields.filter((p) => p.id !== f.id))
                if (f.id === selected) select('')
              }}
            >
              <I.X size={12} />
            </button>
          </>
        )}
      </div>
    )
  }
  return (
    <div className="template-columns">
      <div className="field-shelf">
        <h4 className="section-label">全局字段库</h4>
        <Search placeholder="搜索字段名称" value={q} set={search} />
        <div className="field-types col">
          {global
            .filter((f) => filter(f.name))
            .map((f) => (
              <button
                key={f.id}
                className="row"
                aria-disabled="true"
                data-tip="表单已有字段，请勿重复添加"
                onClick={() => select(f.id)}
              >
                <I.CheckCircle size={16} />
                {f.name}
              </button>
            ))}
          {kinds
            .filter(([k]) => filter(k))
            .map(([k, Icon]) => (
              <button key={k} disabled={fields.length >= 60} className="row" onClick={() => add(k)}>
                <Icon size={16} />
                {k}
              </button>
            ))}
          {!global.some((f) => filter(f.name)) && !kinds.some(([k]) => filter(k)) && (
            <span className="muted center">未找到字段</span>
          )}
        </div>
      </div>
      <div className="form-sheet" data-order-list ref={box}>
        <h4 className="section-label row">
          任务表单{' '}
          <I.Info
            size={15}
            className="muted"
            data-tip="点击左侧添加字段。系统字段和全局字段由项目统一维护。"
          />
        </h4>
        {system.map((f, i) => row(f, i, '系统字段'))}
        {global.map((f, i) => row(f, i, '全局字段'))}
        {fields.map((f, i) => row(f, i))}
      </div>
      <div className="form-properties" key={chosen?.id}>
        {chosen ? (
          <>
            <h3>{chosen.name || spec(chosen).kind}</h3>
            <FieldDefinition
              key={chosen.id}
              compact
              disabled={readonly}
              field={chosen}
              write={(c) =>
                set(
                  fields.map((f) =>
                    f.id === c.id ? { ...c, category: '字段管理', field: c.field! } : f,
                  ),
                )
              }
            />
          </>
        ) : (
          <span className="muted">请选择表单中的字段</span>
        )}
      </div>
    </div>
  )
}

const hours = Array.from(
  { length: 48 },
  (_, i) => String(Math.floor(i / 2)).padStart(2, '0') + ':' + (i % 2 ? '30' : '00'),
)
function Rules({
  value: r,
  write,
  art,
}: {
  value: TaskRules
  write: (r: TaskRules) => void
  art: boolean
}) {
  function rule(key: keyof TaskRules, name: string, hint: string, child?: ReactNode) {
    return (
      <div className="rule-line">
        <Check
          label={name}
          checked={!!r[key]}
          disabled={art}
          onChange={(on) => write({ ...r, [key]: key === 'startAt' ? (on ? '09:00' : undefined) : on })}
        >
          {name}
        </Check>
        {child}
        <p>{hint}</p>
      </div>
    )
  }
  return (
    <div className="studio-card with-scroll">
      <div className="rule-page">
        {art && <span className="muted">美术资产任务沿用执行节点的排期与工时，不受下列规则影响。</span>}
        <div className="rule-head">
          <b>自动化规则</b>
          <span>标准任务</span>
        </div>
        {rule(
          'startAt',
          '任务到达计划启动时间时自动启动',
          '满足启动条件的任务，在计划时间到达后首次更新数据时自动启动。',
          r.startAt && (
            <div className="rule-time row">
              <span>当天</span>
              <Select
                label="计划启动时间"
                value={r.startAt}
                disabled={art}
                options={hours}
                searchable
                onChange={(startAt) => write({ ...r, startAt })}
              />
            </div>
          ),
        )}
        {rule(
          'startFirst',
          '任务启动时首个工单自动启动',
          '当任务启动时，如果首个工单符合启动条件，则会自动启动',
        )}
        {rule(
          'finish',
          '所有工单完成时自动完成任务',
          '当所有工单均完成时，如果任务符合完成条件，则会自动完成',
        )}
        {rule(
          'syncDates',
          '更新工单计划排期时自动更新任务计划排期',
          '当更新任务下工单的计划排期时，如果所有工单均已排期，则会根据所有工单的排期，自动计算任务的计划排期',
        )}
        <div className="rule-head">
          <span>任务集</span>
        </div>
        {rule(
          'syncChildren',
          '更新子任务计划排期时自动更新任务的计划排期（仅任务集生效）',
          '当子任务的计划排期有更新时，自动计算最早任务时间和最晚任务时间，并更新此任务的计划排期',
        )}
        <div className="rule-head">
          <b>运行规则</b>
          <span>任务集</span>
        </div>
        {rule(
          'blockChildren',
          '存在未完成的子任务时不可完成此任务（仅任务集生效）',
          '如果任务下存在子任务，且子任务状态为未完成，则此任务无法执行完成操作（子任务的子任务不参与计算）',
        )}
      </div>
    </div>
  )
}
type TemplateData = Config & { task: TaskSpec & { steps: WorkNode[]; rules: TaskRules } }
export function TaskTemplate({ value, close }: { value: Config; close: () => void }) {
  const w = useData()
  const draft = useTemplateDraft<TemplateData>(
    value,
    () => ({
      ...value,
      task: {
        mode: modeOf(value),
        children: planOf(w, value),
        managers: [me],
        ...value.task,
        steps: defaultNodes(modeOf(value) === '任务集' ? undefined : value),
        rules: { startFirst: true, finish: true, blockChildren: true, ...value.task?.rules },
      },
    }),
    close,
  )
  const { data: c, change, step, studio, attempt } = draft
  const { task: t } = c,
    { steps, form = [], mode, children } = t
  const art = mode === '美术资产任务',
    group = mode === '任务集'
  const [flow, open] = useState(false)
  const patch = (p: Partial<TaskSpec>) => change({ ...c, task: { ...t, ...p } })
  const rows = children?.rows || []
  const dependencyError = group && graphError(rows)
  const errors = [
    !c.name.trim()
      ? '请输入名称'
      : w.configs.some((x) => x.id !== c.id && x.category === c.category && x.name === c.name.trim())
        ? '已存在相同名称'
        : !t.managers?.length
          ? '请至少添加一个管理员'
          : [...t.managers, ...(t.pms || [])].some(
                (id) => !w.members.some((m) => m.id === id && !m.removed),
              )
            ? '选择成员已离职'
            : '',
    definitionProblems(w, form, '任务')[0],
    group
      ? dependencyError || rows.map((row) => childError(w, row, false)).find(Boolean)
      : workflowIssues(w, steps, form, art)[0]?.message,
    '',
  ]
  function publish() {
    const task = {
      ...t,
      children: group ? children : undefined,
      steps: group ? undefined : steps,
      rules: art ? undefined : t.rules,
    }
    void draft.publish(
      { ...c, name: c.name.trim(), task, options: group ? [] : steps.map((n) => n.name) },
      errors,
    )
  }
  return (
    <TemplateStudio
      title={c.name || '未命名任务'}
      tabs={['基础信息', '任务详情', '任务编排', '高级设置']}
      errors={errors}
      studio={studio}
      save={publish}
      bodyClass={step === 2 ? 'arrangement' : ''}
      validateCurrent={step === 2}
    >
      {step === 0 && (
        <TemplateBasics
          value={c}
          scope={t}
          attempt={attempt}
          modify={(p) => change({ ...c, ...p, task: t })}
          change={patch}
        />
      )}
      {step === 1 && <FormBuilder fields={form} set={(form) => patch({ form })} />}
      {step === 2 && (
        <>
          <div className="mode-cards" role="radiogroup" aria-label="任务编排模式">
            {taskModes.map((v) => (
              <button
                key={v}
                role="radio"
                aria-checked={v === mode}
                onClick={() => {
                  if (mode === v) return
                  let next = steps
                  if (v === '美术资产任务' && steps.filter((n) => !n.check).length !== 1)
                    next = steps.map((n) => ({ ...n, check: !n.source }))
                  patch({ mode: v, steps: next })
                }}
              >
                <b className="row">
                  {v === mode ? (
                    <span className="mode-check">
                      <I.Check weight="bold" />
                    </span>
                  ) : (
                    <I.Square className="muted" />
                  )}
                  {v}
                </b>
                <ul>
                  {descriptions[v].map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </button>
            ))}
          </div>
          {errors[2] && !dependencyError && (
            <span role="alert" className={group ? 'sr' : 'red'}>
              {errors[2]}
            </span>
          )}
          {group ? (
            <div className="studio-children">
              <ChildPlanEditor
                value={children || { rows: [], prefix: true }}
                set={(children) => patch({ children })}
                templateId={c.id}
              />
            </div>
          ) : (
            <div className="studio-chart">
              <DependencyMap
                nodes={steps.map((n) => ({ id: n.id, label: n.name, after: n.after, check: n.check }))}
                onSelect={() => open(true)}
                draft
                workflow
              />
              <Button variant="primary" onClick={() => open(true)} icon={I.NotePencil}>
                配置工作流程
              </Button>
            </div>
          )}
          {flow && (
            <FlowEditor
              value={steps}
              form={form}
              art={art}
              close={() => open(false)}
              save={(steps) => {
                patch({ steps })
                open(false)
              }}
            />
          )}
        </>
      )}
      {step === 3 && <Rules value={t.rules} art={art} write={(rules) => patch({ rules })} />}
    </TemplateStudio>
  )
}
