/**
 * Agent tier — derived ONLY from attestations (thesis §6 "Agent tiers").
 *
 * An agent's tier is derived only from attestations: distinct live attesters
 * (wallets with shares > 0 on attestation triples, on any curve) and the tTRUST
 * they put in on those triples. Backing on the agent's atom vault never changes its tier.
 *   Verified: ≥ 3 attesters and ≥ 0.1 tTRUST.
 *   Trusted:  ≥ 2 attesters and ≥ 0.05 tTRUST.
 *   Otherwise Unverified. A single wallet can never lift an agent above Unverified.
 *
 * Every agent surface (list card, modal, /agents/[id], REST, MCP) calls
 * calculateAgentTier and nothing else. `calculateTier` (trust-tiers.ts) stays
 * for skills, claims, IntuForge projects and My Agents — it is not an agent tier.
 * No support ratio, no vault stakers: none of those is an attestation.
 *
 * Etap 10a (thesis P7): a person counts once they are past the dust floor in a trust context and
 * have held that position for 7 days (lib/trust-age.ts). Until then they are on the page, and the
 * tier says from when it changes (`pending`).
 */

import type { AttesterSummary } from './agent-profile'
import { TIER_LABEL, TIER_RULE } from './people-copy'

export type AgentTier = 'unverified' | 'trusted' | 'verified'

/** Where the tier comes from — carried next to it on machine-read surfaces (REST `tierBasis`). */
export const AGENT_TIER_BASIS = 'attestations' as const
export type AgentTierBasis = typeof AGENT_TIER_BASIS

const WEI = 1_000_000_000_000_000_000n

/**
 * The ladder (thesis §6). Thresholds in wei of tTRUST PUT IN by the people who count — what they
 * deposited and have not taken out (lib/attestation-reader.ts `putInWei`) — never in shares
 * (Etap 10a). On curve 2 a share is not a tTRUST: three people who joined 9th, 10th and 11th with
 * 0.04 each hold about 0.075 shares together and still put in 3 × 0.0396 tTRUST.
 */
export const AGENT_TIER_LADDER = {
  verified: { minAttesters: 3, minAttestedWei: WEI / 10n },  // 0.1 tTRUST
  trusted: { minAttesters: 2, minAttestedWei: WEI / 20n },   // 0.05 tTRUST
} as const

// ─── The dust floor (Etap 10a, plan §5.5) ─────────────────────────────────────

/**
 * The one dust floor of the product: a person counts for a trust context only with a deposit of
 * at least 0.01 tTRUST there. Below it they are shown, and do not count toward the tier, the gate
 * or the North Star. Past it, the amount decides nothing more: a person is one person.
 * (`MIN_STAKE = 0.1` in api-data.ts is the backing score's own threshold, not a rule about people.)
 */
export const DUST_FLOOR_DEPOSIT_WEI = WEI / 100n // 0.01 tTRUST
/**
 * The vault's fees on a deposit at their most: 1% protocol fee, plus a 1% entry fee once the
 * term's curve-1 vault holds 0.1 shares. Measured on testnet 13579 (block 9,585,461): a 0.01
 * deposit keeps 0.0099, and 0.0098 with the entry fee.
 */
export const VAULT_DEPOSIT_FEES_MAX_BPS = 200n
/**
 * The same floor on the amount the reader compares: what the vault keeps of a 0.01 tTRUST deposit
 * (the indexer's deposits are after fees). 0.0098 tTRUST put in. So the person who deposited 0.01
 * before Etap 10a (0.0099 kept) counts exactly as before.
 */
export const DUST_FLOOR_WEI = DUST_FLOOR_DEPOSIT_WEI * (10_000n - VAULT_DEPOSIT_FEES_MAX_BPS) / 10_000n

/** Does this amount, put in for one trust context, count? (The dust floor; nothing about its size beyond that.) */
export function isPastDustFloor(putInWei: bigint): boolean {
  return putInWei >= DUST_FLOOR_WEI
}

// ─── The default trust (Etap 9b) ──────────────────────────────────────────────

/**
 * What the vault keeps of a deposit. The tier counts tTRUST put in after the vault's fees: measured
 * on testnet, a 0.01 tTRUST trust keeps 0.0099 (1%), on curve 1 and on curve 2 alike. (With the
 * entry fee as well, 0.04 keeps 0.0392: two of those are 0.0784 and three 0.1176, still past the
 * rungs.)
 */
export const VAULT_ENTRY_FEE_BPS = 100n
/** The default trust is a round number of tTRUST: a multiple of 0.01. */
const TRUST_STEP_WEI = WEI / 100n

const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b
/** What each of a rung's minimum people must deposit so what they put in, together, reaches its minimum. */
const perPersonDeposit = (rung: { minAttesters: number; minAttestedWei: bigint }) =>
  ceilDiv(ceilDiv(rung.minAttestedWei, BigInt(rung.minAttesters)) * 10_000n, 10_000n - VAULT_ENTRY_FEE_BPS)

/**
 * The trust dialog's default amount, derived from the ladder above (never a second number): the
 * smallest round amount with which the minimum number of people reach each rung — 2 default trusts
 * are Established, 3 are Verified — after the vault's entry fee. Today: 0.04 tTRUST.
 */
