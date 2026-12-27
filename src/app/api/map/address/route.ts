import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { encodeForCache } from '@/lib/json-codec'
import { mapAnswerOf } from '@/lib/map-address'
import { recordMapRepo } from '@/lib/map-asks'

/**
 * GET /api/map/address?q=<anything /check takes, or owner/name> — what one address runs on, with who
 * spoke about each tool (Etap 16). An app route for /map, not part of the public REST API. A typed
 * address is never fetched: only GitHub, npm and PyPI are asked (lib/repo-read.ts). What was asked
 * is not logged and not counted by address.
 *
 *   200 { data: MapAnswer } (lib/map-address.ts; a failed read is `unread` in it) · 400 nothing asked, or too long · 429 over the limit
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const Q_MAX = 2048
const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 })
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: NO_STORE })
  const q = (request.nextUrl.searchParams.get('q') ?? '').trim()
  if (!q || q.length > Q_MAX) return NextResponse.json({ success: false, error: 'no_address' }, { status: 400, headers: NO_STORE })
  const answer = await mapAnswerOf(q).catch(() => ({ status: 'unread' as const, host: null }))
  // How many, never which one or by whom (lib/map-asks.ts).
  if (answer.status === 'repo' || answer.status === 'no-files') await recordMapRepo(request.headers)
  return NextResponse.json({ success: true, data: encodeForCache(answer) }, { headers: NO_STORE })
}
