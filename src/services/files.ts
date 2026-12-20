import type { Attachment } from '../domain/types'
import { commentExamples } from '../domain/examples'
import { spaceKey } from './space'
import { matchesFile, mimeFor, formats, attachmentLimit } from '../domain/attachments'
export { accept, fileTypes } from '../domain/attachments'
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(spaceKey('xiaozhi-attachments'), 1)
    req.onupgradeneeded = () => req.result.createObjectStore('files')
    req.onerror = () => reject(new Error('附件存储不可用，请检查浏览器设置'))
    req.onsuccess = () => resolve(req.result)
  })
}
async function perform<T>(
  mode: IDBTransactionMode,
  operation: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('files', mode)
      const result = operation(tx.objectStore('files'))
      tx.oncomplete = () => resolve(result.result)
      tx.onabort = tx.onerror = () => reject(new Error('附件保存失败，请检查本机存储空间'))
    })
  } finally {
    db.close()
  }
}
export function validateFile(f: File, existing: Attachment[], limit = attachmentLimit) {
  if (existing.length >= limit) return '最多添加 ' + limit + ' 个附件'
  if (!f.size) return '不能添加空文件'
  if (f.size > 5242880) return '单个附件不能超过 5 MB'
  if (f.name.length > 255) return '文件名不能超过 255 个字符'
  if (!matchesFile(f.name, mimeFor(f))) return '支持 ' + formats + '，请检查文件类型和扩展名'
  if (existing.some((a) => a.name === f.name && a.bytes === f.size)) return '该文件已添加'
  return ''
}
export async function saveFile(f: File, progress: (n: number) => void): Promise<Attachment> {
  const id = crypto.randomUUID()
  const blob = await new Promise<Blob>((resolve, reject) => {
    const reader = new FileReader()
    reader.onprogress = (e) => {
      if (e.lengthComputable) progress(Math.round((85 * e.loaded) / e.total))
    }
    reader.onerror = () => reject(new Error('文件读取失败，请重试'))
    reader.onload = () => resolve(new Blob([reader.result as ArrayBuffer], { type: mimeFor(f) }))
    reader.readAsArrayBuffer(f)
  })
  await perform('readwrite', (s) => s.put(blob, id))
  progress(100)
  return { id, bytes: f.size, mime: mimeFor(f), name: f.name }
}
// Resolve only build-time examples. Other attachments must come from this browser's IndexedDB.
const images = import.meta.glob<string>('../samples/*.webp', { query: '?inline', import: 'default' })
export async function getFile(id: string): Promise<Blob | undefined> {
  const sample = commentExamples.find((file) => file.id === id)
  if (!sample) return perform('readonly', (s) => s.get(id))
  if (sample.mime === 'text/plain') {
    const { default: checklist } = await import('../samples/checklist.txt?raw')
    return new Blob([checklist], { type: sample.mime })
  }
  const source = await images['../samples/' + id.slice('sample-'.length) + '.webp']()
  const bytes = Uint8Array.from(atob(source.split(',')[1]), (c) => c.charCodeAt(0))
  return new Blob([bytes], { type: sample.mime })
}
export const removeFile = (id: string) => perform('readwrite', (s) => s.delete(id))
// Only remove blobs referenced by this workspace. Local and online demos can coexist.
export async function clearFiles(ids: string[]) {
  if (!ids.length) return
  await perform('readwrite', (store) => {
    const requests = ids.map((id) => store.delete(id))
    return requests[requests.length - 1]
  })
}
export function download(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}
export function saveCSV(data: string[][], name: string) {
  const string =
    '\uFEFF' +
    data
      .map((row) =>
        row
          .map(
            (value) => '"' + (/^[=+\-@\t\r]/.test(value) ? "'" : '') + value.replaceAll('"', '""') + '"',
          )
          .join(','),
      )
      .join('\r\n')
  const url = URL.createObjectURL(new Blob([string], { type: 'text/csv;charset=utf-8;' }))
  download(url, name + '.csv')
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}
