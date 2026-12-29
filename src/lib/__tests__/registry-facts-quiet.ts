/**
 * For tests of other things (Etap 17, run B): a registry that answers and warns about nothing, so a
 * gate answer about a package or a repository is the same on every run. The pure rules stay real
 * (`registryRefOf`, lib/registry-facts.ts); only the reads are replaced. Tests of the facts themselves
 * use recorded registry answers instead (registry-facts.test.ts).
 *
 *   vi.mock('../registry-facts-read', async (orig) => (await import('./registry-facts-quiet')).quietRegistry(await orig()))
 */
import type * as Read from '../registry-facts-read'
import { NO_FACTS, type RegistryFacts } from '../registry-facts'

export const QUIET_READ_AT = '2026-12-29T00:00:00.000Z'
const SOURCE = { npm: 'npm', pypi: 'PyPI', github: 'GitHub' } as const

export function quietFacts(source: RegistryFacts['sources'][number]): RegistryFacts {
  return { ...NO_FACTS, status: 'read', sources: [source], securityHold: false, readAt: QUIET_READ_AT }
}

export function quietRegistry(real: typeof Read): typeof Read {
  return {
    ...real,
    warmFacts: async () => {},
    packageOfRepo: async () => null,
    factsOfAddress: async (address) => {
      const ref = real.registryRefOf(address)
      return { facts: ref ? quietFacts(SOURCE[ref.host]) : NO_FACTS, warnings: [], parts: null }
    },
  }
}
