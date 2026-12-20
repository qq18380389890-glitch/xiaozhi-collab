import type { Attachment } from './types'

// Only static examples are bundled. Visitor files never ship with the client.
export const commentExamples: Attachment[] = [
  {
    id: 'sample-sun',
    name: '日光.webp',
    mime: 'image/webp',
    bytes: 24144,
  },
  {
    id: 'sample-checklist',
    name: '验收清单.txt',
    mime: 'text/plain',
    bytes: 523,
  },
  {
    id: 'sample-bear',
    name: '拥抱.webp',
    mime: 'image/webp',
    bytes: 34730,
  },
  {
    id: 'sample-cat',
    name: '午后.webp',
    mime: 'image/webp',
    bytes: 32460,
  },
  {
    id: 'sample-puppy',
    name: '好伙伴.webp',
    mime: 'image/webp',
    bytes: 43310,
  },
  {
    id: 'sample-poppy',
    name: '花开.webp',
    mime: 'image/webp',
    bytes: 45338,
  },
]
