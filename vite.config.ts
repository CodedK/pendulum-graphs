import { defineConfig } from 'vitest/config'
import { windowsPackageFiles } from './scripts/windows-resolution.mjs'
import react from '@vitejs/plugin-react'
export default defineConfig({
  base: './',
  plugins: [react()],
  optimizeDeps: { esbuildOptions: { plugins: windowsPackageFiles() } },
  test: { include: ['tests/**/*.test.ts'] },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replaceAll('\\', '/')
          if (normalized.includes('/vendor/three/')) return 'three'
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/')
          )
            return 'react'
          if (normalized.includes('/node_modules/@phosphor-icons/')) return 'icons'
        },
      },
    },
  },
  worker: { format: 'es' },
})
