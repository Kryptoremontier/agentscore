/**
 * What the picture is given (Etap 16), from the tools that were read: shared by the page and the link
 * preview, so the two never draw different people. Pure.
 */

import { decodeCategory } from './item-category'
import type { MapIconId } from './map-icons'
import type { SceneData, SceneTool } from './map-scene'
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

/** `center`: the thing in the middle, or only a name when it has no address (a pasted config) or is still being read. */
export function sceneOf(view: SceneData['view'], center: MapTool | string | null, drawn: readonly MapTool[], mine: ReadonlySet<string>): Omit<SceneData, 'selected' | 'mark'> {
  return {
    view,
    center: center === null ? null
      : typeof center === 'string' ? { id: '', name: center, icon: 'agent', people: 'dark' }
      : { id: center.id, name: nameOf(center), icon: middleIcon(center), people: peopleState(center) },
    tools: drawn.map((t) => ({ id: t.id, name: nameOf(t), group: groupOf(decodeCategory(t.category)), people: peopleState(t), mine: mine.has(t.id), ...(isWarned(t) ? { warned: true as const } : {}) })),
    lines: sharedLines(drawn),
    nameOfGroup: groupName,
  }
}
