import { NextResponse, type NextRequest } from 'next/server'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { encodeForCache } from '@/lib/json-codec'
import { loadRepo, repoOf } from '@/lib/repo-read'
import { mapCenterOf, mapToolsOf } from '@/lib/map-data'

/**
 * GET /api/map/repo?repo=<owner>/<name> — what one public repo runs on, with who spoke about each
 * tool (Etap 16). An app route for /map, not part of the public REST API. The address is a GitHub
 * owner and name that passed the address parser; nothing else can be asked for (lib/repo-read.ts).
 *
 *   200 { data: { answer, center, tools } }   answer.status: read | no-files | missing (four different sentences on the page)
 *   400 not a repository · 429 over the limit · 503 the read failed
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const limiter = createRateLimiter({ limit: 20, windowMs: 60_000 })
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  if (!limiter.take(clientIp(request.headers)).ok) return NextResponse.json({ success: false, error: 'rate_limited' }, { status: 429, headers: NO_STORE })
  const repo = repoOf(request.nextUrl.searchParams.get('repo'))
  if (!repo) return NextResponse.json({ success: false, error: 'not_a_repo' }, { status: 400, headers: NO_STORE })
  const answer = await loadRepo(`${repo.owner}/${repo.name}`.toLowerCase()).catch(() => ({ status: 'unread' as const }))
  if (answer.status === 'unread') return NextResponse.json({ success: false, error: 'unread' }, { status: 503, headers: NO_STORE })
  if (answer.status === 'missing') return NextResponse.json({ success: true, data: { answer, center: null, tools: [] } }, { headers: NO_STORE })
  const [center, tools] = await Promise.all([mapCenterOf(answer.repo), answer.status === 'read' ? mapToolsOf(answer.tools) : []])
  // The names found are in `tools`, each with what is known about it.
  const found = answer.status === 'read' ? { ...answer, tools: undefined } : answer
  return NextResponse.json({ success: true, data: encodeForCache({ answer: found, center, tools }) }, { headers: { 'Cache-Control': 'private, max-age=30' } })
}
