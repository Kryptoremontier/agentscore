/**
 * A bare package name ("react") is not an address: it can be a package on npm or a project on PyPI
 * (Etap 17). The two readings are offered as links, and nothing is asked of a registry until one is
 * chosen. Pure: it builds addresses, it reads nothing.
 */

import { parseItemAddress } from './item-address'

export interface PackageReading {
  host: 'npm' | 'pypi'
  /** The address its registry page has: `npmjs.com/package/react`. */
  address: string
  /** The name its registry knows it by. */
  name: string
}

/** An id of ours, never a package's name: a wallet or a term id, an ERC-8004 number. */
const OURS = /^(?:0x[0-9a-f]+|\d+)$/i

/** The readings of what was typed; none when it is an address already, a person, or no package's name. */
export function packageReadingsOf(raw: string): PackageReading[] {
  const text = raw.trim()
  if (!text || text.length > 214 || !/^[@A-Za-z0-9._~/-]+$/.test(text) || OURS.test(text)) return []
  if (parseItemAddress(text).status !== 'not-an-address') return []
  // `owner/name` is a repo on the map; only a scoped name (`@scope/name`) has a slash on npm.
  if (text.includes('/') && !text.startsWith('@')) return []
  const out: PackageReading[] = []
  const reading = (host: PackageReading['host'], address: string) => {
    const parsed = parseItemAddress(address)
    if (parsed.status === 'item' && parsed.item.kind === host) out.push({ host, address: parsed.item.address, name: parsed.item.address.replace(/^(?:npmjs\.com\/package|pypi\.org\/project)\//, '') })
  }
  // npm's names are lower case; a name with a capital can only be PyPI's.
  if (text === text.toLowerCase()) reading('npm', `npmjs.com/package/${text}`)
  if (!text.startsWith('@')) reading('pypi', `pypi.org/project/${text}`)
  return out
}
