/**
 * The map as a still picture, for its link preview (Etap 16): the same places as on the page
 * (lib/map-layout.ts) and the same marks (lit, dark, a dashed edge for unread, the lines of `MAP_LINES`), as one SVG
 * without its names: the image renderer has no font inside an SVG, so /map/og writes them itself. Pure.
 */

import { MAP_COLORS, MAP_ICONS, MAP_LINES, WARNED, type MapIconId, type MapLineKind } from './map-icons'
import { placeAround, placeShare, placeWhole, roughMeasure, type Center, type Measure, type PlacedGroup, type Places } from './map-layout'
import { controlOf, othersOf, passing, pointsOf, shareLines } from './map-lines'
import { familyPlaces } from './map-families'
import type { SceneData } from './map-scene'

const AMBER = '#F5A524'
const PALE = '#FFD27A'
const THREAD = '#8D8675'

export interface MapImage { svg: string; width: number; height: number; names: Array<{ text: string; x: number; y: number; strong: boolean }> }

const n = (v: number) => Math.round(v * 10) / 10
const icon = (id: MapIconId, x: number, y: number, size: number, colour: string) =>
  `<g transform="translate(${n(x - size / 2)} ${n(y - size / 2)}) scale(${n((size / 24) * 100) / 100})" fill="none" stroke="${colour}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${MAP_ICONS[id].map((d) => `<path d="${d}"/>`).join('')}</g>`

type Drawn = Pick<SceneData, 'view' | 'center' | 'tools' | 'lines' | 'families' | 'other'>

export function mapImage(data: Drawn & Pick<SceneData, 'nameOfGroup'>, width: number, shared = false): MapImage {
  const [measure, uncut, pad]: [Measure, boolean, number] = shared ? [(text) => (roughMeasure(text) * SHARED_TYPE) / 13, true, ROUND] : [roughMeasure, false, 0]
  const both = data.view === 'share' && data.center && data.other
    ? placeShare(data.center.name, data.other.name, data.tools.filter((t) => !t.only).map((t) => t.name), data.tools.filter((t) => t.only === 'a').length, data.tools.filter((t) => t.only === 'b').length, width, measure, uncut)
    : null
  const placed: Pick<Places, 'height' | 'center' | 'nodes'> & { groups: PlacedGroup[]; other?: Center } = both ? { ...both, center: both.centers[0], other: both.centers[1], groups: [] }
    : data.view === 'whole' ? placeWhole(data.tools, data.nameOfGroup, false, width, measure)
    : { ...placeAround(data.center?.name ?? '', data.tools.map((t) => t.name), width, measure, { ring: data.center === null, families: familyPlaces(data), uncut }), groups: [] }
  const names: MapImage['names'] = []
  const write = (lines: readonly string[], x: number, y: number, strong: boolean) => lines.forEach((text, i) => names.push({ text, x: n(x), y: n(y + i * 15), strong }))
  if (data.center && data.view !== 'whole') write(placed.center.lines, placed.center.x, placed.center.y + placed.center.r + 5, true)
  if (placed.other) write(placed.other.lines, placed.other.x, placed.other.y + placed.other.r + 5, true)
  placed.nodes.forEach((p) => write(p.lines, p.x, p.y + p.r + 5, false))
  for (const g of placed.groups) write(g.lines, g.x, g.labelY - 12, true)
  return {
    width, height: placed.height, names,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width + 2 * pad}" height="${placed.height + 2 * pad}" viewBox="${-pad} ${-pad} ${width + 2 * pad} ${placed.height + 2 * pad}">${marksOf(data, placed, 'g', { width, height: placed.height })}</svg>`,
  }
}

/** The picture that fills a room best: tried at several widths, the one drawn largest is taken. No name is cut inside a word, and names are `SHARED_TYPE` large. */
export function mapImageIn(data: Drawn & Pick<SceneData, 'nameOfGroup'>, room: { width: number; height: number }): { image: MapImage; scale: number } {
  let best: { image: MapImage; scale: number } | null = null
  // Every tool on the list needs a wide picture: in a narrow one its dots are a phone's.
  for (let width = data.view === 'whole' ? 640 : 340; width <= 820; width += 20) {
    const image = mapImage(data, width, true)
    const scale = Math.min(room.width / image.width, room.height / image.height, LARGEST)
    if (!best || scale > best.scale) best = { image, scale }
  }
  return best!
}
/** The size of a name in the picture a person shares (13 on the page): it is looked at on a phone, small. */
export const SHARED_TYPE = 14.5
/** Room kept round that picture for the light of a tool at its edge. */
export const ROUND = 48
/** One tool alone is not drawn as large as the room. */
const LARGEST = 2.6

