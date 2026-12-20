import { useState, useRef, type ReactNode } from 'react'
import { app, useApp, useData } from '../store'
import {
  defectResults,
  type Command,
  type Issue,
  type ReviewRow,
  type FieldValues,
} from '../domain/types'
import { defectChart, defectPlan, defectIndex, isBugSet, needsBuild } from '../domain/defects'
import { customFields, fieldError, displayField, spec } from '../domain/fields'
import { dateStr, diffDays, progress, range } from '../domain/utils'
import * as I from '../icons'
import {
  Button,
  DateRange,
  IconButton,
  Input,
  Person,
  Status,
  Select,
  Popover,
  Modal,
  IssueAction,
} from '../components/ui'
import { DependencyMap } from '../components/Network'
import { Donut } from '../components/Donut'
import { DescriptionField } from '../components/Description'
import { EditableCell } from '../components/EditableCell'
import { Conversation } from '../components/Conversation'
import { FileList } from '../components/Files'
import { MissingFields } from '../components/CustomField'
import { AssignedVersion } from './DetailTools'
import { RelationPicker, Relations } from './Relations'
import { ReviewTable } from './ReviewTable'

type ReviewCommand = Extract<Command, { type: 'defectReview' }>
type Proceed = Extract<Command, { type: 'advance' }> | ReviewCommand
type Submit = (c: Proceed, message: string) => void

function Row({ name, required, children }: { name: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="bug-prop">
      <div>
        {name}
        {required && <span className="required"> *</span>}
      </div>
      <div>{children}</div>
    </div>
  )
}

function Summary({ issue: i, edit }: { issue: Issue; edit: () => void }) {
  const w = useData()
  const [binding, set] = useState(false)
  const task = w.items.find((x) => i.linked.includes(x.id) && x.kind === '任务')
  const relatedBugs = !isBugSet(i) && w.items.some((x) => i.linked.includes(x.id) && x.kind === '缺陷')
  const relatedFeedback = w.items.some((x) => i.linked.includes(x.id) && x.kind === '反馈')
  const field = (column: string, title: string, node: ReactNode, required = true) => (
    <Row key={column} name={title} required={required}>
      <EditableCell row={{ i }} column={column} title={title}>
        {node}
      </EditableCell>
    </Row>
  )
  return (
    <>
      <section className="bug-block bug-summary">
        <h4 className="section-label">
          缺陷概要
          <IconButton small icon={I.PencilSimpleLine} label="编辑缺陷概要" onClick={edit} />
        </h4>
        {field('priority', '优先级', i.priority)}
        {field('qa', '跟进QA', <Person id={i.qa} />)}
        <Row name="关联任务">
          {task ? (
            <div className="row">
              <button className="ell" onClick={() => app().detail(task.id)}>
                【{task.id}】{task.title}
              </button>
              <IconButton small label="更改关联任务" icon={I.PencilSimpleLine} onClick={edit} />
            </div>
          ) : (
            <button type="button" className="input row muted" onClick={() => set(true)}>
              请选择关联任务
              <I.CaretDown weight="fill" className="push" size={11} />
            </button>
          )}
        </Row>
        {binding && <RelationPicker issue={i} kind="任务" close={() => set(false)} />}
        <Row name="所属版本">
          <AssignedVersion issue={i} emptyInput />
        </Row>
        {i.unscheduled ? (
          <Row name="计划排期">
            <div className="bug-empty-dates">
              <DateRange
                start=""
                end=""
                labels={['开始时间', '结束时间']}
                set={(start, end) => {
                  void app().send(
                    { type: 'patch', ids: [i.id], patch: { start, end } },
                    '已更新计划排期',
                  )
                }}
              />
            </div>
          </Row>
        ) : (
          field(
            'plan',
            '计划排期',
            <span>
              {range(i.start, i.end)}
              <span className="bug-length">（共 {diffDays(i.end, i.start) + 1} 天）</span>
            </span>,
            false,
          )
        )}
        <div className="col bug-content">
          缺陷描述
          <DescriptionField issue={i} />
          {!!i.attachments.length && <FileList files={i.attachments} />}
        </div>
        <Row name="实际运行">
          {i.began ? (
            range(i.began, i.finished)
          ) : (
            <div className="bug-empty-dates" data-tip="根据实际工单流转时间记录">
              <DateRange
                label="实际运行"
                start=""
                end=""
                labels={['开始时间', '结束时间']}
                set={() => {}}
                disabled
              />
            </div>
          )}
          {i.began && i.finished && ' （共 ' + (diffDays(i.finished, i.began) + 1) + ' 天）'}
        </Row>
        <Row name="创建时间">{dateStr(i.created)}</Row>
        <Row name="创建人">
          <Person id={i.creator} />
        </Row>
        {!isBugSet(i) && (
          <>
            {field('frequency', '复现概率', i.frequency || '暂未填写')}
            {field('severity', '严重程度', i.severity || '暂未填写')}
          </>
        )}
        {customFields(w, '缺陷').map((f) =>
          field(
            'field_' + f.id,
            f.name,
            spec(f).kind === '说明'
              ? f.description
              : displayField(w, f, i.fields?.[f.id] || '') || '暂未填写',
            !!f.required,
          ),
        )}
      </section>
      {relatedBugs && (
        <section className="bug-block">
          <Relations issue={i} kind="缺陷" />
        </section>
      )}
      {relatedFeedback && (
        <section className="bug-block">
          <Relations issue={i} kind="反馈" />
        </section>
      )}
    </>
  )
}

