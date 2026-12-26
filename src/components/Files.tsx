import { useEffect, useLayoutEffect, useRef, useState, type RefObject, type CSSProperties } from 'react'
import { fileMark, formats, attachmentLimit } from '../domain/attachments'
import type { Attachment } from '../domain/types'
import { formatSize } from '../domain/utils'
import { accept, download, getFile, removeFile, saveFile, validateFile } from '../services/files'
import { Button, Empty, IconButton, Loader, Modal, cx } from './ui'
import * as I from '../icons'

export function FilePreview({ file, onClose }: { file: Attachment; onClose: () => void }) {
  const [url, setUrl] = useState(''),
    [error, setError] = useState(''),
    [plain, text] = useState('')
  useEffect(() => {
    let canceled = false,
      link = ''
    async function read() {
      const blob = await getFile(file.id)
      if (canceled) return
      if (!blob) throw new Error('本机没有该文件，请在添加附件的浏览器中查看。')
      link = URL.createObjectURL(blob)
      if (file.mime.startsWith('text/')) {
        const value = await blob.slice(0, 102400).text()
        if (canceled) return
        text(value + (blob.size > 102400 ? '\n\n预览仅展示前 100 KB，请下载查看完整内容。' : ''))
      }
      setUrl(link)
    }
    void read().catch((e) => {
      if (!canceled) setError(e instanceof Error ? e.message : '文件读取失败')
    })
    return () => {
      canceled = true
      if (link) URL.revokeObjectURL(link)
    }
  }, [file])
  return (
    <Modal
      width={880}
      title={<span className="ell">{file.name}</span>}
      onClose={onClose}
      footer={
        <>
          <small className="grow secondary">
            {formatSize(file.bytes)} · {file.id.startsWith('sample-') ? '示例附件' : '本机附件'}
          </small>
          <Button onClick={onClose}>关闭</Button>
          <Button
            variant="primary"
            icon={I.DownloadSimple}
            disabled={!url}
            onClick={() => download(url, file.name)}
          >
            下载
          </Button>
        </>
      }
    >
      <div className="preview-file">
        {error ? (
          <Empty title="暂时无法预览" note={error} />
        ) : !url ? (
          <Loader label="正在读取文件…" />
        ) : file.mime.startsWith('image/') ? (
          <img alt={file.name} src={url} onError={() => setError('图片解码失败，可下载后核对格式。')} />
        ) : file.mime.startsWith('video/') ? (
          <video
            controls
            playsInline
            aria-label={file.name}
            src={url}
            onError={() => setError('此浏览器无法播放该视频，可下载后查看。')}
          />
        ) : file.mime === 'application/pdf' ? (
          <object type="application/pdf" data={url} aria-label={file.name}>
            <Empty title="此浏览器不支持 PDF 预览" note="请下载到本机查看。" />
          </object>
        ) : file.mime.startsWith('text/') ? (
          <pre>{plain}</pre>
        ) : (
          <div className="col center g16">
            <FileSymbol file={file} />
            <span className="secondary">此格式请下载后用本机应用打开</span>
          </div>
        )}
      </div>
    </Modal>
  )
}
export function FileList({ files, remove }: { files: Attachment[]; remove?: (f: Attachment) => void }) {
  const [preview, open] = useState<Attachment>()
  if (!files.length) return null
  return (
    <div className="file-list">
      {files.map((f) => {
        return (
          <div className="row" key={f.id}>
            <button className="row grow" data-tip={'预览 ' + f.name} onClick={() => open(f)}>
              <FileSymbol file={f} size={18} />
              <span className="ell">{f.name}</span>
            </button>
            <small className="muted shrink0">{formatSize(f.bytes)}</small>
            <IconButton label={'预览 ' + f.name} small icon={I.Eye} onClick={() => open(f)} />
            {remove && (
              <IconButton label={'移除 ' + f.name} small icon={I.X} onClick={() => remove(f)} />
            )}
          </div>
        )
      })}
      {preview && <FilePreview file={preview} onClose={() => open(undefined)} />}
    </div>
  )
}
// Track new blobs separately. Cancelling a draft must preserve the saved attachments.
export function useDraftFiles(initial: Attachment[], limit = attachmentLimit) {
  const [files, set] = useState(initial)
  const [error, fail] = useState('')
  const [progress, report] = useState<{ name: string; n: number }>()
  const added = useRef(new Set<string>()),
    alive = useRef(true)
  useEffect(() => {
    const pending = added.current
    alive.current = true
    return () => {
      alive.current = false
      for (const id of pending) void removeFile(id).catch(() => undefined)
    }
  }, [])
  function commit() {
    added.current.clear()
    // Previously committed files are reclaimed when their last reference leaves the workspace.
  }
  async function add(list: File[]) {
    if (!list.length || progress) return
    const results = [...files],
      errors: string[] = []
    fail('')
    for (const file of list) {
      if (!alive.current) return
      const warning = validateFile(file, results, limit)
      if (warning) {
        errors.push(file.name + ' · ' + warning)
        continue
      }
      try {
        report({ name: file.name, n: 0 })
        const item = await saveFile(file, (n) => report({ name: file.name, n }))
        if (!alive.current) {
          void removeFile(item.id).catch(() => undefined)
          return
        }
        added.current.add(item.id)
        results.push(item)
        set([...results])
      } catch {
        errors.push(file.name + ' · 附件保存失败，请检查本机空间和浏览器存储权限')
      }
    }
    fail(errors.slice(0, 3).join('\n'))
    report(undefined)
  }
  function remove(f: Attachment) {
    if (added.current.delete(f.id)) void removeFile(f.id).catch(() => undefined)
    set(files.filter((x) => x.id !== f.id))
    fail('')
  }
  function reset() {
    set([])
    fail('')
  }
  return { files, progress, error, commit, remove, add, reset }
}
export function Uploader({
  draft,
  picker,
  onDirty,
}: {
  draft: ReturnType<typeof useDraftFiles>
  picker: RefObject<HTMLInputElement | null>
  onDirty: () => void
}) {
  const [over, set] = useState(false)
  function add(files: FileList | null) {
    if (files?.length) {
      onDirty()
      void draft.add(Array.from(files))
    }
  }
  return (
    <div className="col">
      <input
        className="sr"
        tabIndex={-1}
        aria-label="选择本机文件"
        ref={picker}
        type="file"
        accept={accept}
        multiple
        onChange={(e) => {
          add(e.currentTarget.files)
          e.currentTarget.value = ''
        }}
      />
      <button
        type="button"
        className={cx('drop-area center', over && 'dragover')}
        onClick={() => {
          if (picker.current) {
            picker.current.accept = accept
            picker.current.click()
          }
        }}
        disabled={!!draft.progress}
        onDragOver={(e) => {
          e.preventDefault()
          set(true)
        }}
        onDragLeave={() => set(false)}
        onDrop={(e) => {
          e.preventDefault()
          set(false)
          add(e.dataTransfer.files)
        }}
      >
        <I.FileArrowUp size={19} />
        <span>点击或拖拽文件至此处</span>
      </button>
      {draft.progress && (
        <div role="status" className="row">
          <span className="ell grow">{draft.progress.name}</span>
          <progress max={100} value={draft.progress.n} />
          {draft.progress.n}%
        </div>
      )}
      {draft.error && (
        <small className="red break" role="alert">
          {draft.error}
        </small>
      )}
      <FileList
        files={draft.files}
        remove={
          draft.progress
            ? undefined
            : (f) => {
                draft.remove(f)
                onDirty()
              }
        }
      />
      <small className="muted">
        支持{formats}，最多 {attachmentLimit} 个，每个不超过 5
        MB。文件仅保存在本机，文件名会随演示数据保存，请使用示例文件。
      </small>
    </div>
  )
}
export function FileSymbol({ file, size = 60 }: { file: Attachment; size?: number }) {
  if (file.mime.startsWith('video/')) return <I.PlayCircle size={size} className="blue" />
  if (file.mime.startsWith('image/')) return <I.Image size={size} className="blue" />
  const mark = fileMark(file)
  const color =
    ({ W: '#2878ff', X: '#00ad08', P: '#f68a00', PDF: '#ea5052' } as Record<string, string>)[mark] ||
    '#979cb4'
  return (
    <svg aria-hidden width={Math.ceil(size * 0.82)} height={size} viewBox="0 0 50 60">
      <path fill={color} d="M3 0h31l16 16v41q0 3-3 3H3q-3 0-3-3V3Q0 0 3 0" />
      <path fill="#fff" opacity=".66" d="M34 0v13q0 3 3 3h13Z" />
      {mark === 'ZIP' ? (
        <g fill="#fff">
          {Array.from({ length: 8 }, (_, i) => (
            <rect key={i} width="5" height="4.5" x={i % 2 === 0 ? 21 : 26} y={i * 4.5} />
          ))}
          <rect x="22" y="37" rx="1" width="7" height="9" fill="none" stroke="white" strokeWidth="2" />
        </g>
      ) : (
        <text
          x="25"
          y="45"
          fontFamily="Arial,sans-serif"
          textAnchor="middle"
          fontSize={mark.length === 1 ? 29 : 17}
          fill="#fff"
        >
          {mark}
        </text>
      )}
    </svg>
  )
}
function Thumbnail({ file }: { file: Attachment }) {
  const [url, set] = useState('')
  useEffect(() => {
    if (!file.mime.startsWith('image/') && !file.mime.startsWith('video/')) return
    let active = true,
      src = ''
    void getFile(file.id)
      .then((blob) => {
        if (active && blob) {
          src = URL.createObjectURL(blob)
          set(src)
        }
      })
      .catch(() => {})
    return () => {
      active = false
      if (src) URL.revokeObjectURL(src)
    }
  }, [file])
  if (url && file.mime.startsWith('video/'))
    return (
      <>
        <video
          src={url}
          preload="metadata"
          muted
          playsInline
          aria-hidden="true"
          onError={() => set('')}
        />
        <I.PlayCircle size={33} weight="fill" className="play-preview" />
      </>
    )
  return url ? <img alt={file.name} src={url} onError={() => set('')} /> : <FileSymbol file={file} />
}
/** Keep horizontal overflow discoverable even on systems with overlay scrollbars. */
function AttachmentScroller({
  strip,
  count,
}: {
  strip: RefObject<HTMLDivElement | null>
  count: number
}) {
  const [max, extent] = useState(0)
  const [position, move] = useState(0)
  const [thumb, size] = useState(0)
  useLayoutEffect(() => {
    const node = strip.current
    if (!node) return
    const update = () => {
      extent(node.scrollWidth - node.clientWidth)
      size((node.clientWidth / Math.max(1, node.scrollWidth)) * 100)
      move(Math.round(node.scrollLeft))
    }
    update()
    const watcher = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update)
    watcher?.observe(node)
    window.addEventListener('resize', update)
    node.addEventListener('scroll', update)
    return () => {
      watcher?.disconnect()
      window.removeEventListener('resize', update)
      node.removeEventListener('scroll', update)
    }
  }, [count, strip])
  if (max <= 0) return null
  return (
    <input
      type="range"
      className="attachment-scroller"
      aria-label="横向浏览附件"
      aria-valuetext={Math.round((position / max) * 100) + '%'}
      style={{ '--thumb-size': thumb + '%' } as CSSProperties}
      min={0}
      max={max}
      value={position}
      onChange={(e) => {
        if (strip.current) strip.current.scrollLeft = e.currentTarget.valueAsNumber
        move(e.currentTarget.valueAsNumber)
      }}
    />
  )
}

