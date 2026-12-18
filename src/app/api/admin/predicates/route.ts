import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { readWorkshop } from '@/lib/predicate-workshop-data'

/**
 * GET /api/admin/predicates — what /admin/predicates shows (Etap 14k): for testnet and for mainnet,
 * the MultiVault's answer for every entry's expected id (does it exist, its data), the block and
 * the time read, and the atoms each network's indexer lists under the entries' labels.
 * `?fresh=1` asks the chains again now.
 *
 * An app route, not part of the public REST API (/api/v1). Public chain data only: AdminGuard is a
 * wallet check in the browser, so this route answers anyone. Reads only: nothing is signed or sent.
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 20, windowMs: 60_000 })
const freshLimiter = createRateLimiter({ limit: 6, windowMs: 60_000 })
const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

export async function GET(request: NextRequest) {
  const ip = clientIp(request.headers)
  const fresh = request.nextUrl.searchParams.get('fresh') === '1'
  const allowed = (fresh ? freshLimiter : limiter).take(ip)
  if (!allowed.ok) return json({ success: false, error: 'rate_limited' }, 429, { 'Retry-After': String(allowed.retryAfterSeconds) })
  try {
    return json({ success: true, data: await readWorkshop(fresh) }, 200)
  } catch (error) {
    console.error('[admin/predicates] read failed:', error instanceof Error ? error.message : error)
    return json({ success: false, error: 'not_read' }, 503)
  }
}
