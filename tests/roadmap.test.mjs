import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile, readdir } from 'node:fs/promises'
import { dirname, join, normalize } from 'node:path'
import { preview } from 'astro'
import { chromium } from 'playwright-core'

const source = JSON.parse(await readFile('src/data/landing-r2-content.json', 'utf8'))
const catalog = source
const modules = catalog.groups.flatMap(group => group.concepts)
const features = modules.flatMap(module => module.features)
const expectedIDs = features.map(feature => feature.id)

test('the canonical roadmap import lives in the Docker build source tree', async () => {
  const componentPath = 'src/components/Roadmap.astro'
  const component = await readFile(componentPath, 'utf8')
  const imported = component.match(/import roadmap from ['"]([^'"]+)['"]/)
  assert.ok(imported, 'the component imports the canonical catalog')
  const catalogPath = normalize(join(dirname(componentPath), imported[1]))
  assert.equal(catalogPath, 'src/data/landing-r2-content.json')
  assert.deepEqual(JSON.parse(await readFile(catalogPath, 'utf8')), source)
  const dockerfile = await readFile('Dockerfile', 'utf8')
  const ignore = await readFile('.dockerignore', 'utf8')
  assert.match(dockerfile, /^COPY src \.\/src$/m)
  assert.ok(!ignore.split(/\r?\n/).some(line => /^(?:\/)?src(?:\/?$|\/data(?:\/?$|\/))/.test(line)))
})

test('roadmap exposes exactly the approved public content without internal traceability', async () => {
  assert.equal(catalog.groups.length, 7)
  assert.equal(modules.length, 25)
  assert.equal(features.length, 131)
  assert.equal(new Set(expectedIDs).size, 131)
  assert.equal(source.coverage.featureBenefitEntries, 131)
  assert.equal(source.traceability.sourceReferences.length, 90)
  assert.equal(source.traceability.roadmapReferences.length, 17)
  assert.equal(source.traceability.excluded.length, 1)
  for (const entry of features) {
    assert.ok(entry.title && entry.benefit)
    assert.ok(['Planned', 'Research'].includes(entry.status))
  }
  for (const row of [...source.traceability.sourceReferences, ...source.traceability.roadmapReferences]) {
    assert.ok(row.concepts.length && row.concepts.every(id => modules.some(m => m.id === id)))
  }
  async function scan(dir) {
    for (const entry of await readdir(dir,{withFileTypes:true})) {
      const path=join(dir,entry.name)
      if(entry.isDirectory()) await scan(path)
      else if(/\.(html|js|mjs|json)$/.test(entry.name)) {
        const text=await readFile(path,'utf8')
        assert.ok(!text.includes('github.com/vylnar/vylnar-spec'),path+': private backlog refs are not published')
        assert.ok(!text.includes('YellowDot'))
        assert.ok(!text.includes('/tmp/vylnar-landing-v2'))
        assert.ok(!text.includes('sourceReferences'))
        assert.ok(!text.includes('designStates'))
      }
    }
  }
  await scan('build/site')
})

test('all 131 public benefits and theme-independent icon geometry render at every breakpoint', async t => {
  const server = await preview({ outDir: './build/signup-preview', server: { host: '127.0.0.1', port: 14333 } })
  t.after(() => server.stop())
  const baseURL = 'http://127.0.0.1:' + server.port
  const browser = await chromium.launch({ channel:'chrome', headless:true })
  t.after(() => browser.close())
  for (const [width,height] of [[1440,990],[1511,1041],[1024,768],[430,844],[390,844],[320,700]]) {
    await t.test('theme parity at '+width, async () => {
      const snapshots=[]
      for (const colorScheme of ['light','dark']) {
        const context = await browser.newContext({baseURL,viewport:{width,height},colorScheme,reducedMotion:'reduce'})
        const page = await context.newPage()
        await page.goto('/',{waitUntil:'networkidle'})
        await page.evaluate(()=>document.fonts.ready)
        const actual=await page.locator('[data-feature-id]').evaluateAll(nodes => nodes.map(el=>({
          id:el.dataset.featureId,status:el.dataset.featureStatus,title:el.querySelector('h4').textContent,
          benefit:el.querySelector('p').textContent,badge:el.querySelector('.feature-badge')?.textContent??'',
          visible:el.getClientRects().length>0 && getComputedStyle(el).visibility==='visible'
        })))
        assert.deepEqual(actual.map(f=>f.id),expectedIDs)
        assert.equal(actual.length,131)
        for (const [i,item] of actual.entries()) {
          const feature=features[i]
          assert.equal(item.visible,true,item.id)
          assert.equal(item.title,feature.title,item.id)
          assert.equal(item.benefit,feature.benefit,item.id)
          assert.equal(item.status,feature.status,item.id)
          assert.equal(item.badge,[feature.status==='Research'?'Research':'',feature.entitlement].filter(Boolean).join(' · '))
        }
        assert.ok(await page.locator('.free-promise').getByText('Basic is free forever.',{exact:true}).isVisible())
        assert.ok(await page.locator('#plans').getByText('Basic · Free forever',{exact:true}).isVisible())
        assert.equal(await page.locator('#early-access form').count(),1)
        assert.equal(await page.locator('a[href*="download"]').count(),0)
        assert.equal(await page.getByRole('link',{name:/download/i}).count(),0)
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true)
        const navCTA=page.locator(width>950?'.header-cta':'.form-title-cta')
        const ctaBox=await navCTA.boundingBox()
        assert.ok(ctaBox && ctaBox.y>=0 && ctaBox.y+ctaBox.height<=height,'early access CTA is in the first viewport')
        const snapshot=await page.evaluate(()=>{
          const visible=el=>el.getClientRects().length>0 && getComputedStyle(el).visibility==='visible'
          const box=el=>{const p=el.getBoundingClientRect();return [p.x,p.y,p.width,p.height].map(n=>Math.round(n*10)/10)}
          const selectors=['.hero','#early-access','#email','.platform-status','.hero-concept','.scene-content>div','.roadmap-group','.preview-band','.band-content>*','.roadmap-module','.module-heading','.module-icon','[data-feature-id]','#design','.material-demo','#plans','.plan','.closing-cta']
          const geometry=selectors.flatMap(s=>Array.from(document.querySelectorAll(s)).map(el=>[s,el.id,visible(el),...box(el)]))
          const icons=Array.from(document.querySelectorAll('main svg')).filter(visible).map(svg=>({
            viewBox:svg.getAttribute('viewBox'),box:box(svg),
            primitives:Array.from(svg.querySelectorAll('path,line,circle,rect,polyline,polygon,ellipse')).map(el=>[el.tagName,...Array.from(el.attributes).filter(a=>!['fill','stroke','style','class'].includes(a.name)).map(a=>[a.name,a.value])])
          }))
          return { text:document.querySelector('main').innerText,geometry,icons,documentHeight:document.documentElement.scrollHeight }
        })
        snapshots.push(snapshot)
        const email = await page.locator('#email').boundingBox()
        assert.ok(email && email.y>=0 && email.y+email.height<=height,'hero email visible in first viewport')
        const scrollBefore=await page.evaluate(()=>scrollY)
        await navCTA.click()
        assert.equal(await page.evaluate(()=>document.activeElement.id),'email')
        assert.equal(await page.evaluate(()=>scrollY),scrollBefore)
        await context.close()
      }
      assert.deepEqual(snapshots[0],snapshots[1],'changing appearance may change paint, not visible content or geometry')
    })
  }
})
