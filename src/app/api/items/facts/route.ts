import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { factsBlockOf } from '@/lib/gate-facts'
import { parseItemAddress } from '@/lib/item-address'

/**
 * POST /api/items/facts { address }: what its registry says about one address (Etap 17, run B,
 * lib/registry-facts.ts), for the /check card and the map's panel. An app route, not part of the
 * public REST API: agents read the same block on the gate's answer (`facts`, `warnings`, `related`).
 * The address is in the body, never in a URL.
 *
 *   200 { data: { facts, warnings: [{ kind, text }], related } }   a failed read is `facts.status: "unread"`
 *   400 not an address · 429 over the limit
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 })
const headers = { 'Cache-Control': 'no-store' }

export async function POST(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers })
  const body = (await request.json().catch(() => null)) as { address?: unknown } | null
  const address = typeof body?.address === 'string' && body.address.length <= 300 ? body.address : ''
  if (parseItemAddress(address).status !== 'item') return NextResponse.json({ success: false, error: 'not_an_address' }, { status: 400, headers })
  return NextResponse.json({ success: true, data: await factsBlockOf(address) }, { headers })
}
