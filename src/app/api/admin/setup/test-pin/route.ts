import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { testPinning } from '@/lib/admin-setup-data'

/**
 * POST /api/admin/setup/test-pin — the "Test pinning" button of /admin/setup (Etap 12c). No body
 * is read: the server picks one seed item that has no atom, pins its derived document and compares
 * the URI (lib/admin-setup-data.ts testPinning). No transaction, no atom, no value of any variable
 * in the answer. Three tests a minute per IP: the only thing a caller can make happen is the same
 * fixed document being pinned again.
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 3, windowMs: 60_000 })
const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

export async function POST(request: NextRequest) {
  const allowed = limiter.take(clientIp(request.headers))
  if (!allowed.ok) return json({ success: false, data: { status: 'error', error: 'rate-limited' } }, 429, { 'Retry-After': String(allowed.retryAfterSeconds) })
  try {
    return json({ success: true, data: await testPinning() }, 200)
  } catch (error) {
    console.error('[admin/setup] pin test failed:', error instanceof Error ? error.message : error)
    return json({ success: false, data: { status: 'error', error: 'request-failed' } }, 503)
  }
}
