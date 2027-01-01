/**
 * Etap 14: one question, one place. The site map (`src/lib/site-map.ts`, written out as
 * `docs/SITE_MAP.md`) holds every route under `src/app`, and every page outside the archive and
 * admin is linked from the menu, the footer or another page.
 */
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { SITE_MAP, UNLINKED_ALLOWED, renderSiteMap } from '../site-map'

const ROOT = path.join(__dirname, '..', '..', '..')
const APP = path.join(ROOT, 'src', 'app')

/** Every route Next serves from `src/app`: a folder with a `page.tsx` or a `route.ts(x)`. */
function appRoutes(dir = APP): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) out.push(...appRoutes(full))
    else if (/^(page|route)\.tsx?$/.test(name)) {
      const rel = path.relative(APP, dir).split(path.sep).join('/')
      out.push(rel === '' ? '/' : `/${rel}`)
    }
  }
  return out
}

describe('the site map', () => {
  it('holds every route under src/app, and no route that is not there', () => {
    const routes = [...new Set(appRoutes())].sort()
    const mapped = SITE_MAP.map((e) => e.route)
    expect(routes.filter((r) => !mapped.includes(r)), 'routes missing from the map').toEqual([])
    expect(mapped.filter((r) => !routes.includes(r)), 'map entries with no route').toEqual([])
    expect(new Set(mapped).size, 'a route listed twice').toBe(mapped.length)
  })

  it('every page outside the archive and admin is linked from the menu, the footer or another page', () => {
    const unlinked = SITE_MAP.filter((e) => !UNLINKED_ALLOWED.has(e.group) && !e.byAddress && e.linkedFrom.length === 0).map((e) => e.route)
    expect(unlinked).toEqual([])
    // Etap 19 A: the two a program asks for by address. Neither is a page.
    expect(SITE_MAP.filter((e) => e.byAddress).map((e) => [e.route, e.kind])).toEqual([['/robots.txt', 'route'], ['/api/[[...path]]', 'route']])
  })

  it('every link it names is really there: the file holds the text that links the route', () => {
    const missing: string[] = []
    for (const e of SITE_MAP) {
      for (const l of e.linkedFrom) {
        const file = path.join(ROOT, l.file)
        if (!existsSync(file)) { missing.push(`${e.route}: ${l.file} does not exist`); continue }
        if (!readFileSync(file, 'utf8').includes(l.needle)) missing.push(`${e.route}: ${l.file} has no ${JSON.stringify(l.needle)}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('each entry says what question it answers and who it is for', () => {
    for (const e of SITE_MAP) {
      expect(e.question.trim().length, e.route).toBeGreaterThan(3)
      expect(e.who.trim().length, e.route).toBeGreaterThan(2)
    }
  })

  it('docs/SITE_MAP.md is the map, written out (npm run site-map)', () => {
    expect(readFileSync(path.join(ROOT, 'docs', 'SITE_MAP.md'), 'utf8')).toBe(renderSiteMap())
  })
})
