import { frequencyOptions, severityOptions } from '../domain/batch'
import { useRef, useState } from 'react'
import { app, useApp, useData, type FormIntent } from '../store'
import {
  me,
  priorities,
  type IssueDraft,
  type DefectNode,
  type Priority,
  type Patch,
} from '../domain/types'
import { bugNames, defaultDefectPlan, defectChart, defectPlan } from '../domain/defects'
import { customFields, initialValues, fieldError } from '../domain/fields'
import { today, addDays, range, diffDays } from '../domain/utils'
import {
  Button,
  Check,
  Confirm,
  DateRange,
  Field,
  Input,
  MemberSelect,
  Modal,
  Popover,
  Select,
  VersionSelect,
  cx,
} from '../components/ui'
import { DependencyMap } from '../components/Network'
import { CustomField } from '../components/CustomField'
import { Editor } from '../components/Description'
import { Uploader, useDraftFiles } from '../components/Files'
import { PeoplePicker } from '../components/PeoplePicker'
import * as I from '../icons'

function NodeDays({
  node,
  write,
  label,
}: {
  node: DefectNode
  write: (n: DefectNode) => void
  label: string
}) {
  const [opened, show] = useState(false)
  return (
    <Popover
      open={opened}
      onChange={show}
      align="end"
      width={340}
      content={
        <DateRange
          startOpen
          label={label}
          start={node.start || ''}
          end={node.end || ''}
          clearable
          onDismiss={() => show(false)}
          set={(start, end) => {
            write({ ...node, start: start || undefined, end: end || undefined })
            show(false)
          }}
        />
      }
    >
      <button
        className={cx('bug-period ell', !node.start && 'muted')}
        aria-label={label}
        data-tip={node.start ? range(node.start, node.end) : '待排期'}
      >
        {node.start ? range(node.start, node.end) : '待排期'}
      </button>
    </Popover>
  )
}

