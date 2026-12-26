import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { encodeForCache } from '@/lib/json-codec'
import { wholeMap } from '@/lib/map-data'

/**
 * GET /api/map/whole — every tool on the list, with its declared category and who spoke about it
 * (Etap 16), for "The whole map" on /map. The list's own cached read; it asks the indexer nothing new.
 *
 *   200 { data: { tools } } · 429 over the limit · 503 the list couldn't be read
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 })
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: NO_STORE })
  const tools = await wholeMap()
  if (!tools) return NextResponse.json({ success: false, error: 'unread' }, { status: 503, headers: NO_STORE })
  return NextResponse.json({ success: true, data: encodeForCache({ tools }) }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } })
}
