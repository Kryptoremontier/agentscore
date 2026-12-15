import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { readLabels, readDeclared } from '@/lib/item-labels-data'

/**
 * GET /api/items/labels — what each card on the list says it does (Etap 14c, lib/item-category.ts):
 * id (lowercased) → `coding:github`, `none` or `unread`. Every listed item; an ERC-8004 agent only
 * when its category is not `none` (an absent id is none). An app route of its own, so the list never
 * waits on GitHub, npm or PyPI: the list draws first and the labels arrive after.
 *
 *   200 { data: { labels } }   one category per card; `unread` where that one read failed
 *   ?words=1 → also `declared`: each listed item's address, seed group and the words its source says
 *   (null where that read failed), so anyone can see what a category was made from
 *   429 over the limit · 503 the items or the cohort couldn't be read → every card reads "couldn't read"
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 })

export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) {
    return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: { 'Cache-Control': 'no-store' } })
  }
  try {
    const words = request.nextUrl.searchParams.get('words') === '1'
    const [labels, declared] = await Promise.all([readLabels(), words ? readDeclared() : undefined])
    const complete = !Object.values(labels).includes('unread')
    // A complete answer may be kept a while; one with a card unread is asked again soon.
    return NextResponse.json({ success: true, data: declared ? { labels, declared } : { labels } }, { headers: { 'Cache-Control': complete ? 'public, s-maxage=300, stale-while-revalidate=600' : 'no-store' } })
  } catch {
    return NextResponse.json({ success: false, error: 'unread' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
