import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { encodeForCache } from '@/lib/json-codec'
import { mapToolsOf } from '@/lib/map-data'
import { recordMapCount } from '@/lib/map-asks'
import { LIST_MAX, listAddressOf } from '@/lib/map-list'

/**
 * POST /api/map/list { addresses, again? } — who spoke about the tools of a list link (Etap 16, run 2),
 * one request for all of them, in the order the list gives them. Only addresses a list may hold
 * (public repos, npm and PyPI packages, skills), each exactly as the parser writes it, at most 12:
 * anything else is refused whole and nothing of it is logged. An opened list is counted as a number
 * (lib/map-asks.ts): not which list. `again: true` (the page reads again after a statement) is not counted.
 *
 *   200 { data: { tools } } · 400 not a list · 429 over the limit
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 })
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function POST(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: NO_STORE })
  const body = await request.json().catch(() => null) as { addresses?: unknown; again?: unknown } | null
  const given = Array.isArray(body?.addresses) ? body.addresses : null
  if (!given || given.length === 0 || given.length > LIST_MAX || given.some((a) => typeof a !== 'string' || a.length > 300 || listAddressOf(a) !== a)) {
    return NextResponse.json({ success: false, error: 'not_a_list' }, { status: 400, headers: NO_STORE })
  }
  const tools = await mapToolsOf((given as string[]).map((address) => ({ address, in: 'list' as const })), Date.now(), false, true)
  if (body?.again !== true) await recordMapCount('lists', request.headers)
  return NextResponse.json({ success: true, data: encodeForCache({ tools }) }, { headers: NO_STORE })
}
