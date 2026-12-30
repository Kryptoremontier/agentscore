import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { recordMapCount, type MapCount } from '@/lib/map-asks'

/**
 * POST /api/map/said { from: "map" | "list" | "button" } — a person chose Trust or Against for a tool on
 * a map ("list": on a list's map, which is counted in both numbers), or pressed one of the two buttons
 * under the picture ("button"). One number per UTC day (lib/map-asks.ts): not which tool, not which side, not who.
 * The body carries the one word and nothing else is read from it.
 *
 *   204 counted (or no store: nothing is counted) · 400 anything else · 429 over the limit
 */
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 })
const COUNTED: Record<string, readonly MapCount[]> = { map: ['started'], list: ['says', 'started'], button: ['presses'] }
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function POST(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return new NextResponse(null, { status: 429, headers: NO_STORE })
  const body = await request.json().catch(() => null) as { from?: unknown } | null
  const counted = typeof body?.from === 'string' && Object.hasOwn(COUNTED, body.from) ? COUNTED[body.from] : null
  if (!counted) return new NextResponse(null, { status: 400, headers: NO_STORE })
  await Promise.all(counted.map((what) => recordMapCount(what, request.headers)))
  return new NextResponse(null, { status: 204, headers: NO_STORE })
}
