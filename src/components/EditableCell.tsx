import { useRef, useState, type ReactNode, type RefObject } from 'react'
import * as Pop from '@radix-ui/react-popover'
import { app, useData } from '../store'
import {
  type Config,
  type Issue,
  type Ticket,
  type Attachment,
  type FieldKind,
  type Command,
  type Workspace,
  priorities,
} from '../domain/types'
import { asList, displayField, fieldError, spec } from '../domain/fields'
import { who } from '../domain/utils'
import { Avatar, Button, Check, Modal, Select, cx } from './ui'
import { VersionReason } from './VersionReason'
import { CustomInput } from './CustomField'
import { Editor } from './Description'
import { useDraftFiles, Uploader } from './Files'
import * as I from '../icons'

type Edit = {
  f: Config
  value: string
  command: (value: string, files?: Attachment[]) => Command
  custom?: boolean
  hours?: boolean
  version?: boolean
}
type Row = { i: Issue; t?: Ticket }
function fieldFor(w: Workspace, { i, t }: Row, key: string, name: string): Edit | undefined {
  const base = (kind: FieldKind, options: readonly string[] = []): Config => ({
    category: '字段管理',
    field: { target: '任务', kind },
    name,
    id: key,
    options: [...options],
    required: true,
    active: true,
    description: '',
  })
  const patch = (key: string, v: string | number | boolean, files?: Attachment[]): Command => ({
    type: 'patch',
    ids: [i.id],
    patch: { [key]: v, ...(files ? { attachments: files } : {}) },
  })
  const related = (key: string, v: string | number): Command =>
    t ? { type: 'ticket', id: i.id, ticket: t.id, patch: { [key]: v } } : patch(key, v)
  const row = t || i
  if (key.startsWith('field_')) {
    const def = [...w.configs, ...(i.form || [])].find((f) => f.id === key.slice(6) && f.active)
    if (!def || spec(def).kind === '说明') return
    const work = spec(def).target === '工单'
    if (work && !t) return
    const source = work ? t : i
    const f = t?.requiredFields?.includes(def.id) ? { ...def, required: true } : def
    return {
      f,
      custom: true,
      value: source?.fields?.[def.id] || '',
      command: (v, files) => {
        const fields = { ...source?.fields, [def.id]: v }
        return work && t
          ? { type: 'ticket', id: i.id, ticket: t.id, patch: { fields } }
          : { type: 'patch', ids: [i.id], patch: { fields, ...(files ? { attachments: files } : {}) } }
      },
    }
  }
  switch (key) {
    case 'name':
      return {
        f: base('单行文本'),
        value: t?.name || i.title,
        command: (v) => related(t ? 'name' : 'title', v),
      }
    case 'owner':
    case 'bugOwner':
      return { f: base('人员单选'), value: row.owner, command: (v) => related('owner', v) }
    case 'validator':
    case '跟进QA':
    case 'qa':
      return { f: base('人员单选'), value: i.qa, command: (v) => patch('qa', v) }
    case '责任PM':
    case 'pm':
      return { f: base('人员单选'), value: i.pm, command: (v) => patch('pm', v) }
    case 'version':
      return { version: true, f: base('单选'), value: i.version, command: (v) => patch('version', v) }
    case 'priority':
      return { f: base('单选', priorities), value: i.priority, command: (v) => patch('priority', v) }
    case 'severity':
      return {
        f: base('单选', ['致命', '严重', '一般', '轻微']),
        value: i.severity || '',
        command: (v) => patch('severity', v),
      }
    case 'frequency':
      return {
        f: base('单选', ['必定复现', '经常出现', '偶现', '无法复现']),
        value: i.frequency || '',
        command: (v) => patch('frequency', v),
      }
    case '描述':
      return {
        f: base('富文本'),
        value: i.description,
        command: (v, files) => patch('description', v, files),
      }
    case '关注人':
      return {
        f: { ...base('CheckBox'), required: false },
        value: i.following ? '1' : '0',
        command: (v) => patch('following', v === '1'),
      }
    case 'actual':
    case 'planned':
      return {
        f: base('数字'),
        hours: true,
        value: String(row[key]),
        command: (v) => related(key, Number(v)),
      }
    case '计划排期':
    case 'plan':
      return {
        f: base('日期区间'),
        value: row.unscheduled ? '' : row.start + '|' + row.end,
        command: (v) => {
          const [start, end] = v.split('|')
          return t
            ? { type: 'ticket', id: i.id, ticket: t.id, patch: { start, end } }
            : { type: 'patch', ids: [i.id], patch: { start, end } }
        },
      }
  }
}

