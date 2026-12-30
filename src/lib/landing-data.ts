/**
 * The story's server reads (Etap 8b): on the home page until 2026-12-30, now on /how (contexts, story)
 * and /docs (gate). Each page is rendered on the server and regenerated, so the story costs a visitor no JavaScript and no
 * request of its own. Every read goes through what /agents, /check and the REST/MCP gate already use
 * (shared complete-reads cache); each part says how old it is, and a part whose read failed is
 * `failed` — the section says so, never a placeholder.
 *
 * Parts:
 * - contexts: per trust context, the agents people trust for it (lib/landing-story.ts).
 * - story: one agent's trust over time — the most distinct people, ties to the oldest trust event —
 *   from the timeline reader's triples and their positions (lib/trust-events.ts).
 * - gate: a real should_i_trust answer about a real tool's address (Etap 13: lib/gate-any-id.ts
 *   trustGateFor — the REST and MCP gate's own function), JSON as the gate returns it, the people
 *   behind it and its meta.dataAgeSeconds included. Its own read: it does not wait for the list
 *   and does not fail with it.
 */

import { getAgentsListData, getAgentsPageData } from './agents-page-data'
import { agentsPageView, type AgentsPagePayload, type AgentsPageView } from './agents-page-types'
import { checkCardOf, type CheckCard } from './check-agent'
import { agentsByPeople, contextSummaries, featuredContext, pickStoryAgent, topByPeople, type ContextSummary } from './landing-story'
import { fetchAgentTrustEvents, fetchFirstTrust, type FirstTrust, type TrustEvent } from './trust-events'
import { trustGateFor } from './gate-any-id'
import { runWithReadLedger, readWithFreshness } from './server-cache'
import { resolvePersonNames } from './person-names-server'
import type { GateAnswer, GatePolicy } from './trust-gate'

/** How often the landing is regenerated (ISR). Every part prints its own age on top of this. */
export const LANDING_REVALIDATE_SECONDS = 120

/** No part holds the page longer than this: a slow read becomes that section's honest error. */
export const LANDING_READ_TIMEOUT_MS = 20_000

export type Part<T> = { status: 'ok'; value: T } | { status: 'failed' }

export interface StoryCard {
  card: CheckCard
  /** Oldest first. */
  events: TrustEvent[]
  /** ENS names by lowercase wallet (null = none). */
  names: Record<string, string | null>
  /** The first trust in AgentScore's history, when the data shows one (null = none, or unread). */
  first: FirstTrust | null
  /** When the trust events were read (the timeline reader's age). */
  eventsReadAt: string
}

/**
 * The tool the landing asks the gate about (Etap 13): a real address from the seed list
 * (lib/seed-items.ts), the one people have spoken about. Whatever the gate answers is what the
 * section prints: the address is fixed, the answer never is.
 */
export const LANDING_GATE_ADDRESS = 'github.com/intuition-box/ARP'
/** The caller's policy in that example: one person is enough, under the gate's own age rule. */
export const LANDING_GATE_POLICY: GatePolicy = { minPeople: 1 }

export interface GateExample {
  /** The address the gate was asked about, as a caller writes it. */
  address: string
  policy: GatePolicy
  answer: GateAnswer
}

export interface LandingData {
  contexts: Part<{ summaries: ContextSummary[]; featured: ContextSummary | null; dataReadAt: string }>
  story: Part<StoryCard> | { status: 'none' }
  gate: Part<GateExample>
}

function withTimeout<T>(p: Promise<T>, ms = LANDING_READ_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms)
    p.then((v) => { clearTimeout(t); resolve(v) }, (e) => { clearTimeout(t); reject(e) })
  })
}

async function attempt<T>(key: string, read: () => Promise<T>): Promise<Part<T>> {
  try {
    return { status: 'ok', value: await withTimeout(read()) }
  } catch (err) {
    console.warn(`[landing] ${key} unread:`, err instanceof Error ? err.message : err)
    return { status: 'failed' }
  }
}

/** The oldest part of the list behind the contexts (its age, as the list itself prints it). */
function listReadAt(payload: AgentsPagePayload): string | null {
  const parts = [payload.agentScore, payload.cohort, payload.cohortAttestations]
  const at = parts.filter((p) => p.status === 'ok').map((p) => (p as { dataReadAt: string }).dataReadAt).sort()[0]
  return at ?? null
}

function readList() {
  return attempt('agents-page', async () => {
    const payload = await getAgentsPageData()
    const view = agentsPageView(payload)
    if (view.unreachable) throw new Error('list unreachable')
    return { payload, view }
  })
}

/** The contexts part from one list read: null attestations → failed (unknown, never 8 empty contexts). */
function contextsPart(payload: AgentsPagePayload, view: AgentsPageView): LandingData['contexts'] {
  const summaries = contextSummaries(view)
  return summaries
    ? { status: 'ok', value: { summaries, featured: featuredContext(summaries), dataReadAt: listReadAt(payload) ?? new Date().toISOString() } }
    : { status: 'failed' }
}

