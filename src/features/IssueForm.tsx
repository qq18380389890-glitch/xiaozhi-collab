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
import { makeTickets, standardSteps } from '../domain/seed'
import { today, addDays, ended, diffDays, range, total } from '../domain/utils'
import {
  Button,
  Check,
  Confirm,
  DateRange,
  Field,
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
    type: kind === '任务' ? template?.name || '标准任务' : kind === '缺陷' ? 'Bug 单' : '使用反馈',
    priority: 'P2',
    owner: me,
    qa: 'u5',
    pm: 'u4',
    start,
    end,
    parent,
    version,
    linkedTo,
    planned: kind === '任务' ? 32 : 8,
    tickets: kind === '任务' ? makeTickets(template?.options || standardSteps, me, start, end) : [],
    attachments: [],
    fields: {},
    following: false,
  }
  if (kind === '缺陷') {
    base.frequency = '必定复现'
    base.severity = '一般'
  }
  if (!i) return base
  const {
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
    severity,
    frequency,
  } = i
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
    severity,
    frequency,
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
  change,
  issue,
  add,
}: {
  steps: StepRow[]
  change: (rows: StepRow[]) => void
  issue?: Issue
  add: () => Ticket
}) {
  const [editor, open] = useState<Ticket>()
  const editable = !issue || issue.status === '待启动'
  const active = steps.filter((r) => !r.deleted).map((r) => r.t)
  const shown = editable ? active : issue.tickets
  const isNew = editor && !shown.some((x) => x.id === editor.id)
  const modify = (id: string) => open(shown.find((x) => x.id === id))
  function shift(j: number, dir: number) {
    const next = [...steps]
    ;[next[j], next[j + dir]] = [next[j + dir], next[j]]
    change(next)
  }
  return (
    <>
      <Workflow tickets={shown} onSelect={modify} />
      <div className="draft-table">
        <table>
          <thead>
            <tr>
              {['工单名称', '负责人', '计划排期', '计划工时', '操作'].map((h) => (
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
                    title={t.name}
                  >
                    {t.name}
                  </button>
                </td>
                <td>
                  <Person id={t.owner} size={24} />
                </td>
                <td>{range(t.start, t.end)}</td>
                <td>{t.planned} 小时</td>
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
                        disabled={!deleted && active.length === 1}
                        className={deleted ? '' : 'red'}
                        onClick={() =>
                          change(steps.map((r, k) => (k === j ? { ...r, deleted: !deleted } : r)))
                        }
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editable ? (
        <Button
          variant="link"
          icon={I.PlusCircle}
          disabled={active.length >= 32}
          onClick={() => open(add())}
        >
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
            change(isNew ? [...steps, { t }] : steps.map((r) => (r.t.id === t.id ? { t } : r)))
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
  const [draft, setDraft] = useState(() => init(w, intent, original))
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
    bug = kind === '缺陷',
    editing = !!original
  const templateChanges = !original || original.status === '待启动'
  const templates = w.configs.filter((x) => x.category === '任务模版管理' && x.active)
  const customFields = w.configs.filter((x) => x.category === '字段管理' && x.active)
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
        return { t: { ...r.t, start: period.start, end: period.end } }
      }),
    )
  }
  function check() {
    const e: Record<string, string> = {}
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
    if (task)
      for (const f of customFields)
        if (f.required && !draft.fields?.[f.id]?.trim()) e[f.id] = '请填写' + f.name
    flag(e)
    if (Object.keys(e).length) {
      requestAnimationFrame(() => {
        const field = body.current?.querySelector<HTMLElement>('.invalid')
        field?.scrollIntoView({ block: 'center' })
        field?.querySelector<HTMLElement>('input,select,textarea')?.focus({ preventScroll: true })
      })
      return false
    }
    return true
  }
  async function save() {
    if (!check() || files.progress || pending) return
    const tickets = steps.filter((s) => !s.deleted).map((s) => s.t)
    const value: IssueDraft = {
      ...draft,
      tickets,
      planned: task ? total(tickets, 'planned') : draft.planned,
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
      const result = await app().send({ type: 'create', issue: value }, kind + '已创建')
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
          <Button variant="primary" disabled={!!files.progress} busy={pending} onClick={save}>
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
          <Field label={kind + '类型'} required>
            <Select
              label={kind + '类型'}
              disabled={!templateChanges && task}
              value={draft.type}
              options={
                task
                  ? [...new Set([...templates.map((t) => t.name), draft.type])]
                  : bug
                    ? ['Bug 单', '体验问题', '兼容性问题', '性能问题']
                    : ['使用反馈', '优化建议', '异常反馈']
              }
              onChange={(type) => {
                patch({ type })
                if (task)
                  setSteps(
                    makeTickets(
                      templates.find((t) => t.name === type)?.options || standardSteps,
                      draft.owner,
                      draft.start,
                      draft.end,
                    ).map((t) => ({ t })),
                  )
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
          <Field label={bug ? '缺陷处理负责人' : '负责人'} required error={errors.owner}>
            <MemberSelect
              value={draft.owner}
              onChange={(owner) => {
                if (templateChanges)
                  setSteps(
                    steps.map((r) => (r.t.owner === draft.owner ? { ...r, t: { ...r.t, owner } } : r)),
                  )
                patch({ owner })
              }}
            />
          </Field>
          {task && (
            <Field label="责任PM" required>
              <MemberSelect label="责任PM" value={draft.pm} onChange={(pm) => patch({ pm })} />
            </Field>
          )}
          {bug && (
            <Field label="回归验证负责人 / 跟进QA" required>
              <MemberSelect label="回归验证负责人" value={draft.qa} onChange={(qa) => patch({ qa })} />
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
            {bug && (
              <>
                <Field className="grow" label="严重程度">
                  <Select
                    label="严重程度"
                    options={['致命', '严重', '一般', '轻微']}
                    value={draft.severity || '一般'}
                    onChange={(severity) => patch({ severity })}
                  />
                </Field>
                <Field className="grow" label="复现概率">
                  <Select
                    label="复现概率"
                    options={['必定复现', '经常出现', '偶现', '无法复现']}
                    value={draft.frequency || '偶现'}
                    onChange={(frequency) => patch({ frequency })}
                  />
                </Field>
              </>
            )}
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
              hint={<I.Info className="muted" />}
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
              attach={() => picker.current?.click()}
              set={(description) => patch({ description })}
              placeholder={bug ? '请填写复现步骤、实际表现和预期结果' : '请输入'}
            />
          </Field>
          {task &&
            customFields.map((f) => (
              <Field key={f.id} label={f.name} required={f.required} error={errors[f.id]}>
                {f.options.length ? (
                  <Select
                    label={f.name}
                    options={[{ value: '', label: '请选择' }, ...f.options]}
                    value={draft.fields?.[f.id] || ''}
                    onChange={(val) => patch({ fields: { ...draft.fields, [f.id]: val } })}
                  />
                ) : (
                  <Input
                    aria-label={f.name}
                    maxLength={260}
                    value={draft.fields?.[f.id] || ''}
                    onChange={(e) => patch({ fields: { ...draft.fields, [f.id]: e.target.value } })}
                  />
                )}
              </Field>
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
            <div className="step-sheet">
              <h4 className="section-label">任务详情</h4>
              <div className="flow-label">工作流程</div>
              <Steps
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
