/**
 * The files for robots (Etap 19 A): /robots.txt and /sitemap.xml, as text. Pure: the reads are in the routes.
 *
 * What stays out of an index is said with the header `X-Robots-Tag: noindex` (next.config.js reads the same list,
 * lib/noindex.json), never with a Disallow: a page a robot may not open is a page whose noindex it never reads.
 */

import NOINDEX from './noindex.json'
import { SEED_ENTRIES } from './seed-items'
import type { SearchEntry } from './search-list'
import { SITE_URL } from './site'

export const NOINDEX_PATHS: readonly string[] = NOINDEX

/** The pages of the site that answer a question by themselves (docs/SITE_MAP.md): never the archive, admin or the lab. */
export const SITEMAP_PAGES = ['/', '/check', '/map', '/agents', '/domains', '/how', '/docs', '/gate'] as const

export const robotsTxt = (): string => `# AgentScore: which named people trust an AI agent or a tool, which are against it, and for what.
# For an agent: ${SITE_URL}/llms.txt and ${SITE_URL}/openapi.json. The API is public and may be read.
User-agent: *
Allow: /
Disallow: /api/admin/

Sitemap: ${SITE_URL}/sitemap.xml
`

/**
 * The addresses of the sitemap: the pages, the seed tools, then everything people spoke about (either side). Each is
 * the address that answers, never one that redirects: a tool with an atom is its card, one without is the lookup.
 * `atoms` null and `entries` null = the list was not read: the seeds keep their lookup address.
 */
export function sitemapPaths(entries: readonly SearchEntry[] | null, atoms: ReadonlySet<string> | null): string[] {
  const tool = (id: string, address: string) => (atoms?.has(id.toLowerCase()) ? `/check/${id}` : `/check?q=${encodeURIComponent(address).replace(/%2F/gi, '/')}`)
  const paths = [
    ...SITEMAP_PAGES,
    ...SEED_ENTRIES.map((s) => tool(s.item.atomId, s.address)),
    ...(entries ?? []).filter((e) => e.spoken).map((e) => (e.kind === 'agent' ? `/agents/${e.id}` : tool(e.id, e.address ?? e.name))),
  ]
  return [...new Set(paths)]
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

export const sitemapXml = (paths: readonly string[]): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `  <url><loc>${xml(SITE_URL + p)}</loc></url>`).join('\n')}\n</urlset>\n`
