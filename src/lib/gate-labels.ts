/**
 * Etap 14c — the labels for agents that ask: `kind` and `category` on the gate's answer (REST
 * `/api/v1/gate`, `/api/v1/agents/:id/gate`, MCP `should_i_trust`) and on the agent objects of
 * `/api/v1/agents`, `/api/v1/agents/:id`, MCP `search_agents` and `get_agent_trust`. Additions only,
 * placed after every older key.
 *
 * Read AFTER the decision, beside it: the gate's decision (lib/trust-gate.ts, lib/gate-any-id.ts)
 * never imports this file or the category's (category-never-counts.test.ts walks their imports).
 * A category is declared, not a rating: it never changes a decision, a tier or an order.
 *
 * - `kind`: `agent` | `tool` | `skill` (lib/shown-kind.ts); null when the answer names nothing, or a person.
 * - `category`: `{ id, name, source, words }` (lib/item-category.ts) or null, with `categoryStatus`:
 *   `declared` · `none` (it says nothing that maps, or there is nothing to read) · `unread` (the read
 *   failed: never "none", never a guess).
 */

import { gateAreaLabels, type GateAnswer, type GateAreaLabel } from './trust-gate'
import { kindOfItem, type ShownKind } from './shown-kind'
import { parseItemAddress } from './item-address'
import { seedOfAddress } from './seed-items'
import { categoryForApi, categoryOf, type CategoryView } from './item-category'
import { categoryOfAddress, categoryOfOasf } from './item-category-read'
import { loadErc8004Cohort } from './api-data'
import { first100Field, type First100Field, type FirstHundred } from './first-100'
import { buildsAgentScore } from './builder-wallet'
import { getFirstHundred } from './first-100-data'

export type ApiLabels = { kind: ShownKind | null } & ReturnType<typeof categoryForApi>

/** An agent's category: its ERC-8004 OASF data when it is in the cohort, otherwise nothing to read. */
async function agentCategories(ids: readonly string[]): Promise<Map<string, CategoryView>> {
  const out = new Map<string, CategoryView>()
  try {
    const cohort = await loadErc8004Cohort()
    const byId = new Map(cohort.agents.map((a) => [a.termId.toLowerCase(), a]))
    for (const id of ids) {
      const a = byId.get(id.toLowerCase())
      out.set(id.toLowerCase(), a ? categoryOfOasf(a.declaredSkills, a.declaredDomains) : categoryOf('no-source'))
    }
  } catch {
    // The cohort could not be read: whether an id is an ERC-8004 agent is not known, so every one is unread.
    for (const id of ids) out.set(id.toLowerCase(), categoryOf(null))
  }
  return out
}

/** The labels of agent objects (registry agents), by id. Never throws. */
export async function agentLabels(ids: readonly string[]): Promise<Map<string, ApiLabels>> {
  const cats = await agentCategories(ids)
  return new Map(ids.map((id) => [id.toLowerCase(), { kind: 'agent' as const, ...categoryForApi(cats.get(id.toLowerCase())) }]))
}

/** An agent registered on AgentScore: an agent, and no source we read says what it does. No read needed. */
export const NATIVE_AGENT_LABELS: ApiLabels = { kind: 'agent', ...categoryForApi(categoryOf('no-source')) }

/** An ERC-8004 agent, from the OASF data its object already carries (null = that read failed: unread). */
export function cohortAgentLabels(a: { declaredSkills: readonly string[] | null; declaredDomains: readonly string[] | null }): ApiLabels {
  return { kind: 'agent', ...categoryForApi(categoryOfOasf(a.declaredSkills, a.declaredDomains)) }
}

/** The labels of what a gate answer is about. Never throws. */
export async function gateLabelsOf(answer: Pick<GateAnswer, 'subject' | 'agentId' | 'decision'>): Promise<ApiLabels> {
  const s = answer.subject
  if (!s) return { kind: null, ...categoryForApi(answer.decision === 'unknown' ? { status: 'unread' } : { status: 'none' }) }
  if (s.kind === 'item' && s.address) {
    const parsed = parseItemAddress(s.address)
    const group = seedOfAddress(s.address)?.group ?? null
    // An ENS name is a person (Etap 16): none of agent, tool or skill.
    const kind = parsed.status === 'person' ? null : parsed.status === 'item' ? kindOfItem({ kind: parsed.item.kind, group }) : 'tool'
    return { kind, ...categoryForApi(await categoryOfAddress(s.address)) }
  }
  if (!answer.agentId) return { kind: 'agent', ...categoryForApi({ status: 'unread' }) }
  return (await agentLabels([answer.agentId])).get(answer.agentId.toLowerCase())!
}

/**
 * Etap 14h: `first100` after every older key of a people entry: the wallet's number, false, or null (not read).
 * Etap 17: after it `buildsAgentScore`, true for the wallet that owns AgentScore and false for any other
 * (lib/builder-wallet.ts). Both say who is speaking; neither is part of a count.
 */
function withMarks<P extends { wallet: string }>(people: readonly P[] | undefined, first: FirstHundred | null): Array<P & { first100: First100Field; buildsAgentScore: boolean }> | undefined {
  return people?.map((p) => ({ ...p, first100: first100Field(first, p.wallet), buildsAgentScore: buildsAgentScore(p.wallet) }))
}

/**
 * A gate answer with `kind`, `category` and `categoryStatus` after every older key, and after them
 * `areaLabels` (Etap 14e): every area the answer names with its on-chain label and atom id.
 *
 * Etap 14h: each entry of `people` (and of `peopleYouTrust.people`) gains `first100`, the "First 100"
 * mark of that wallet (lib/first-100.ts). It is read here, after the decision, and nothing the
 * decision reads ever sees it. Etap 17: each gains `buildsAgentScore` the same way.
 */
export async function withGateLabels<T extends Pick<GateAnswer, 'subject' | 'agentId' | 'decision'> & Partial<Pick<GateAnswer, 'policy' | 'areas' | 'areasAgainst' | 'people' | 'peopleYouTrust'>>>(
  answer: T,
  loadFirst: () => Promise<FirstHundred | null> = getFirstHundred,
): Promise<T & ApiLabels & { areaLabels: GateAreaLabel[] }> {
  const listsPeople = (answer.people?.length ?? 0) + (answer.peopleYouTrust?.people?.length ?? 0) > 0
  const [labels, first] = await Promise.all([gateLabelsOf(answer), listsPeople ? loadFirst() : null])
  const marked = {
    ...answer,
    ...(answer.people ? { people: withMarks(answer.people, first) } : {}),
    ...(answer.peopleYouTrust ? { peopleYouTrust: { ...answer.peopleYouTrust, people: withMarks(answer.peopleYouTrust.people, first) } } : {}),
  } as T
  return { ...marked, ...labels, areaLabels: gateAreaLabels(answer) }
}
