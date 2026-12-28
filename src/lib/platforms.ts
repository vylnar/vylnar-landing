import type { EarlyAccessPlatform } from './signup'

export interface PlatformEdition {
  id: EarlyAccessPlatform
  name: string
  availability: 'coming-soon' | 'released'
}

// Only an independently approved release changes a platform status. No release is active yet.
export const platformEditions: readonly PlatformEdition[] = [
  { id: 'macos', name: 'macOS', availability: 'coming-soon' },
  { id: 'windows', name: 'Windows', availability: 'coming-soon' },
  { id: 'linux', name: 'Linux', availability: 'coming-soon' },
]

export function availabilityLabel(edition: PlatformEdition): string {
  if (edition.availability === 'released') return 'Released'
  return edition.id === 'macos' ? 'Coming soon · first' : 'Coming soon'
}

export function waitlistState(editions: readonly PlatformEdition[] = platformEditions) {
  const eligible = editions.filter(edition => edition.availability === 'coming-soon')
  return {
    eligible,
    defaultPlatform: eligible.find(edition => edition.id === 'macos')?.id,
  }
}

/** The sentence under the platform list; it follows the release state above. */
export function platformNote(editions: readonly PlatformEdition[] = platformEditions): string {
  const macReleased = editions.some(edition => edition.id === 'macos' && edition.availability === 'released')
  return `${macReleased ? 'Vylnar for macOS is released.' : 'macOS comes first.'} Windows and Linux are planned.`
}
