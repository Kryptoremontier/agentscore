import { type NextRequest } from 'next/server'
import { corsOptions, withReadLedger } from '@/lib/api-helpers'
import { gateBatchResponse } from '@/lib/gate-route'

/**
 * POST /api/v1/gate/batch (Etap 17)
 * { "addresses": ["npmjs.com/package/@playwright/mcp", "github.com/owner/repo", …], …the policy }
 *
 * Up to 20 addresses under one policy: for each, the answer `GET /api/v1/gate?q=` gives, in the
 * order asked (`data.results[] = { address, answer }`). The policy is the GET parameters' names as
 * JSON fields: `minTier` | `minPeople` (+ `area`) | `minPeopleITrust` with `trustedWallets`,
 * `minAgeDays`, `maxPeopleAgainst`, `denyOn`. A list or a policy that does not parse is a 400.
 * What a config's servers are asked about in one call; no address is ever fetched.
 */
export const dynamic = 'force-dynamic'

export async function OPTIONS() {
  return corsOptions()
}

// One read ledger per request: meta.dataAgeSeconds (lib/server-cache.ts).
export const POST = withReadLedger(gateBatchResponse)