function RichEdit({
  edit,
  row,
  close,
  save,
}: {
  edit: Edit
  row: Row
  close: () => void
  save: (v: string, files?: Attachment[]) => Promise<boolean>
}) {
  const [value, set] = useState(edit.value)
  const picker = useRef<HTMLInputElement>(null)
  const files = useDraftFiles(row.i.attachments)
  const withFiles = !row.t || spec(edit.f).target !== '工单'
  return (
    <Modal
      width={426}
      className="rich-popup"
      title="富文本弹窗"
      onClose={close}
      footer={
        <>
          <Button small onClick={close}>
            取消
          </Button>
          <Button
            small
            variant="primary"
            disabled={!!files.progress || (edit.f.required && !value.trim())}
            onClick={async () => {
              if (await save(value, withFiles ? files.files : undefined)) files.commit()
            }}
          >
            确定
          </Button>
        </>
      }
    >
      <div className="dialog-body">
        {withFiles && (
          <div className="rich-upload">
            <Uploader draft={files} picker={picker} onDirty={() => {}} />
          </div>
        )}
        <Editor label={edit.f.name} value={value} set={set} attach={withFiles ? picker : undefined} />
      </div>
    </Modal>
  )
}
function CellSurface({
  edit,
  label,
  anchor,
  close,
  commit,
}: {
  edit: Edit
  label: string
  anchor: RefObject<HTMLDivElement | null>
  close: () => void
  commit: (v: string) => Promise<boolean>
}) {
  const w = useData(),
    [draft, write] = useState(edit.value)
  const kind = spec(edit.f).kind
  const typing = kind === '数字' || kind === '单行文本'
  const multi = kind === '多选' || kind === '人员多选'
  const box = useRef<HTMLTextAreaElement>(null)
  const finished = useRef(false)
  function accept(raw = draft) {
    if (finished.current) return
    finished.current = true
    void commit(raw)
  }
  function cancel() {
    finished.current = true
    close()
  }
  const done = (canceled: boolean) => (canceled || !multi ? cancel() : accept())
  return (
    <Pop.Root
      open
      onOpenChange={(open) => {
        if (!open && !finished.current) {
          if (typing || multi) accept()
          else cancel()
        }
      }}
    >
      <Pop.Anchor virtualRef={anchor} />
      <Pop.Portal>
        <Pop.Content
          className="cell-surface"
          aria-label={'编辑' + label}
          align="start"
          sideOffset={-40}
          collisionPadding={6}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            if (typing) {
              box.current?.focus({ preventScroll: true })
              box.current?.select()
            }
          }}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => {
            e.preventDefault()
            cancel()
          }}
          onFocusOutside={(e) => {
            if (!typing) e.preventDefault()
          }}
          onPointerDownOutside={(e) => {
            if ((e.target as Element)?.closest('.inline-menu,.cal-panel')) e.preventDefault()
          }}
        >
          {typing ? (
            <textarea
              aria-label={label}
              rows={1}
              ref={box}
              inputMode={kind === '数字' ? 'decimal' : 'text'}
              maxLength={edit.f.id === 'name' ? 120 : kind === '数字' ? 16 : 260}
              value={draft}
              onChange={(e) => {
                const el = e.target
                write(el.value.replace(/[\r\n]+/g, ' '))
                el.style.height = '40px'
                el.style.height = Math.min(800, el.scrollHeight + 2) + 'px'
              }}
              onBlur={() => accept()}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Enter') {
                  e.preventDefault()
                  accept()
                }
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  cancel()
                }
              }}
            />
          ) : edit.version ? (
            <Select
              inline
              label={label}
              value={draft}
              onChange={accept}
              onDismiss={cancel}
              options={[
                { value: '', label: '待规划' },
                ...w.versions.map((v) => ({
                  label: v.name + (v.lockIn ? '（锁定）' : ''),
                  value: v.id,
                })),
              ]}
            />
          ) : (
            <CustomInput
              field={edit.f}
              label={label}
              value={draft}
              inline
              dismiss={done}
              set={(v) => (multi ? write(v) : accept(v))}
            />
          )}
        </Pop.Content>
      </Pop.Portal>
    </Pop.Root>
  )
}
function Display({ edit, children }: { edit: Edit; children: ReactNode }) {
  const w = useData()
  const { f, value } = edit
  const k = spec(f).kind
  if (!edit.custom) return children
  if (k.includes('选')) {
    const people = k.startsWith('人员'),
      entries = k.endsWith('多选') ? asList(value) : value ? [value] : []
    return !entries.length ? (
      ''
    ) : (
      <span className={cx('tag-strip', people && 'people-tags')} data-tip={displayField(w, f, value)}>
        <span className="sr">{displayField(w, f, value)}</span>
        {entries.slice(0, people ? 1 : 2).map((entry) => (
          <span className="cell-tag" key={entry} aria-hidden="true">
            {people && <Avatar id={entry} size={22} />}
            <span className="ell">{people ? who(w, entry) : entry}</span>
          </span>
        ))}
        {entries.length > 1 && (
          <>
            <span aria-hidden="true" className="chip all-count">
              +{entries.length}
            </span>
            <span aria-hidden="true" className="chip remaining-count">
              +{entries.length - 1}
            </span>
            {!people && entries.length > 2 && (
              <span aria-hidden="true" className="chip wide-count">
                +{entries.length - 2}
              </span>
            )}
          </>
        )}
      </span>
    )
  }
  const text = displayField(w, f, value)
  return (
    <span className="ell" data-tip={text}>
      {text}
    </span>
  )
}
export function EditableCell({
  row,
  column,
  title,
  children,
}: {
  row: Row
  column: string
  title: string
  children: ReactNode
}) {
  const w = useData()
  const [editing, open] = useState(false),
    [target, moving] = useState<string>()
  const anchor = useRef<HTMLDivElement>(null)
  const edit = fieldFor(w, row, column, title)
  if (!edit) return <>{children}</>
  const { f, value } = edit
  const kind = spec(f).kind,
    label = title + ' ' + (row.t?.id || row.i.id)
  const check = kind === 'CheckBox',
    rich = kind === '富文本',
    select = kind.includes('选') || kind.startsWith('日期')
  const close = () => open(false)
  async function commit(raw: string, files?: Attachment[]) {
    const v = kind === '单行文本' || kind === '数字' || rich ? raw.trim() : raw
    if (v === value && (!files || JSON.stringify(files) === JSON.stringify(row.i.attachments))) {
      close()
      return true
    }
    if (edit!.version) {
      close()
      moving(v)
      return true
    }
    const error = edit!.hours
      ? !v || !Number.isFinite(+v) || +v < 0 || +v > 10000 || +v % 0.5 !== 0
        ? '工时请按 0.5 小时填写'
        : ''
      : fieldError(w, f, v)
    if (error) {
      app().notify(error, 'error')
      if (!rich) close()
      return false
    }
    const ok = !!(await app().send(edit!.command(v, files), title + '已更新'))
    if (ok || !rich) close()
    return ok
  }
  const ensureVisible = () => {
    const el = anchor.current,
      box = el?.closest<HTMLElement>('.grid-box')
    if (!el || !box) return
    // A narrow window unpins the name column while keeping the header sticky vertically.
    const column = el.closest('.freeze-start')
    if (column && getComputedStyle(column).position === 'sticky') return
    const left = Array.from(box.querySelectorAll(':scope > table > thead .freeze-start'))
      .filter((th) => getComputedStyle(th).left !== 'auto')
      .at(-1)
    const leading = left?.getBoundingClientRect().right ?? box.getBoundingClientRect().left
    const trailing =
      box.querySelector(':scope > table > thead .freeze-end')?.getBoundingClientRect().left ??
      box.getBoundingClientRect().right
    const edge = el.getBoundingClientRect()
    if (edge.right > trailing) box.scrollLeft += Math.ceil(edge.right - trailing)
    else if (edge.left < leading && edge.width <= trailing - leading)
      box.scrollLeft -= Math.ceil(leading - edge.left)
  }
  const reveal = () => {
    if (!editing && !check) {
      ensureVisible()
      open(true)
    }
  }
  return (
    <div
      className={cx('edit-target', editing && 'editing', check && 'check-cell')}
      ref={anchor}
      data-edit
      onFocus={(e) => {
        if (e.currentTarget.contains(e.target) && e.target.matches(':focus-visible')) ensureVisible()
      }}
      onMouseDown={(e) => {
        if (
          !e.defaultPrevented &&
          e.currentTarget.contains(e.target as Node) &&
          !(e.target as Element).closest('button,input,label')
        )
          anchor.current?.focus({ preventScroll: true })
      }}
      onDoubleClick={(e) => {
        if (
          e.currentTarget.contains(e.target as Node) &&
          !(e.target as Element).closest('button,input,label')
        )
          reveal()
      }}
      onKeyDown={(e) => {
        if (e.currentTarget === e.target && (e.key === 'Enter' || e.key === 'F2')) {
          e.preventDefault()
          reveal()
        }
      }}
      onCopy={(e) => {
        if (e.target === anchor.current && !window.getSelection()?.toString()) {
          e.preventDefault()
          e.clipboardData.setData('text/plain', displayField(w, f, value))
        }
      }}
      tabIndex={-1}
    >
      {check ? (
        <Check
          label={'编辑' + label}
          checked={value === '1'}
          onChange={(checked) => void commit(checked ? '1' : '0')}
        />
      ) : (
        <>
          <div className="edit-display">
            <Display edit={edit}>{children}</Display>
          </div>
          <button
            type="button"
            className="edit-affordance"
            aria-label={'编辑' + label}
            data-tip={'编辑' + title}
            onClick={reveal}
          >
            {select ? <I.CaretDown size={10} weight="fill" /> : <I.PencilSimpleLine size={15} />}
          </button>
        </>
      )}
      {editing &&
        (rich ? (
          <RichEdit key={label} edit={edit} row={row} close={close} save={commit} />
        ) : (
          <CellSurface edit={edit} label={label} anchor={anchor} close={close} commit={commit} />
        ))}
      {target !== undefined && (
        <VersionReason issue={row.i} target={target} close={() => moving(undefined)} />
      )}
    </div>
  )
}
