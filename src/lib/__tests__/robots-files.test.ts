/** Etap 19 A: the files robots ask for, what stays out of an index, and a 404 that is not a page. */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { NOINDEX_PATHS, SITEMAP_PAGES, robotsTxt, sitemapPaths, sitemapXml } from '../robots'
import { API_NOT_FOUND, openApiDocument } from '../openapi'
import { API_V1_ENDPOINTS } from '../api-endpoints'
import { GATE_POLICY_PARAMS } from '../gate-page'
import { SEED_ENTRIES } from '../seed-items'
import type { SearchEntry } from '../search-list'

const hidden = (p: string) => NOINDEX_PATHS.some((rule) => { const base = rule.replace('/:path*', ''); return p === base || p.startsWith(`${base}/`) })

describe('/robots.txt', () => {
  it('everything may be read, the API too; the sitemap and the two files for agents are named', () => {
    const t = robotsTxt()
    expect(t).toMatch(/^User-agent: \*\nAllow: \/$/m)
    expect([...t.matchAll(/^Disallow: (.*)$/gm)].map((m) => m[1])).toEqual(['/api/admin/'])
    for (const f of ['sitemap.xml', 'llms.txt', 'openapi.json']) expect(t).toContain(`https://agentscore-gilt.vercel.app/${f}`)
  })
})

describe('/sitemap.xml', () => {
  const entry = (over: Partial<SearchEntry>) => ({ id: '0xabc', kind: 'item', name: 'x', address: 'github.com/a/x', spoken: true, ...over }) as unknown as SearchEntry
  it('the pages, every seed tool, what people spoke about; nothing of the archive, admin or the lab, and no address twice', () => {
    const seed = SEED_ENTRIES[0]
    const paths = sitemapPaths([entry({ id: '0xa9e', kind: 'agent' as never }), entry({ id: '0xdead' }), entry({ id: '0x51', spoken: false }), entry({ id: seed.item.atomId, address: seed.address })], new Set(['0xdead', seed.item.atomId.toLowerCase()]))
    for (const p of SITEMAP_PAGES) expect(paths).toContain(p)
    expect(paths).toContain('/agents/0xa9e')
    expect(paths).toContain('/check/0xdead')
    expect(paths.join('\n')).not.toContain('0x51')
    expect(paths).toContain(`/check/${seed.item.atomId}`)
    expect(paths.filter((p) => p.startsWith('/check')).length).toBe(1 + SEED_ENTRIES.length + 1)
    expect(new Set(paths).size).toBe(paths.length)
    expect(paths.filter(hidden)).toEqual([])
  })
  it('the list was not read: the pages and the seeds at their lookup address, nobody else', () => {
    const paths = sitemapPaths(null, null)
    expect(paths).toHaveLength(SITEMAP_PAGES.length + SEED_ENTRIES.length)
    expect(paths.slice(SITEMAP_PAGES.length).every((p) => p.startsWith('/check?q='))).toBe(true)
  })
  it('the XML escapes what an address holds', () => {
    expect(sitemapXml(['/check?q=a&b=<c>'])).toContain('/check?q=a&amp;b=&lt;c&gt;</loc>')
  })
})

describe('noindex', () => {
  it('a header from one list, on the archive with its sections, the lab and admin; not on a page that answers a question', () => {
    expect(readFileSync('next.config.js', 'utf8')).toMatch(/require\('\.\/src\/lib\/noindex\.json'\)/)
    expect(readFileSync('next.config.js', 'utf8')).toMatch(/key: 'X-Robots-Tag', value: 'noindex'/)
    for (const p of ['/archive', '/archive/docs', '/archive/topics', '/lab', '/lab/map', '/admin', '/admin/setup', '/explore/intuforge']) expect(hidden(p), p).toBe(true)
    for (const p of SITEMAP_PAGES) expect(hidden(p), p).toBe(false)
  })
})

describe('/openapi.json', () => {
  const doc = openApiDocument() as { openapi: string; paths: Record<string, Record<string, { operationId: string; parameters?: Array<{ name: string; in: string }>; requestBody?: { content: Record<string, { schema: { properties: Record<string, unknown> } }> } }>>; components: { schemas: Record<string, unknown> } }
  it('every route of the API once, each with its own operation id', () => {
    expect(doc.openapi).toBe('3.1.0')
    expect(Object.keys(doc.paths).sort()).toEqual(Object.values(API_V1_ENDPOINTS).map((r) => r.replace(/:(\w+)/g, '{$1}')).sort())
    const ids = Object.values(doc.paths).flatMap((p) => Object.values(p).map((o) => o.operationId))
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('the gate\'s parameters are the ones it reads, `policy` too; the batch takes them in its body', () => {
    const gate = doc.paths['/api/v1/gate'].get.parameters!
    expect(gate.map((p) => p.name).sort()).toEqual(['q', ...GATE_POLICY_PARAMS].sort())
    const body = doc.paths['/api/v1/gate/batch'].post.requestBody!.content['application/json'].schema.properties
    expect(Object.keys(body).sort()).toEqual(['addresses', ...GATE_POLICY_PARAMS].sort())
  })
  it('every path parameter is declared, every $ref resolves, and it says nothing of safety', () => {
    for (const [p, ops] of Object.entries(doc.paths)) for (const o of Object.values(ops)) {
      expect((o.parameters ?? []).filter((x) => x.in === 'path').map((x) => x.name), p).toEqual([...p.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))
    }
    const text = JSON.stringify(doc)
    for (const m of text.matchAll(/"\$ref":"#\/components\/schemas\/(\w+)"/g)) expect(doc.components.schemas).toHaveProperty(m[1])
    expect(text).not.toMatch(/\bis safe\b/i)
  })
})

describe('a 404 under /api', () => {
  it('JSON in the API\'s shape, for every method, without the address asked', async () => {
    const route = await import('@/app/api/[[...path]]/route')
    for (const m of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const) {
      const res = route[m]()
      expect(res.status, m).toBe(404)
      expect(res.headers.get('content-type')).toContain('application/json')
      expect(await res.json()).toEqual(API_NOT_FOUND)
    }
    expect(JSON.stringify(API_NOT_FOUND).length).toBeLessThan(300)
  })
})
