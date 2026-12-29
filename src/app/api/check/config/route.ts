import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { encodeForCache } from '@/lib/json-codec'
import { namedFromBrowser } from '@/lib/map-data'
import { CONFIG_CHECK_MAX, hasWarning } from '@/lib/config-check'
import { configRowsOf } from '@/lib/config-check-data'
import { recordConfigCount } from '@/lib/config-checks'

/**
 * POST /api/check/config { tools: [{ address, in }] } — the config check (Etap 17, run B): for the
 * addresses a person left ticked after pasting their agent's config, what each one's registry says
 * and who has spoken about it. An app route (not /api/v1): an agent asks POST /api/v1/gate/batch.
 *
 * The browser has read the text already (lib/map-read.ts) and sends public addresses only, in the
 * body, never in a URL. Anything that is not an address exactly as the parser writes it is refused,
 * and nothing of a request is logged. These addresses are passed on to npm, PyPI, GitHub and OSV:
 * the box says so beside the ticks (lib/paste-rule.ts).
 *
 *   200 { data: { rows } } · 400 not a list of 1 to 20 addresses · 429 over the limit
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const limiter = createRateLimiter({ limit: 12, windowMs: 60_000 })
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function POST(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: NO_STORE })
  const body = await request.json().catch(() => null) as { tools?: unknown } | null
  const named = namedFromBrowser(body?.tools)
  if (!named || named.length === 0 || named.length > CONFIG_CHECK_MAX) return NextResponse.json({ success: false, error: 'not_addresses' }, { status: 400, headers: NO_STORE })
  const rows = await configRowsOf(named)
  // How many checks, and how many of them met a warning: two numbers and a day (lib/config-checks.ts).
  await recordConfigCount(rows.some(hasWarning) ? ['checks', 'warned'] : ['checks'], request.headers)
  return NextResponse.json({ success: true, data: encodeForCache({ rows }) }, { headers: NO_STORE })
}
