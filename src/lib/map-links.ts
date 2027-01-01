/** The map's links (Etap 16). Pure. The slashes of an address stay readable, as on /gate. */

import { ensNameOf, parseItemAddress } from './item-address'
import type { ItemUnusableReason } from './item-address'
import { HOME_MAPS, runsOnReadable } from './map-tools'

const readable = (value: string) => encodeURIComponent(value).replace(/%2F/gi, '/')

export const MAP_HREF = '/map'
/**
 * The map of one address: the link a person sends. `tool`: opened on that one of its tools. `from`: the maps it was
 * opened from, the oldest first (the map opens from the inside, 2026-12-30).
 */
export const mapHref = (address: string, tool?: string, from: readonly string[] = []) => `${MAP_HREF}?q=${readable(address)}${tool ? `&tool=${readable(tool)}` : ''}${from.length ? `&from=${from.map(readable).join(',')}` : ''}`
/** How many maps a link remembers before the open one. */
export const FROM_MAX = 4
/** A tool's card; an agent of the registry has its own. */
export const checkHref = (t: { id: string; address: string; name: string | null }) => (t.name ? `/check/${t.id}` : `/check?q=${encodeURIComponent(t.address)}`)
/** The link preview of one address's map. */
export const mapImageHref = (address: string) => `/map/og?q=${readable(address)}`
/** What two addresses share (run 2): the link a person sends, and its preview. */
export const mapShareHref = (a: string, b: string) => `${MAP_HREF}?q=${readable(a)}&with=${readable(b)}`
export const mapShareImageHref = (a: string, b: string) => `/map/og?q=${readable(a)}&with=${readable(b)}`

/** The same picture for a phone: 1080 x 1350 (sharing a map, 2026-12-30). */
export const tallImage = (imageHref: string) => `${imageHref}${imageHref.includes('?') ? '&' : '?'}size=tall`

/** Where the site is served: a README on GitHub needs the whole address. */
export const MAP_SITE = 'https://agentscore-gilt.vercel.app'
/** A repo's map as a picture (run 2). `repo` is `owner/name` as GitHub spells it. */
export const mapSvgHref = (repo: string) => `/map/${repo}.svg`
/** The line for a README: the picture, linked to the repo's map. `[` and `]` cannot be in a repo's name, so the alt text needs no escaping. */
export const readmeLine = (repo: string, alt: string) => `[![${alt}](${MAP_SITE}${mapSvgHref(repo)})](${MAP_SITE}${mapHref(`github.com/${repo}`)})`

/**
 * What a person typed, as the link will hold it: the one address its thing has, so a query, a user
 * name or a file's path never gets into the page's address. `refused`: said here, and nothing is sent.
 * `config`: a whole config in the one-line field. It is read as a pasted one, and is in no link either.
 */
export function askedOf(raw: string): { status: 'ask'; q: string } | { status: 'refused'; reason: ItemUnusableReason } | { status: 'config' } | { status: 'empty' } {
  const text = raw.trim()
  if (!text) return { status: 'empty' }
  if (/^[{[]/.test(text) || /[\r\n]/.test(text)) return { status: 'config' }
  const ens = ensNameOf(text)
  if (ens) return { status: 'ask', q: ens }
  if (/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+$/.test(text) && !text.split('/')[0].includes('.')) return { status: 'ask', q: `github.com/${text.replace(/\.git$/, '')}` }
  const parsed = parseItemAddress(text)
  if (parsed.status === 'unusable') return { status: 'refused', reason: parsed.reason }
  return { status: 'ask', q: parsed.status === 'item' ? parsed.item.address : text }
}

/** Hosts of public code that the map does not read: a repo there is public, so "not public" would not be true (Etap 20 A). */
const OTHER_CODE = /^(?:www\.)?(?:bitbucket\.org|codeberg\.org|gitee\.com|sourceforge\.net|git\.sr\.ht|salsa\.debian\.org|gitlab\.[a-z0-9.-]+)\/[^/?#]+\/[^/?#]+/i
export const isOtherCodeHost = (address: string): boolean => OTHER_CODE.test(address.trim().replace(/^https?:\/\//i, ''))

/** The repos a map is offered of, on /map. */
export const EXAMPLES = ['openclaw/openclaw', 'intuition-box/Ontology', 'intuition-box/Atlas', 'vercel/ai-chatbot'] as const
const EXAMPLE_ADDRESSES = [...EXAMPLES.map((e) => `github.com/${e}`), ...HOME_MAPS.map((m) => m.address)]
/** "openclaw", "Hermes Agent": a bare name that is one of our examples; null = it is not. */
export function exampleNamed(raw: string): string | null {
  const plain = (s: string) => s.trim().toLowerCase().replace(/[\s_-]+/g, '-')
  const name = plain(raw)
  return EXAMPLE_ADDRESSES.find((a) => plain(a.split('/')[2]) === name) ?? HOME_MAPS.find((m) => plain(m.name) === name)?.address ?? null
}

/**
 * A link to a folder or a file inside a repo (`github.com/o/r/tree/main/src/x`): the repo, and the
 * folder that was meant (Etap 17). The map is of the whole repo; the page says so, on the screen only:
 * the folder is in no link and in no request. A branch whose name has a slash cannot be told from a
 * folder, so the first part after `tree` is taken as the branch.
 */
export function folderLinkOf(raw: string): { repo: string; folder: string } | null {
  const m = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9][A-Za-z0-9-]*)\/([A-Za-z0-9._-]+)\/(tree|blob)\/[^/?#]+\/([^?#]+)/i.exec(raw.trim())
  if (!m) return null
  const parts = m[4].split('/').filter(Boolean)
  const folder = (m[3].toLowerCase() === 'blob' ? parts.slice(0, -1) : parts).join('/')
  return folder && folder.length <= 120 && parts.every((x) => /^[A-Za-z0-9._@+~-]+$/.test(x) && x !== '..' && x !== '.') ? { repo: `${m[1]}/${m[2]}`, folder } : null
}

/**
 * The way to the open map, as the link has it: each entry read as `q` is. One that is no address, or whose own map
 * could not have led anywhere (what it runs on is not public), is dropped, so no word somebody wrote is on the page. The
 * open one itself and a second time the same one are not part of the way; past `FROM_MAX` the nearest ones stay.
 */
export function fromOf(raw: string | null, q: string): string[] {
  const seen = new Set([q.toLowerCase()])
  const way: string[] = []
  // The nearest is last, so it is read first.
  for (const entry of (raw ?? '').split(',').slice(-4 * FROM_MAX).reverse()) {
    const asked = askedOf(entry)
    if (asked.status !== 'ask' || !runsOnReadable(asked.q) || seen.has(asked.q.toLowerCase())) continue
    seen.add(asked.q.toLowerCase())
    way.unshift(asked.q)
    if (way.length === FROM_MAX) break
  }
  return way
}
