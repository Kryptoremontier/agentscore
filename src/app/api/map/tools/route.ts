import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { encodeForCache } from '@/lib/json-codec'
import { mapToolsOf, namedFromBrowser } from '@/lib/map-data'

/**
 * POST /api/map/tools { tools: [{ address, in }] } — what is known about the tools a pasted config
 * names (Etap 16), one request for all of them. The browser has read the text already
 * (lib/map-read.ts) and sends public addresses only, in the body, never in a URL. Anything that is
 * not an address exactly as the parser writes it is refused here too, and nothing of it is logged.
 * These addresses came from a person's own text (Etap 17): one that is not on our list is never
 * passed on to npm, PyPI or GitHub, so a private package's name stops here.
 *
 *   200 { data: { tools } } · 400 not a list of addresses · 429 over the limit
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const limiter = createRateLimiter({ limit: 20, windowMs: 60_000 })
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function POST(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: NO_STORE })
  const body = await request.json().catch(() => null) as { tools?: unknown } | null
  const named = namedFromBrowser(body?.tools)
  if (!named) return NextResponse.json({ success: false, error: 'not_addresses' }, { status: 400, headers: NO_STORE })
  return NextResponse.json({ success: true, data: encodeForCache({ tools: await mapToolsOf(named, Date.now(), true) }) }, { headers: NO_STORE })
}
