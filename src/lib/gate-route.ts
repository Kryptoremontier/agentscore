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
import { gateAnswerFor, gateAnswersFor, parseGateAddresses } from './gate-answer'
import { parseDenyOn } from './gate-facts'
import { recordGateCall } from './gate-calls'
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
    policy: q.get('policy'),
  })
  if (!parsed.ok) return apiError(parsed.error, 400)
  // Etap 17: the caller's own rule on what its registry says. A bad value is refused, never ignored.
  const deny = parseDenyOn(q.has('denyOn') ? q.getAll('denyOn') : null)
  if (!deny.ok) return apiError(deny.error, 400)

  // One outside call counted (stats `gateCalls7d`), beside the read — never after it, never able to fail it.
  const [data] = await Promise.all([
    // The decision, then (after every older key) the labels of Etap 14c and what its registry says (Etap 17).
    gateAnswerFor(id, parsed.policy, { trustedWallets: parsed.trustedWallets, denyOn: deny.denyOn }),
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
        // A registry that did not answer is asked again by the next call: such an answer is not kept either.
        'Cache-Control': data.decision === 'unknown' || data.facts.status === 'unread' || data.facts.status === 'partial' ? NO_STORE : cacheControlFor(),
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
      },
    },
  )
}

/** What `POST /api/v1/gate/batch` takes: the addresses, and the policy under the names the GET parameters have. */
export interface GateBatchBody {
  addresses?: unknown
  minTier?: unknown; minPeople?: unknown; area?: unknown; minPeopleITrust?: unknown; trustedWallets?: unknown
  minAgeDays?: unknown; maxPeopleAgainst?: unknown; denyOn?: unknown; policy?: unknown
}

const param = (v: unknown): string | null => (v == null ? null : typeof v === 'string' ? v : typeof v === 'number' ? String(v) : JSON.stringify(v))
const list = (v: unknown): string[] | null => (v == null ? null : Array.isArray(v) ? v.map((x) => String(x)) : [String(v)])

/**
 * Etap 17: `POST /api/v1/gate/batch`: up to GATE_BATCH_MAX addresses under one policy, the same
 * answer per address as `GET /api/v1/gate`, in the order asked. One call is counted, not one per address.
 */
export async function gateBatchResponse(request: NextRequest): Promise<NextResponse> {
  let body: GateBatchBody
  try {
    body = (await request.json()) as GateBatchBody
  } catch {
    return apiError('The body must be JSON: { "addresses": ["github.com/owner/repo", …] } with the policy beside it.', 400)
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return apiError('The body must be a JSON object with "addresses".', 400)
  const asked = parseGateAddresses(body.addresses)
  if (!asked.ok) return apiError(asked.error, 400)
  const parsed = parseGatePolicy({
    minTier: param(body.minTier), minPeople: param(body.minPeople), area: param(body.area), minPeopleITrust: param(body.minPeopleITrust),
    trustedWallets: list(body.trustedWallets) ?? [], minAgeDays: param(body.minAgeDays), maxPeopleAgainst: param(body.maxPeopleAgainst), policy: param(body.policy),
  })
  if (!parsed.ok) return apiError(parsed.error, 400)
  const deny = parseDenyOn(list(body.denyOn))
  if (!deny.ok) return apiError(deny.error, 400)

  const [results] = await Promise.all([
    gateAnswersFor(asked.addresses, parsed.policy, { trustedWallets: parsed.trustedWallets, denyOn: deny.denyOn }),
    recordGateCall(request.headers),
  ])
  return NextResponse.json(
    {
      success: true,
      data: { results },
      meta: { timestamp: new Date().toISOString(), network: process.env.NEXT_PUBLIC_NETWORK || 'testnet', ...freshnessMeta() },
    },
    { headers: { 'Cache-Control': NO_STORE, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } },
  )
}
