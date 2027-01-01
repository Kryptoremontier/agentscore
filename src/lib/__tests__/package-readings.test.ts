/** Etap 17: a bare package name is offered as two links, and nothing is asked until one is chosen. */
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { packageReadingsOf } from '../package-readings'
import { parseItemAddress } from '../item-address'
import { PackageReadings } from '../../components/shared/PackageReadings'

describe('the readings of a bare name', () => {
  it('"react": a package on npm, or a project on PyPI', () => {
    expect(packageReadingsOf('react')).toEqual([{ host: 'npm', address: 'npmjs.com/package/react', name: 'react' }, { host: 'pypi', address: 'pypi.org/project/react', name: 'react' }])
    expect(packageReadingsOf('  left-pad ')).toEqual([{ host: 'npm', address: 'npmjs.com/package/left-pad', name: 'left-pad' }, { host: 'pypi', address: 'pypi.org/project/left-pad', name: 'left-pad' }])
  })
  it('a scoped name can only be npm\'s; a name with a capital only PyPI\'s, in PyPI\'s own form', () => {
    expect(packageReadingsOf('@playwright/mcp')).toEqual([{ host: 'npm', address: 'npmjs.com/package/@playwright/mcp', name: '@playwright/mcp' }])
    expect(packageReadingsOf('Flask_SQLAlchemy')).toEqual([{ host: 'pypi', address: 'pypi.org/project/flask-sqlalchemy', name: 'flask-sqlalchemy' }])
  })
  it('every reading is an address the parser gives back as it is', () => {
    for (const name of ['react', '@scope/name', 'Django', 'a.b-c_d']) for (const r of packageReadingsOf(name)) {
      const p = parseItemAddress(r.address)
      expect(p.status === 'item' && p.item.address).toBe(r.address)
    }
  })
  it('none for an address, a person, an id of ours, a repo shorthand, or what is no name', () => {
    for (const text of ['', '   ', 'github.com/vercel/ai', 'npmjs.com/package/react', 'https://example.com', 'vitalik.eth', '0x139219107C1eBE569f543C581b3B807Cf6740006', '8453', 'vercel/ai', 'two words', 'a?b', 'x#y', '../etc', `${'a'.repeat(215)}`]) {
      expect(packageReadingsOf(text), text).toEqual([])
    }
  })
  it('reads nothing: the module has no fetch and imports only the address parser', () => {
    const code = readFileSync('src/lib/package-readings.ts', 'utf8')
    expect(code).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon/)
    expect([...code.matchAll(/from '([^']+)'/g)].map((m) => m[1])).toEqual(['./item-address'])
  })
})

describe('the two links', () => {
  it('plain links, never prefetched; the line says nothing is looked up until one is chosen', () => {
    const html = renderToStaticMarkup(createElement(PackageReadings, { asked: 'react', hrefOf: (a: string) => `/check?q=${encodeURIComponent(a)}` }))
    expect(html).toContain('href="/check?q=npmjs.com%2Fpackage%2Freact"')
    expect(html).toContain('href="/check?q=pypi.org%2Fproject%2Freact"')
    expect(html).toContain('Nothing is looked up until you choose one.')
    const code = readFileSync('src/components/shared/PackageReadings.tsx', 'utf8')
    expect(code).not.toMatch(/next\/link|<Link|useEffect|fetch\(/)
  })
  it('draws nothing for what is no bare name', () => {
    expect(renderToStaticMarkup(createElement(PackageReadings, { asked: 'github.com/vercel/ai', hrefOf: (a: string) => a }))).toBe('')
  })
  it('is on the map\'s and on /check\'s "nothing by that name" answers', () => {
    expect(readFileSync('src/components/map/MapPage.tsx', 'utf8')).toMatch(/case 'nothing':[\s\S]{0,300}<PackageReadings asked=\{asked\}/)
    expect(readFileSync('src/app/check/page.tsx', 'utf8')).toMatch(/<PackageReadings asked=\{asked\}/)
  })
})
