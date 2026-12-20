import { useRef, useState } from 'react'
import { app, useApp, useData } from '../store'
import {
  renderReport,
  reportHint,
  reportNames,
  reportOptions,
  reportTemplates,
  tokens,
} from '../domain/versions'
import type { Config, Version } from '../domain/types'
import { Button, Confirm, cx, Dropdown, Empty, Field, IconButton, Modal, Select } from '../components/ui'
import * as I from '../icons'
import '../styles/reports.css'

const blank: Config = {
  id: '',
  name: '',
  category: '版本模版配置',
  description: '',
  options: [],
  active: true,
  required: false,
}
const symbols = [
  I.Flag,
  I.User,
  I.ArrowCounterClockwise,
  I.BookOpen,
  I.Calendar,
  I.CalendarCheck,
  I.Hourglass,
  I.Hourglass,
  I.LockSimple,
  I.LockSimple,
  I.CheckCircle,
  I.Bug,
  I.FileMagnifyingGlass,
  I.Files,
  I.ChartBar,
  I.FileMagnifyingGlass,
  I.ArrowLineDown,
  I.ArrowLineUp,
  I.Flag,
  I.Flag,
]
function TaggedText({ text }: { text: string }) {
  return (
    <>
      {text.split(tokens).map((v, k) =>
        k % 2 ? (
          <span key={k}>
            $<span className="blue">{v.slice(1, -1)}</span>$
          </span>
        ) : (
          v
        ),
      )}
    </>
  )
}

export function VersionTemplates() {
  const w = useData(),
    pending = useApp((s) => s.pending)
  const list = reportTemplates(w)
  const [active, select] = useState(''),
    [draft, write] = useState<Config>(),
    [deleting, remove] = useState<Config>()
  const [discard, confirm] = useState<{ run: () => void }>()
  const current = list.find((c) => c.id === active) ?? list[0]
  const original = list.find((c) => c.id === draft?.id) ?? blank
  const dirty = draft && (draft.name !== original.name || draft.description !== original.description)
  const name = draft?.name.trim() || ''
  const duplicate = list.some((c) => c.id !== draft?.id && c.name === name)
  const text = useRef<HTMLTextAreaElement>(null),
    paint = useRef<HTMLDivElement>(null)
  const rows = draft && !draft.id ? [draft, ...list] : list
  function guard(run: () => void) {
    if (pending) return
    if (dirty) confirm({ run })
    else run()
  }
  function move(c?: Config, editing = false) {
    guard(() => {
      select(c?.id || '')
      write(editing ? c : undefined)
    })
  }
  function insert(label: string) {
    const el = text.current
    if (!el || !draft) return
    const a = el.selectionStart,
      b = el.selectionEnd
    const token = '$' + label + '$'
    const description = el.value.slice(0, a) + token + el.value.slice(b)
    if (description.length > 2000) return app().notify('模板内容最多 2000 字', 'error')
    write({ ...draft, description })
    requestAnimationFrame(() => {
      el.focus({ preventScroll: true })
      el.setSelectionRange(a + token.length, a + token.length)
      if (b === el.value.length - token.length || a + token.length === el.value.length)
        el.scrollTop = el.scrollHeight
      if (paint.current) paint.current.scrollTop = el.scrollTop
    })
  }
  async function save() {
    if (!draft || duplicate || !name || !draft.description.trim()) return
    const result = await app().send(
      { type: 'config', value: { ...draft, name, description: draft.description.trim(), active: true } },
      draft.id ? '模板已更新' : '模板已保存',
    )
    if (result?.created) {
      select(result.created)
      write(undefined)
    }
  }
  return (
    <div className="version-templates">
      <aside className="report-list">
        <div className="between">
          <b>版本列表</b>
          <IconButton small icon={I.Plus} label="新增版本模板" onClick={() => move(blank, true)} />
        </div>
        <div className="report-index">
          {rows.map((c) => (
            <div
              key={c.id}
              className={cx('row report-item', (draft ? draft.id : current?.id) === c.id && 'active')}
            >
              <button
                type="button"
                className="row grow"
                data-tip={c.name || '未命名模板'}
                onClick={() => {
                  if (draft?.id !== c.id) move(c)
                }}
              >
                <span className="report-symbol">
                  <I.Tag size={13} weight="fill" />
                </span>
                <span className="ell">{c.name || '未命名模板'}</span>
              </button>
              {c.id && (
                <Dropdown
                  width={102}
                  items={[
                    { label: '编辑模板', onClick: () => move(c, true) },
                    { label: '删除', danger: true, onClick: () => guard(() => remove(c)) },
                  ]}
                >
                  <IconButton small icon={I.DotsThree} label={'模板操作 ' + c.name} />
                </Dropdown>
              )}
            </div>
          ))}
          {!rows.length && <span className="muted center grow">暂无版本模板</span>}
        </div>
      </aside>
      {!draft ? (
        current ? (
          <div className="report-read">
            <h4 className="break">
              {current.name}
              <IconButton
                small
                icon={I.PencilSimpleLine}
                label="编辑模板"
                onClick={() => move(current, true)}
              />
            </h4>
            <div className="break">
              <TaggedText text={current.description} />
            </div>
          </div>
        ) : (
          <Empty title="请于左侧新增模板" />
        )
      ) : (
        <div className="report-edit">
          <div className="report-body">
            <div className={cx('report-title row', duplicate && 'duplicate')}>
              <input
                aria-label="模板名称"
                placeholder="请输入模板标题"
                maxLength={120}
                value={draft.name}
                onChange={(e) => write({ ...draft, name: e.target.value })}
              />
              {draft.name && (
                <IconButton
                  icon={I.XCircle}
                  small
                  label="清空模板名称"
                  onClick={() => write({ ...draft, name: '' })}
                />
              )}
            </div>
            {duplicate && (
              <small role="alert" className="red">
                已存在相同名称
              </small>
            )}
            <div className="template-entry">
              <div className="tagged-preview" aria-hidden ref={paint}>
                <TaggedText text={draft.description} />
                {'\n'}
              </div>
              <textarea
                ref={text}
                aria-label="模板内容"
                placeholder="请输入模板内容"
                value={draft.description}
                maxLength={2000}
                onScroll={(e) => {
                  if (paint.current) paint.current.scrollTop = e.currentTarget.scrollTop
                }}
                onChange={(e) => write({ ...draft, description: e.target.value })}
              />
              <small>{draft.description.length}/2000</small>
            </div>
          </div>
          <aside className="report-variables">
            <b>版本数据</b>
            <div>
              {reportNames.map((label, index) => {
                const Symbol = symbols[index]
                return (
                  <button
                    key={label}
                    type="button"
                    className="row"
                    data-tip={reportHint[label]}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insert(label)}
                  >
                    <Symbol size={15} />
                    <span className="ell">{label}</span>
                    {reportHint[label] && <I.Info size={15} className="push" />}
                  </button>
                )
              })}
            </div>
          </aside>
          <footer className="row">
            <Button onClick={() => guard(() => write(undefined))}>取消</Button>
            <Button
              variant="primary"
              busy={pending}
              disabled={!name || !draft.description.trim() || duplicate}
              onClick={save}
            >
              保存
            </Button>
          </footer>
        </div>
      )}
      {deleting && (
        <Confirm
          title="删除模板"
          danger
          label="确定"
          onClose={() => remove(undefined)}
          onConfirm={async () => {
            if (await app().send({ type: 'config', value: deleting, remove: true }, '模板已删除')) {
              if (deleting.id === draft?.id) write(undefined)
              remove(undefined)
            }
          }}
        >
          确定要删除“{deleting.name}”吗？删除后，生成报告时将不再提供该模板。
        </Confirm>
      )}
      {discard && (
        <Confirm
          title="放弃编辑"
          label="放弃"
          onClose={() => confirm(undefined)}
          onConfirm={() => {
            const { run } = discard
            confirm(undefined)
            run()
          }}
        >
          当前模板尚未保存，确定放弃本次修改吗？
        </Confirm>
      )}
    </div>
  )
}

