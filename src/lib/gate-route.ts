/**
 * The trust gate's REST answer, shared by `GET /api/v1/gate?q=` and `GET /api/v1/agents/:id/gate`:
 * the same policy parameters, the same lookup (lib/gate-any-id.ts), the same answer.
 *
 * A policy that doesn't parse is refused (400), never a silent `deny` — an address in
 * `trustedWallets` that is not a wallet included. `unknown` (a failed read) is never cached. Only
 * the policy parameters are read: nothing else in the request can change a decision.
 */

import { type NextRequest, NextResponse } from 'next/server'
import { apiError, cacheControlFor, freshnessMeta, NO_STORE } from './api-helpers'
import { trustGateFor } from './gate-any-id'
import { recordGateCall } from './gate-calls'
import { withGateLabels } from './gate-labels'
import { parseGatePolicy } from './trust-gate'

export async function gateResponse(request: NextRequest, id: string): Promise<NextResponse> {
  const q = request.nextUrl.searchParams
  const parsed = parseGatePolicy({
    minTier: q.get('minTier'),
    minPeople: q.get('minPeople'),
    area: q.get('area'),
    minPeopleITrust: q.get('minPeopleITrust'),
    // Comma-separated, or the parameter repeated.
    trustedWallets: q.getAll('trustedWallets'),
    minAgeDays: q.get('minAgeDays'),
    maxPeopleAgainst: q.get('maxPeopleAgainst'),
  })
  if (!parsed.ok) return apiError(parsed.error, 400)

  // One outside call counted (stats `gateCalls7d`), beside the read — never after it, never able to fail it.
  const [data] = await Promise.all([
    // Etap 14c: kind and the declared category, read after the decision and added after every older key.
    trustGateFor(id, parsed.policy, { trustedWallets: parsed.trustedWallets }).then(withGateLabels),
    recordGateCall(request.headers),
  ])
  return NextResponse.json(
    {
      success: true,
      data,
      meta: { timestamp: new Date().toISOString(), network: process.env.NEXT_PUBLIC_NETWORK || 'testnet', ...freshnessMeta() },
    },
    {
      headers: {
        'Cache-Control': data.decision === 'unknown' ? NO_STORE : cacheControlFor(),
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
      },
    },
  )
}
