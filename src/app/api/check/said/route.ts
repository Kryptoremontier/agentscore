import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { recordConfigCount } from '@/lib/config-checks'

/**
 * POST /api/check/said — one browser session, after a config check, said something about a tool
 * (Etap 17, run B). It takes no body and stores no address, no wallet and no side: one is added to
 * a day's number (lib/config-checks.ts). The browser sends it once per session (lib/config-said.ts).
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 6, windowMs: 60_000 })
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function POST(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: NO_STORE })
  await recordConfigCount(['said'], request.headers)
  return NextResponse.json({ success: true }, { headers: NO_STORE })
}
