import { useState } from 'react'
import { app, useApp, useData } from '../store'
import { dateUnits, type Version } from '../domain/types'
import { addDays, today } from '../domain/utils'
import { invalidVersion } from '../domain/versions'
import { Button, ComboText, DateRange, Field, MemberSelect, Modal, Select } from '../components/ui'
import * as I from '../icons'
const schedule = [
  ['lockInAt', '锁定任务移入时间', '到达设定时间后将限制任务和缺陷移入，移入统计从首次锁定开始。'],
  ['lockOutAt', '锁定任务移出时间', '到达设定时间后将限制任务和缺陷移出，移出统计从首次锁定开始。'],
  [
    'sealAt',
    '封版时间',
    '到达设定时间后记录任务快照、锁定范围，并切换到封版后提交分支。留空时可手动封版。',
  ],
] as const

export function VersionEditor({
  initial,
  nodesOnly,
  close,
  open,
}: {
  initial?: Version
  nodesOnly?: boolean
  close: () => void
  open?: (id: string) => void
}) {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const branches = Array.from(
    new Set([
      'Weekly',
      'Milestone',
      'Release',
      ...w.versions.flatMap((v) => [v.branch, v.afterBranch || '']),
      ...w.configs.filter((c) => c.category === '版本模版配置' && c.active).flatMap((c) => c.options),
    ]),
  ).filter(Boolean)
  const [v, change] = useState<Version>(
    initial || {
      id: '',
      name: '',
      milestone: '',
      start: today(),
      end: addDays(13),
      freeze: addDays(13),
      branch: 'Weekly',
      afterBranch: 'Milestone',
      owner: '',
      description: '',
      lockIn: false,
      lockOut: false,
      status: '未开始',
    },
  )
  const [status, select] = useState<Version['status'] | ''>(initial?.status || '')
  const update = (patch: Partial<Version>) => change({ ...v, ...patch })
  const complete = initial?.status === '已完成'
  const invalid =
    invalidVersion(v) ||
    (w.versions.some((item) => item.id !== v.id && item.name === v.name.trim()) ? '已有同名版本' : '')
  const modified = JSON.stringify(initial) !== JSON.stringify(v)
  const error = (!v.name.trim() || !v.owner || !status) && !initial ? '' : invalid
  const canSave = modified && status && !invalid
  async function save() {
    if (!canSave) return
    const result = await app().send(
      {
        type: 'version',
        value: {
          ...v,
          name: v.name.trim(),
          milestone: v.milestone.trim(),
          branch: v.branch.trim(),
          afterBranch: v.afterBranch?.trim() || undefined,
        },
      },
      nodesOnly ? '关键节点已更新' : '版本已保存',
    )
    if (result) {
      if (!initial && result.created) open?.(result.created)
      close()
    }
  }
  return (
    <Modal
      title={nodesOnly ? '编辑关键节点' : initial ? '编辑版本' : '新建版本'}
      width={480}
      className="version-dialog version-editor"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>取消</Button>
          <Button variant="primary" disabled={!canSave} busy={pending} onClick={save}>
            确认
          </Button>
        </>
      }
    >
      <div className="dialog-body col">
        {!nodesOnly && (
          <>
            <Field label="版本名称" required>
              <ComboText
                autoFocus
                label="版本名称"
                options={Array.from(new Set(w.versions.map((x) => x.name + ' · 新迭代'))).filter(
                  (n) => n.length <= 40,
                )}
                placeholder="请输入"
                value={v.name}
                set={(name) => update({ name })}
              />
            </Field>
            <Field label="负责人" required>
              <MemberSelect value={v.owner} onChange={(owner) => update({ owner })} />
            </Field>
            <Field label="版本状态" required>
              <Select
                label="版本状态"
                value={status}
                options={complete ? ['已完成'] : ['未开始', '进行中']}
                disabled={complete}
                onChange={(s) => {
                  select(s)
                  if (s) update({ status: s })
                }}
              />
            </Field>
            <Field label="关联里程碑">
              <ComboText
                label="关联里程碑"
                placeholder="请选择"
                value={v.milestone}
                maxLength={120}
                options={Array.from(new Set(w.versions.map((x) => x.milestone))).filter(Boolean)}
                set={(milestone) => update({ milestone })}
              />
            </Field>
          </>
        )}
        <Field label="预计开始时间" required>
          <DateRange
            disabled={complete}
            label="计划周期"
            start={v.start}
            end={v.end}
            set={(start, end) => update({ start, end, freeze: v.sealAt?.slice(0, 10) || end })}
          />
        </Field>
        {schedule.map(([key, label, note]) => (
          <Field
            key={key}
            label={label}
            hint={
              <button aria-label={label + '说明'} className="muted center" data-tip={note}>
                <I.Info size={16} />
              </button>
            }
          >
            <DateRange
              label={label}
              single
              clearable
              unit={dateUnits[2]}
              start={v[key] || ''}
              end=""
              disabled={complete || (key === 'sealAt' && !!v.frozen)}
              set={(value) =>
                update({
                  [key]: value || undefined,
                  ...(key === 'sealAt' ? { freeze: value.slice(0, 10) || v.end } : {}),
                })
              }
            />
          </Field>
        ))}
        {!nodesOnly && (
          <>
            <div className="branch-fields col">
              <Field label="封版前提交分支">
                <ComboText
                  label="封版前提交分支"
                  placeholder="请选择"
                  options={branches}
                  value={v.branch}
                  maxLength={40}
                  set={(branch) => update({ branch })}
                />
              </Field>
              <Field label="封版后提交分支">
                <ComboText
                  label="封版后提交分支"
                  placeholder="请选择"
                  options={branches}
                  value={v.afterBranch ?? 'Release'}
                  maxLength={40}
                  set={(afterBranch) => update({ afterBranch })}
                />
              </Field>
            </div>
            <Field label="版本描述">
              <textarea
                aria-label="版本描述"
                maxLength={1000}
                placeholder="请填写"
                value={v.description}
                onChange={(e) => update({ description: e.target.value })}
              />
            </Field>
          </>
        )}
        {error && (
          <div className="form-alert" role="alert">
            {error}
          </div>
        )}
      </div>
    </Modal>
  )
}
