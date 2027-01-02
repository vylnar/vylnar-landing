import { defineLandingConfig } from '@pyrlyn/landing-kit/playwright'

const variant = process.env.VYLNAR_VISUAL_VARIANT ?? 'closed'
if (!['closed', 'signup'].includes(variant)) throw new Error('Unknown Vylnar visual variant: ' + variant)
export default defineLandingConfig({
  artifactDir: variant === 'signup' ? 'build/signup-preview' : 'build/site',
  testDir: 'tests/e2e',
  port: 4173,
  rendererId: 'pw-1.66.1-noble-amd64-6e4815b5',
  snapshotNamespace: variant,
  functionalMode: 'single',
  testMatch: '**/*.visual.spec.mjs',
})
