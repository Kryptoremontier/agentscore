import { type NextRequest } from 'next/server'
import { apiError, corsOptions, withReadLedger } from '@/lib/api-helpers'
import { gateResponse } from '@/lib/gate-route'

/**
 * GET /api/v1/agents/:id/gate?minTier=trusted | ?minPeople=1&area=Crypto%20%2F%20Onchain
 *
 * The trust gate (Etap 7, lib/trust-gate.ts): allow / deny / unknown for paying or delegating to
 * this agent, under the caller's policy (default `{ minTier: "trusted" }`), with who trusts it, for
 * what, and the data's age. A policy that doesn't parse is refused (400), never a silent deny.
 * `unknown` (a failed read) is never cached; only the policy parameters are read.
 *
 * `:id` is anything /check takes (lib/gate-any-id.ts): an Intuition term id, an ERC-8004 id
 * (`8453:1380` or the CAIP form, percent-encoded), the wallet that registered the agent, an exact
 * name, or (Etap 13) a tool's address, percent-encoded. More than one agent fits → `unknown` with
 * `candidates`. The same answer as `GET /api/v1/gate?q=`, which takes an address without encoding
 * games (lib/gate-route.ts).
 */
async function handleGET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: given } = await params
  if (!given) return apiError('Agent ID is required', 400)
  // A CAIP id, a name or an address arrives percent-encoded; a term id is unchanged by this.
  let id = given
  try { id = decodeURIComponent(given) } catch { /* a literal "%": as given */ }
  return gateResponse(request, id)
}

export async function OPTIONS() {
  return corsOptions()
}

// One read ledger per request: meta.dataAgeSeconds (lib/server-cache.ts).
export const GET = withReadLedger(handleGET)
