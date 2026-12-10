import { defineConfig } from 'astro/config'
export default defineConfig({
  site: 'https://vylnar.app',
  output: 'static', outDir: './build/site', build: { format: 'directory', assets: '_assets' },
  devToolbar: { enabled: false },
})
