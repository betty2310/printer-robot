import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// One self-contained index.html, so it also runs offline or from any static host.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000 },
  server: { allowedHosts: true },
})
