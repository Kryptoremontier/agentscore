/**
 * Etap 17, run B: what its registry says, on the gate's answer. `facts`, `warnings` and `related`
 * are added after every older key (REST `/api/v1/gate`, `/api/v1/agents/:id/gate`, `/api/v1/gate/batch`,
 * MCP `should_i_trust`, the /gate page: one function, lib/gate-answer.ts).
 *
 * Registries' facts are never people. The decision is the people's (lib/trust-gate.ts), read first
 * and without this file, with two exceptions that are stated in the answer itself:
 *
 * - A security placeholder (npm's "security holding package") is `deny` under every policy, and the
 *   reason opens with the registry's words.
 * - `denyOn` is the caller's own rule (`deprecated`, `archived`, `advisory`, any of them): a fact it
 *   names denies, and the reason opens with that fact. A fact the rule needs that could not be read
 *   never passes as "clean": an answer that would have been `allow` is `unknown`.
 *
 * Everything else leaves the decision to people, with the warnings beside it. A failed read is
 * `facts.status: "unread"`, never an empty list that reads as "no warnings".
 */

import { agentTierOf } from './agent-profile'
import { loadSubjectAttestations } from './api-data'
import { itemOfAddress, parseItemAddress } from './item-address'
import { readItemAtoms } from './item-data'
import { peopleFieldsOf, type PeopleFields } from './people-headline'
import { FACTS_UNREAD_LINE, HOLD_MEANS, HOLD_WORDS, type FactsSource, type FactWarning, type RegistryFacts } from './registry-facts'
import { factsOfAddress, packageOfRepo, type FactsDeps } from './registry-facts-read'
import type { GateAnswer } from './trust-gate'

export const DENY_ON = ['deprecated', 'archived', 'advisory'] as const
export type DenyOn = (typeof DENY_ON)[number]

export type DenyOnParse = { ok: true; denyOn: DenyOn[] | null } | { ok: false; error: string }

export const DENY_ON_ERROR = `denyOn must be one or more of ${DENY_ON.join(', ')} (comma-separated).`

/** The caller's `denyOn`, comma-separated or repeated. Left out = null. Anything else than the three words is refused. */
export function parseDenyOn(raw: string | readonly string[] | null | undefined): DenyOnParse {
  if (raw == null) return { ok: true, denyOn: null }
  const given = (Array.isArray(raw) ? raw : [raw as string]).flatMap((v) => String(v).split(','))
  if (Array.isArray(raw) && raw.length === 0) return { ok: true, denyOn: null }
  const words = given.map((w) => w.trim().toLowerCase())
  if (words.length === 0 || words.some((w) => !(DENY_ON as readonly string[]).includes(w))) return { ok: false, error: DENY_ON_ERROR }
  return { ok: true, denyOn: DENY_ON.filter((w) => words.includes(w)) }
}

/** The other address of a package and a repository that name each other, with its own people. Never added to this one's. */
export interface GateRelated extends PeopleFields {
  address: string
  /** What the other address is to this one. */
  relation: 'repository' | 'package'
}

export interface GateFactsFields {
  facts: RegistryFacts
  warnings: string[]
  related: GateRelated | null
}

export const SECURITY_HOLD_REASON = `${HOLD_WORDS} ${HOLD_MEANS} It is denied under every policy, whatever people have said.`

const DENY_ON_WORDS: Record<DenyOn, string> = { deprecated: 'a deprecated package', archived: 'an archived repository', advisory: 'a known advisory' }
const WARNING_OF: Record<DenyOn, FactWarning['kind'][]> = { deprecated: ['deprecated'], archived: ['archived'], advisory: ['advisory'] }
const NEEDS: Record<DenyOn, FactsSource | null> = { deprecated: null, archived: 'GitHub', advisory: 'OSV' }

