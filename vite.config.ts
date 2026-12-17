/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { middleware } from './server/local'
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', allowedHosts: ['terminal.local'] },
  build: {
    outDir: 'dist/client',
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/scheduler/')
          )
            return 'react'
          if (id.includes('/node_modules/@phosphor-icons')) return 'icons'
          if (id.includes('/node_modules/@radix-ui/')) return 'controls'
        },
      },
    },
  },
  plugins: [
    react(),
    {
      name: 'demo-api',
      configureServer(s) {
        s.middlewares.use(middleware())
      },
      configurePreviewServer(s) {
        s.middlewares.use(middleware())
      },
    },
  ],
  test: { include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'], testTimeout: 12000 },
})
