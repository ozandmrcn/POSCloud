import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { loadEnv, type Plugin } from 'vite'
import { parseApiUrl, parseWebUrl } from './src/main/api-url'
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

export default defineConfig(({ command, mode }) => {
  const development = command === 'serve'
  const env = loadEnv(mode, process.cwd(), 'POS_')
  const apiUrl = parseApiUrl(env['POS_API_URL'], { development })
  const webUrl = parseWebUrl(env['POS_WEB_URL'], { development })

  return {
    main: {
      define: {
        __POS_API_URL__: JSON.stringify(apiUrl),
        __POS_WEB_URL__: JSON.stringify(webUrl),
      },
    },
    preload: {},
    renderer: {
      plugins: [react(), tailwindcss(), cspMeta(development ? 'development' : 'production')],
      build: {
        minify: true,
        // Fonts stay files: the CSP does not allow `data:` fonts.
        assetsInlineLimit: 0,
      },
    },
  }
})