export const denyOnReason = (warning: string, rule: DenyOn) => `${warning} Your rule (denyOn=${rule}) denies ${DENY_ON_WORDS[rule]}.`
export const denyOnUnreadReason = (rule: DenyOn) =>
  `${FACTS_UNREAD_LINE} Your rule (denyOn=${rule}) could not be checked, so this is not a yes: do not proceed on this answer; try again shortly.`

/** Who has spoken about an address, read as for any item; null fields = that read failed. Nobody (no atom) is 0 and 0. */
export async function peopleOfAddress(address: string): Promise<PeopleFields> {
  try {
    const parsed = parseItemAddress(address)
    if (parsed.status !== 'item') return peopleFieldsOf(null)
    const atoms = await readItemAtoms(itemOfAddress(parsed.item.address))
    if (atoms.length === 0) return { people: { for: 0, against: 0 }, peoplePending: { for: 0, against: 0 } }
    return peopleFieldsOf(agentTierOf(await loadSubjectAttestations(atoms[0].atomId)))
  } catch {
    return peopleFieldsOf(null)
  }
}

export interface GateFactsDeps extends FactsDeps {
  people?: (address: string) => Promise<PeopleFields>
  packageOf?: (owner: string, repo: string) => Promise<string | null>
  now?: number
}

type Decided = Pick<GateAnswer, 'decision' | 'reason' | 'subject' | 'policy'>

/** What its registry says about one address, with the other address that names it back: the block every surface shows. Never throws. */
export async function factsBlockOf(address: string | null | undefined, deps: GateFactsDeps = {}): Promise<{ facts: RegistryFacts; warnings: FactWarning[]; related: GateRelated | null }> {
  const { facts, warnings, parts } = await factsOfAddress(address, true, deps, deps.now ?? Date.now())
  let related: GateRelated | null = null
  const people = deps.people ?? peopleOfAddress
  if (parts && facts.repository?.confirmed) {
    related = { address: facts.repository.address, relation: 'repository', ...(await people(facts.repository.address)) }
  } else if (parts?.ref.host === 'github' && parts.doc?.found) {
    const other = await (deps.packageOf ?? ((o, r) => packageOfRepo(o, r, deps)))(parts.ref.owner, parts.ref.repo).catch(() => null)
    if (other) related = { address: other, relation: 'package', ...(await people(other)) }
  }
  return { facts, warnings, related }
}

/**
 * The answer with `facts`, `warnings` and `related` after every key it had, `policy.denyOn` when the
 * caller gave one, and the decision changed only by the two rules above. Never throws.
 */
export async function withGateFacts<T extends Decided>(answer: T, denyOn: readonly DenyOn[] | null = null, deps: GateFactsDeps = {}): Promise<T & GateFactsFields> {
  const address = answer.subject?.kind === 'item' ? answer.subject.address : null
  const { facts, warnings, related } = await factsBlockOf(address, deps)

  let { decision, reason } = answer
  if (facts.securityHold === true) {
    decision = 'deny'
    reason = SECURITY_HOLD_REASON
  } else if (denyOn && denyOn.length > 0 && facts.status !== 'none') {
    const hit = denyOn.map((rule) => ({ rule, warning: warnings.find((w) => WARNING_OF[rule].includes(w.kind)) })).find((h) => h.warning)
    const unread = denyOn.find((rule) => facts.status === 'unread' || (NEEDS[rule] !== null && facts.unread.includes(NEEDS[rule] as FactsSource)))
    if (hit?.warning) {
      decision = 'deny'
      reason = denyOnReason(hit.warning.text, hit.rule)
    } else if (unread && decision === 'allow') {
      decision = 'unknown'
      reason = denyOnUnreadReason(unread)
    }
  }

  return {
    ...answer,
    decision,
    reason,
    ...(denyOn && denyOn.length > 0 ? { policy: { ...answer.policy, denyOn: [...denyOn] } } : {}),
    facts,
    warnings: warnings.map((w) => w.text),
    related,
  }
}