function Resolution({ issue: i, index, submit }: { issue: Issue; index: number; submit: Submit }) {
  const pending = useApp((s) => s.pending)
  const [result, choose] = useState<(typeof defectResults)[number] | ''>('')
  const [note, describe] = useState(''),
    [open, reject] = useState(false),
    [reason, explain] = useState('')
  const active = index === defectIndex(i),
    editable = active && i.status === '缺陷处理中'
  const testing = active && i.status === '回归验证中'
  if (active && i.status === '打开')
    return (
      <div className="row">
        <Button
          variant="primary"
          className="push"
          busy={pending}
          onClick={() => submit({ type: 'advance', id: i.id, action: '开始处理' }, '已开始处理缺陷')}
        >
          开始处理
        </Button>
      </div>
    )
  return (
    <>
      <Row name="处理结果" required>
        <div className="bug-operation">
          <div className="bug-combo">
            {editable ? (
              <>
                <Select
                  value={result}
                  onChange={choose}
                  options={defectResults}
                  label="处理结果"
                  placeholder="请选择处理结果"
                />
                <Input
                  aria-label="结果描述"
                  maxLength={2000}
                  placeholder="请输入结果描述（选填）"
                  value={note}
                  onChange={(e) => describe(e.target.value)}
                />
              </>
            ) : (
              <>
                <span className="ell">{i.resolution || '暂未填写'}</span>
                <span className="ell" data-tip={i.resultNote}>
                  {i.resultNote || '—'}
                </span>
              </>
            )}
          </div>
          {editable && (
            <Button
              variant="primary"
              disabled={!result}
              busy={pending}
              onClick={() =>
                result &&
                submit({ type: 'advance', id: i.id, action: '提交修复', result, note }, '已提交回归验证')
              }
            >
              完成
            </Button>
          )}
          {testing && (
            <div className="row">
              <Popover
                open={open}
                onChange={(v) => {
                  reject(v)
                  if (!v) explain('')
                }}
                side="top"
                align="end"
                width={396}
                className="reject-fix"
                content={
                  <>
                    <textarea
                      aria-label="不通过原因"
                      maxLength={2000}
                      placeholder="请输入不通过原因"
                      value={reason}
                      onChange={(e) => explain(e.target.value)}
                    />
                    <div className="row">
                      <Button
                        small
                        className="push"
                        onClick={() => {
                          reject(false)
                          explain('')
                        }}
                      >
                        取消
                      </Button>
                      <Button
                        small
                        disabled={!reason.trim()}
                        busy={pending}
                        variant="primary"
                        onClick={() =>
                          submit(
                            { type: 'advance', id: i.id, action: '重新打开', note: reason },
                            '已退回缺陷处理',
                          )
                        }
                      >
                        确认
                      </Button>
                    </div>
                  </>
                }
              >
                <Button>不通过</Button>
              </Popover>
              <Button
                variant="primary"
                busy={pending}
                onClick={() =>
                  submit({ type: 'advance', id: i.id, action: '验证通过' }, '验证通过，缺陷已关闭')
                }
              >
                通过
              </Button>
            </div>
          )}
        </div>
      </Row>
      {i.rejection && (
        <Row name="不通过原因">
          <div className="rejection-note">{i.rejection}</div>
        </Row>
      )}
    </>
  )
}

