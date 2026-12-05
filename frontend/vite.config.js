import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const { PLASMA_API_URL } = loadEnv(mode, process.cwd(), 'PLASMA_')
  const api = PLASMA_API_URL ? new URL(PLASMA_API_URL) : null

  if (api && (!['http:', 'https:'].includes(api.protocol) || api.username ||
    api.password || api.pathname !== '/' || api.search || api.hash)) {
    throw new Error('PLASMA_API_URL must be an HTTP(S) origin, e.g. http://192.168.1.210')
  }

  const proxy = api ? {
    '^/api/': {
      target: api.origin,
      changeOrigin: true,
      proxyTimeout: 6500,
      rewrite: (path) => path.slice('/api'.length),
    },
  } : {}

  return {
    plugins: [react()],
    define: { __PLASMA_API_HOST__: JSON.stringify(api?.host ?? '') },
    server: { host: '127.0.0.1', proxy },
    preview: { host: '127.0.0.1', proxy },
  }
})
