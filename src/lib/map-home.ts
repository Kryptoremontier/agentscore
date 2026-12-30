/**
 * The map on the home page (Etap 16, run 1d), as data: the three examples, what is said over each,
 * and where everything stands on a phone and on a wider screen. Pure. The server works it out once per
 * regeneration of the page (lib/map-home-data.ts), so the HTML carries the words, the numbers and a
 * still picture, and a visitor's browser asks nobody anything about them.
 *
 * The same answer as /map's (lib/map-address.ts), the same order (lib/map-tools.ts), the same places
 * (lib/map-layout.ts) and the same picture (lib/map-scene.ts). An answer that was not a read repo has
 * no number: `status: 'unread'`.
 */

import type { MapAnswer } from './map-address'
import { placeAround, type Measure, type Places } from './map-layout'
import { litOf, sceneOf } from './map-scene-data'
import { familyPlaces } from './map-families'
import type { SceneData } from './map-scene'
import { countedOf, drawnOf, inMapOrder, shortName } from './map-tools'
import { mapHeadingEnd } from './people-copy'

/** The three chips. `name` is what people call it; the address is the repo's own. The first one is on the page when it opens. */
export const HOME_MAPS = [
  { name: 'OpenClaw', address: 'github.com/openclaw/openclaw' },
  { name: 'Claude Code Action', address: 'github.com/anthropics/claude-code-action' },
  { name: 'Hermes Agent', address: 'github.com/NousResearch/hermes-agent' },
] as const

/** The two pictures' own widths; each is scaled to its place. The phone's is a phone's column, 390 less its margins. */
export const HOME_WIDTHS = { phone: 358, wide: 520 } as const
/** The names' size in each picture, and how wide a letter of Inter is there, on the wide side (`roughMeasure`, scaled). */
export const HOME_TYPE = { phone: 11.5, wide: 13 } as const
const measureAt = (size: keyof typeof HOME_TYPE): Measure => (text) => text.length * 7.2 * (HOME_TYPE[size] / 13)
export type HomeSize = keyof typeof HOME_WIDTHS

export interface HomeMap {
  name: string
  address: string
  status: 'read' | 'unread'
  /** "OpenClaw runs on 72 tools.": the tools its main folder names, as on /map. null = not read, and no number. */
  count: number | null
  /** The number counts everything its packages name, because its main folder names none (Etap 17: said beside the number). */
  allInFolders: boolean
  /** "Nobody has said if they work."; null = there is no number to say it about. */
  said: string | null
  /** When the oldest read behind it was made. */
  readAt: string | null
  /** What is drawn. A tool's id here is its address: a tap opens it. */
  scene: Pick<SceneData, 'view' | 'center' | 'tools' | 'lines' | 'families'>
  places: Record<HomeSize, Places>
}

/** The places of the last names and families: the page is worked out again every few minutes, and its names seldom change. */
let kept: { names: string; phone: Places[]; wide: Places[] } | null = null

export function homeMapsOf(answers: ReadonlyArray<{ answer: MapAnswer | null; readAt: string | null }>): HomeMap[] {
  const drawn = HOME_MAPS.map(({ name, address }, i) => {
    const { answer, readAt } = answers[i] ?? { answer: null, readAt: null }
    if (answer?.status !== 'repo' || answer.tools.length === 0) {
      const scene: HomeMap['scene'] = { view: 'yours', center: { id: address, name: shortName(address), icon: 'agent', people: 'dark' }, tools: [], lines: [] }
      return { name, address, status: 'unread' as const, count: null, allInFolders: false, said: null, readAt: null, scene }
    }
    const shown = drawnOf(inMapOrder(answer.tools))
    const { view, center, tools, lines, families } = sceneOf('yours', answer.center, shown, new Set())
    const addressOf = new Map(shown.map((t) => [t.id, t.address]))
    const scene: HomeMap['scene'] = {
      view, center: center && { ...center, id: address },
      tools: tools.map((t) => ({ ...t, id: addressOf.get(t.id)! })),
      lines: lines.map((l) => ({ ...l, a: addressOf.get(l.a)!, b: addressOf.get(l.b)! })),
      families: families?.map((f) => ({ members: f.members.map((id) => addressOf.get(id)!), lines: f.lines.map(([a, b]) => [addressOf.get(a)!, addressOf.get(b)!]) })),
    }
    const counted = countedOf(answer.tools)
    return { name, address, status: 'read' as const, count: counted.main, allInFolders: counted.allInFolders, said: mapHeadingEnd(answer.tools.length, litOf(answer.tools)), readAt, scene }
  })
  // One height for the three: changing the map moves nothing on the page.
  const place = (size: HomeSize, atLeast: number) => drawn.map((m) => placeAround(m.scene.center!.name, m.scene.tools.map((t) => t.name), HOME_WIDTHS[size], measureAt(size), { atLeast, tight: true, families: familyPlaces(m.scene) }))
  const sized = (size: HomeSize): Places[] => {
    let placed = place(size, 0)
    for (let tries = 0; tries < 8 && new Set(placed.map((p) => p.height)).size > 1; tries++) placed = place(size, Math.max(...placed.map((p) => p.height)))
    return placed.map((p) => rounded({ width: HOME_WIDTHS[size], type: HOME_TYPE[size], ...p }))
  }
  const names = JSON.stringify(drawn.map((m) => [m.scene.tools.map((t) => t.name), familyPlaces(m.scene)]))
  if (kept?.names !== names) kept = { names, phone: sized('phone'), wide: sized('wide') }
  const { phone, wide } = kept
  return drawn.map((m, i) => ({ ...m, places: { phone: phone[i], wide: wide[i] } }))
}

const r1 = (v: number) => Math.round(v * 10) / 10
const rounded = (p: Places): Places => ({ ...p, center: { ...p.center, x: r1(p.center.x), y: r1(p.center.y) }, nodes: p.nodes.map((n) => ({ ...n, x: r1(n.x), y: r1(n.y) })) })
