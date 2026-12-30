import { lstat, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const metadata = fileURLToPath(new URL('../../deploy/cloudflare/', import.meta.url))
const endpoint = 'https://subscriptions.pyrlyn.dev/v1/subscriptions'
const pages = ['index.html', 'roadmap/index.html', 'docs/index.html', 'docs/privacy/index.html']

// Keep the normal Astro/nginx artifact unchanged. Only the manual deployment job
// calls this after CI, adding the static-edge policy and existing health route.
export async function prepareCloudflareStatic(directory) {
  const root = resolve(directory)
  if (!(await lstat(root)).isDirectory()) throw new Error('Static output must be a directory')
  for (const page of pages) {
    const path = join(root, page)
    const stat = await lstat(path)
    if (!stat.isFile() || !stat.size) throw new Error(`Missing static page: ${page}`)
    const html = await readFile(path, 'utf8')
    const route = page.replace(/index\.html$/, '')
    if (!html.includes(`rel="canonical" href="https://vylnar.app/${route}"`)) {
      throw new Error(`Unexpected canonical URL in ${page}`)
    }
    // Deploy the exact signup build exercised by CI, never the disabled default.
    const signupForm = [...html.matchAll(/<form\b[^>]*>/gi)].find(([tag]) =>
      tag.includes(`action="${endpoint}"`) && tag.includes(`data-url="${endpoint}"`))
    const email = /<input\b[^>]*\btype=['"]email['"]/i.test(html)
    if (page === 'index.html') {
      if (!signupForm || !email || !html.includes('id="early-access"') ||
          !html.includes('id="turnstile-widget"')) throw new Error('Enabled signup form is missing or has an unexpected endpoint')
      if (!html.includes('https://challenges.cloudflare.com') ||
          !html.includes('https://subscriptions.pyrlyn.dev')) throw new Error('Signup CSP is missing required origins')
    } else if (signupForm || email) {
      throw new Error(`Unexpected signup form in ${page}`)
    }
  }

  const additions = await Promise.all(['_headers', 'healthz'].map(async name => ({
    path: join(root, name), content: await readFile(join(metadata, name)),
  })))
  // Reject existing unrelated files before touching either path; reruns are idempotent.
  for (const addition of additions) {
    try {
      if (!(await lstat(addition.path)).isFile() ||
          !(await readFile(addition.path)).equals(addition.content)) {
        throw new Error(`Unexpected existing deploy metadata: ${addition.path}`)
      }
      addition.exists = true
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  for (const addition of additions) {
    if (!addition.exists) await writeFile(addition.path, addition.content, { flag: 'wx' })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await prepareCloudflareStatic('build/signup-preview')
}