export function FileTiles({
  files,
  remove,
  editing = false,
}: {
  files: Attachment[]
  remove?: (file: Attachment) => void
  editing?: boolean
}) {
  const [preview, open] = useState<Attachment>()
  const strip = useRef<HTMLDivElement>(null)
  if (!files.length) return null
  async function save(file: Attachment) {
    const blob = await getFile(file.id).catch(() => undefined)
    if (!blob) return open(file)
    const src = URL.createObjectURL(blob)
    download(src, file.name)
    window.setTimeout(() => URL.revokeObjectURL(src), 1500)
  }
  return (
    <>
      <div ref={strip} className={cx('file-tiles', editing && 'draft-tiles')}>
        {files.map((f) => (
          <div key={f.id} className="file-tile">
            <button
              className="tile-face center"
              type="button"
              aria-label={'查看附件 ' + f.name}
              onClick={() => open(f)}
              data-tip={editing ? f.name : undefined}
            >
              <Thumbnail file={f} />
            </button>
            {!editing && (
              <span className="tile-shade center">
                <span aria-hidden="true" className="tile-hint">
                  查看文件
                </span>
                <button
                  type="button"
                  data-tip="下载文件"
                  aria-label={'下载附件 ' + f.name}
                  onClick={() => void save(f)}
                >
                  <I.DownloadSimple size={16} />
                </button>
                <small className="ell">{f.name}</small>
              </span>
            )}
            {editing && (
              <small className="ell" data-tip={f.name}>
                {f.name}
              </small>
            )}
            {remove && (
              <IconButton
                icon={I.X}
                small
                label={'移除 ' + f.name}
                onClick={() => remove(f)}
                size={13}
              />
            )}
          </div>
        ))}
      </div>
      {editing && <AttachmentScroller strip={strip} count={files.length} />}
      {preview && <FilePreview file={preview} onClose={() => open(undefined)} />}
    </>
  )
}
