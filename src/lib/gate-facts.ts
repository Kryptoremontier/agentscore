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
 * - `policy=warnings` (Etap 19 A) is the caller's named policy for the question "does its registry say
 *   anything is wrong?". It asks for no people: a placeholder, a deprecated package, an archived
 *   repository or a known advisory denies; a source of one of those that did not answer is `unknown`;
 *   otherwise it is an `allow`, and the reason says what was read and that it is not about people.
 *
 * Everything else leaves the decision to people, with the warnings beside it; since Etap 19 A the
 * reason then names the first of them, after its own words. A failed read is
 * `facts.status: "unread"`, never an empty list that reads as "no warnings".
 */

import type { PeopleFields } from './people-headline'
import { peopleOfAddress } from './people-of-address'
import { FACTS_NONE_LINE, FACTS_UNREAD_LINE, HOLD_MEANS, HOLD_WORDS, partLine, type FactsSource, type FactWarning, type RegistryFacts } from './registry-facts'
import { factsOfAddress, packageOfRepo, type FactsDeps } from './registry-facts-read'
import { isWarningsPolicy, type GateAnswer } from './trust-gate'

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

// ─── policy=warnings (Etap 19 A) ──────────────────────────────────────────────

const WARNINGS_ASKS_NO_PEOPLE = 'Your policy asks for no people.'

/**
 * The decision under `policy=warnings`, once people have not denied it. `people`: what they have said (the
 * answer's own summary), or null when nobody has spoken.
 */
export function warningsDecision(
  { facts, warnings, found }: { facts: RegistryFacts; warnings: readonly FactWarning[]; found: boolean | null },
  people: string | null,
  address: string | null,
): { decision: GateAnswer['decision']; reason: string } {
  const said = `${people ?? 'Nobody has said if it works.'} ${WARNINGS_ASKS_NO_PEOPLE}`
  // No registry stands behind it (a website, a server's URL, an agent): nothing applies, and the reason says so first.
  if (facts.status === 'none') return { decision: 'allow', reason: `${FACTS_NONE_LINE} Nothing was checked. ${said}` }
  if (found === false) return { decision: 'deny', reason: `${facts.sources[0]} has nothing at ${address ?? 'this address'}. Check the spelling.` }
  // The worst of what it denies (the warnings are worst first). The placeholder never comes here: it is denied under every policy.
  const ruleOf = (w: FactWarning) => DENY_ON.find((rule) => WARNING_OF[rule].includes(w.kind))
  const hit = warnings.find(ruleOf)
  if (hit) return { decision: 'deny', reason: `${hit.text} Your policy (policy=warnings) denies ${DENY_ON_WORDS[ruleOf(hit)!]}.` }
  const missing = facts.status === 'unread' ? facts.unread : facts.unread.filter((s) => DENY_ON.some((rule) => NEEDS[rule] === s))
  if (missing.length > 0) {
    return {
      decision: 'unknown',
      reason: `Couldn’t read ${missing.join(' and ')} right now, and your policy (policy=warnings) is decided on what it says. This is not a yes: do not proceed on this answer; try again shortly.`,
    }
  }
  const read = facts.sources.filter((s) => !facts.unread.includes(s))
  const first = warnings[0]
  const lead = first ? `Warning: ${first.text} Your policy (policy=warnings) does not deny that.` : read.length > 0 ? `No warnings from ${read.join(', ')}.` : ''
  return { decision: 'allow', reason: [lead, partLine(facts), said].filter(Boolean).join(' ') }
}

export interface GateFactsDeps extends FactsDeps {
  people?: (address: string) => Promise<PeopleFields>
  packageOf?: (owner: string, repo: string) => Promise<string | null>
  now?: number
}

/** The people were read: a number, 0 included. An answer without one is a failed read, or no thing at all. */
const peopleWereRead = (a: Decided) => typeof a.peopleVouching === 'number'
/** What people have said, in the answer's own words; null = nobody has. */
const peopleSay = (a: Decided) => (a.signal === 'none' ? null : a.summary ?? null)

type Decided = Pick<GateAnswer, 'decision' | 'reason' | 'subject' | 'policy'> & Partial<Pick<GateAnswer, 'peopleVouching' | 'signal' | 'summary'>>

/** What its registry says about one address, with the other address that names it back: the block every surface shows. Never throws. */
export async function factsBlockOf(address: string | null | undefined, deps: GateFactsDeps = {}): Promise<{ facts: RegistryFacts; warnings: FactWarning[]; related: GateRelated | null; /** false = the registry answered that it has nothing by this name; null = not asked, or not read. */ found: boolean | null }> {
  const { facts, warnings, parts } = await factsOfAddress(address, true, deps, deps.now ?? Date.now())
  let related: GateRelated | null = null
  const people = deps.people ?? peopleOfAddress
  if (parts && facts.repository?.confirmed) {
    related = { address: facts.repository.address, relation: 'repository', ...(await people(facts.repository.address)) }
  } else if (parts?.ref.host === 'github' && parts.doc?.found) {
    const other = await (deps.packageOf ?? ((o, r) => packageOfRepo(o, r, deps)))(parts.ref.owner, parts.ref.repo).catch(() => null)
    if (other) related = { address: other, relation: 'package', ...(await people(other)) }
  }
  return { facts, warnings, related, found: parts?.doc ? parts.doc.found : null }
}

/**
 * The answer with `facts`, `warnings` and `related` after every key it had, `policy.denyOn` when the
 * caller gave one, and the decision changed only by the rules above. Never throws.
 */
export async function withGateFacts<T extends Decided>(answer: T, denyOn: readonly DenyOn[] | null = null, deps: GateFactsDeps = {}): Promise<T & GateFactsFields> {
  const address = answer.subject?.kind === 'item' ? answer.subject.address : null
  const { facts, warnings, related, found } = await factsBlockOf(address, deps)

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
  // `policy=warnings`: people were read and did not deny it, so its registry decides. A people read that failed stays `unknown`.
  if (facts.securityHold !== true && isWarningsPolicy(answer.policy)) {
    if (decision === 'unknown' && peopleWereRead(answer)) {
      ({ decision, reason } = warningsDecision({ facts, warnings, found }, peopleSay(answer), address))
    }
  } else if (warnings.length > 0 && !warnings.some((w) => reason.includes(w.text)) && facts.securityHold !== true) {
    // Etap 19 A: the decision is the people's, and its reason names the worst warning, so nobody reads the one without the other.
    reason = `${reason} Warning: ${warnings[0].text}`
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
