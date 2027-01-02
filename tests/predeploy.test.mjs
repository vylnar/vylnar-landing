import assert from 'node:assert/strict'
import test from 'node:test'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile, chmod, access } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const commit = 'a'.repeat(40)
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'vylnar-gate-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, 'scripts/ci'), { recursive: true })
  await mkdir(join(root, 'build'))
  await mkdir(join(root, 'bin'))
  await copyFile(new URL('../scripts/ci/predeploy.sh', import.meta.url), join(root, 'scripts/ci/predeploy.sh'))
  // No real git, packages, network, renderer or provider action is executed by this control-flow test.
  await writeFile(join(root, 'bin/git'), '#!/usr/bin/env bash\nprintf "%s\\n" "$FIXTURE_COMMIT"\n')
  await writeFile(join(root, 'bin/pnpm'), [
    '#!/usr/bin/env bash',
    'printf "%s\\n" "$*" >>"$FIXTURE_LOG"',
    'case "$*" in',
    '  "run test:visual") [[ "$FIXTURE_FAIL_VISUAL" != yes ]] || exit 9 ;;',
    '  "run test:artifact") [[ "$VYLNAR_CAPTURE_BROWSER" == locked-chromium ]] || exit 8 ;;',
    '  *" --out build/site.manifest.json "*) printf "fixture" >build/site.manifest.json ;;',
    '  *" --out build/landing-proof.json "*) printf "fixture" >build/landing-proof.json ;;',
    'esac',
  ].join('\n') + '\n')
  await chmod(join(root, 'bin/git'), 0o755)
  await chmod(join(root, 'bin/pnpm'), 0o755)
  const log = join(root, 'commands.log')
  const env = { ...process.env, PATH: join(root, 'bin') + ':' + process.env.PATH, FIXTURE_COMMIT: commit,
    FIXTURE_LOG: log, GITHUB_SHA: commit, VYLNAR_DEPLOY_TARGET: 'default' }
  return { root, log, env }
}

test('predeploy does not issue receipts when visual comparison fails', async t => {
  const { root, log, env } = await fixture(t)
  for (const file of ['site.manifest.json','landing-proof.json']) await writeFile(join(root, 'build', file), 'old')
  const result = spawnSync('bash', [join(root, 'scripts/ci/predeploy.sh')], { env: { ...env, FIXTURE_FAIL_VISUAL: 'yes' } })
  assert.equal(result.status, 9)
  const lines = (await readFile(log, 'utf8')).trim().split('\n')
  assert.equal(lines.at(-1), 'run test:visual')
  assert.ok(lines.includes('run test:artifact'))
  for (const file of ['site.manifest.json','landing-proof.json']) await assert.rejects(access(join(root,'build',file)), /ENOENT/)
})

test('predeploy builds once, runs both suites, verifies pretest bytes then issues receipts', async t => {
  const { root, log, env } = await fixture(t)
  const result = spawnSync('bash', [join(root, 'scripts/ci/predeploy.sh')], { env })
  assert.equal(result.status, 0, result.stderr.toString())
  const lines = (await readFile(log, 'utf8')).trim().split('\n')
  assert.equal(lines.filter(line => line === 'run build').length, 1)
  assert.equal(lines.filter(line => line === 'run build:signup-preview').length, 1)
  assert.ok(lines.indexOf('run test:artifact') < lines.indexOf('run test:visual'))
  assert.ok(lines.indexOf('run test:visual') < lines.findIndex(line => line.includes('--manifest build/site.pretest.json')))
  assert.ok(lines.findIndex(line => line.includes('--manifest build/signup-preview.pretest.json')) <
    lines.findIndex(line => line.includes('--out build/site.manifest.json')))
  assert.match(lines.at(-1), /landing-kit verify --dir build\/signup-preview --manifest build\/landing-proof.json --commit [a-f0-9]{40}/)
})

test('predeploy clears old receipts before rejecting an unexpected commit', async t => {
  const { root, env } = await fixture(t)
  for (const file of ['site.manifest.json', 'landing-proof.json']) await writeFile(join(root, 'build', file), 'old')
  const result = spawnSync('bash', [join(root, 'scripts/ci/predeploy.sh')], { env: { ...env, GITHUB_SHA: 'b'.repeat(40) } })
  assert.equal(result.status, 1)
  assert.match(result.stderr.toString(), /Checked-out commit differs/)
  for (const file of ['site.manifest.json', 'landing-proof.json']) await assert.rejects(access(join(root,'build',file)), /ENOENT/)
})
