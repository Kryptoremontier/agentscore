/**
 * Writes docs/SITE_MAP.md from src/lib/site-map.ts (Etap 14). Run from the repo root:
 *   npm run site-map
 * site-map.test.ts checks the file is exactly this.
 */
import { writeFileSync } from 'node:fs'
// A computed path: node strips the types at run time; the type-check doesn't follow it.
const modulePath = new URL('../src/lib/site-map.ts', import.meta.url).href
const { renderSiteMap } = (await import(modulePath)) as typeof import('../src/lib/site-map')
writeFileSync('docs/SITE_MAP.md', renderSiteMap())
console.log('docs/SITE_MAP.md written')
