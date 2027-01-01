/**
 * The trust gate takes any id or address (Etap 9; addresses: Etap 13) — REST `GET /api/v1/gate?q=`,
 * `GET /api/v1/agents/:id/gate` and MCP `should_i_trust` all answer through `trustGateFor`. What
 * was asked is resolved with the resolver /check uses (lib/check-data.ts checkLookup): an
 * Intuition term id, an ERC-8004 id (`8453:1380` or the CAIP form), the wallet that registered the
 * agent, an exact name — or the address of a tool: a GitHub repository, an npm or PyPI package, an
 * MCP server URL, a website (lib/item-address.ts).
 *
 * - A term id is read directly (lib/api-data.ts getGateSubject); one that is no agent may be a
 *   tool's atom, and is then read as that item.
 * - One agent → the same read, the same decision.
 * - An item: who trusts its atom, read as for any agent, the tier by the same rule. No atom yet →
 *   `deny` with `signal: "none"`: "Nobody has said anything about this yet." Never an error, and
 *   not a warning. The address is never fetched: whether it exists is asked only of GitHub, npm
 *   or PyPI (lib/item-existence.ts), and a host that could not be asked is `unknown` — a renamed
 *   repository's atom could not be ruled out.
 * - An ENS name (`name.eth`) is a person, not a tool: `deny`, and the reason says so (Etap 16).
 * - More than one agent fits → `unknown`, naming the candidates. Never a guess between them.
 * - Nothing fits → `deny`, "Not found …". Any failed lookup → `unknown`.
 * - Etap 19 A: a command (`npx -y @playwright/mcp@latest`, `uvx …`, `docker run …`, a whole `claude mcp add …`
 *   line) and a scoped npm name are asked about as the address they name (lib/tool-command.ts). A bare name that is
 *   no agent ("viem") keeps its `deny` and brings the addresses it can mean, in `candidates`.
 *
 * No new scoring and no new decision: `decideTrustGate` makes every allow / deny. ENS names are
 * added afterwards, for the people the answer lists; a failed name read leaves the wallet.
 * So is `usage`, what agents report through ARP (lib/arp-usage.ts): its own block, read beside
 * the people and attached after the decision. A failed read of it is `usage: null`, never 0.
 */

import { getGateSubject, loadSubjectAttestations } from './api-data'
import { arpUsageWithoutAtom, getArpUsage, type ArpUsage } from './arp-usage'
import { checkLookup, type CheckLookup } from './check-data'
import { parseCheckQuery } from './check-agent'
import { readItemAtomById } from './item-data'
import { ensNameOf, type ItemUnusableReason } from './item-address'
import { COMMAND_SAYS, nameReadingsOf, toolNamedBy, versionNamedIn } from './tool-command'
import { peopleOfAddress } from './people-of-address'
import { resolvePersonNames } from './person-names-server'
import { currentFreshness } from './server-cache'
import {
  decideTrustGate, gateAmbiguousReason, nothingGateAnswer, unknownGateAnswer, GATE_LOOKUP_UNREAD, GATE_NOT_FOUND,
  type GateAbout, type GateAnswer, type GateCandidate, type GateContext, type GateDecision, type GatePolicy, type GateSubject,
  isWarningsPolicy,
} from './trust-gate'

/** What the caller's policy input carried beside the policy. */
export interface GateCaller {
  /** The caller's circle, lowercased (lib/trust-gate.ts parseGatePolicy); null = none named. */
  trustedWallets?: readonly string[] | null
}

const HOST_NAME = { github: 'GitHub', npm: 'npm', pypi: 'PyPI' } as const

const UNUSABLE: Record<ItemUnusableReason, string> = {
  'github-not-a-repo': 'a GitHub address needs an owner and a repository (github.com/owner/repo)',
  'npm-not-a-package': 'an npm address needs a package name (npmjs.com/package/name)',
  'pypi-not-a-project': 'a PyPI address needs a project name (pypi.org/project/name)',
  'docker-not-an-image': 'a Docker Hub address needs an image name',
  'x-not-an-account': 'an X address needs an account name',
  'private-host': 'it points at a private or local host',
  'has-port': 'an address with a port is not accepted',
  'has-credentials': 'an address with a user name or password in it is not accepted',
  'mcp-registry-name': 'it is a name in the MCP registry, not an address; give its package, its repository or its server address',
}

const REGISTRY_OF = { npm: 'npm', pypi: 'PyPI' } as const

/** Etap 16 — an ENS name names a person. The decision is what it was; the reason says why it can be nothing else. */
export const gatePersonReason = (name: string) => `${name} is a person, not a tool. AgentScore answers about agents, tools and skills.`

const meta = (): GateDecision['meta'] => {
  const { dataAgeSeconds, dataReadAt } = currentFreshness()
  return { dataAgeSeconds, dataReadAt }
}

