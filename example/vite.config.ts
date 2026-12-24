import { defineConfig } from 'vite'
import solid from '@solidjs/vite-plugin'

export default defineConfig({
  plugins: [solid()],
  resolve: { dedupe: ['solid-js', '@solidjs/web', '@solidjs/signals'] },
  server: { host: '127.0.0.1', fs: { allow: ['..'] } },
})
