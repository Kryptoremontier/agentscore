/**
 * A list of tools as a map that can be sent (Etap 16, run 2). Pure and browser-safe.
 *
 * People already post "the five tools I checked". Pasted on /map, such a text draws a private map
 * (lib/map-read.ts). This module is what turns it into a link, under four rules:
 *
 * - Only public repos, npm and PyPI packages and skill addresses. A website, a server's host or
 *   anything read from a config's command never goes into a link (`listOfRead`), so a config gets none.
 * - At most 12 addresses, in the order given, the same address once. A 13th is refused, never dropped
 *   silently.
 * - The link holds addresses and nothing else: no title, no word a person wrote. What is not an
 *   address in a link somebody made by hand is left out and never shown (`parseList`).
 * - It is only an order of somebody's choosing: nothing counts it, and it is never called a rank.
 */

import { parseItemAddress, type ItemKind } from './item-address'
import type { ReadTools } from './map-read'

/** How many tools one list holds. */
export const LIST_MAX = 12
/** What a list may name: things anybody can open and read. */
export const LIST_KINDS: readonly ItemKind[] = ['github-repo', 'github-skill', 'npm', 'pypi']

/** The address as the parser writes it, when it is one a list may hold; null = it is not. */
export function listAddressOf(raw: string): string | null {
  const parsed = parseItemAddress(raw.trim())
  return parsed.status === 'item' && LIST_KINDS.includes(parsed.item.kind) ? parsed.item.address : null
}

/** The same address once, in any letter case, the first spelling kept. */
const folded = (addresses: readonly string[]): string[] => addresses.filter((a, i) => addresses.findIndex((x) => x.toLowerCase() === a.toLowerCase()) === i)

export type ListOffer =
  /** Every tool of the text can go into a link: exactly these addresses, in this order. */
  | { status: 'ok'; addresses: string[] }
  /** `other`: it names a website, a server or an image too. `config`: something was read from a config or a command. `many`: more than a list holds. */
  | { status: 'no'; why: 'other' | 'config' | 'many'; count: number }

/**
 * Can what was pasted get a link? Only when every tool in it was written as an address on its own
 * (never read out of a config entry or a command) and each is a kind a list may hold.
 */
export function listOfRead(read: ReadTools): ListOffer | null {
  if (read.tools.length === 0) return null
  if (read.own > 0 || read.unnamed > 0 || read.tools.some((t) => t.in !== 'list')) return { status: 'no', why: 'config', count: read.tools.length }
  const addresses = folded(read.tools.map((t) => listAddressOf(t.address) ?? ''))
  if (addresses.includes('')) return { status: 'no', why: 'other', count: read.tools.length }
  if (addresses.length > LIST_MAX) return { status: 'no', why: 'many', count: addresses.length }
  return { status: 'ok', addresses }
}

const readable = (value: string) => encodeURIComponent(value).replace(/%2F/gi, '/').replace(/%40/g, '@')

/** The link of a list: its addresses and nothing else. */
export const listHref = (addresses: readonly string[]) => `/map?list=${addresses.map(readable).join(',')}`
/** Its link preview. */
export const listImageHref = (addresses: readonly string[]) => `/map/og?list=${addresses.map(readable).join(',')}`

export type ParsedList =
  /** `left`: how many entries of the link were not an address a list may hold. They are counted, never shown. */
  | { status: 'list'; addresses: string[]; left: number }
  /** More than a list holds: refused whole, so nobody is shown a part of what somebody sent. */
  | { status: 'many' }
  | { status: 'none' }

/** A link's `list` value → its addresses. Anything else in it (a title, a sentence, a website) is dropped here. */
export function parseList(raw: string | null | undefined): ParsedList {
  const entries = (raw ?? '').split(',').map((e) => e.trim()).filter(Boolean)
  if (entries.length === 0) return { status: 'none' }
  // Far more entries than a list holds is not a list: it is not even read.
  if (entries.length > LIST_MAX * 4) return { status: 'many' }
  const good = folded(entries.map(listAddressOf).filter((a): a is string => a !== null))
  if (good.length > LIST_MAX) return { status: 'many' }
  if (good.length === 0) return { status: 'none' }
  return { status: 'list', addresses: good, left: entries.length - entries.map(listAddressOf).filter((a) => a !== null).length }
}

/** Several addresses in one line (typed into /check): the list they make, or null when it is not one. */
export function listOfLine(text: string): string[] | null {
  const words = text.trim().split(/[\s,;]+/).filter(Boolean)
  if (words.length < 2 || words.length > LIST_MAX * 4) return null
  const addresses = words.map(listAddressOf)
  if (addresses.some((a) => a === null)) return null
  const list = folded(addresses as string[])
  return list.length >= 2 && list.length <= LIST_MAX ? list : null
}
