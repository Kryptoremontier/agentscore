import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { getHonestWarnings } from '@/lib/honest-warnings-data'

/**
 * GET /api/items/warnings?id=<atom term id> — the two honest warnings about one item (Etap 12,
 * lib/honest-warnings.ts), for the person's dialog before signing. An app route, not part of the
 * public REST API (/api/v1): the warnings are for the person, never part of any count or answer.
 *
 *   200 { data: { warnings, readAt } }   each warning appears only when true; [] = none is true
 *   400 not a term id · 429 over the limit · 503 couldn't read → the dialog shows no line
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 })
const TERM_ID = /^0x[0-9a-fA-F]{64}$/

export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) {
    return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: { 'Cache-Control': 'no-store' } })
  }
  const id = request.nextUrl.searchParams.get('id') ?? ''
  if (!TERM_ID.test(id)) return NextResponse.json({ success: false, error: 'not_a_term_id' }, { status: 400, headers: { 'Cache-Control': 'no-store' } })
  const data = await getHonestWarnings(id)
  if (!data) return NextResponse.json({ success: false, error: 'unread' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'private, max-age=30' } })
}
