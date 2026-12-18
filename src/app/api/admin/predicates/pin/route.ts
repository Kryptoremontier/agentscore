import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { pinThingDocument } from '@/lib/item-pin'
import { workshopEntry } from '@/lib/predicate-workshop'

/**
 * POST /api/admin/predicates/pin — before a NEW atom is created from the workshop (Etap 14k). Body:
 * `{ "key": "<an entry's key>" }`. Only an entry whose payload is a document to pin is taken; the
 * server pins that entry's own document and answers with the URI the service gave. The browser
 * compares it with the address it derived and offers nothing to sign unless they are equal.
 *
 * Nothing but a key is read, so this pins the same fixed documents whoever calls it (the page's
 * guard is a wallet check in the browser). No transaction, no atom, no value of any variable.
 *
 *   200 { data: { uri } }   pinned (the browser judges whether it is the derived URI)
 *   400 not such an entry · 429 over the limit · 503 no pin service, or it did not pin
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 12, windowMs: 60_000 })
const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

export async function POST(request: NextRequest) {
  const allowed = limiter.take(clientIp(request.headers))
  if (!allowed.ok) return json({ success: false, error: 'rate_limited' }, 429, { 'Retry-After': String(allowed.retryAfterSeconds) })
  const body = await request.json().catch(() => null) as { key?: unknown } | null
  const entry = workshopEntry(body?.key)
  if (!entry || entry.payload.kind !== 'document') return json({ success: false, error: 'not_a_document_entry' }, 400)
  try {
    const pinned = await pinThingDocument(entry.payload.thing, entry.payload.data, `predicate ${entry.label}`)
    if (pinned.status === 'pinned' || pinned.status === 'mismatch') return json({ success: true, data: { uri: pinned.uri } }, 200)
    return json({ success: false, error: pinned.why === 'not-configured' ? 'pin_not_configured' : 'pin_failed' }, 503)
  } catch (error) {
    console.error('[admin/predicates] pin failed:', error instanceof Error ? error.message : error)
    return json({ success: false, error: 'pin_failed' }, 503)
  }
}
