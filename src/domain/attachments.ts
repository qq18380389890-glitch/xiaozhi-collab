import type { Attachment, Workspace } from './types'

// File bytes stay in this browser. Only these metadata types can be attached.
export const attachmentLimit = 5
export const commentLimit = 6
const types: Record<string, readonly string[]> = {
  'video/mp4': ['mp4'],
  'video/webm': ['webm'],
  'image/jpeg': ['jpg', 'jpeg', 'jpe'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'application/pdf': ['pdf'],
  'text/plain': ['txt', 'log', 'md'],
  'text/csv': ['csv'],
  'application/zip': ['zip'],
  'application/x-zip-compressed': ['zip'],
  'application/msword': ['doc'],
  'application/vnd.ms-excel': ['xls', 'csv'],
  'application/vnd.ms-powerpoint': ['ppt'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['pptx'],
}
export const fileTypes = Object.keys(types)
export const formats = 'PNG、JPG、WebP、MP4、WebM、PDF、TXT、CSV、Word、Excel、PPT 和 ZIP'
export const accept = [
  ...fileTypes,
  ...new Set(
    Object.values(types)
      .flat()
      .map((e) => '.' + e),
  ),
].join(',')
const suffix = (name: string) => name.slice(name.lastIndexOf('.') + 1).toLowerCase()
export function matchesFile(name: string, mime: string) {
  return (
    !Array.from(name).some((c) => c === '/' || c === '\\' || c.charCodeAt(0) < 32) &&
    name.includes('.') &&
    fileTypes.includes(mime) &&
    types[mime].includes(suffix(name))
  )
}
export function mimeFor(f: Pick<File, 'type' | 'name'>) {
  if (f.type) return f.type
  return fileTypes.find((type) => matchesFile(f.name, type)) || ''
}
export function fileMark(f: Attachment) {
  const ext = suffix(f.name)
  if (ext === 'zip') return 'ZIP'
  if (['doc', 'docx'].includes(ext)) return 'W'
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'X'
  if (['ppt', 'pptx'].includes(ext)) return 'P'
  if (f.mime === 'application/pdf') return 'PDF'
  if (f.mime.startsWith('text/')) return 'T'
  return '?'
}
export function fileRefs(w: Workspace) {
  return new Set([...w.items, ...w.logs].flatMap((x) => x.attachments?.map((f) => f.id) ?? []))
}
