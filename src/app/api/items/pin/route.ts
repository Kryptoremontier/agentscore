import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { parseItemAddress } from '@/lib/item-address'
import { lookupItemForServer } from '@/lib/item-data'
import { pinItemDocument } from '@/lib/item-pin'

/**
 * POST /api/items/pin — step 1 of the first statement about an item (Etap 10b). Body:
 * `{ "address": "github.com/owner/repo" }`. The server derives the Thing document from the address
 * (lib/item-address.ts) and pins it (lib/item-pin.ts); the caller then compares `data.uri` with the
 * URI it derived itself and signs nothing unless they are equal.
 *
 * Nothing but the address is read from the request: no bytes, no URL to fetch. The same lookup as
 * /check runs first, so a typo, an unknown package or an address we can't use is refused here too
 * — this is not a pinning service for anything a person types.
 *
 *   200 { data: { uri, alreadyOnList } }   pinned under the derived URI (or the atom already exists)
 *   400 not an address · 404 no such thing · 409 another spelling is the canonical one
 *   429 over the limit · 502 pinned under another URI · 503 no pin right now, or we couldn't check
 *
 * An app route, not part of the public REST API (/api/v1).
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 10, windowMs: 60_000 })
const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
const refuse = (error: string, status: number, extra: Record<string, unknown> = {}) => json({ success: false, error, ...extra }, status)

export async function POST(request: NextRequest) {
  const allowed = limiter.take(clientIp(request.headers))
  if (!allowed.ok) return json({ success: false, error: 'rate_limited', retryAfterSeconds: allowed.retryAfterSeconds }, 429, { 'Retry-After': String(allowed.retryAfterSeconds) })

  const body = await request.json().catch(() => null) as { address?: unknown } | null
  const address = typeof body?.address === 'string' ? body.address.trim() : ''
  const parsed = parseItemAddress(address)
  if (parsed.status !== 'item') return refuse('not_an_address', 400)

  const answer = await lookupItemForServer(address)
  if (!answer || answer.status === 'unusable') return refuse('not_an_address', 400)
  if (answer.status === 'missing') return refuse('no_such_thing', 404)
  if (answer.status === 'unchecked' || answer.status === 'unread') return refuse('could_not_check', 503)
  const item = answer.card.item
  if (!item) return refuse('could_not_check', 503)
  // One tool = one atom: the document pinned is the one of the spelling the card shows, and no other.
  if (item.address !== parsed.item.address) return refuse('another_spelling', 409, { address: item.address })
  // The atom exists: its document was pinned by whoever created it. Nothing to do, and nothing to create.
  if (answer.status === 'atom') return json({ success: true, data: { uri: item.atomUri, alreadyOnList: true } }, 200)

  const pinned = await pinItemDocument({ url: item.url, address: item.address, atomUri: item.atomUri })
  if (pinned.status === 'pinned') return json({ success: true, data: { uri: pinned.uri, alreadyOnList: false } }, 200)
  if (pinned.status === 'mismatch') {
    console.error(`[items/pin] ${pinned.via} pinned ${pinned.uri}, expected ${pinned.expected} for ${item.address}`)
    return refuse('pinned_under_another_uri', 502)
  }
  if (pinned.why === 'not-configured') console.warn('[items/pin] no pin service is configured (ITEM_PIN_SPONSOR_URL, INTUITION_PIN_API_KEY or PINATA_JWT)')
  return refuse(pinned.why === 'not-configured' ? 'pin_not_configured' : 'pin_failed', 503)
}