export function ReportPreview({ version: v, close }: { version: Version; close: () => void }) {
  const w = useData()
  const options = reportOptions(w)
  const [id, select] = useState('')
  const current = options.find((c) => c.id === id)
  const report = current ? renderReport(w, v, current.description) : ''
  const output = useRef<HTMLDivElement>(null)
  async function copy() {
    if (!report) return
    try {
      await navigator.clipboard.writeText(report)
      app().notify('报告内容已复制')
    } catch {
      if (output.current) window.getSelection()?.selectAllChildren(output.current)
      app().notify('浏览器限制自动复制，已选中报告内容，请使用复制快捷键', 'info')
    }
  }
  return (
    <Modal
      title={current ? '报告预览' : '一键生成报告'}
      width={572}
      className="report-modal version-dialog"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>关闭</Button>
          <Button variant="primary" disabled={!report} onClick={copy}>
            一键复制
          </Button>
        </>
      }
    >
      <div className="dialog-body col">
        <Field label="选择模板" required>
          <Select
            label="选择模板"
            value={id}
            onChange={select}
            options={options.map((c) => ({ value: c.id, label: c.name }))}
            disabled={!options.length}
          />
        </Field>
        <Field label="报告内容">
          <div role="region" aria-label="报告内容" className="rendered-report" ref={output}>
            {current ? (
              report
            ) : (
              <Empty title={options.length ? '请于上方选择模板' : '暂无版本模板'}>
                {!options.length && (
                  <Button
                    variant="link"
                    onClick={() => {
                      close()
                      app().go('设置', { sub: '版本模版配置' })
                    }}
                  >
                    新增版本模板
                  </Button>
                )}
              </Empty>
            )}
          </div>
        </Field>
      </div>
    </Modal>
  )
}
