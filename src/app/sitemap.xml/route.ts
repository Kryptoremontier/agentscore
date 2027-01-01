import { getAgentsListData } from '@/lib/agents-page-data'
import { agentsPageView } from '@/lib/agents-page-types'
import { sitemapPaths, sitemapXml } from '@/lib/robots'
import { searchEntriesOf } from '@/lib/search-list'

/**
 * GET /sitemap.xml (Etap 19 A): the pages, the seed tools and what people spoke about, from the list's own cached read
 * (lib/agents-page-data.ts). A part that was not read leaves its addresses out and the answer is kept a minute,
 * not an hour: a shorter sitemap is no claim about anyone.
 */
export const dynamic = 'force-dynamic'

export async function GET() {
  const payload = await getAgentsListData().catch(() => null)
  const view = payload ? agentsPageView(payload) : null
  const items = view?.items ?? null
  const atoms = items ? new Set(items.filter((t) => t.atom).map((t) => t.id.toLowerCase())) : null
  const whole = !!view && !view.unreachable && view.agentScore.status === 'ok' && view.cohort.status === 'ok' && view.attestations !== null && items !== null
  return new Response(sitemapXml(sitemapPaths(view ? searchEntriesOf(view) : null, atoms)), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': whole ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'public, s-maxage=60' },
  })
}