/** ENS names for the people an answer lists. A failed read leaves `name: null`: the wallet is the name. */
async function withNames<T extends GateDecision>(answer: T): Promise<T> {
  const listed = [...answer.people, ...(answer.peopleYouTrust?.people ?? [])]
  if (listed.length === 0) return answer
  const names = await resolvePersonNames(listed.map((p) => p.wallet)).catch(() => ({} as Record<string, string | null>))
  const named = <P extends { wallet: string; name: string | null }>(p: P): P => ({ ...p, name: names[p.wallet.toLowerCase()] ?? null })
  return {
    ...answer,
    people: answer.people.map(named),
    peopleYouTrust: answer.peopleYouTrust ? { ...answer.peopleYouTrust, people: answer.peopleYouTrust.people.map(named) } : null,
  }
}

/**
 * The decision first, from the people alone; `usage` (what agents report through ARP) is attached
 * beside it afterwards and is never an input to it.
 */
async function decided(subject: GateSubject, policy: GatePolicy, ctx: GateContext, agentId: string | null, usage: ArpUsage | null = null): Promise<GateAnswer> {
  return answerOf(await withNames(decideTrustGate(subject, policy, meta(), Date.now(), ctx)), agentId, usage)
}

/**
 * The answer's key order: every field from before Etap 11 where it was (the decision, then
 * `agentId` and `usage`), then Etap 11's additions. Old fields first, always.
 */
function answerOf(decision: GateDecision, agentId: string | null, usage: ArpUsage | null): GateAnswer {
  const { disputed, peopleAgainst, peopleAgainstPending, areasAgainst, ...before } = decision
  return { ...before, agentId, usage, disputed, peopleAgainst, peopleAgainstPending, areasAgainst }
}

/** An answer about no single thing (unknown, not found, cannot be used): no agent id, no reports. */
const aboutNothing = (answer: GateDecision): GateAnswer => answerOf(answer, null, null)

/** An agent by its term id; null = the id is no agent (it may still be a tool's atom). */
async function agentAnswer(termId: string, policy: GatePolicy, caller: GateCaller): Promise<GateAnswer | null> {
  const subject = await getGateSubject(termId)
  if (subject.status === 'not-found') return null
  const found = subject.status === 'found'
  const about: GateAbout | null = found ? { kind: 'agent', name: subject.name ?? termId, address: null, atom: true } : null
  return decided(subject, policy, { about, id: termId, trustedWallets: caller.trustedWallets }, found ? termId : null, found ? await getArpUsage(termId) : null)
}

/** An item whose atom exists: who trusts it, read as for any agent. A failed read is `unknown`. */
async function itemAnswer(item: { address: string; atomId: string }, policy: GatePolicy, caller: GateCaller): Promise<GateAnswer> {
  const [attested, usage] = await Promise.all([loadSubjectAttestations(item.atomId).catch(() => null), getArpUsage(item.atomId)])
  const about: GateAbout = { kind: 'item', name: item.address, address: item.address, atom: true }
  return decided({ status: 'found', attested }, policy, { about, id: item.atomId, trustedWallets: caller.trustedWallets }, item.atomId, usage)
}

/** At most this many packages of one command are listed. */
const GATE_CANDIDATES_MAX = 8

