import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { getFirstHundred, firstHundredWire } from '@/lib/first-100-data'

/**
 * GET /api/people/first-100 — the "First 100" marks (Etap 14h, lib/first-100.ts): each holder's
 * wallet and number, and the wallets on the way with the day they would count. An app route of its
 * own (not `/api/v1`): the People block, You and the public record draw first and the marks arrive
 * after. No amount, and nothing here is read by a count, a tier or a decision.
 *
 *   200 { data: { holders, pending, readAt } }
 *   Kept 10 s at the edge: the rows behind it are kept on the server (300 s) and refilled by POST /api/v1/refresh,
 *   so somebody who has just spoken is there on the next page load.
 *   429 over the limit · 503 the read failed → no mark is drawn (never "no mark" as a fact)
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 })

export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) {
    return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: { 'Cache-Control': 'no-store' } })
  }
  const first = await getFirstHundred()
  if (!first) return NextResponse.json({ success: false, error: 'unread' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  return NextResponse.json({ success: true, data: firstHundredWire(first) }, { headers: { 'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=20' } })
}
