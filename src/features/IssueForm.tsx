import { useRef, useState } from 'react'
import { app, useApp, useData, type FormIntent } from '../store'
import {
  me,
  priorities,
  type Issue,
  type IssueDraft,
  type Patch,
  type Ticket,
  type Workspace,
} from '../domain/types'
import { CustomField } from '../components/CustomField'
import { customFields as activeFields, fieldError, initialValues, spec } from '../domain/fields'
import { includedTickets, insertTicketAfter } from '../domain/graph'
import { makeTickets } from '../domain/seed'
import {
  taskTemplates,
  taskValues,
  defaultPM,
  modeOf,
  byName,
  draftTickets,
  planOf,
  graphError,
  childError,
} from '../domain/tasks'
import { ChildPlanEditor } from '../components/ChildPlanEditor'
import { Network } from '../components/Network'
import { today, addDays, ended, diffDays, range, total } from '../domain/utils'
import {
  Button,
  Check,
  Confirm,
  DateRange,
  Field,
  Empty,
  IconButton,
  Input,
  MemberSelect,
  Modal,
  Person,
  Select,
  VersionSelect,
  cx,
} from '../components/ui'
import { TicketEditor, ticketChange, Workflow } from '../components/Workflow'
import { Editor } from '../components/Description'
import { useDraftFiles, Uploader } from '../components/Files'
import * as I from '../icons'

function init(w: Workspace, intent: FormIntent, i?: Issue): IssueDraft {
  const { kind, parent = '', linkedTo = '' } = intent
  const version = intent.version ?? w.items.find((x) => x.id === (parent || linkedTo))?.version ?? ''
  const template = w.configs.find(
    (x) => x.active && x.category === '任务模版管理' && (!intent.template || x.id === intent.template),
  )
  const start = today(),
    end = addDays(3)
  const base: IssueDraft = {
    kind,
    title: '',
    description: '',
    type: kind === '任务' ? (intent.pickType ? '' : template?.name || '标准任务') : '使用反馈',
    priority: 'P2',
    owner: intent.pickType ? '' : me,
    qa: 'u5',
    pm: intent.pickType ? '' : (kind === '任务' && defaultPM(w, template)) || 'u4',
    start,
    end,
    parent,
    version,
    linkedTo,
    planned: kind === '任务' ? 32 : 8,
    tickets: kind === '任务' && !intent.pickType ? draftTickets(template, me, start, end) : [],
    attachments: [],
    fields:
      kind === '任务' && !intent.pickType
        ? taskValues(w, template)
        : initialValues(activeFields(w, kind)),
    following: false,
  }
  if (!i) return base
  const { title, description, type, priority, owner, qa, pm, planned, fields, following } = i
  return {
    ...base,
    title,
    description,
    type,
    priority,
    owner,
    qa,
    pm,
    planned,
    fields,
    following,
    start: i.start,
    end: i.end,
    version: i.version,
    parent: i.parent,
    tickets: i.tickets,
    attachments: i.attachments,
  }
}

