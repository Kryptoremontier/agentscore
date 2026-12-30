/**
 * The map's line icons (Etap 16), as path data on a 24 x 24 grid: the canvas, the list under it and the
 * link preview draw the same ones. They are lucide's (ISC License), one per category, never a tool's
 * own logo. The colours are ours: what a tool does, not how good it is. Green and red are not among
 * them: those two are Trust and Against.
 */

import type { MapGroupId } from './map-tools'

export type MapIconId = MapGroupId | 'agent' | 'skill'

export const MAP_ICONS: Record<MapIconId, readonly string[]> = {
  coding: ['m16 18 6-6-6-6', 'm8 6-6 6 6 6'],
  data: ['M3 5a9 3 0 1 0 18 0a9 3 0 1 0-18 0', 'M3 5V19A9 3 0 0 0 21 19V5', 'M3 12A9 3 0 0 0 21 12'],
  web: ['M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0', 'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20', 'M2 12h20'],
  search: ['M3 11a8 8 0 1 0 16 0a8 8 0 1 0-16 0', 'm21 21-4.3-4.3'],
  files: ['M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'],
  communication: ['M7.9 20A9 9 0 1 0 4 16.1L2 22Z'],
  productivity: ['m3 17 2 2 4-4', 'm3 7 2 2 4-4', 'M13 6h8', 'M13 12h8', 'M13 18h8'],
  payments: ['M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M2 10h20'],
  crypto: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
  cloud: ['M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z'],
  security: ['M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z'],
  media: ['M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z', 'M13.5 6.5h.01', 'M17.5 10.5h.01', 'M8.5 7.5h.01', 'M6.5 12.5h.01'],
  none: ['M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z', 'm3.3 7 8.7 5 8.7-5', 'M12 22V12'],
  unread: ['M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z', 'm3.3 7 8.7 5 8.7-5', 'M12 22V12'],
  agent: ['M12 8V4H8', 'M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z', 'M2 14h2', 'M20 14h2', 'M15 13v2', 'M9 13v2'],
  skill: ['M12 7v14', 'M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z'],
}

export const MAP_COLORS: Record<MapGroupId, string> = {
  coding: '#3F7CFF', cloud: '#2AA7E0', data: '#5F8FB0', web: '#1C8FC4', search: '#9AA2B8', files: '#B79A6B', communication: '#3FA0C9',
  productivity: '#C65BD6', payments: '#FF8A3D', crypto: '#E0A53A', security: '#5A74C8', media: '#EF6FA8', none: '#B07A2A', unread: '#5C6570',
}

/** The mark of a tool its registry warns about (Etap 17, run B): amber, never a side's colour. */
export const WARNED = '#E0A94A'

/**
 * Every line the map draws, by what it means: the page's canvas, the link preview, the home page's
 * still picture, the README picture and the legend all take their colour from here. Gold means one
 * thing: the same person said both worked. Nothing that starts in the middle is ever gold
 * (map-line-colours.test.ts reads what each picture paints against the legend's words).
 */
export type MapLineKind = 'together' | 'lit' | 'dark' | 'thread' | 'family'
export const MAP_LINES: Record<MapLineKind, string> = {
  /** Between two tools: the same person said both worked. */
  together: '#FFD27A',
  /** From the middle to a tool somebody has spoken about: a soft light one. */
  lit: '#E6EAF0',
  /** From the middle to a tool nobody has spoken about. */
  dark: '#A9A69E',
  /** To a side's own small dot, or from a group's middle to its tools. */
  thread: '#8D8675',
  /** Between two tools that go together by what npm says (lib/map-families.ts). */
  family: '#9DB4C9',
}
