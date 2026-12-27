/**
 * The map as a still picture, for its link preview (Etap 16): the same places as on the page
 * (lib/map-layout.ts) and the same marks (lit, dark, a dashed edge for unread, gold lines), as one SVG
 * without its names: the image renderer has no font inside an SVG, so /map/og writes them itself. Pure.
 */

import { MAP_COLORS, MAP_ICONS, type MapIconId } from './map-icons'
import { placeAround, placeWhole, roughMeasure } from './map-layout'
import type { SceneData } from './map-scene'

const AMBER = '#F5A524'
const PALE = '#FFD27A'
const THREAD = '#8D8675'

export interface MapImage { svg: string; width: number; height: number; names: Array<{ text: string; x: number; y: number; strong: boolean }> }

const n = (v: number) => Math.round(v * 10) / 10
const icon = (id: MapIconId, x: number, y: number, size: number, colour: string) =>
  `<g transform="translate(${n(x - size / 2)} ${n(y - size / 2)}) scale(${n((size / 24) * 100) / 100})" fill="none" stroke="${colour}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${MAP_ICONS[id].map((d) => `<path d="${d}"/>`).join('')}</g>`

export function mapImage(data: Pick<SceneData, 'view' | 'center' | 'tools' | 'lines' | 'nameOfGroup'>, width: number): MapImage {
  const whole = data.view === 'whole'
  const placed = whole
    ? placeWhole(data.tools, data.nameOfGroup, false, width, roughMeasure)
    : { ...placeAround(data.center?.name ?? '', data.tools.map((t) => t.name), width, roughMeasure), groups: [] }
  const { height, center, nodes, groups } = placed
  const at = new Map(data.tools.map((t, i) => [t.id, nodes[i]]))
  const lit = (i: number) => data.tools[i].people === 'lit'
  const parts: string[] = []
  const line = (x1: number, y1: number, x2: number, y2: number, colour: string, w: number, o: number, bend = 0.08) =>
    parts.push(`<path d="M${n(x1)} ${n(y1)}Q${n((x1 + x2) / 2 - (y2 - y1) * bend)} ${n((y1 + y2) / 2 + (x2 - x1) * bend)} ${n(x2)} ${n(y2)}" fill="none" stroke="${colour}" stroke-width="${w}" stroke-opacity="${o}"/>`)

  if (data.center && !whole) {
    if (nodes.length || data.center.people === 'lit') parts.push(`<circle cx="${n(center.x)}" cy="${n(center.y)}" r="${center.r * 2.6}" fill="url(#g)"/>`)
    nodes.forEach((p, i) => line(center.x, center.y, p.x, p.y, lit(i) ? AMBER : '#B8AE98', lit(i) ? 1.8 : 1.1, lit(i) ? 0.75 : 0.35))
  }
  for (const g of groups) data.tools.forEach((t, i) => { if (t.group === g.id) line(g.x, g.y, nodes[i].x, nodes[i].y, THREAD, 1, 0.35) })
  data.lines.forEach((l, i) => {
    const [a, b] = [at.get(l.a), at.get(l.b)]
    if (a && b) line(a.x, a.y, b.x, b.y, PALE, 1.6, 0.6, i % 2 ? 0.16 : -0.16)
  })
  nodes.forEach((p, i) => {
    const t = data.tools[i]
    if (lit(i)) parts.push(`<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(p.r * 2.7)}" fill="url(#g)"/>`)
    parts.push(`<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${p.r}" fill="#12121A"/><circle cx="${n(p.x)}" cy="${n(p.y)}" r="${p.r}" fill="${MAP_COLORS[t.group]}" fill-opacity="${lit(i) ? 0.85 : 0.3}" stroke="${lit(i) ? PALE : THREAD}" stroke-width="1.2"${t.people === 'unread' ? ' stroke-dasharray="3 3"' : ''}/>`)
    parts.push(icon(t.group, p.x, p.y, p.r * 1.05, lit(i) ? '#FFFFFF' : '#C9C5BB'))
  })
  if (data.center && !whole) {
    parts.push(`<circle cx="${n(center.x)}" cy="${n(center.y)}" r="${center.r}" fill="#14110A" stroke="${AMBER}" stroke-width="2.2"/>${icon(data.center.icon, center.x, center.y, center.r * 1.05, PALE)}`)
  }
  const names: MapImage['names'] = []
  const write = (lines: readonly string[], x: number, y: number, strong: boolean) => lines.forEach((text, i) => names.push({ text, x: n(x), y: n(y + i * 15), strong }))
  if (data.center && !whole) write(center.lines, center.x, center.y + center.r + 5, true)
  nodes.forEach((p) => write(p.lines, p.x, p.y + p.r + 5, false))
  for (const g of groups) write(g.lines, g.x, g.labelY - 12, true)
  return {
    width, height, names,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><radialGradient id="g"><stop offset="0" stop-color="${AMBER}" stop-opacity="0.55"/><stop offset="0.4" stop-color="${AMBER}" stop-opacity="0.2"/><stop offset="1" stop-color="${AMBER}" stop-opacity="0"/></radialGradient></defs>${parts.join('')}</svg>`,
  }
}
