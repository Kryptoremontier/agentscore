/**
 * /how (Etap 14 Run B): the numbers the answers print, each from the rule it describes. The words are
 * people-copy.ts's HOW_QUESTIONS (templates with no number typed in them); this file passes them the
 * constants, and the page passes the FeeProxy's fee, read live from the contract. Change a rule and
 * the answer changes with it (a test reads both). Pure, apart from `readHowFee`.
 */

import { formatEther, type PublicClient } from 'viem'
import { AGENT_TIER_LADDER, DISPUTED_RULE, DUST_FLOOR_DEPOSIT_WEI, DEFAULT_TRUST_AMOUNT, VAULT_DEPOSIT_FEES_MAX_BPS } from './agent-tier'
import { COUNTS_AFTER_DAYS } from './trust-age'
import { OPENING_DEPOSIT_WEI } from './against-service'
import { GATE_PEOPLE_MAX } from './trust-gate'
import { GATE_PAGE_POLL_SECONDS } from './gate-page'
import { TRUST_CONTEXTS } from './trust-contexts'
import { CATEGORY_IDS } from './item-category'
import { readFeeNow, type FeeNow } from './fee-admin-reads'
import { HOW_GROUPS, HOW_QUESTIONS, contextWithOnChain, type HowGroupId, type HowNumbers } from './people-copy'

/** A percentage out of basis points (base 10,000), without trailing zeros: 200 → "2", 150 → "1.5". */
export function pctOfBps(bps: bigint): string {
  const whole = bps / 100n
  const frac = (bps % 100n).toString().padStart(2, '0').replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : `${whole}`
}

/** The FeeProxy's fee as the answer prints it; null = not read. */
export function feeWords(fee: FeeNow | null): HowNumbers['fee'] {
  return fee ? { fixed: formatEther(fee.fixedFee), pct: pctOfBps(fee.bps) } : null
}

/** Every number the answers print, from the constants of the rules (and the fee, when read). */
export function howNumbers(fee: FeeNow | null): HowNumbers {
  return {
    // Etap 14e: a context shown under a display name is listed with its atom's label on Intuition.
    contexts: TRUST_CONTEXTS.map((c) => contextWithOnChain(c.label, c.onChainLabel)),
    contextCount: TRUST_CONTEXTS.length,
    dustFloor: formatEther(DUST_FLOOR_DEPOSIT_WEI),
    countsAfterDays: COUNTS_AFTER_DAYS,
    established: { people: AGENT_TIER_LADDER.trusted.minAttesters, amount: formatEther(AGENT_TIER_LADDER.trusted.minAttestedWei) },
    verified: { people: AGENT_TIER_LADDER.verified.minAttesters, amount: formatEther(AGENT_TIER_LADDER.verified.minAttestedWei) },
    disputed: { people: DISPUTED_RULE.minAgainst, amount: formatEther(DISPUTED_RULE.minAgainstWei), oneIn: DISPUTED_RULE.oneIn },
    defaultTrust: DEFAULT_TRUST_AMOUNT,
    vaultFeesMaxPct: pctOfBps(VAULT_DEPOSIT_FEES_MAX_BPS),
    openingDeposit: formatEther(OPENING_DEPOSIT_WEI),
    gatePeopleMax: GATE_PEOPLE_MAX,
    pollSeconds: GATE_PAGE_POLL_SECONDS,
    fee: feeWords(fee),
    categoryCount: CATEGORY_IDS.length,
  }
}

export interface HowView {
  groups: Array<{ id: HowGroupId; title: string; questions: Array<{ id: string; q: string; a: string; link?: { href: string; text: string } }> }>
  /** The fee was read from the contract. */
  feeRead: boolean
}

/** The page, as data: the groups in order, each question with its answer written out. */
export function howView(fee: FeeNow | null): HowView {
  const n = howNumbers(fee)
  return {
    groups: HOW_GROUPS.map((g) => ({
      id: g.id,
      title: g.title,
      questions: HOW_QUESTIONS.filter((q) => q.group === g.id).map((q) => ({ id: q.id, q: q.q, a: q.a(n), ...(q.link ? { link: q.link } : {}) })),
    })),
    feeRead: fee !== null,
  }
}

/** How long the page waits for the fee before it says it couldn't read it. */
export const HOW_FEE_TIMEOUT_MS = 8_000

/** The FeeProxy's fee, read live; null on any failure or after HOW_FEE_TIMEOUT_MS (never a number not read). */
export async function readHowFee(pub: PublicClient, timeoutMs = HOW_FEE_TIMEOUT_MS): Promise<FeeNow | null> {
  try {
    return await Promise.race([
      readFeeNow(pub),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), timeoutMs)),
    ])
  } catch {
    return null
  }
}
