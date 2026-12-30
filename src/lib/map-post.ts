/**
 * What a map says when it is shared (2026-12-30). Pure: the tools the page holds in, one sentence and
 * one link out. Every number is the map's own: how many tools the headline counts, and how many of
 * exactly those worked for somebody. The words are in lib/people-copy.ts (`mapPostYours` and the rest).
 *
 * A map of a pasted text has no post: it stays on the person's screen (components/map/MapPage.tsx).
 */

import { listHref, listImageHref } from './map-list'
import { mapHref, mapImageHref, mapShareHref, mapShareImageHref, tallImage } from './map-links'
import { countedOf, onlyInFolders, type MapTool } from './map-tools'
import { mapPostList, mapPostShare, mapPostYours, type MapPostSaid } from './people-copy'
import { SITE_URL } from './site'

/** How a map was shared: the one word that is counted (lib/map-asks.ts). */
export const SHARE_WAYS = ['sheet', 'x', 'telegram', 'discord', 'link', 'picture'] as const
export type ShareWay = (typeof SHARE_WAYS)[number]

export interface MapPost {
  /** The sentence, before the person changes it. */
  text: string
  /** The map's own link, whole. */
  url: string
  /** The two pictures of this map, on our own address: 1200 x 630, and 1080 x 1350 for a phone. */
  wide: string
  tall: string
  /** What the saved picture is called. */
  file: string
}

/** The headline's tools, and what was said about exactly those. null = who spoke could not be read for one of them. */
export function postFacts(tools: readonly MapTool[]): { n: number; said: MapPostSaid | null } {
  const c = countedOf(tools)
  const counted = c.allInFolders ? tools : tools.filter((t) => !onlyInFolders(t))
  return {
    n: c.main,
    said: counted.some((t) => t.people === null) ? null : { worked: counted.filter((t) => t.people!.for > 0).length, didnt: counted.filter((t) => t.people!.against > 0).length },
  }
}

const fileOf = (name: string) => `map-${name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 80) || 'of-tools'}.png`
const post = (text: string, href: string, image: string, name: string): MapPost => ({ text, url: `${SITE_URL}${href}`, wide: image, tall: tallImage(image), file: fileOf(name) })

/** One thing and what it runs on. null = nothing it runs on was read, so there is no fact to share. */
export function postOfMap(q: string, name: string, tools: readonly MapTool[]): MapPost | null {
  const { n, said } = postFacts(tools)
  return n === 0 ? null : post(mapPostYours(name, n, said), mapHref(q), mapImageHref(q), name)
}
/** Two things and what both run on. */
export const postOfShare = (a: { q: string; name: string }, b: { q: string; name: string }, shared: number): MapPost =>
  post(mapPostShare(a.name, b.name, shared), mapShareHref(a.q, b.q), mapShareImageHref(a.q, b.q), `${a.name}-and-${b.name}`)
/** A public list. */
export const postOfList = (addresses: readonly string[]): MapPost => post(mapPostList(addresses.length), listHref(addresses), listImageHref(addresses), 'of-tools')
