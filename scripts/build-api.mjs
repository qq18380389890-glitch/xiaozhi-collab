import { build } from 'esbuild'
await build({
  entryPoints: ['server/worker.ts'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  outfile: 'dist/server/index.js',
  legalComments: 'none',
})
