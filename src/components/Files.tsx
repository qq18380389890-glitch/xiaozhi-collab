import { useEffect, useRef, useState, type RefObject } from 'react'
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
          <small className="grow secondary">{formatSize(file.bytes)} · 本机附件</small>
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
        ) : file.mime === 'application/pdf' ? (
          <object type="application/pdf" data={url} aria-label={file.name}>
            <Empty title="此浏览器不支持 PDF 预览" note="请下载到本机查看。" />
          </object>
        ) : (
          <pre>{plain}</pre>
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
        const Icon = f.mime.startsWith('image/')
          ? I.Image
          : f.mime === 'application/pdf'
            ? I.FilePdf
            : I.FileText
        return (
          <div className="row" key={f.id}>
            <button className="row grow" title={'预览 ' + f.name} onClick={() => open(f)}>
              <Icon size={17} className="blue" />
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
export function useDraftFiles(initial: Attachment[]) {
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
    for (const old of initial)
      if (!files.some((f) => f.id === old.id)) void removeFile(old.id).catch(() => undefined)
  }
  async function add(list: File[]) {
    if (!list.length || progress) return
    const results = [...files],
      errors: string[] = []
    fail('')
    for (const file of list) {
      if (!alive.current) return
      const warning = validateFile(file, results)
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
        onClick={() => picker.current?.click()}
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
        支持图片、PDF、TXT 和 CSV，最多 5 个，每个不超过 5
        MB。文件仅保存在本机，文件名会随演示数据保存，请使用示例文件。
      </small>
    </div>
  )
}
