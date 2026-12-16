import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { upstashCommandFromEnv } from '@/lib/snapshot-store'
import { readContract } from '@/lib/admin-setup-data'
import { contractMinimumsNow } from '@/lib/admin-setup-contract'
import { markContractSeen } from '@/lib/admin-setup-seen'

/**
 * POST /api/admin/setup/contract-seen — "Mark these as seen" on /admin/setup (Etap 14h). Body:
 * `{ signature, issuedAt }`: the admin wallet's signature of the plain message that names the
 * contract's three values and that time (lib/admin-setup.ts `contractSeenMessage`).
 *
 * The values stored are the ones the contract answers now, never ones a caller sends, and only a
 * signature by the admin wallet over exactly those stores them: this route answers anyone, and
 * "seen" dismisses the owner's warning. No transaction, nothing secret in or out.
 *
 *   200 { data: { status: 'stored', seen } } · 400 not a request · 403 not the admin's signature, or too old
 *   429 over the limit · 503 the store or the contract did not answer
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 6, windowMs: 60_000 })
const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

export async function POST(request: NextRequest) {
  const allowed = limiter.take(clientIp(request.headers))
  if (!allowed.ok) return json({ success: false, error: 'rate_limited' }, 429, { 'Retry-After': String(allowed.retryAfterSeconds) })
  const answer = await markContractSeen(await request.json().catch(() => null), {
    command: upstashCommandFromEnv(),
    contract: () => readContract(contractMinimumsNow),
  })
  if (answer.status === 'stored') return json({ success: true, data: answer }, 200)
  const status = answer.why === 'bad-request' ? 400 : answer.why === 'expired' || answer.why === 'not-admin' ? 403 : 503
  return json({ success: false, error: answer.why }, status)
}