export const DEFAULT_TRUST_WEI = ((): bigint => {
  const need = [AGENT_TIER_LADDER.trusted, AGENT_TIER_LADDER.verified].map(perPersonDeposit).reduce((a, b) => (a > b ? a : b))
  return ceilDiv(need, TRUST_STEP_WEI) * TRUST_STEP_WEI
})()

/** The same amount as the dialog's input shows it ("0.04"). */
export const DEFAULT_TRUST_AMOUNT = (() => {
  const whole = DEFAULT_TRUST_WEI / WEI
  const frac = (DEFAULT_TRUST_WEI % WEI).toString().padStart(18, '0').replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : `${whole}`
})()

/** Badge visuals — same palette as the other tier chips (trust-tiers.ts); label and rule text from people-copy (Etap 8a: `trusted` reads "Established"). */
export interface AgentTierDisplay {
  tier: AgentTier
  label: string
  color: string
  bgColor: string
  borderColor: string
  icon: string
  description: string
}

export const AGENT_TIER_DISPLAY: Record<AgentTier, AgentTierDisplay> = {
  verified: {
    tier: 'verified', label: TIER_LABEL.verified, color: '#f59e0b',
    bgColor: 'rgba(245, 158, 11, 0.15)', borderColor: 'rgba(245, 158, 11, 0.3)', icon: '⭐',
    description: TIER_RULE.verified,
  },
  trusted: {
    tier: 'trusted', label: TIER_LABEL.trusted, color: '#22c55e',
    bgColor: 'rgba(34, 197, 94, 0.15)', borderColor: 'rgba(34, 197, 94, 0.3)', icon: '✓',
    description: TIER_RULE.trusted,
  },
  unverified: {
    tier: 'unverified', label: TIER_LABEL.unverified, color: '#6b7280',
    bgColor: 'rgba(107, 114, 128, 0.15)', borderColor: 'rgba(107, 114, 128, 0.3)', icon: '○',
    description: TIER_RULE.unverified,
  },
}

export interface AgentTierResult {
  tier: AgentTier
  display: AgentTierDisplay
  basis: AgentTierBasis
  /** Distinct people who count (live, past the dust floor in at least one trust context, there for 7 days). */
  attesters: number
  /** tTRUST those people put in, in the contexts where they count, wei. */
  attestedWei: bigint
  /** The next rung and its thresholds; null at Verified. */
  next: { tier: Exclude<AgentTier, 'unverified'>; minAttesters: number; minAttestedWei: bigint } | null
  /**
   * People who are here and do not count yet: past the dust floor, younger than 7 days (or with a
   * start that could not be read). Additive (Etap 10a).
   */
  attestersPending: number
  /**
   * The higher tier the people already here reach if they all stay, and from when (epoch ms): the
   * date the last amount it needs turns 7 days old. null = nobody waiting would change the tier.
   */
  pending: { tier: Exclude<AgentTier, 'unverified'>; from: number } | null
}

const RANK: Record<AgentTier, number> = { unverified: 0, trusted: 1, verified: 2 }
const tierFor = (count: number, wei: bigint): AgentTier => {
  const meets = (rung: { minAttesters: number; minAttestedWei: bigint }) => count >= rung.minAttesters && wei >= rung.minAttestedWei
  return meets(AGENT_TIER_LADDER.verified) ? 'verified' : meets(AGENT_TIER_LADDER.trusted) ? 'trusted' : 'unverified'
}

/**
 * The agent tier. Input = `summarizeAttesters(entries)` — the one distinct-attester
 * derivation (agent-profile.ts) — and nothing else.
 */
export function calculateAgentTier(attesters: readonly AttesterSummary[]): AgentTierResult {
  // summarizeAttesters already drops wallets with no shares and marks who counts; the same rule
  // again so a hand-built summary can't lift an agent (commit be09ad3): only an amount that counts.
  const counted = (attesters ?? []).filter((a) => !!a?.wallet && a.countedStake > 0n)
  const count = counted.length
  const attestedWei = counted.reduce((sum, a) => sum + a.countedStake, 0n)
  const tier = tierFor(count, attestedWei)

  // What the people already here make it, once their positions are 7 days old (dated ones only:
  // an amount whose start could not be read is promised no date).
  const live = (attesters ?? []).filter((a) => !!a?.wallet)
  const waiting = live.flatMap((a) => (a.pending ?? []).filter((p) => p.countsFrom !== null).map((p) => ({ wallet: a.wallet.toLowerCase(), wei: p.wei, from: p.countsFrom as number })))
    .sort((a, b) => a.from - b.from)
  const people = new Set(counted.map((a) => a.wallet.toLowerCase()))
  let wei = attestedWei
  let pending: AgentTierResult['pending'] = null
  for (const w of waiting) {
    people.add(w.wallet)
    wei += w.wei
    const then = tierFor(people.size, wei)
    if (then !== 'unverified' && RANK[then] > RANK[pending?.tier ?? tier]) pending = { tier: then, from: w.from }
  }
  const attestersPending = live.filter((a) => !(a.countedStake > 0n) && (a.pending?.length ?? 0) > 0).length
  const next = tier === 'verified' ? null
    : tier === 'trusted' ? { tier: 'verified' as const, ...AGENT_TIER_LADDER.verified }
    : { tier: 'trusted' as const, ...AGENT_TIER_LADDER.trusted }
  return { tier, display: AGENT_TIER_DISPLAY[tier], basis: AGENT_TIER_BASIS, attesters: count, attestedWei, next, attestersPending, pending }
}
