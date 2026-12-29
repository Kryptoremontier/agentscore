import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { toolLookup } from '@/lib/map-data'

/**
 * GET /api/map/tool?address=<a tool's address> — the atom a statement about it goes on, asked just
 * before the Trust or Against dialog opens on /map (Etap 16): the lookup /check runs, so an atom that
 * exists in another letter case is used as it is, and a typo never becomes one.
 *
 *   200 { data: ToolLookup } · 400 no address · 429 over the limit
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 })
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: NO_STORE })
  const address = (request.nextUrl.searchParams.get('address') ?? '').trim()
  if (!address || address.length > 300) return NextResponse.json({ success: false, error: 'no_address' }, { status: 400, headers: NO_STORE })
  return NextResponse.json({ success: true, data: await toolLookup(address) }, { headers: NO_STORE })
}

/**
 * POST { address, pasted?, allowed? } — the same lookup with the address in the body, so it is in no
 * URL and no access log (Etap 17). `pasted`: the address came from a person's text; one that is not on
 * our list is answered `ask-first` and nothing is asked of anyone, until the person presses the
 * panel's button and the page sends `allowed`.
 */
export async function POST(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: NO_STORE })
  const body = await request.json().catch(() => null) as { address?: unknown; pasted?: unknown; allowed?: unknown } | null
  const address = typeof body?.address === 'string' ? body.address.trim() : ''
  if (!address || address.length > 300) return NextResponse.json({ success: false, error: 'no_address' }, { status: 400, headers: NO_STORE })
  return NextResponse.json({ success: true, data: await toolLookup(address, body?.pasted === true, body?.allowed === true) }, { headers: NO_STORE })
}
