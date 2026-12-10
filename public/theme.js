// Applies the saved or system appearance before first paint. A same-origin file, so the page CSP needs
// no hash or 'unsafe-inline' for it.
let mode = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
try { mode = localStorage.getItem('appearance') || mode } catch {}
document.documentElement.dataset.theme = mode === 'dark' ? 'dark' : 'light'
