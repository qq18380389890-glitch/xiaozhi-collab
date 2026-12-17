import { useState } from 'react'
import { app, useApp, useData } from '../store'
import { priorities, type Issue, type Priority } from '../domain/types'
import { verName, who } from '../domain/utils'
import { Button, Field, IconButton, MemberSelect, Modal, Select, VersionSelect } from '../components/ui'
import * as I from '../icons'

type Method = '变更负责人' | '调整优先级' | '变更版本' | '批量提醒'
const methods: Method[] = ['变更负责人', '调整优先级', '变更版本', '批量提醒']
export default function Batch({ rows, clear }: { rows: Issue[]; clear: () => void }) {
  const [mode, set] = useState<Method>()
  const [value, select] = useState(''),
    [text, edit] = useState('')
  const w = useData(),
    pending = useApp((s) => s.pending)
  const remind = mode === '批量提醒',
    version = mode === '变更版本',
    owner = mode === '变更负责人'
  const current = (r: Issue) => (owner ? r.owner : version ? r.version : r.priority)
  const valueOf = (v: string) => (owner ? who(w, v) : version ? verName(w, v) : v)
  const affected = remind ? rows : rows.filter((i) => current(i) !== value)
  const blocked =
    version &&
    (w.versions.some((v) => v.id === value && (v.lockIn || v.status === '已完成')) ||
      affected.some((i) =>
        w.versions.some((v) => v.id === i.version && (v.lockOut || v.status === '已完成')),
      ))
  const ok =
    !!(affected.length && (version || value || remind) && ((!version && !remind) || text.trim())) &&
    !blocked
  function open(m: Method) {
    set(m)
    edit(m === '批量提醒' ? '请核对本次排期，在截止日前更新工作进度。' : '')
    select(m === '调整优先级' ? 'P1' : '')
  }
  async function send() {
    const ids = affected.map((i) => i.id)
    const result = await app().send(
      remind
        ? { type: 'remind', ids, text: text.trim() }
        : {
            type: 'patch',
            ids,
            patch: owner
              ? { owner: value }
              : version
                ? { version: value }
                : { priority: value as Priority },
            reason: text.trim(),
          },
      remind ? '已记录 ' + ids.length + ' 条演示提醒' : '已更新 ' + ids.length + ' 条数据',
    )
    if (result) {
      set(undefined)
      clear()
    }
  }
  return (
    <div className="batch-bar row">
      <span>
        已选 <b className="blue">{rows.length}</b> 项
      </span>
      <span className="vline" />
      {methods.map((m) => (
        <Button key={m} variant="link" onClick={() => open(m)}>
          {m}
        </Button>
      ))}
      <IconButton label="取消选择" className="push" icon={I.X} onClick={clear} />
      {mode && (
        <Modal
          title={mode}
          onClose={() => set(undefined)}
          width={570}
          footer={
            <>
              <small className="grow secondary">影响 {affected.length} 项</small>
              <Button onClick={() => set(undefined)}>取消</Button>
              <Button disabled={!ok} busy={pending} variant="primary" onClick={send}>
                {remind ? '确认提醒' : '确认变更'}
              </Button>
            </>
          }
        >
          <div className="dialog-body col g16">
            {!remind && (
              <Field label={owner ? '新负责人' : version ? '目标版本' : '优先级'} required>
                {owner ? (
                  <MemberSelect label="新负责人" value={value} onChange={select} />
                ) : version ? (
                  <VersionSelect label="目标版本" value={value} onChange={select} />
                ) : (
                  <Select value={value} onChange={select} options={priorities} label="优先级" />
                )}
              </Field>
            )}
            {(version || remind) && (
              <Field label={remind ? '提醒内容' : '变更原因'} required>
                <textarea
                  value={text}
                  onChange={(e) => edit(e.target.value)}
                  aria-label={remind ? '提醒内容' : '变更原因'}
                  maxLength={300}
                  placeholder={remind ? '输入提醒内容' : '简要说明变更原因，保存至范围变更记录'}
                />
              </Field>
            )}
            {blocked && (
              <div className="form-alert" role="alert">
                来源或目标版本已锁定，请检查所选事项。此次变更未提交。
              </div>
            )}
            <Field label={remind ? '提醒预览' : '变更预览'}>
              <div className="batch-rows">
                {rows.map((i) => (
                  <div key={i.id} className="row">
                    <small className="muted">{i.id}</small>
                    <span className="ell grow">{i.title}</span>
                    {remind ? (
                      who(w, i.owner)
                    ) : (
                      <>
                        <span className="ell secondary">{valueOf(current(i))}</span>
                        <I.ArrowRight className="muted" />
                        <span className="ell blue">
                          {!affected.includes(i)
                            ? '无变化'
                            : !value && owner
                              ? '待选择'
                              : valueOf(value)}
                        </span>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </Field>
            {remind && (
              <small className="secondary">提醒将写入演示消息和事项动态，不会通知外部联系人。</small>
            )}
            {owner && <small className="secondary">原负责人名下尚未完成的工单将一并转交。</small>}
          </div>
        </Modal>
      )}
    </div>
  )
}
