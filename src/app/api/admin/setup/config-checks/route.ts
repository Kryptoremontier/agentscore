import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { readConfigChecks } from '@/lib/config-checks'

/**
 * GET /api/admin/setup/config-checks — how many configs were checked in the last 14 days, how many
 * of them met a registry warning, and how many sessions said something afterwards (Etap 17, run B),
 * for /admin/setup. Three numbers: which addresses, and who, are kept nowhere.
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 12, windowMs: 60_000 })
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: NO_STORE })
  return NextResponse.json({ success: true, data: await readConfigChecks() }, { headers: NO_STORE })
}
