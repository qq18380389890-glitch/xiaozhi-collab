import {
  forwardRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
  type ReactElement,
  type CSSProperties,
  type ChangeEvent,
  type ClipboardEvent,
  type InputHTMLAttributes,
} from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as Menu from '@radix-ui/react-dropdown-menu'
import * as Pop from '@radix-ui/react-popover'
import * as I from '../icons'
import type { Issue, Kind, Priority } from '../domain/types'
import { app, useApp, useData } from '../store'
import { current, ended, nextAction, person, who } from '../domain/utils'

export const cx = (...names: unknown[]) => names.filter(Boolean).join(' ')
const embedded: Record<string, string> | undefined = import.meta.env.VITE_DEMO_ICONS
export const asset = (s: string) => embedded?.[s] ?? import.meta.env.BASE_URL + s
type Btn = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'light' | 'text' | 'link' | 'danger' | 'subtle' | 'plain'
  small?: boolean
  busy?: boolean
  icon?: I.Icon
}
export const Button = forwardRef<HTMLButtonElement, Btn>(function Button(
  {
    variant = 'plain',
    small,
    busy,
    icon: Icon,
    className,
    type = 'button',
    disabled,
    children,
    ...props
  },
  ref,
) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      className={cx('btn', 'btn-' + variant, small && 'btn-sm', className)}
      {...props}
      ref={ref}
    >
      {busy ? <I.CircleNotch className="spin" size={16} /> : Icon ? <Icon size={16} /> : null}
      {children}
    </button>
  )
})
export const IconButton = forwardRef<HTMLButtonElement, Btn & { label: string; size?: number }>(
  function IconButton(
    { label, icon: Icon, size = 16, className, children, variant = 'text', ...props },
    ref,
  ) {
    return (
      <Button
        variant={variant}
        className={cx('icon-button', className)}
        aria-label={label}
        data-tip={label}
        {...props}
        ref={ref}
      >
        {Icon ? <Icon size={size} /> : children}
      </Button>
    )
  },
)
export type MenuEntry = {
  label: string
  onClick: () => void
  icon?: I.Icon
  active?: boolean
  danger?: boolean
  disabled?: boolean
}
export function Dropdown({
  children,
  items,
  align = 'start',
  side,
  width,
}: {
  children: ReactElement
  items: (MenuEntry | false | undefined | 'line')[]
  align?: 'start' | 'end' | 'center'
  side?: 'top' | 'bottom'
  width?: number
}) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger asChild>{children}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="flyout menu-content"
          align={align}
          side={side}
          sideOffset={5}
          collisionPadding={9}
          style={{ minWidth: width }}
        >
          {items.map((entry, i) =>
            !entry ? null : entry === 'line' ? (
              <Menu.Separator key={i} className="sep" />
            ) : (
              <Menu.Item
                key={i}
                disabled={entry.disabled}
                className={cx('menu-item', entry.active && 'chosen', entry.danger && 'red')}
                onSelect={entry.onClick}
              >
                {entry.icon && <entry.icon size={16} />}
                {entry.label}
                {entry.active && <I.Check weight="bold" className="push" />}
              </Menu.Item>
            ),
          )}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
