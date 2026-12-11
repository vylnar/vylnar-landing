import { defineConfig } from 'astro/config'
export default defineConfig({
  output: 'static', outDir: './build/site',
  // Inline the (small) stylesheet: no render-blocking request, and the sky and font URLs are found with the HTML.
  build: { format: 'directory', assets: '_assets', inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
})