/** Everything in the picture but its names, as SVG markup. `glow`: the id of its gradient, one per picture on a page. */
export function marksOf(data: Drawn, { center, nodes, groups, other }: Pick<Places, 'center' | 'nodes'> & { groups: readonly PlacedGroup[]; other?: Center }, glow: string, size: { width: number; height: number } = { width: Infinity, height: Infinity }): string {
  const whole = data.view === 'whole'
  const at = new Map(data.tools.map((t, i) => [t.id, nodes[i]]))
  const lit = (i: number) => data.tools[i].people === 'lit'
  const parts: string[] = []
  const line = (x1: number, y1: number, x2: number, y2: number, kind: MapLineKind, w: number, o: number, bend = 0.08) =>
    parts.push(`<path d="M${n(x1)} ${n(y1)}Q${n((x1 + x2) / 2 - (y2 - y1) * bend)} ${n((y1 + y2) / 2 + (x2 - x1) * bend)} ${n(x2)} ${n(y2)}" fill="none" stroke="${MAP_LINES[kind]}" stroke-width="${w}" stroke-opacity="${o}" data-line="${kind}"/>`)

  if (data.center && other) {
    for (const c of [center, other]) parts.push(`<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${c.r * 2.4}" fill="url(#${glow})"/>`)
    // The page's own curves: bent round every tool they do not go to, fainter where none fits.
    const both = [center, other] as const
    for (const l of shareLines(both, nodes, data.tools.map((t) => t.only), size.width, size.height)) {
      const [from, to] = [both[l.side === 'a' ? 0 : 1], nodes[l.node]]
      const on = !data.tools[l.node].only && lit(l.node)
      const [kind, w, o] = data.tools[l.node].only ? (['thread', 1, 0.4] as const) : on ? (['lit', 1.8, 0.6] as const) : (['dark', 1.1, 0.4] as const)
      const paint = `stroke="${MAP_LINES[kind]}" stroke-width="${w}" data-line="${kind}"`
      const m = controlOf(from, to, l)
      if (l.clear) { parts.push(`<path d="M${n(from.x)} ${n(from.y)}Q${n(m.x)} ${n(m.y)} ${n(to.x)} ${n(to.y)}" fill="none" ${paint} stroke-opacity="${o}"/>`); continue }
      const at = pointsOf(from, to, l)
      passing(at, othersOf(l, both, nodes)).forEach((f, i) => parts.push(`<path d="M${n(at[i].x)} ${n(at[i].y)}L${n(at[i + 1].x)} ${n(at[i + 1].y)}" fill="none" ${paint} stroke-opacity="${f ? n(o * 2) / 10 : o}"/>`))
    }
  } else if (data.center && !whole) {
    if (nodes.length || data.center.people === 'lit') parts.push(`<circle cx="${n(center.x)}" cy="${n(center.y)}" r="${center.r * 2.6}" fill="url(#${glow})"/>`)
    nodes.forEach((p, i) => line(center.x, center.y, p.x, p.y, lit(i) ? 'lit' : 'dark', lit(i) ? 1.8 : 1.1, lit(i) ? 0.6 : 0.35))
  }
  for (const g of groups) data.tools.forEach((t, i) => { if (t.group === g.id) line(g.x, g.y, nodes[i].x, nodes[i].y, 'thread', 1, 0.35) })
  for (const f of data.families ?? []) for (const [from, to] of f.lines) {
    const [a, b] = [at.get(from), at.get(to)]
    if (a && b) line(a.x, a.y, b.x, b.y, 'family', 1.2, 0.8, 0)
  }
  data.lines.forEach((l, i) => {
    const [a, b] = [at.get(l.a), at.get(l.b)]
    if (a && b) line(a.x, a.y, b.x, b.y, 'together', 1.6, 0.6, i % 2 ? 0.16 : -0.16)
  })
  nodes.forEach((p, i) => {
    const t = data.tools[i]
    if (lit(i)) parts.push(`<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(p.r * 2.7)}" fill="url(#${glow})"/>`)
    parts.push(`<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${p.r}" fill="#12121A"/><circle cx="${n(p.x)}" cy="${n(p.y)}" r="${p.r}" fill="${MAP_COLORS[t.group]}" fill-opacity="${lit(i) ? 0.85 : 0.3}" stroke="${lit(i) ? PALE : THREAD}" stroke-width="1.2"${t.people === 'unread' ? ' stroke-dasharray="3 3"' : ''}/>`)
    if (p.r > 7) parts.push(icon(t.group, p.x, p.y, p.r * 1.05, lit(i) ? '#FFFFFF' : '#C9C5BB'))
    // Its registry warns about it (Etap 17, run B): the same small amber dot the live picture draws.
    if (t.warned && p.r > 7) parts.push(`<circle cx="${n(p.x + p.r * 0.72)}" cy="${n(p.y - p.r * 0.72)}" r="${n(Math.max(3.5, p.r * 0.26) + 1.5)}" fill="#12121A"/><circle cx="${n(p.x + p.r * 0.72)}" cy="${n(p.y - p.r * 0.72)}" r="${n(Math.max(3.5, p.r * 0.26))}" fill="${WARNED}" data-warned=""/>`)
  })
  for (const [c, said] of [[center, data.center], [other, data.other]] as const) {
    if (c && said && !whole) parts.push(`<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${c.r}" fill="#14110A" stroke="${AMBER}" stroke-width="2.2"/>${icon(said.icon, c.x, c.y, c.r * 1.05, PALE)}`)
  }
  return `<defs><radialGradient id="${glow}"><stop offset="0" stop-color="${AMBER}" stop-opacity="0.55"/><stop offset="0.4" stop-color="${AMBER}" stop-opacity="0.2"/><stop offset="1" stop-color="${AMBER}" stop-opacity="0"/></radialGradient></defs>${parts.join('')}`
}
