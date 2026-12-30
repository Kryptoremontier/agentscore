/**
 * What the picture is given (Etap 16), from the tools that were read: shared by the page and the link
 * preview, so the two never draw different people. Pure.
 */

import { decodeCategory } from './item-category'
import { familiesOf } from './map-families'
import type { MapIconId } from './map-icons'
import type { SceneCenter, SceneData, SceneTool } from './map-scene'
import type { Shared } from './map-share'
import { groupOf, isSpoken, isWarned, nameOf, sharedLines, type MapGroupId, type MapTool } from './map-tools'
import { CATEGORY_NAMES, CATEGORY_NONE, CATEGORY_UNREAD } from './people-copy'

export const groupName = (id: MapGroupId): string => (id === 'none' ? CATEGORY_NONE : id === 'unread' ? CATEGORY_UNREAD : CATEGORY_NAMES[id])
export const peopleState = (t: MapTool): SceneTool['people'] => (t.people === null ? 'unread' : isSpoken(t) ? 'lit' : 'dark')
/** How many of them somebody has spoken about; null = that read failed for one of them. */
export const litOf = (tools: readonly MapTool[]): number | null => (tools.some((t) => t.people === null) ? null : tools.filter(isSpoken).length)

const middleIcon = (t: MapTool): MapIconId => {
  if (t.kind === 'agent') return 'agent'
  const group = groupOf(decodeCategory(t.category))
  if (group !== 'none' && group !== 'unread') return group
  // Code by its address; anything else that has only an address is on the web.
  return /^(?:github\.com|npmjs\.com|pypi\.org|hub\.docker\.com)\//.test(t.address) ? 'coding' : 'web'
}

/** A thing in the middle, or one that was there before. */
export const centerOf = (center: MapTool | string): SceneCenter => (typeof center === 'string'
  ? { id: '', name: center, icon: 'agent', people: 'dark' }
  : { id: center.id, name: nameOf(center), icon: middleIcon(center), people: peopleState(center) })
const toolOf = (t: MapTool, mine: boolean): SceneTool => ({ id: t.id, name: nameOf(t), group: groupOf(decodeCategory(t.category)), people: peopleState(t), mine, ...(isWarned(t) ? { warned: true as const } : {}) })

/** `center`: the thing in the middle, or only a name when it has no address (a pasted config) or is still being read; null = a list: a ring with nothing in the middle. */
export function sceneOf(view: SceneData['view'], center: MapTool | string | null, drawn: readonly MapTool[], mine: ReadonlySet<string>): Omit<SceneData, 'selected' | 'mark'> {
  return {
    view,
    center: center === null ? null : centerOf(center),
    tools: drawn.map((t) => toolOf(t, mine.has(t.id))),
    lines: sharedLines(drawn),
    // The whole map stands by category: a tool has its place there already.
    families: view === 'yours' ? familiesOf(drawn) : [],
    nameOfGroup: groupName,
  }
}

/** Two things and what they share (run 2): `drawn` is what the picture has room for (lib/map-share.ts `drawnShare`). No gold line here, and no families: the lines are from each side to what both run on. */
export function shareSceneOf(a: MapTool, b: MapTool, drawn: Shared): Omit<SceneData, 'selected' | 'mark'> {
  return {
    view: 'share', center: centerOf(a), other: centerOf(b),
    tools: [...drawn.shared.map((t) => toolOf(t, true)), ...drawn.a.map((t) => ({ ...toolOf(t, true), only: 'a' as const })), ...drawn.b.map((t) => ({ ...toolOf(t, true), only: 'b' as const }))],
    lines: [],
    nameOfGroup: groupName,
  }
}
