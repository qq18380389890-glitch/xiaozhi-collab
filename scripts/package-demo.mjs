import { copyFile, mkdir, readFile, lstat, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { zipSync, strToU8 } from 'fflate'

// The public download only contains reviewed filenames. Never walk a user's checkout at runtime.
const list = JSON.parse(await readFile('scripts/showcase-files.json', 'utf8'))
const output = 'dist/client'
const downloads = output + '/downloads'
const source = {}
const hashes = {}
const settings = { level: 6, mtime: new Date(2026, 11, 17, 0, 0, 0) }
await mkdir(downloads, { recursive: true })
await mkdir(output + '/screens', { recursive: true })
for (const entry of list) {
  if (
    !/^[a-z0-9_./-]+$/i.test(entry) ||
    entry.startsWith('/') ||
    entry.includes('..') ||
    /^(?:\.env|\.git\/|\.local\/|\.sites|node_modules\/|dist\/)/.test(entry)
  )
    throw new Error('非法公开路径 ' + entry)
  if (!(await lstat(entry)).isFile()) throw new Error('仅打包常规文件 ' + entry)
  const bytes =
    entry === '.openai/hosting.json' ? strToU8('{"d1":"DB","r2":null}\n') : await readFile(entry)
  if (!/\.(png|jpg|webp)$/i.test(entry)) {
    const text = Buffer.from(bytes).toString('utf8')
    if (
      /(?:PRIVATE KEY-{5}|gh[pousr]_[a-zA-Z0-9]{30,}|github_pat_[a-zA-Z0-9_]{30,}|appgprj_[0-9a-f]{20,}|\/Users\/[^/]+\/Documents\/)/.test(
        text,
      )
    )
      throw new Error('请先移除环境或凭据数据 ' + entry)
  }
  source['xiaozhi-collab/' + entry] = bytes
  if (entry.startsWith('docs/screens/') || entry === 'docs/case.html')
    await copyFile(entry, output + '/' + entry.slice(5))
}
const offline = await readFile('dist/offline/xiaozhi.html')
for (const [file, entries] of [
  ['xiaozhi-source.zip', source],
  [
    'xiaozhi-offline.zip',
    {
      'xiaozhi.html': offline,
      'README.txt': strToU8(
        '解压后用现代桌面浏览器打开 xiaozhi.html。无需安装，修改仅在本机保存。请使用虚构数据。',
      ),
    },
  ],
]) {
  const bytes = zipSync(entries, settings)
  await writeFile(downloads + '/' + file, bytes)
  hashes[file] = createHash('sha256').update(bytes).digest('hex')
}
await writeFile(
  downloads + '/SHA256SUMS.txt',
  Object.entries(hashes)
    .map(([name, hash]) => hash + '  ' + name)
    .join('\n') + '\n',
)
console.log('公开包内的源码文件数', list.length)