function SetWork({ issue: i, index, submit }: { issue: Issue; index: number; submit: Submit }) {
  const pending = useApp((s) => s.pending)
  const [draft, write] = useState<ReviewRow[]>(),
    [confirm, ask] = useState(false)
  const nodes = defectPlan(i),
    step = nodes[index],
    cursor = defectIndex(i),
    building = step.name === '反馈建单',
    tracking = step.name === '缺陷跟进',
    active = index === cursor || (building && cursor === nodes.length - 1)
  const rows = draft ?? i.reviews ?? []
  const invalid = rows.some((r) => !r.name.trim())
  const ready = rows.filter(needsBuild).length
  const locked = pending || !active
  function save(mode: ReviewCommand['mode']) {
    if (mode !== '保存' && mode !== '完成' && !rows.length)
      return app().notify('请至少添加一条反馈', 'error')
    if (invalid) return app().notify('请填写反馈名称', 'error')
    if (mode === '推进' && step.name === '反馈审核' && rows.some((r) => !r.result))
      return app().notify('请先填写全部审核结果', 'error')
    submit(
      { type: 'defectReview', id: i.id, mode, rows },
      mode === '保存'
        ? '反馈已保存'
        : mode === '建单'
          ? ready + ' 条反馈已生成缺陷单'
          : step.name + '已完成',
    )
  }
  function done() {
    if (building) {
      if (!ready) return app().notify('暂无审核通过且尚未建单的反馈', 'info')
      if (invalid) return app().notify('请填写反馈名称', 'error')
      ask(true)
    } else save(tracking ? '完成' : '推进')
  }
  return (
    <>
      <section className="bug-block">
        <h4 className="section-label">{step.name}</h4>
        <Row name="负责人">
          <div className="row">
            <Person id={step.owner} />
            {active && (
              <div className="push row">
                {draft && (
                  <Button variant="light" disabled={locked} onClick={() => save('保存')}>
                    保存修改
                  </Button>
                )}
                <Button variant="primary" busy={pending} onClick={done}>
                  {building && index !== cursor ? '完成并建单' : '完成'}
                </Button>
              </div>
            )}
          </div>
        </Row>
        {!tracking && (
          <ReviewTable
            issue={i}
            rows={rows}
            write={write}
            readonly={locked}
            record={step.name === '反馈记录'}
          />
        )}
      </section>
      {tracking && (
        <section className="bug-block">
          <Relations issue={i} kind="缺陷" />
        </section>
      )}
      {confirm && (
        <Modal
          title="完成并建单"
          width={480}
          onClose={() => ask(false)}
          className="task-prompt"
          footer={
            <>
              <Button disabled={pending} onClick={() => ask(false)}>
                暂不建单
              </Button>
              <Button
                busy={pending}
                variant="primary"
                onClick={() => {
                  ask(false)
                  save('建单')
                }}
              >
                确认建单
              </Button>
            </>
          }
        >
          <div className="dialog-body">
            确认后，审核状态为“审核通过”的缺陷反馈将生成对应缺陷单。其他状态将保留在“反馈确认与建单”流程中，后期可再次建单。
          </div>
        </Modal>
      )}
    </>
  )
}

