import { type NextRequest } from 'next/server'
import { apiError, corsOptions, withReadLedger } from '@/lib/api-helpers'
import { gateResponse } from '@/lib/gate-route'

/**
 * GET /api/v1/gate?q=<address-or-id>[&minTier=… | &minPeople=…&area=… | &minPeopleITrust=…&trustedWallets=0x…,0x…][&minAgeDays=…][&maxPeopleAgainst=…]
 *
 * The trust gate for anything /check takes (Etap 13, lib/gate-any-id.ts): the address of a tool —
 * a GitHub repository, an npm or PyPI package, an MCP server URL, a website — or an agent's
 * Intuition term id, ERC-8004 id, registering wallet or exact name. allow / deny / unknown under
 * the caller's policy, with the people behind it (`people`, `summary`, `signal`), where a human
 * can say it themselves (`sayUrl`) and the data's age.
 *
 * An address nobody has said anything about is `deny` with `signal: "none"` — not an error and not
 * a warning. The address is never fetched. `GET /api/v1/agents/:id/gate` gives the same answer.
 */
export const dynamic = 'force-dynamic'

async function handleGET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get('q') ?? '').trim()
  if (!q) return apiError('q is required: the address of a tool (github.com/owner/repo) or an agent id', 400)
  if (q.length > 2048) return apiError('q is too long (2048 characters at most)', 400)
  return gateResponse(request, q)
}

export async function OPTIONS() {
  return corsOptions()
}

// One read ledger per request: meta.dataAgeSeconds (lib/server-cache.ts).
export const GET = withReadLedger(handleGET)
