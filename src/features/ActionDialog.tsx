import { useState } from 'react'
import { app, useApp, useData } from '../store'
import { customFields, fieldError } from '../domain/fields'
import { MissingFields } from '../components/CustomField'
import { type Action, type Issue, type FieldValues } from '../domain/types'
import { blocking } from '../domain/relations'
import { priorTickets, runnable, afterSubmit } from '../domain/graph'
import { current, nextAction, who, needsChildren } from '../domain/utils'
import { Button, Field, Select, Input, KindIcon, Modal, Status } from '../components/ui'
import * as I from '../icons'

type Mode = NonNullable<ReturnType<typeof app>['action']>['mode']
export function ActionDialog({ issue: i, mode }: { issue: Issue; mode: Mode }) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const ticket = useApp((s) => s.action?.ticket)
  const t = ticket ? i.tickets.find((x) => x.id === ticket) : current(i)
  const output = useApp((s) => s.action?.output)
  const action: Action | undefined =
    mode === 'reject'
      ? '不通过'
      : mode === 'reopen'
        ? '重新打开'
        : mode === 'pause'
          ? '搁置'
          : nextAction(i, t)
  const remind = mode === 'remind',
    back = mode === 'reject' || mode === 'reopen'
  const hoursEnabled = !remind && (action === '通过' || action === '完成')
  const [hours, set] = useState(String(t?.actual || t?.planned || 0)),
    [note, edit] = useState(
      remind
        ? '请关注「' + i.title + '」的排期，及时更新进度。'
        : hoursEnabled
          ? (output ?? t?.output ?? '')
          : '',
    )
  const [supplement, accept] = useState<{ fields: FieldValues; ticketFields: FieldValues }>()
  const required = mode === 'advance' && (i.kind === '任务' || i.kind === '缺陷')
  const missing = required
    ? customFields(w, i.kind, undefined, i.form).filter((f) => !!fieldError(w, f, i.fields?.[f.id]))
    : []
  const workMissing =
    i.kind === '管线实例' && mode === 'advance' && hoursEnabled && t
      ? (t.outputs || []).filter((f) => !!fieldError(w, f, t.fields?.[f.id]))
      : required && t && hoursEnabled
        ? customFields(w, '工单', t).filter((f) => !!fieldError(w, f, t.fields?.[f.id]))
        : []
  const previous = t ? priorTickets(i, t) : []
  const [returnTo, target] = useState(previous[0]?.id || '')
  const upcoming =
    mode === 'reject'
      ? previous.filter((p) => p.id === returnTo)
      : hoursEnabled && t
        ? afterSubmit(i, t)
        : action === '启动'
          ? runnable(i)
          : []
  const step = upcoming[0]
  const destination = step
    ? upcoming.map((x) => x.name + ' · ' + who(w, x.owner)).join('、')
    : mode === 'reject'
      ? '当前工单重新办理'
      : action === '完成任务'
        ? '已完成'
        : action === '启动' || action === '开始'
          ? '进行中'
          : action === '提交修复'
            ? '回归验证 · ' + who(w, i.qa)
            : mode === 'reopen'
              ? '缺陷处理 · ' + who(w, i.owner)
              : hoursEnabled
                ? i.rules?.finish === false
                  ? '等待手动完成任务'
                  : i.kind + '完成'
                : action === '验证通过'
                  ? '关闭缺陷'
                  : action === '结束处理'
                    ? '已处理'
                    : action === '搁置'
                      ? '暂时搁置'
                      : i.kind === '缺陷'
                        ? '缺陷处理中'
                        : '处理中'
  const title = remind
    ? '提醒办理'
    : mode === 'reject'
      ? '审核不通过'
      : mode === 'reopen'
        ? '重新打开缺陷'
        : mode === 'pause'
          ? '暂时搁置'
          : action === '开始'
            ? '开始工单'
            : action === '启动'
              ? '启动' + i.kind
              : action === '通过'
                ? '审核通过'
                : action === '完成'
                  ? '完成' + (i.kind === '管线实例' ? '阶段' : '工单')
                  : action || '状态已更新'
  const label = remind
    ? '提醒内容'
    : back
      ? '退回原因'
      : action === '提交修复'
        ? '修复说明'
        : action === '验证通过'
          ? '验证结果'
          : hoursEnabled
            ? '工单输出'
            : '备注'
  const invalid =
    hoursEnabled &&
    (!hours.trim() || Number(hours) % 0.5 !== 0 || Number(hours) < 0 || Number(hours) > 10000)
  const children = w.items.filter((x) => x.parent === i.id && x.status !== '已完成')
  const waiting = mode === 'advance' && action === '启动' ? blocking(w, i) : []
  const blocked =
    needsChildren(i) &&
    ((hoursEnabled && !step && i.rules?.finish !== false) || action === '完成任务') &&
    children.length > 0
  const close = () => app().handle()
  async function submit() {
    if (blocked || invalid || pending) return
    if (!remind && !action) {
      close()
      return
    }
    const done = await app().send(
      remind
        ? { type: 'remind', ids: [i.id], text: note.trim() }
        : {
            type: 'advance',
            id: i.id,
            action: action!,
            ticket,
            returnTo: mode === 'reject' && returnTo ? returnTo : undefined,
            forceStart: !!waiting.length,
            ...supplement,
            note: note.trim(),
            hours: hoursEnabled ? Number(hours) : undefined,
          },
      remind ? '提醒已记录到演示消息' : title + '成功',
    )
    if (done) {
      close()
      const updated = done.workspace.items.find((x) => x.id === i.id)
      if (app().route.id === i.id && updated) app().detail(i.id, current(updated)?.id)
    }
  }
  if (!supplement && (missing.length || workMissing.length) && action && !blocked)
    return (
      <MissingFields
        action={action}
        taskFields={missing}
        workFields={workMissing}
        close={close}
        proceed={(fields, ticketFields) => accept({ fields, ticketFields })}
      />
    )
  if (waiting.length)
    return (
      <Modal
        title="任务启动提示"
        onClose={close}
        width={480}
        className="task-prompt"
        footer={
          <>
            <Button className="red" onClick={submit} busy={pending}>
              仍要启动
            </Button>
            <span className="grow" />
            <Button variant="primary" onClick={close}>
              好的
            </Button>
          </>
        }
      >
        <div className="dialog-body">
          此任务存在以下未完成的前置任务，请先前往完成：
          <div className="col g4">
            {waiting.map((x) => (
              <button
                className="break"
                key={x.id}
                onClick={() => {
                  close()
                  app().detail(x.id)
                }}
              >
                · {x.id} {x.title}
              </button>
            ))}
          </div>
        </div>
      </Modal>
    )
  return (
    <Modal
      title={title}
      onClose={close}
      width={490}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button
            variant={back ? 'danger' : 'primary'}
            onClick={submit}
            busy={pending}
            disabled={blocked || invalid || ((back || remind) && !note.trim())}
          >
            {remind ? '确认提醒' : back ? '确认退回' : '确定'}
          </Button>
        </>
      }
    >
      <div className="dialog-body col g16">
        <div className="action-summary col g12">
          <div className="row">
            <KindIcon kind={i.kind} />
            <strong className="ell">
              {i.id} {i.title}
            </strong>
            <Status value={i.status} />
          </div>
          <div className="row wrap secondary">
            {remind ? (
              '接收人 · ' + who(w, t?.owner || (i.status === '回归验证中' ? i.qa : i.owner))
            ) : (
              <>
                {t?.name || i.status}
                <I.ArrowRight />
                <span className="blue">{destination}</span>
              </>
            )}
          </div>
        </div>
        {mode === 'reject' && previous.length > 1 && (
          <Field label="打回至" required>
            <Select
              label="打回至"
              value={returnTo}
              onChange={target}
              options={previous.map((x) => ({ value: x.id, label: x.name + ' · ' + who(w, x.owner) }))}
            />
          </Field>
        )}
        {blocked && (
          <div className="form-alert" role="alert">
            还有 {children.length} 个子任务未完成，请先处理子任务。
            <div className="col">
              {children.map((x) => (
                <button
                  className="link ell"
                  key={x.id}
                  onClick={() => {
                    close()
                    app().detail(x.id)
                  }}
                >
                  {x.id} {x.title}
                </button>
              ))}
            </div>
          </div>
        )}
        {hoursEnabled && (
          <Field
            label="本工单实际工时（小时）"
            required
            error={invalid ? '请输入 0 至 10000 之间的值，最小单位 0.5 小时' : undefined}
          >
            <Input
              type="number"
              step={0.5}
              min={0}
              value={hours}
              onChange={(e) => set(e.target.value)}
              aria-label="本工单实际工时"
            />
          </Field>
        )}
        <Field label={label} required={back || remind}>
          <textarea
            aria-label={label}
            placeholder={back ? '请说明需要修正的问题' : '请输入'}
            maxLength={2000}
            value={note}
            data-autofocus
            onChange={(e) => edit(e.target.value)}
          />
        </Field>
        {remind && <small className="secondary">仅写入演示消息与动态，不会向外部发送通知。</small>}
      </div>
    </Modal>
  )
}
