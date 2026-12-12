import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { readSetup } from '@/lib/admin-setup-data'

/**
 * GET /api/admin/setup — what /admin/setup shows (Etap 12c): the age of the /api/v1/stats data,
 * whether Upstash answers, which pin variable is set (its name), whether a WalletConnect project
 * id is set. States and names only: no value of any variable is in the answer.
 *
 * An app route, not part of the public REST API (/api/v1). AdminGuard is a wallet check in the
 * browser, so this route answers anyone who calls it; that is why it carries nothing secret.
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 12, windowMs: 60_000 })
const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

export async function GET(request: NextRequest) {
  const allowed = limiter.take(clientIp(request.headers))
  if (!allowed.ok) return json({ success: false, error: 'rate_limited' }, 429, { 'Retry-After': String(allowed.retryAfterSeconds) })
  try {
    return json({ success: true, data: await readSetup() }, 200)
  } catch (error) {
    console.error('[admin/setup] read failed:', error instanceof Error ? error.message : error)
    return json({ success: false, error: 'could_not_check' }, 503)
  }
}
