import type { Attachment } from '../domain/types'
export const fileTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
]
export const accept = fileTypes.join(',') + ',.csv,.txt'
const dbName = 'xiaozhi-attachments'
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1)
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
export function validateFile(f: File, existing: Attachment[]) {
  if (existing.length >= 5) return '最多添加 5 个附件'
  if (!f.size) return '不能添加空文件'
  if (f.size > 5242880) return '单个附件不能超过 5 MB'
  if (!fileTypes.includes(f.type)) return '支持 PNG、JPG、WebP、PDF、TXT 和 CSV'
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
    reader.onload = () => resolve(new Blob([reader.result as ArrayBuffer], { type: f.type }))
    reader.readAsArrayBuffer(f)
  })
  await perform('readwrite', (s) => s.put(blob, id))
  progress(100)
  return { id, bytes: f.size, mime: f.type, name: f.name }
}
export const getFile = (id: string): Promise<Blob | undefined> => perform('readonly', (s) => s.get(id))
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