export function Popover({
  children,
  content,
  align = 'start',
  open,
  onChange,
  width = 260,
  side,
  className,
}: {
  children: ReactElement
  content: ReactNode
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'end' | 'center'
  open?: boolean
  onChange?: (v: boolean) => void
  width?: number | string
  className?: string
}) {
  return (
    <Pop.Root open={open} onOpenChange={onChange}>
      <Pop.Trigger asChild>{children}</Pop.Trigger>
      <Pop.Portal>
        <Pop.Content
          className={cx('flyout popover', className)}
          side={side}
          align={align}
          sideOffset={6}
          style={{ width }}
          collisionPadding={8}
        >
          {content}
        </Pop.Content>
      </Pop.Portal>
    </Pop.Root>
  )
}
type ModalProps = {
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  onClose: () => void
  className?: string
  width?: number
  drawer?: boolean
  top?: ReactNode
  hiddenTitle?: boolean
  closeLabel?: string
}
export function Modal({
  title,
  children,
  footer,
  onClose,
  className,
  width,
  drawer,
  top,
  hiddenTitle,
  closeLabel = '关闭',
}: ModalProps) {
  return (
    <Dialog.Root
      open
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={cx('overlay', drawer && 'drawer-overlay')} />
        <Dialog.Content
          aria-describedby={undefined}
          style={width ? ({ '--dialog-width': width + 'px' } as CSSProperties) : undefined}
          className={cx('dialog', drawer && 'drawer', className)}
          onEscapeKeyDown={(event) => {
            if (event.target instanceof Element && event.target.closest('[data-escape="local"]'))
              event.preventDefault()
          }}
          onOpenAutoFocus={(e) => {
            const el = (e.target as HTMLElement).querySelector<HTMLElement>('[data-autofocus]')
            if (el) {
              e.preventDefault()
              el.focus({ preventScroll: true })
            }
          }}
        >
          {hiddenTitle ? (
            <Dialog.Title className="sr">{title}</Dialog.Title>
          ) : (
            <header className="dialog-head">
              <Dialog.Title>{title}</Dialog.Title>
              {top}
              <IconButton icon={I.X} size={21} label={closeLabel} onClick={onClose} />
            </header>
          )}
          {children}
          {footer && <footer className="dialog-foot">{footer}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function Confirm({
  title,
  children,
  onClose,
  onConfirm,
  label = '确定',
  danger = false,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  onConfirm: () => void
  label?: string
  danger?: boolean
}) {
  const pending = useApp((s) => s.pending)
  return (
    <Modal
      title={title}
      onClose={onClose}
      width={456}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button variant={danger ? 'danger' : 'primary'} busy={pending} onClick={onConfirm}>
            {label}
          </Button>
        </>
      }
    >
      <div className="dialog-body confirm-body">{children}</div>
    </Modal>
  )
}
export function Avatar({ id, size = 28, portrait }: { id: string; size?: number; portrait?: number }) {
  const data = useData(),
    member = person(data, id),
    n = portrait ?? member?.avatar ?? 8
  return (
    <span
      className="avatar"
      data-tip={member?.name}
      aria-hidden
      style={{
        width: size,
        height: size,
        backgroundPosition: (n % 3) * 50 + '% ' + Math.floor(n / 3) * 50 + '%',
      }}
    />
  )
}
export function Person({ id, size = 28 }: { id: string; size?: number }) {
  const w = useData()
  return (
    <span className="person" data-tip={who(w, id)}>
      <Avatar id={id} size={size} />
      <span className="ell">
        {who(w, id)}
        {person(w, id)?.removed ? '（已移出）' : ''}
      </span>
    </span>
  )
}
const tones: Record<string, string> = {
  已完成: 'green',
  已处理: 'green',
  关闭: 'green',
  待启动: 'orange',
  待处理: 'orange',
  打开: 'orange',
  处理中: 'blue',
  进行中: 'blue',
  缺陷处理中: 'blue',
  回归验证中: 'purple',
  暂时搁置: 'gray',
  未开始: 'gray',
  未激活: 'gray',
  逾期: 'red',
  已逾期: 'red',
  P0: 'urgent',
  P1: 'orange',
  P2: 'blue',
  P3: 'gray',
}
export function Status({ value, pill = false }: { value: string; pill?: boolean }) {
  return (
    <span className={cx('status', 'status-' + (tones[value] || 'gray'), pill && 'pill')}>{value}</span>
  )
}
export function PriorityTag({ value }: { value: Priority }) {
  return <Status value={value} />
}
export const kindIcons = {
  任务: I.ListChecks,
  缺陷: I.Bug,
  管线实例: I.FlowArrow,
  反馈: I.ClipboardText,
}
export function KindIcon({ kind }: { kind: Kind }) {
  const Icon = kindIcons[kind]
  return (
    <span className={cx('kind-icon', 'kind-' + kind)}>
      <Icon size={14} />
    </span>
  )
}
export function Search({
  value,
  set,
  placeholder = '输入搜索关键词',
  className,
  autoFocus,
}: {
  value: string
  set: (s: string) => void
  placeholder?: string
  className?: string
  autoFocus?: boolean
}) {
  return (
    <div className={cx('search-box', className)}>
      <I.MagnifyingGlass size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        maxLength={120}
        onChange={(e) => set(e.target.value)}
        data-autofocus={autoFocus || undefined}
      />
      {value && <IconButton label="清空搜索" icon={I.XCircle} onClick={() => set('')} />}
    </div>
  )
}
export { Select, MultiSelect, ComboText } from './Picker'
export { DateRange, DateField } from './Dates'
import { Select } from './Picker'

export function MemberSelect({
  value,
  onChange,
  label = '负责人',
  placeholder = '请选择',
  all,
  disabled,
  error,
}: {
  value: string
  onChange: (id: string) => void
  label?: string
  all?: string
  placeholder?: string
  disabled?: boolean
  error?: string
}) {
  const data = useData()
  return (
    <Select
      disabled={disabled}
      value={value}
      onChange={onChange}
      label={label}
      searchable
      minWidth={190}
      error={error}
      placeholder={all ? undefined : placeholder}
      options={[
        ...(all ? [{ label: all, value: '' }] : []),
        ...data.members
          .filter((m) => !m.removed || m.id === value)
          .map((m) => ({
            label: m.name,
            value: m.id,
            disabled: m.removed,
            icon: <Avatar id={m.id} size={22} />,
            keywords: m.dept + ' ' + m.group,
          })),
      ]}
    />
  )
}
export function VersionSelect({
  value,
  onChange,
  label = '所属版本',
  empty = '待规划',
}: {
  value: string
  onChange: (id: string) => void
  label?: string
  empty?: string
}) {
  const data = useData()
  return (
    <Select
      value={value}
      onChange={onChange}
      label={label}
      options={[
        { label: empty, value: '' },
        ...data.versions.map((v) => ({ label: v.name + (v.lockIn ? '（锁定）' : ''), value: v.id })),
      ]}
    />
  )
}
export function Field({
  label,
  required,
  error,
  children,
  hint,
  className,
}: {
  label: ReactNode
  required?: boolean
  error?: string
  children: ReactNode
  hint?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('field', error && 'invalid', className)}>
      <div className="field-label">
        {label}
        {required && (
          <span aria-hidden className="required">
            *
          </span>
        )}
        {hint}
      </div>
      {children}
      {error && (
        <small role="alert" className="field-error">
          {error}
        </small>
      )}
    </div>
  )
}
export function Check({
  label,
  children,
  checked,
  onChange,
  disabled,
  mixed,
}: {
  label?: string
  children?: ReactNode
  checked: boolean
  onChange: (n: boolean) => void
  disabled?: boolean
  mixed?: boolean
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = !!mixed
        }}
        aria-label={label}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {children}
    </label>
  )
}
export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx('input', className)} {...props} />
}