/** The packages one command installs, each as an address to ask about next, with its own people. */
async function packageCandidates(addresses: readonly string[]): Promise<GateCandidate[]> {
  const asked = addresses.slice(0, GATE_CANDIDATES_MAX)
  const people = await Promise.all(asked.map((a) => peopleOfAddress(a)))
  return asked.map((address, i) => ({ id: address, name: address.replace(/^(?:npmjs\.com\/package|pypi\.org\/project|github\.com)\//, ''), origin: address.startsWith('npmjs.com/') ? 'npm' : address.startsWith('pypi.org/') ? 'pypi' : 'github', peopleVouching: people[i].people?.for ?? null }))
}

export async function trustGateFor(rawId: string, policy: GatePolicy, caller: GateCaller = {}): Promise<GateAnswer> {
  const ctx: GateContext = { trustedWallets: caller.trustedWallets }
  const byHand = toolNamedBy(rawId)
  // A command that names no public tool: nothing of the line is repeated.
  if (byHand.status === 'own' || byHand.status === 'unnamed') return aboutNothing(nothingGateAnswer(COMMAND_SAYS[byHand.status], policy, meta(), ctx))
  // More than one command: no decision about any of them.
  if (byHand.status === 'several') return aboutNothing(unknownGateAnswer(COMMAND_SAYS.several, policy, meta(), ctx))
  // A package file from the web: no registry and no name stand behind it, whatever the policy.
  if (byHand.status === 'url') return aboutNothing(unknownGateAnswer(COMMAND_SAYS.url, policy, meta(), ctx))
  // Several packages in one command: what a registry says about the first is not about the command. Each can be asked about.
  if (byHand.status === 'packages' && isWarningsPolicy(policy)) {
    return { ...aboutNothing(unknownGateAnswer(COMMAND_SAYS.packages, policy, meta(), ctx)), candidates: await packageCandidates(byHand.addresses) }
  }
  const raw = byHand.status === 'tool' || byHand.status === 'packages' ? byHand.address : rawId.trim()
  const q = parseCheckQuery(raw)

  if (q.kind === 'termId') {
    const agent = await agentAnswer(q.termId, policy, caller)
    if (agent) return agent
    // No agent has this id: a tool's atom is read on its own.
    let item: Awaited<ReturnType<typeof readItemAtomById>>
    try {
      item = await readItemAtomById(q.termId)
    } catch {
      return aboutNothing(unknownGateAnswer(GATE_LOOKUP_UNREAD, policy, meta(), ctx))
    }
    if (item) return itemAnswer(item, policy, caller)
    return decided({ status: 'not-found' }, policy, ctx, null)
  }
  // Empty never reaches here (the routes refuse it); it would name nothing.
  if (q.kind === 'empty') return decided({ status: 'not-found' }, policy, ctx, null)

  const person = ensNameOf(raw)
  if (person) {
    const about: GateAbout = { kind: 'item', name: person, address: person, atom: false }
    const answer = await decided({ status: 'found', attested: [] }, policy, { ...ctx, about, id: null }, null, arpUsageWithoutAtom())
    return { ...answer, decision: 'deny', reason: gatePersonReason(person), summary: gatePersonReason(person) }
  }

  const lookup: CheckLookup = await checkLookup(raw, { exactName: true })
    .catch(() => ({ resolution: { status: 'unread' as const }, card: null, address: null }))
  const { resolution, card, address } = lookup

  // An address nobody has said anything about, or one we cannot use.
  if (address) {
    if (address.status === 'no-atom') {
      const about: GateAbout = { kind: 'item', name: address.card.name, address: address.card.item?.address ?? address.card.name, atom: false }
      // No atom: no line can point at it, so the block is a true zero, known without a read.
      return decided({ status: 'found', attested: [] }, policy, { ...ctx, about, id: null }, null, arpUsageWithoutAtom())
    }
    if (address.status === 'missing') {
      return aboutNothing(nothingGateAnswer(`${HOST_NAME[address.host]} has nothing at ${address.address}. Check the spelling.`, policy, meta(), ctx))
    }
    if (address.status === 'unchecked') {
      return aboutNothing(unknownGateAnswer(
        `Couldn’t ask ${HOST_NAME[address.host]} about ${address.address} right now, so this is not a yes — do not proceed on this answer; try again shortly.`,
        policy, meta(), ctx))
    }
    if (address.status === 'unusable') {
      return aboutNothing(nothingGateAnswer(`AgentScore cannot use this address: ${UNUSABLE[address.reason]}.`, policy, meta(), ctx))
    }
    return aboutNothing(unknownGateAnswer(GATE_LOOKUP_UNREAD, policy, meta(), ctx))
  }

  if (resolution.status === 'found') {
    if (card?.origin === 'item' && card.item) return itemAnswer({ address: card.item.address, atomId: card.id }, policy, caller)
    const agent = await agentAnswer(resolution.id, policy, caller)
    return agent ?? decided({ status: 'not-found' }, policy, ctx, null)
  }
  if (resolution.status === 'choose') {
    const candidates: GateCandidate[] = resolution.candidates.map((c) => ({ id: c.id, name: c.name, origin: c.origin, peopleVouching: c.counted }))
    return { ...aboutNothing(unknownGateAnswer(gateAmbiguousReason(raw, candidates, resolution.more), policy, meta(), ctx)), candidates }
  }
  if (resolution.status === 'unread') return aboutNothing(unknownGateAnswer(GATE_LOOKUP_UNREAD, policy, meta(), ctx))
  // Nothing fits. A bare name may still be a package: the addresses it can mean, each with its own people. Never a guess between them.
  const readings = nameReadingsOf(raw)
  if (readings.length > 0) {
    const people = await Promise.all(readings.map((r) => peopleOfAddress(r.address)))
    const candidates: GateCandidate[] = readings.map((r, i) => ({ id: r.address, name: r.name, origin: r.host, peopleVouching: people[i].people?.for ?? null }))
    const reason = `${GATE_NOT_FOUND}. As a package name it can mean ${readings.map((r) => `${r.address} (${REGISTRY_OF[r.host]})`).join(' or ')}. Ask again with ${readings.length === 1 ? 'that address' : 'one of these addresses'} (see candidates).`
    // `viem@1.0.1` under `policy=warnings`: that version is checked at neither address, so it is not decided here.
    const version = isWarningsPolicy(policy) ? versionNamedIn(raw) : null
    if (version) return { ...aboutNothing(unknownGateAnswer(`You asked about ${version.slice(0, 60)}. Only the latest version of a package is checked. ${reason}`, policy, meta(), ctx)), candidates }
    return { ...aboutNothing(nothingGateAnswer(reason, policy, meta(), ctx)), candidates }
  }
  return decided({ status: 'not-found' }, policy, ctx, null)
}
