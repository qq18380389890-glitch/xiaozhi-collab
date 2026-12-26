import { Fragment, useRef, useState, type ReactNode, type RefObject } from 'react'
import { app, useApp } from '../store'
import { accept } from '../domain/attachments'
import { descriptionLimit, type Issue } from '../domain/types'
import { FileList, FileTiles, useDraftFiles } from './Files'
import { IconButton, cx, Button, limitedTextArea } from './ui'
import * as I from '../icons'
export function Description({ value }: { value: string }) {
  // A deliberately small Markdown subset rendered as text nodes, without injecting HTML.
  return (
    <div className="rich-copy break">
      {value.split('\n').map((line, j) => (
        <Fragment key={j}>
          {j > 0 && '\n'}
          {line
            .replace(/^- /, '• ')
            .split(/(\*\*[^*]+\*\*|~~[^~]+~~|\+\+[^+]+\+\+|\*[^*]+\*)/)
            .map((s, k) =>
              k % 2 === 0 ? (
                s
              ) : s.startsWith('**') ? (
                <b key={k}>{s.slice(2, -2)}</b>
              ) : s.startsWith('++') ? (
                <u key={k}>{s.slice(2, -2)}</u>
              ) : s.startsWith('~~') ? (
                <s key={k}>{s.slice(2, -2)}</s>
              ) : (
                <i key={k}>{s.slice(1, -1)}</i>
              ),
            )}
        </Fragment>
      ))}
    </div>
  )
}
export function Editor({
  value,
  set,
  label,
  attach,
  actions,
  previewFiles,
  underline = false,
  placeholder = '请输入',
}: {
  value: string
  set: (value: string) => void
  label: string
  attach?: RefObject<HTMLInputElement | null>
  actions?: ReactNode
  previewFiles?: ReactNode
  underline?: boolean
  placeholder?: string
}) {
  const input = useRef<HTMLTextAreaElement>(null)
  const [preview, show] = useState(false)
  function pick(images = false) {
    if (!attach?.current) return
    const field = attach.current
    field.accept = images ? 'image/png,image/jpeg,image/webp' : accept
    field.click()
  }
  function format(marker: string, list = false) {
    const el = input.current
    if (!el) return
    const a = el.selectionStart,
      b = el.selectionEnd,
      part = value.slice(a, b) || '文字'
    const start = list ? value.lastIndexOf('\n', a - 1) + 1 : a
    const content = list
      ? (value.slice(start, b) || '内容')
          .split('\n')
          .map((l, k) => (marker === '1.' ? k + 1 + '.' : marker) + ' ' + l)
          .join('\n')
      : marker + part + marker
    const next = value.slice(0, start) + content + value.slice(b)
    if (next.length > descriptionLimit)
      return app().notify('格式化后超出 ' + descriptionLimit + ' 字，请减少内容', 'info')
    set(next)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(
        list ? start + content.length : start + marker.length,
        list ? start + content.length : start + marker.length + part.length,
      )
    })
  }
  return (
    <div className={cx('rich-editor', preview && 'preview')}>
      <div className="editor-writing">
        {previewFiles}
        {preview ? (
          <Description value={value || '暂无描述'} />
        ) : (
          <textarea
            ref={input}
            rows={Math.min(12, Math.max(3, Math.ceil(value.length / 56) + value.split('\n').length - 1))}
            aria-label={label}
            {...limitedTextArea(descriptionLimit, set)}
            value={value}
            placeholder={placeholder}
          />
        )}
      </div>
      <small className="muted editor-count">
        {value.length}/{descriptionLimit}
      </small>
      <div className="row g4">
        {!preview && (
          <>
            <IconButton icon={I.TextB} small label="加粗" onClick={() => format('**')} />
            <IconButton icon={I.TextItalic} small label="斜体" onClick={() => format('*')} />
            {underline ? (
              <IconButton icon={I.TextUnderline} small label="下划线" onClick={() => format('++')} />
            ) : (
              <IconButton icon={I.TextStrikethrough} small label="删除线" onClick={() => format('~~')} />
            )}
            <span className="vline" />
            <IconButton icon={I.ListNumbers} label="有序列表" small onClick={() => format('1.', true)} />
            <IconButton icon={I.ListDashes} label="无序列表" small onClick={() => format('-', true)} />
            {attach && (
              <>
                <span className="vline" />
                <IconButton icon={I.ImageSquare} small label="添加图片" onClick={() => pick(true)} />
                <IconButton icon={I.Paperclip} small label="添加附件" onClick={() => pick()} />
              </>
            )}
          </>
        )}
        <IconButton
          icon={preview ? I.PencilSimple : I.Eye}
          small
          label={preview ? '继续编辑' : '预览描述'}
          onClick={() => show(!preview)}
        />
        {actions && <div className="row push g12">{actions}</div>}
      </div>
    </div>
  )
}
function DescriptionDraft({ issue, close }: { issue: Issue; close: () => void }) {
  const [value, set] = useState(issue.description)
  const pending = useApp((s) => s.pending)
  const picker = useRef<HTMLInputElement>(null)
  const draft = useDraftFiles(issue.attachments)
  async function save() {
    const result = await app().send(
      { type: 'patch', ids: [issue.id], patch: { description: value.trim(), attachments: draft.files } },
      issue.kind + '描述已更新',
    )
    if (result) {
      draft.commit()
      close()
    }
  }
  return (
    <div className="description-draft">
      <input
        ref={picker}
        className="sr"
        tabIndex={-1}
        aria-label="选择描述附件"
        type="file"
        multiple
        accept={accept}
        onChange={(e) => {
          if (e.currentTarget.files) void draft.add(Array.from(e.currentTarget.files))
          e.currentTarget.value = ''
        }}
      />
      <Editor
        label={'编辑' + issue.kind + '描述'}
        value={value}
        set={set}
        attach={picker}
        actions={
          <>
            <Button small disabled={pending} onClick={close}>
              取消
            </Button>
            <Button
              small
              busy={pending}
              variant="primary"
              disabled={!!draft.progress || !value.trim()}
              onClick={save}
            >
              确定
            </Button>
          </>
        }
        previewFiles={
          draft.files.length ? (
            <div className="description-files">
              <FileList
                files={draft.files.filter((f) => !f.mime.startsWith('image/'))}
                remove={draft.progress ? undefined : draft.remove}
              />
              <FileTiles
                editing
                files={draft.files.filter((f) => f.mime.startsWith('image/'))}
                remove={draft.progress ? undefined : draft.remove}
              />
            </div>
          ) : null
        }
      />
      {draft.progress && <progress max="100" value={draft.progress.n} />}
      {draft.error && (
        <small className="red break" role="alert">
          {draft.error}
        </small>
      )}
      {!value.trim() && (
        <small role="alert" className="red">
          请填写{issue.kind}描述
        </small>
      )}
    </div>
  )
}
export function DescriptionField({ issue }: { issue: Issue }) {
  const [editing, edit] = useState(false)
  if (editing) return <DescriptionDraft issue={issue} close={() => edit(false)} />
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={'编辑' + issue.kind + '描述'}
      className="description-field"
      onClick={() => edit(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          edit(true)
        }
      }}
    >
      {issue.description ? (
        <Description value={issue.description} />
      ) : (
        <span className="muted">暂无内容</span>
      )}
    </div>
  )
}
