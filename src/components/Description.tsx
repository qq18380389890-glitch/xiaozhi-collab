import { Fragment, useRef, useState } from 'react'
import { IconButton, cx } from './ui'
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
            .split(/(\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*)/)
            .map((s, k) =>
              k % 2 === 0 ? (
                s
              ) : s.startsWith('**') ? (
                <b key={k}>{s.slice(2, -2)}</b>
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
  placeholder = '请输入',
}: {
  value: string
  set: (value: string) => void
  label: string
  attach?: () => void
  placeholder?: string
}) {
  const input = useRef<HTMLTextAreaElement>(null)
  const [preview, show] = useState(false)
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
    if (next.length > 2000) return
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
      {preview ? (
        <Description value={value || '暂无描述'} />
      ) : (
        <textarea
          ref={input}
          aria-label={label}
          maxLength={2000}
          value={value}
          onChange={(e) => set(e.target.value)}
          placeholder={placeholder}
        />
      )}
      <div className="row g4">
        {!preview && (
          <>
            <IconButton icon={I.TextB} small label="加粗" onClick={() => format('**')} />
            <IconButton icon={I.TextItalic} small label="斜体" onClick={() => format('*')} />
            <IconButton icon={I.TextStrikethrough} small label="删除线" onClick={() => format('~~')} />
            <span className="vline" />
            <IconButton icon={I.ListNumbers} label="有序列表" small onClick={() => format('1.', true)} />
            <IconButton icon={I.ListDashes} label="无序列表" small onClick={() => format('-', true)} />
            {attach && (
              <>
                <span className="vline" />
                <IconButton icon={I.Paperclip} small label="添加附件" onClick={attach} />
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
        <small className="push muted">{value.length}/2000</small>
      </div>
    </div>
  )
}
