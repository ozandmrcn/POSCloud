import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'
import { contentSecurityPolicy } from './src/main/csp'

function cspMeta(mode: 'development' | 'production'): Plugin {
  return {
    name: 'pos-cloud-csp',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: contentSecurityPolicy(mode),
        },
        injectTo: 'head-prepend',
      },
    ],
  }
}

export default defineConfig(({ command }) => ({
  main: {},
  preload: {},
  renderer: {
    plugins: [react(), tailwindcss(), cspMeta(command === 'serve' ? 'development' : 'production')],
    build: {
      minify: true,
      // Fonts stay files: the CSP does not allow `data:` fonts.
      assetsInlineLimit: 0,
    },
  },
}))