export function BugDetails({
  issue: i,
  full,
  onEdit,
}: {
  issue: Issue
  full: boolean
  onEdit: () => void
}) {
  const w = useData(),
    work = useApp((s) => s.route.work)
  const nodes = defectPlan(i),
    chart = defectChart(w, nodes, i),
    cursor = defectIndex(i)
  const selected = chart.findIndex((c) => c.id === work)
  const index = selected < 0 ? Math.min(cursor, nodes.length - 1) : selected
  const step = nodes[index]
  const [held, hold] = useState<{ cmd: Proceed; message: string }>()
  const [serial, reset] = useState(0)
  const bottom = useRef<HTMLDivElement>(null),
    feed = useRef<HTMLHeadingElement>(null)
  const score = progress(i)
  const missing = customFields(w, '缺陷').filter((f) => fieldError(w, f, i.fields?.[f.id]))
  async function submit(cmd: Proceed, message: string, fields?: FieldValues) {
    if (
      !fields &&
      missing.length &&
      (cmd.type === 'defectReview' ? cmd.mode !== '保存' : cmd.action !== '重新打开')
    ) {
      hold({ cmd, message })
      return
    }
    const result = await app().send({ ...cmd, fields }, message)
    if (result) {
      reset((n) => n + 1)
      if (work && (cmd.type !== 'defectReview' || cmd.mode !== '保存')) app().detail(i.id)
    }
  }
  return (
    <>
      <div className="item-summary row">
        <h2 data-tip={i.title}>
          {i.id} {i.title}
        </h2>
        <Status value={i.status} />
        <IconButton small icon={I.PencilSimpleLine} label="编辑缺陷基本信息" onClick={onEdit} />
        {!full && <span className="grow" />}
        <div className="row push g4">
          {cursor === nodes.length ? (
            <IssueAction issue={i} />
          ) : (
            <IconButton
              label="提醒办理"
              icon={I.BellRinging}
              onClick={() => app().handle({ id: i.id, mode: 'remind' })}
            />
          )}
          <Donut
            size={24}
            thickness={4}
            segments={[
              { label: '进度', value: score, color: '#00b420' },
              { label: '剩余', value: 100 - score, color: '#dedfee' },
            ]}
          />
          {score}%
          <span className="muted" data-tip="工作流处理进度">
            <I.Info size={16} />
          </span>
        </div>
      </div>
      <div className="detail-flow">
        <DependencyMap
          nodes={chart}
          workflow
          selected={chart[index].id}
          onSelect={(id) => {
            app().detail(i.id, id)
            if (full) bottom.current?.scrollTo(0, 0)
          }}
        />
      </div>
      <div className="detail-bottom">
        <div className="bug-sections" ref={bottom}>
          {isBugSet(i) ? (
            <SetWork key={serial + '-' + cursor} issue={i} index={index} submit={submit} />
          ) : (
            <section className="bug-block">
              <h4 className="section-label">{step.name}</h4>
              <Row name="负责人">
                <Person id={step.owner} />
              </Row>
              <Resolution key={serial + '-' + i.status} index={index} issue={i} submit={submit} />
            </section>
          )}
          <Summary issue={i} edit={onEdit} />
          <h4 className="section-label bug-activity" ref={feed}>
            动态
          </h4>
        </div>
      </div>
      <Conversation issue={i} visible reveal={() => feed.current?.scrollIntoView({ block: 'start' })} />
      {held && (
        <MissingFields
          action={held.cmd.type === 'advance' ? held.cmd.action : held.cmd.mode}
          taskFields={missing}
          workFields={[]}
          close={() => hold(undefined)}
          proceed={(fields) => {
            hold(undefined)
            void submit(held.cmd, held.message, fields)
          }}
        />
      )}
    </>
  )
}