// Keep the suffix after a replaced selection, even when a host ignores maxlength.
export function limitedTextArea(
  maxLength: number,
  update: (value: string, caret: number) => void,
  addFiles?: (files: FileList) => void,
) {
  function fit(el: HTMLTextAreaElement, before: string, inserted: string, after: string) {
    const free = maxLength - before.length - after.length
    const keep = inserted.slice(0, Math.max(0, free)).replace(/[\uD800-\uDBFF]$/, '')
    const caret = before.length + keep.length
    const value = before + keep + after
    update(value, caret)
    app().notify('最多 ' + maxLength + ' 字，超出部分未插入', 'info')
    requestAnimationFrame(() => {
      if (document.activeElement === el && el.value === value) el.setSelectionRange(caret, caret)
    })
  }
  return {
    maxLength,
    onChange({ currentTarget: el }: ChangeEvent<HTMLTextAreaElement>) {
      const { value, selectionStart } = el
      if (value.length <= maxLength) return update(value, selectionStart)
      const end = selectionStart >= value.length - maxLength ? selectionStart : value.length
      fit(el, '', value.slice(0, end), value.slice(end))
    },
    onPaste(e: ClipboardEvent<HTMLTextAreaElement>) {
      if (addFiles && e.clipboardData.files?.length) {
        e.preventDefault()
        addFiles(e.clipboardData.files)
        return
      }
      const el = e.currentTarget
      const text = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
      const before = el.value.slice(0, el.selectionStart)
      const after = el.value.slice(el.selectionEnd)
      if (before.length + text.length + after.length <= maxLength) return
      e.preventDefault()
      fit(el, before, text, after)
    },
  }
}