export function BugForm({ intent }: { intent: FormIntent }) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const existing = w.items.find((i) => i.id === intent.edit)
  const source = existing || w.items.find((i) => i.id === intent.copy)
  const related = w.items.find((i) => i.id === intent.linkedTo)
  const originalTask =
    w.items.find((i) => i.kind === '任务' && existing?.linked.includes(i.id))?.id || ''
  const fields = customFields(w, '缺陷')
  const [type, choose] = useState(source?.type || 'Bug 单')
  const [title, name] = useState(
    (source
      ? source.title + (existing ? '' : ' · 副本')
      : related?.kind === '反馈'
        ? related.title
        : ''
    ).slice(0, 120),
  )
  const [description, describe] = useState(
    source?.description || (related?.kind === '反馈' ? related.description : ''),
  )
  const [followers, follow] = useState(source?.followers || [])
  const [plan, setPlan] = useState(() => (source ? defectPlan(source) : defaultDefectPlan(type, '', '')))
  const [priority, rank] = useState<Priority | ''>(source?.priority || '')
  const [qa, assignQA] = useState(source?.qa || '')
  const [version, changeVersion] = useState(source?.version || intent.version || '')
  const [reason, why] = useState('')
  const [severity, level] = useState(source?.severity || '')
  const [frequency, repeat] = useState(source?.frequency || '')
  const [linkedTo, link] = useState(related?.kind === '任务' ? related.id : originalTask)
  const [[start, end], schedule] = useState(
    source?.unscheduled ? ['', ''] : [source?.start || '', source?.end || ''],
  )
  const [values, write] = useState(source?.fields || initialValues(fields))
  const [confirm, ask] = useState(false),
    [again, another] = useState(false),
    [error, warn] = useState('')
  const [dirty, touch] = useState(false)
  const picker = useRef<HTMLInputElement>(null),
    table = useRef<HTMLDivElement>(null),
    nameField = useRef<HTMLInputElement>(null)
  const files = useDraftFiles(existing?.attachments || [])
  const group = type === '缺陷集'
  const fixed = existing && (!!existing.defectCursor || !!existing.reviews?.length)
  const changing = !!existing && version !== existing.version
  const invalid =
    !title.trim() ||
    !priority ||
    !qa ||
    (!existing && !version) ||
    plan.some((n) => !n.owner) ||
    (!group && (!severity || !frequency)) ||
    (changing && !reason.trim()) ||
    fields.some((f) => !!fieldError(w, f, values[f.id]))
  function mark() {
    touch(true)
    warn('')
  }
  function patch(index: number, n: DefectNode) {
    setPlan(plan.map((node, j) => (j === index ? n : node)))
    if (index === 1 && (!qa || qa === plan[1].owner)) assignQA(n.owner)
    mark()
  }
  function leave() {
    if (!pending) {
      if (dirty || files.progress) ask(true)
      else app().edit()
    }
  }
  async function save() {
    if (!priority || invalid || pending || files.progress) return
    const a = start || plan.flatMap((x) => (x.start ? [x.start] : [])).sort()[0] || today()
    const b =
      end ||
      plan
        .flatMap((x) => (x.end ? [x.end] : []))
        .sort()
        .at(-1) ||
      addDays(3, a)
    const ver = w.versions.find((v) => v.id === version)
    if (version !== existing?.version && ver && (ver.lockIn || ver.status === '已完成')) {
      warn('该版本已锁定移入，请选择其他版本')
      return
    }
    if (diffDays(b, a) > 730 || b < a) {
      warn('请检查排期，最长为两年')
      return
    }
    const data = {
      type,
      title: title.trim(),
      description: description.trim(),
      owner: plan[0].owner,
      qa,
      priority,
      version,
      fields: values,
      severity: group ? undefined : severity,
      frequency: group ? undefined : frequency,
      start: a,
      end: b,
      unscheduled: !start && !end && !plan.some((node) => node.start || node.end),
      followers,
      following: followers.includes(me) || !!(existing?.following && !existing.followers?.includes(me)),
      defectPlan: plan,
      attachments: files.files,
    }
    let id = existing?.id
    if (existing) {
      const changes: Patch = { ...data }
      if (!changing) delete changes.version
      if (
        !(await app().send(
          {
            type: 'patch',
            ids: [existing.id],
            patch: changes,
            reason,
            taskLink: originalTask !== linkedTo ? linkedTo : undefined,
          },
          '缺陷已更新',
        ))
      )
        return
    } else {
      const issue: IssueDraft = {
        ...data,
        kind: '缺陷',
        pm: related?.pm || me,
        planned: 8,
        parent: '',
        tickets: [],
        linkedTo: related && related.kind !== '任务' ? related.id : undefined,
        reason: '新建缺陷',
      }
      const res = await app().send(
        { type: 'create', issue, taskLink: linkedTo || undefined },
        '缺陷已创建',
      )
      if (!res?.created) return
      id = res.created
    }
    files.commit()
    touch(false)
    if (again && !existing) {
      name('')
      describe('')
      files.reset()
      write(initialValues(fields))
      nameField.current?.focus()
      return
    }
    app().edit()
    app().detail(id)
  }
  return (
    <Modal
      className="issue-form big bug-form"
      title={existing ? '编辑缺陷' : '新建缺陷'}
      onClose={leave}
      footer={
        <>
          {error && (
            <span className="red ell" role="alert">
              {error}
            </span>
          )}
          {!existing && (
            <Check checked={again} onChange={another}>
              继续创建下一个
            </Check>
          )}
          <Button disabled={pending} onClick={leave}>
            取消
          </Button>
          <Button
            variant="primary"
            busy={pending}
            disabled={!!invalid || !!files.progress}
            onClick={save}
          >
            确定
          </Button>
        </>
      }
    >
      <div className="bug-columns" onChangeCapture={mark}>
        <div className="bug-basics">
          <h4 className="section-label">缺陷信息</h4>
          <Field label="缺陷类型" required>
            <Select
              label="缺陷类型"
              options={bugNames.map((v) => ({
                label: v,
                value: v,
                disabled: !!existing && existing.status !== '打开' && (v === '缺陷集') !== group,
              }))}
              value={type}
              onChange={(v) => {
                if ((v === '缺陷集') !== group) setPlan(defaultDefectPlan(v, plan[0]?.owner || '', qa))
                choose(v)
                mark()
              }}
            />
          </Field>
          <Field label="缺陷名称" required>
            <input
              className="input"
              aria-label="缺陷名称"
              ref={nameField}
              data-autofocus
              maxLength={120}
              value={title}
              onChange={(e) => name(e.target.value)}
              placeholder="请输入"
            />
          </Field>
          <Field label="缺陷描述" className="bug-description">
            <Editor
              label="缺陷描述"
              value={description}
              set={(v) => {
                describe(v)
                mark()
              }}
              attach={picker}
            />
          </Field>
          <Field label="关注人">
            <PeoplePicker
              values={followers}
              label="关注人"
              placeholder="请选择关注人"
              membersOnly
              setValues={(v) => {
                follow(v)
                mark()
              }}
            />
          </Field>
          <div
            className={cx(
              'bug-files',
              !files.files.length && !files.progress && !files.error && 'no-content',
            )}
          >
            <Uploader draft={files} picker={picker} onDirty={mark} />
          </div>
        </div>
        <div className="bug-steps">
          <h4 className="section-label">工作流程</h4>
          <DependencyMap
            draft
            workflow
            nodes={defectChart(w, plan)}
            onSelect={(id) => {
              const row = table.current?.querySelectorAll('tbody tr')[Number(id.slice(1))]
              row?.scrollIntoView({ block: 'nearest' })
              row?.querySelector('button')?.focus()
            }}
          />
          <div className="bug-nodes" ref={table}>
            <table aria-label="缺陷流程配置">
              <thead>
                <tr>
                  <th>缺陷节点名称</th>
                  <th>
                    负责人 <span className="required">*</span>
                  </th>
                  <th>节点计划排期</th>
                  {group && <th>操作</th>}
                </tr>
              </thead>
              <tbody>
                {plan.map((n, j) => (
                  <tr key={n.name + '-' + j}>
                    <td>
                      <b className="ell">{n.name}</b>
                    </td>
                    <td>
                      <MemberSelect
                        placeholder="暂无负责人"
                        label={n.name + '负责人 ' + (j + 1)}
                        value={n.owner}
                        onChange={(owner) => patch(j, { ...n, owner })}
                      />
                    </td>
                    <td>
                      <NodeDays
                        label={n.name + '计划排期 ' + (j + 1)}
                        node={n}
                        write={(v) => patch(j, v)}
                      />
                    </td>
                    {group && (
                      <td>
                        {n.name === '反馈审核' &&
                          (j === 1 ? (
                            <Button
                              variant="link"
                              disabled={plan.length >= 16 || !!fixed}
                              onClick={() => {
                                setPlan([...plan.slice(0, 2), { ...n }, ...plan.slice(2)])
                                mark()
                              }}
                            >
                              复制节点
                            </Button>
                          ) : (
                            <Button
                              variant="link"
                              className="red"
                              disabled={!!fixed}
                              onClick={() => {
                                setPlan(plan.filter((_, index) => index !== j))
                                mark()
                              }}
                            >
                              删除
                            </Button>
                          ))}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h4 className="section-label">基础信息</h4>
          <div className="bug-grid">
            <Field label="优先级" required>
              <Select
                label="优先级"
                options={priorities}
                value={priority}
                placeholder="请选择优先级"
                onChange={(v) => {
                  rank(v)
                  mark()
                }}
              />
            </Field>
            <Field label="跟进QA" required>
              <MemberSelect
                label="跟进QA"
                value={qa}
                onChange={(id) => {
                  if (!plan[1].owner || plan[1].owner === qa) patch(1, { ...plan[1], owner: id })
                  assignQA(id)
                  mark()
                }}
              />
            </Field>
            <Field label="所属版本" required>
              <VersionSelect
                empty="请选择所属版本"
                value={version}
                onChange={(v) => {
                  changeVersion(v)
                  mark()
                }}
              />
            </Field>
            {!group && (
              <>
                <Field label="复现概率" required>
                  <Select
                    label="复现概率"
                    options={frequencyOptions}
                    value={frequency}
                    placeholder="请选择复现概率"
                    onChange={(v) => {
                      repeat(v)
                      mark()
                    }}
                  />
                </Field>
                <Field label="严重程度" required>
                  <Select
                    label="严重程度"
                    options={severityOptions}
                    value={severity}
                    placeholder="请选择严重程度"
                    onChange={(v) => {
                      level(v)
                      mark()
                    }}
                  />
                </Field>
              </>
            )}
            <Field label="关联任务">
              <Select
                label="关联任务"
                searchable
                value={linkedTo}
                placeholder="请选择关联任务"
                options={[
                  { value: '', label: '请选择关联任务' },
                  ...w.items
                    .filter((i) => i.kind === '任务')
                    .map((i) => ({ value: i.id, label: i.id + ' ' + i.title })),
                ]}
                onChange={(s) => {
                  link(s)
                  mark()
                }}
              />
            </Field>
            <Field
              label={
                <span className="row g4">
                  计划排期{' '}
                  <I.Info
                    className="muted"
                    size={14}
                    data-tip="留空时采用节点起止日期。如节点也未排期，可在缺陷详情中补充。"
                  />
                </span>
              }
            >
              <DateRange
                start={start}
                end={end}
                clearable
                set={(a, b) => {
                  schedule([a, b])
                  mark()
                }}
              />
            </Field>
            {changing && (
              <Field label="版本变更原因" required>
                <Input
                  aria-label="版本变更原因"
                  value={reason}
                  onChange={(e) => why(e.target.value)}
                  placeholder="请填写变更原因"
                  maxLength={2000}
                />
              </Field>
            )}
            {fields.map((f) => (
              <CustomField
                key={f.id}
                field={f}
                value={values[f.id] || ''}
                set={(v) => {
                  write({ ...values, [f.id]: v })
                  mark()
                }}
              />
            ))}
          </div>
        </div>
      </div>
      {confirm && (
        <Confirm
          title="放弃当前修改？"
          danger
          label="放弃修改"
          onClose={() => ask(false)}
          onConfirm={() => app().edit()}
        >
          已填写的内容和未提交的附件将被清除。
        </Confirm>
      )}
    </Modal>
  )
}
