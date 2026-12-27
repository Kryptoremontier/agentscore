import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { readMapRepos } from '@/lib/map-asks'

/**
 * GET /api/admin/setup/map-asks — how many times a public repo was put on the map in the last 14 days
 * (Etap 16), for /admin/setup. One number: which repos, and who asked, are kept nowhere.
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 12, windowMs: 60_000 })
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: NO_STORE })
  return NextResponse.json({ success: true, data: await readMapRepos() }, { headers: NO_STORE })
}