type StepRow = { t: Ticket; deleted?: boolean }
function Steps({
  steps,
  art,
  change,
  issue,
  add,
}: {
  art: boolean
  steps: StepRow[]
  change: (rows: StepRow[]) => void
  issue?: Issue
  add: () => Ticket
}) {
  const [editor, open] = useState<Ticket>()
  const [insertAfter, place] = useState('')
  const editable = !issue || issue.status === '待启动'
  const all = steps.map((r) => r.t)
  const removed = new Set(steps.filter((r) => r.deleted).map((r) => r.t.id))
  const count = all.length - removed.size
  const shown = editable ? all : issue.tickets
  const isNew = editor && !shown.some((x) => x.id === editor.id)
  function modify(id: string) {
    place('')
    open(shown.find((x) => x.id === id))
  }
  function create(id = '') {
    if (count >= 32) return
    place(id)
    open(add())
  }
  function toggle(id: string) {
    if (removed.has(id) ? count >= 32 : count <= 1) return
    change(steps.map((row) => (row.t.id === id ? { ...row, deleted: !row.deleted } : row)))
  }
  function shift(j: number, dir: number) {
    const next = [...steps]
    ;[next[j], next[j + dir]] = [next[j + dir], next[j]]
    change(next)
  }
  return (
    <>
      <Workflow
        tickets={shown}
        onSelect={modify}
        draft={editable && !art ? { removed, toggle, insertAfter: create } : undefined}
      />
      <div className="draft-table">
        <table>
          <thead>
            <tr>
              {['工单名称', '负责人', '计划排期', '计划工时', ...(!art ? ['操作'] : [])].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(editable ? steps : shown.map((t) => ({ t, deleted: false }))).map(({ t, deleted }, j) => (
              <tr key={t.id} className={deleted ? 'removed' : ''}>
                <td>
                  <button
                    disabled={deleted}
                    className="ell edit-work"
                    onClick={() => modify(t.id)}
                    data-tip={t.name}
                  >
                    {t.name}
                  </button>
                </td>
                <td>
                  {t.owner ? <Person id={t.owner} size={24} /> : <span className="muted">暂未分配</span>}
                </td>
                <td>{range(t.start, t.end)}</td>
                <td>{t.planned / 8} 人日</td>
                {!art && (
                  <td>
                    {editable ? (
                      <div className="row g4">
                        {!deleted && (
                          <>
                            <IconButton
                              small
                              label={'上移 ' + t.name}
                              icon={I.ArrowUp}
                              disabled={j === 0}
                              onClick={() => shift(j, -1)}
                            />
                            <IconButton
                              small
                              label={'下移 ' + t.name}
                              icon={I.ArrowDown}
                              disabled={j === steps.length - 1}
                              onClick={() => shift(j, 1)}
                            />
                          </>
                        )}
                        <Button
                          variant="link"
                          disabled={deleted ? count >= 32 : count <= 1}
                          className={deleted ? '' : 'red'}
                          onClick={() => toggle(t.id)}
                        >
                          {deleted ? '恢复' : '删除'}
                        </Button>
                      </div>
                    ) : (
                      <Button variant="link" onClick={() => modify(t.id)}>
                        编辑
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {art ? null : editable ? (
        <Button variant="link" icon={I.PlusCircle} disabled={count >= 32} onClick={() => create()}>
          添加工单
        </Button>
      ) : (
        <small className="muted">已启动的流程保留节点顺序。单独编辑工单会即时保存。</small>
      )}
      {editor && (
        <TicketEditor
          ticket={editor}
          draft={editable}
          onClose={() => open(undefined)}
          saveLabel={isNew ? '添加' : '保存'}
          change={async (t) => {
            if (!editable) {
              if (await ticketChange(issue, t)) open(undefined)
              return
            }
            if (isNew && insertAfter) {
              const next = insertTicketAfter(all, insertAfter, t)
              change(next.map((step) => ({ t: step, deleted: removed.has(step.id) })))
            } else {
              change(isNew ? [...steps, { t }] : steps.map((r) => (r.t.id === t.id ? { t } : r)))
            }
            open(undefined)
          }}
        />
      )}
    </>
  )
}

export default function IssueForm({ intent }: { intent: FormIntent }) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const original = w.items.find((i) => i.id === intent.edit)
  const [draft, setDraft] = useState(() => {
    const source = intent.copy ? w.items.find((i) => i.id === intent.copy) : undefined
    const data = init(w, intent, original ?? source)
    if (!source) return data
    return {
      ...data,
      title: (source.title + ' · 副本').slice(0, 120),
      reason: '以此新建',
      attachments: [],
      tickets: data.tickets.map((t) => ({
        ...t,
        output: undefined,
        fields: undefined,
        finished: undefined,
        began: undefined,
        actual: 0,
      })),
    }
  })
  const [steps, setSteps] = useState<StepRow[]>(() => draft.tickets.map((t) => ({ t })))
  const [dirty, setDirty] = useState(false),
    [confirm, cancel] = useState(false),
    [again, repeat] = useState(false),
    [errors, flag] = useState<Record<string, string>>({})
  const files = useDraftFiles(draft.attachments),
    picker = useRef<HTMLInputElement>(null),
    body = useRef<HTMLDivElement>(null)
  const kind = draft.kind,
    task = kind === '任务',
    editing = !!original
  const templateChanges = !original || original.status === '待启动'
  const templates = taskTemplates(w)
  const template = byName(w, draft.type)
  const mode = original?.type === draft.type && original.mode ? original.mode : modeOf(template)
  const grouped =
    task && mode === '任务集' && (!original || !original.tickets.length || draft.type !== original.type)
  const [children, plan] = useState(() => planOf(w, template))
  const linked = w.items.filter((x) => original && x.parent === original.id)
  const recent = Array.from(
    new Set(
      w.items
        .filter((x) => x.kind === '任务' && x.creator === me && templates.some((t) => t.name === x.type))
        .map((x) => x.type),
    ),
  ).slice(0, 5)
  const taskTypes = [
    ...recent.map((name) => ({ label: name, value: name, section: '最近' })),
    ...[...new Set([...templates.map((t) => t.name), draft.type].filter(Boolean))].map((name) => ({
      label: name,
      value: name,
      section: '全部',
    })),
  ]
  const customFields = activeFields(
    w,
    kind,
    undefined,
    original && original.type === draft.type ? original.form : template?.task?.form,
  )
  const [showOptional, openOptional] = useState(false)
  const isOptional = (f: (typeof customFields)[number]) =>
    !f.required && spec(f).visible === false && !draft.fields?.[f.id]
  const reason = draft.version !== (original?.version || '') && (editing || !!draft.version)
  function patch(v: Partial<IssueDraft>) {
    setDirty(true)
    setDraft((d) => ({ ...d, ...v }))
    flag({})
  }
  function close() {
    if (!pending) {
      if (dirty) cancel(true)
      else app().edit()
    }
  }
  function moveSteps(start: string, end: string) {
    patch({ start, end })
    if (!start || !end || end < start || !task || !templateChanges) return
    const ts = makeTickets(
      steps.filter((r) => !r.deleted).map((r) => r.t.name),
      draft.owner,
      start,
      end,
    )
    let index = 0
    setSteps(
      steps.map((r) => {
        if (r.deleted) return r
        const period = ts[index++]
        return {
          t: {
            ...r.t,
            start: mode === '美术资产任务' ? (r.t.check ? end : start) : period.start,
            end: mode === '美术资产任务' ? end : period.end,
          },
        }
      }),
    )
  }
  function check() {
    const e: Record<string, string> = {}
    if (!draft.type) e.type = '请选择任务类型'
    if (task && !draft.pm) e.pm = '请选择责任PM'
    if (grouped && !editing) {
      const err =
        graphError(children.rows) ||
        children.rows.map((r) => childError(w, r, true, draft.fields)).find(Boolean)
      if (err) e.children = err
    }
    if (!draft.title.trim()) e.title = '请填写' + kind + '名称'
    if (!draft.owner) e.owner = '请选择负责人'
    if (!draft.start || !draft.end || draft.end < draft.start || diffDays(draft.end, draft.start) > 730)
      e.start = '请检查起止日期，排期不能超过两年'
    if (
      original?.version !== draft.version &&
      w.versions.some((v) => v.id === draft.version && (v.lockIn || v.status === '已完成'))
    )
      e.version = '该版本已锁定移入，请选择其他版本'
    if (reason && !draft.reason?.trim())
      e.reason = '请说明' + (editing ? '版本变更' : '加入版本') + '原因'
    if (!draft.description.trim()) e.description = '请填写' + kind + '描述'
    for (const f of customFields) {
      const err = fieldError(w, f, draft.fields?.[f.id])
      if (err) e[f.id] = err
    }
    flag(e)
    if (Object.keys(e).length) {
      requestAnimationFrame(() => {
        const field = body.current?.querySelector<HTMLElement>('.invalid')
        field?.scrollIntoView({ block: 'center' })
        field
          ?.querySelector<HTMLElement>('input,[role=combobox],textarea')
          ?.focus({ preventScroll: true })
      })
      return false
    }
    return true
  }
  async function save() {
    if (!check() || files.progress || pending) return
    const tickets = includedTickets(
      steps.map((r) => r.t),
      steps.filter((r) => r.deleted).map((r) => r.t.id),
    )
    const value: IssueDraft = {
      ...draft,
      tickets,
      planned:
        task && mode === '美术资产任务'
          ? tickets.find((t) => !t.check)?.planned || 0
          : grouped && editing
            ? draft.planned
            : task
              ? total(tickets, 'planned')
              : draft.planned,
      title: draft.title.trim(),
      description: draft.description.trim(),
      attachments: files.files,
    }
    let id = original?.id
    if (original) {
      const changed: Patch = {}
      const initial = init(w, intent, original)
      for (const key of Object.keys(value) as (keyof IssueDraft)[]) {
        if (
          ['kind', 'linkedTo', 'reason'].includes(key) ||
          (!templateChanges && ['planned', 'tickets'].includes(key))
        )
          continue
        if (JSON.stringify(value[key]) !== JSON.stringify(initial[key]))
          Object.assign(changed, { [key]: value[key] })
      }
      if (
        Object.keys(changed).length &&
        !(await app().send(
          { type: 'patch', ids: [original.id], patch: changed, reason: value.reason },
          kind + '已更新',
        ))
      )
        return
    } else {
      const result = await app().send(
        { type: 'create', issue: value, children: grouped ? children : undefined },
        kind + '已创建',
      )
      if (!result?.created) return
      id = result.created
    }
    files.commit()
    setDirty(false)
    if (again && !editing) {
      files.reset()
      setDraft({ ...draft, title: '', description: '', reason: '', attachments: [] })
      body.current?.querySelector<HTMLInputElement>('[data-autofocus]')?.focus()
      return
    }
    app().edit()
    if (id) app().detail(id)
  }
  const inputTitle = kind + '名称',
    desc = kind + '描述'
  const selectable = w.items.filter(
    (x) => x.kind === '任务' && x.id !== original?.id && (!ended(x) || x.id === draft.parent),
  )
  return (
    <Modal
      className={cx('issue-form', task && 'big')}
      width={task ? undefined : 620}
      title={(editing ? '编辑' : '新建') + kind}
      onClose={close}
      footer={
        <>
          {!editing && (
            <Check checked={again} onChange={repeat}>
              继续创建下一个
            </Check>
          )}
          <Button onClick={close} disabled={pending}>
            取消
          </Button>
          <Button
            variant="primary"
            disabled={
              !!files.progress ||
              !draft.type ||
              (!!intent.pickType &&
                (!draft.owner || !draft.pm || !draft.title.trim() || !draft.description.trim()))
            }
            busy={pending}
            onClick={save}
          >
            {editing ? '保存' : '确定'}
          </Button>
        </>
      }
    >
      <div
        ref={body}
        className="issue-form-body"
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault()
            void save()
          }
        }}
      >
        <div className="basic-fields">
          {task && <h4 className="section-label">基础信息</h4>}
          <Field label={kind + '类型'} required error={errors.type}>
            <Select
              label={kind + '类型'}
              disabled={!templateChanges && task}
              value={draft.type}
              options={task ? taskTypes : ['使用反馈', '优化建议', '异常反馈']}
              onChange={(type) => {
                if (!task) patch({ type })
                if (task) {
                  const t = byName(w, type)
                  const pm =
                    draft.pm && draft.pm !== defaultPM(w, template) ? draft.pm : defaultPM(w, t) || ''
                  patch({ type, pm, fields: taskValues(w, t, draft.fields) })
                  setSteps(
                    draftTickets(t, draft.owner, draft.start || today(), draft.end || today()).map(
                      (t) => ({ t }),
                    ),
                  )
                  plan(planOf(w, t))
                }
              }}
            />
          </Field>
          <Field label={inputTitle} required error={errors.title}>
            <Input
              aria-label={inputTitle}
              aria-invalid={!!errors.title}
              data-autofocus
              maxLength={120}
              placeholder="请输入"
              value={draft.title}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </Field>
          <Field label="负责人" required error={errors.owner}>
            <MemberSelect
              value={draft.owner}
              onChange={(owner) => {
                if (templateChanges)
                  setSteps(
                    steps.map((r) =>
                      r.t.owner === draft.owner && r.t.assign?.source !== '指定成员'
                        ? { ...r, t: { ...r.t, owner } }
                        : r,
                    ),
                  )
                patch({ owner })
              }}
            />
          </Field>
          {task && (
            <Field label="责任PM" required error={errors.pm}>
              <MemberSelect label="责任PM" value={draft.pm} onChange={(pm) => patch({ pm })} />
            </Field>
          )}
          <div className="row g12">
            <Field label="优先级" className="grow">
              <Select
                label="优先级"
                value={draft.priority}
                onChange={(priority) => patch({ priority })}
                options={priorities}
              />
            </Field>
          </div>
          <Field label="计划排期" required error={errors.start}>
            <DateRange start={draft.start} end={draft.end} set={moveSteps} />
          </Field>
          {task && (
            <Field label="父任务">
              <Select
                label="父任务"
                options={[
                  { value: '', label: '请选择' },
                  ...selectable.map((x) => ({ value: x.id, label: x.id + ' ' + x.title })),
                ]}
                value={draft.parent}
                onChange={(parent) => patch({ parent })}
              />
            </Field>
          )}
          {!task && !editing && (
            <Field label="关联来源">
              <Select
                label="关联来源"
                value={draft.linkedTo || ''}
                onChange={(linkedTo) => patch({ linkedTo })}
                options={[
                  { value: '', label: '无' },
                  ...w.items
                    .filter((i) => i.kind === '任务' || i.id === intent.linkedTo)
                    .map((x) => ({ value: x.id, label: x.id + ' ' + x.title })),
                ]}
              />
            </Field>
          )}
          <Field label="所属版本" error={errors.version}>
            <VersionSelect
              empty="待规划"
              value={draft.version}
              onChange={(version) => patch({ version })}
            />
          </Field>
          {reason && (
            <Field
              label="版本变更原因"
              required
              error={errors.reason}
              hint={
                <button data-tip="加入或移出版本需要填写原因。版本锁定或已完成时，请先确认可变更范围。">
                  <I.Info className="muted" />
                </button>
              }
            >
              <Input
                aria-label="版本变更原因"
                placeholder="请输入"
                value={draft.reason || ''}
                maxLength={200}
                onChange={(e) => patch({ reason: e.target.value })}
              />
            </Field>
          )}
          <Field label={desc} required error={errors.description}>
            <Editor
              value={draft.description}
              label={desc}
              attach={picker}
              set={(description) => patch({ description })}
              placeholder="请输入"
            />
          </Field>
          {!showOptional && customFields.some(isOptional) && (
            <Button variant="link" icon={I.Plus} onClick={() => openOptional(true)}>
              更多自定义字段
            </Button>
          )}
          {customFields
            .filter((f) => showOptional || !isOptional(f))
            .map((f) => (
              <CustomField
                key={f.id}
                field={f}
                value={draft.fields?.[f.id] || ''}
                error={errors[f.id]}
                set={(value) => patch({ fields: { ...draft.fields, [f.id]: value } })}
              />
            ))}
          <Field label="附件">
            <Uploader draft={files} picker={picker} onDirty={() => setDirty(true)} />
          </Field>
          <Check checked={!!draft.following} onChange={(following) => patch({ following })}>
            关注该{kind}
          </Check>
        </div>
        {task && (
          <div className="issue-flow">
            {!draft.type ? (
              <Empty title="请在左侧选择任务类型" />
            ) : grouped ? (
              <div className="step-sheet col g16">
                <h4 className="section-label">子任务详情</h4>
                {editing ? (
                  <>
                    {linked.length ? (
                      <Network
                        childrenIssues={linked}
                        onSelect={(id) => app().notify('请在任务集详情中查看子任务 ' + id, 'info')}
                      />
                    ) : (
                      <span className="muted">该任务集暂无子任务</span>
                    )}
                    <span className="secondary">
                      请在任务集详情的「子任务」中添加、绑定或调整子任务。
                    </span>
                  </>
                ) : (
                  <ChildPlanEditor
                    value={children}
                    set={(value) => {
                      plan(value)
                      setDirty(true)
                      flag({})
                    }}
                    creating
                    owner={draft.owner}
                    pm={draft.pm}
                    fields={draft.fields}
                  />
                )}
                {errors.children && (
                  <small role="alert" className="red">
                    {errors.children}
                  </small>
                )}
              </div>
            ) : (
              <div className="step-sheet">
                <h4 className="section-label">任务详情</h4>
                <div className="flow-label">工作流程</div>
                <Steps
                  art={mode === '美术资产任务'}
                  steps={steps}
                  issue={original}
                  change={(rows) => {
                    setSteps(rows)
                    setDirty(true)
                  }}
                  add={() => ({
                    ...makeTickets([''], draft.owner, draft.start || today(), draft.end || today())[0],
                    id: 'W' + crypto.randomUUID(),
                  })}
                />
              </div>
            )}
          </div>
        )}
      </div>
      {confirm && (
        <Confirm
          title="放弃未保存的内容？"
          onClose={() => cancel(false)}
          onConfirm={() => app().edit()}
          label="放弃修改"
          danger
        >
          本次填写的内容及新增附件将被清除。
        </Confirm>
      )}
    </Modal>
  )
}