export function Tabs<T extends string>({
  items,
  value,
  set,
  kind = 'line',
  label = '视图切换',
}: {
  items: readonly (T | { value: T; label: string; count?: number })[]
  value: T
  set: (v: T) => void
  kind?: 'line' | 'segment' | 'small' | 'plain'
  label?: string
}) {
  return (
    <div className={cx('tabs', 'tabs-' + kind)} role="group" aria-label={label}>
      {items.map((opt) => {
        const o = typeof opt === 'string' ? { value: opt, label: opt, count: undefined } : opt
        return (
          <button
            type="button"
            key={o.value}
            aria-pressed={o.value === value}
            onClick={() => set(o.value)}
          >
            {o.label}
            {o.count !== undefined && <span className="count">{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
export function Empty({
  title = '暂无数据',
  note,
  children,
}: {
  title?: string
  note?: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <span className={cx('empty-art', title.includes('都完成') && 'complete-art')} aria-hidden />
      <strong>{title}</strong>
      {note && <span>{note}</span>}
      {children}
    </div>
  )
}
export function Loader({ label = '加载中' }: { label?: string }) {
  return (
    <div className="loader" role="status">
      <I.CircleNotch size={22} className="spin" />
      {label}
    </div>
  )
}
export function Fold({
  open,
  toggle,
  children,
  small,
}: {
  open: boolean
  toggle: () => void
  children?: ReactNode
  small?: boolean
}) {
  return (
    <button
      type="button"
      className={cx('fold', small && 'fold-sm')}
      aria-label={!children ? (open ? '收起' : '展开') : undefined}
      aria-expanded={open}
      onClick={toggle}
    >
      {open ? (
        <I.CaretDown size={small ? 11 : 13} weight="fill" />
      ) : (
        <I.CaretRight size={small ? 11 : 13} weight="fill" />
      )}
      {children}
    </button>
  )
}
export function IssueAction({
  issue: i,
  primary = false,
  ticket,
  output,
}: {
  issue: Issue
  primary?: boolean
  ticket?: string
  output?: string
}) {
  const work = ticket ? i.tickets.find((t) => t.id === ticket) : current(i)
  const next = nextAction(i, work)
  if (ended(i) && i.kind !== '缺陷') return null
  if (i.kind === '缺陷' && i.type === '缺陷集' && i.status !== '关闭' && i.status !== '打开')
    return (
      <Button variant="link" onClick={() => app().detail(i.id)}>
        办理
      </Button>
    )
  const alt =
    work?.check && next === '通过'
      ? '不通过'
      : i.kind === '缺陷' && i.status === '回归验证中'
        ? '重新打开'
        : i.kind === '反馈' && i.status !== '暂时搁置'
          ? '暂时搁置'
          : ''
  const proceed = () => app().handle({ id: i.id, ticket, mode: next ? 'advance' : 'reopen', output })
  return (
    <div className={cx('issue-action', primary && 'primary-action')}>
      <Button small={!primary} variant={primary ? 'primary' : 'link'} onClick={proceed}>
        {next || '重新打开'}
      </Button>
      {alt && (
        <Dropdown
          items={[
            {
              label: alt,
              onClick: () =>
                app().handle({
                  id: i.id,
                  ticket,
                  mode: alt === '不通过' ? 'reject' : alt === '重新打开' ? 'reopen' : 'pause',
                }),
            },
          ]}
          align="end"
        >
          <IconButton
            label={'更多操作 ' + i.id}
            size={10}
            variant={primary ? 'primary' : 'text'}
            icon={I.CaretDown}
          />
        </Dropdown>
      )}
    </div>
  )
}
export function HoursCell({
  value,
  onSave,
  label = '工时',
  placeholder,
}: {
  value: number
  placeholder?: string
  onSave: (n: number) => Promise<boolean>
  label?: string
}) {
  const [draft, set] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  async function save() {
    if (draft === null || saving) return
    const n = Number(draft)
    if (!draft.trim() || !Number.isFinite(n) || n < 0 || n > 10000 || n % 0.5 !== 0) {
      app().notify('请输入 0 至 10000 之间的工时，最小单位 0.5 小时', 'error')
      set(null)
      return
    }
    if (n === value) {
      set(null)
      return
    }
    setSaving(true)
    if (await onSave(n)) set(null)
    setSaving(false)
  }
  return draft === null ? (
    <button
      type="button"
      aria-label={'编辑' + label}
      data-tip={'编辑' + label}
      className={cx('hours-btn', !value && 'muted')}
      onClick={() => set(String(value || ''))}
    >
      {value || placeholder || <I.PencilSimpleLine size={18} />}{' '}
      {value > 0 && <I.PencilSimple size={13} />}
    </button>
  ) : (
    <input
      autoFocus
      type="number"
      step={0.5}
      aria-label={label}
      className="input inline-numeric"
      value={draft}
      onChange={(e) => set(e.target.value)}
      onBlur={() => void save()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          e.stopPropagation()
          set(null)
        }
      }}
    />
  )
}
