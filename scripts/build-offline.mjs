import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { build } from 'vite'
import react from '@vitejs/plugin-react'

const icons = {}
for (const name of ['project.png', 'launch.png', 'project-active.png']) {
  icons[name] = 'data:image/png;base64,' + (await readFile('public/' + name, 'base64'))
}
// A classic script can be opened from file:// without a module server or network.
const bundle = await build({
  configFile: false,
  base: './',
  publicDir: false,
  plugins: [react()],
  define: {
    'import.meta.env.VITE_LOCAL_DEMO': JSON.stringify('1'),
    'import.meta.env.VITE_DEMO_ICONS': JSON.stringify(icons),
  },
  build: {
    target: 'es2022',
    write: false,
    cssCodeSplit: false,
    assetsInlineLimit: 2_000_000,
    rollupOptions: { input: 'src/main.tsx', output: { inlineDynamicImports: true, format: 'iife' } },
  },
})
const code = bundle.output.find((v) => v.type === 'chunk')?.code
const css = bundle.output.find((v) => v.fileName.endsWith('.css'))?.source
if (!code || !css) throw new Error('缺少离线脚本或样式')
const html = (await readFile('index.html', 'utf8'))
  .replace('href="/project.png"', () => 'href="' + icons['project.png'] + '"')
  .replace('</head>', () => '<style>' + css.replace(/<\/style/gi, '<\\/style') + '</style></head>')
  .replace(
    /<script type="module" src="\/src\/main.tsx"><\/script>/,
    () => '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
if (html.includes('src="/src/main.tsx"') || /\burl\(["']?\.?\//i.test(css))
  throw new Error('存在未打包的资源')
await mkdir('dist/offline', { recursive: true })
await writeFile('dist/offline/xiaozhi.html', html)
console.log('离线演示已生成在 dist/offline/xiaozhi.html')