/**
 * The trust contexts alone — /domains and /domains?context=<slug> (Etap 8b Run B). Etap 14: with the
 * list's tools and skills (getAgentsListData, its items part). The items are their own part: when
 * that read fails, the agents are still there and each context says the tools and skills could not
 * be read. The landing keeps getAgentsPageData (agents only).
 */
export async function getTrustContexts(): Promise<LandingData['contexts']> {
  const list = await attempt('agents-list', async () => {
    const payload = await getAgentsListData()
    const view = agentsPageView(payload)
    if (view.unreachable) throw new Error('list unreachable')
    return { payload, view }
  })
  if (list.status !== 'ok') return { status: 'failed' }
  const { payload, view } = list.value
  const items = payload.items?.status === 'ok' ? payload.items.value : null
  const summaries = contextSummaries(view, items)
  return summaries
    ? { status: 'ok', value: { summaries, featured: featuredContext(summaries), dataReadAt: listReadAt(payload) ?? new Date().toISOString() } }
    : { status: 'failed' }
}

/** 03: what the gate answers about LANDING_GATE_ADDRESS, people and all. */
async function gatePart(): Promise<LandingData['gate']> {
  const answer = await attempt('gate', () => runWithReadLedger(() => trustGateFor(LANDING_GATE_ADDRESS, LANDING_GATE_POLICY)))
  if (answer.status !== 'ok') return { status: 'failed' }
  // An `unknown` answer is a failed read on the gate's side: shown as the error it is, never as an example.
  if (answer.value.decision === 'unknown') return { status: 'failed' }
  return { status: 'ok', value: { address: LANDING_GATE_ADDRESS, policy: LANDING_GATE_POLICY, answer: answer.value } }
}

/** One gate read answers the landing for this long: half of the page's own regeneration time. */
export const LANDING_GATE_TTL_MS = 60_000
let gateKept: { at: number; part: Promise<LandingData['gate']> } | null = null

/**
 * The gate example, read at most once per LANDING_GATE_TTL_MS in this process. Production renders
 * the landing every LANDING_REVALIDATE_SECONDS, so nothing changes there; `next dev` renders it on
 * every request, and each would otherwise ask the indexer for the address's atom again. The
 * answer says how old it is either way. A failed read is not kept: the next render asks again.
 */
function gatePartKept(now: number = Date.now()): Promise<LandingData['gate']> {
  if (gateKept && now - gateKept.at < LANDING_GATE_TTL_MS) return gateKept.part
  const part = gatePart()
  gateKept = { at: now, part }
  void part.then((p) => { if (p.status !== 'ok' && gateKept?.part === part) gateKept = null })
  return part
}

/** Tests only: forget the kept gate example. */
export function resetLandingGateForTests(): void {
  gateKept = null
}

/** The live gate answer on /docs. */
export const getLandingGate = (): Promise<LandingData['gate']> => gatePartKept()

/** What /how shows: the trust contexts, and one agent's trust over time. */
export async function getLandingData(): Promise<Pick<LandingData, 'contexts' | 'story'>> {
  const list = await readList()
  if (list.status !== 'ok') return { contexts: { status: 'failed' }, story: { status: 'failed' } }
  const { payload, view } = list.value
  const contexts = contextsPart(payload, view)

  // The story agent: most people; a tie goes to the oldest first trust event.
  if (!view.attestations) return { contexts, story: { status: 'failed' } }
  const candidates = topByPeople(agentsByPeople(view))
  if (candidates.length === 0) return { contexts, story: { status: 'none' } }
  const eventsById = new Map<string, Part<{ events: TrustEvent[]; readAt: string }>>()
  await Promise.all(candidates.map(async (c) => {
    eventsById.set(c.id, await attempt(`trust-events ${c.id}`, async () => {
      const { value, freshness } = await readWithFreshness(() => fetchAgentTrustEvents(c.id))
      return { events: value, readAt: freshness.dataReadAt }
    }))
  }))
  const firstAt = new Map(candidates.map((c) => {
    const p = eventsById.get(c.id)
    return [c.id, p?.status === 'ok' ? p.value.events[0]?.at ?? null : null] as const
  }))
  const chosen = pickStoryAgent(candidates, firstAt)!
  const card = checkCardOf(chosen.id, payload, view)
  const events = eventsById.get(chosen.id)

  const [first, names] = await Promise.all([
    attempt('first-trust', () => fetchFirstTrust()),
    events?.status === 'ok'
      ? attempt('person-names', () => resolvePersonNames(events.value.events.filter((e) => !e.ens).map((e) => e.wallet)))
      : Promise.resolve({ status: 'failed' } as const),
  ])

  const story: LandingData['story'] = card && events?.status === 'ok'
    ? {
        status: 'ok',
        value: {
          card,
          events: events.value.events,
          names: names.status === 'ok' ? names.value : {},
          first: first.status === 'ok' ? first.value : null,
          eventsReadAt: events.value.readAt,
        },
      }
    : { status: 'failed' }
  return { contexts, story }
}
