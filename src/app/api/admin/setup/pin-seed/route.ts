import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { pinItemDocument } from '@/lib/item-pin'
import { seedAtomRowOf } from '@/lib/seed-atoms'
import { SEED_ENTRIES } from '@/lib/seed-items'

/**
 * POST /api/admin/setup/pin-seed — step 2 of "Create the missing seed atoms" (Etap 14h). Body:
 * `{ "address": "<a seed's address, exactly as listed>" }`. The server pins that seed's derived
 * document and answers with the URI the service gave; the browser compares it with the URI it
 * derived itself and offers nothing to sign unless every one is equal.
 *
 * Nothing but a seed's address is read: anything else is 400, so this pins the same fixed documents
 * whoever calls it (the page's guard is a wallet check in the browser). No transaction, no atom, no
 * value of any variable in the answer.
 *
 *   200 { data: { uri } }   pinned (the browser judges whether it is the derived URI)
 *   400 not a seed · 429 over the limit · 503 no pin service, or it did not pin
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 2 * SEED_ENTRIES.length, windowMs: 60_000 })
const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

export async function POST(request: NextRequest) {
  const allowed = limiter.take(clientIp(request.headers))
  if (!allowed.ok) return json({ success: false, error: 'rate_limited' }, 429, { 'Retry-After': String(allowed.retryAfterSeconds) })
  const body = await request.json().catch(() => null) as { address?: unknown } | null
  const row = seedAtomRowOf(body?.address)
  if (!row) return json({ success: false, error: 'not_a_seed' }, 400)
  const seed = SEED_ENTRIES.find((s) => s.item.address === row.address)!
  try {
    const pinned = await pinItemDocument({ url: seed.item.url, address: seed.item.address, atomUri: seed.item.atomUri })
    if (pinned.status === 'pinned' || pinned.status === 'mismatch') return json({ success: true, data: { uri: pinned.uri } }, 200)
    return json({ success: false, error: pinned.why === 'not-configured' ? 'pin_not_configured' : 'pin_failed' }, 503)
  } catch (error) {
    console.error('[admin/setup] seed pin failed:', error instanceof Error ? error.message : error)
    return json({ success: false, error: 'pin_failed' }, 503)
  }
}
