import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { factsBlockOf } from '@/lib/gate-facts'
import { parseItemAddress } from '@/lib/item-address'
import { runsOnCount } from '@/lib/map-runs-on'

/**
 * POST /api/items/facts { address }: what its registry says about one address (Etap 17, run B,
 * lib/registry-facts.ts), for the /check card and the map's panel. An app route, not part of the
 * public REST API: agents read the same block on the gate's answer (`facts`, `warnings`, `related`).
 * The address is in the body, never in a URL.
 *
 *   200 { data: { facts, warnings: [{ kind, text }], related, runsOn } }   a failed read is `facts.status: "unread"`
 *       `runsOn`: on how many tools it runs, when that is known without asking anything more of GitHub; null = not known
 *   400 not an address · 429 over the limit
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 })
const headers = { 'Cache-Control': 'no-store' }

/** The registry's answer never waits long for the number: past this it is simply not known. */
const RUNS_ON_WAIT_MS = 800

async function factsAndMore(address: string) {
  const counted = runsOnCount(address)
  const block = await factsBlockOf(address)
  const late = new Promise<null>((resolve) => { setTimeout(() => resolve(null), RUNS_ON_WAIT_MS) })
  return { ...block, runsOn: await Promise.race([counted, late]) }
}

export async function POST(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers })
  const body = (await request.json().catch(() => null)) as { address?: unknown } | null
  const address = typeof body?.address === 'string' && body.address.length <= 300 ? body.address : ''
  if (parseItemAddress(address).status !== 'item') return NextResponse.json({ success: false, error: 'not_an_address' }, { status: 400, headers })
  return NextResponse.json({ success: true, data: await factsAndMore(address) }, { headers })
}
