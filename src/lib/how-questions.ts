/**
 * /how (Etap 14 Run B): the numbers the answers print, each from the rule it describes. The words are
 * people-copy.ts's HOW_QUESTIONS (templates with no number typed in them); this file passes them the
 * constants, and the page passes the FeeProxy's fee, read live from the contract. Change a rule and
 * the answer changes with it (a test reads both). Pure, apart from `readHowFee`.
 */

import { ADVISORY_IDS_MAX, NEW_RELEASE_DAYS } from './registry-facts'
import { CONFIG_CHECK_MAX } from './config-check'
import { formatEther, type PublicClient } from 'viem'
import { AGENT_TIER_LADDER, DISPUTED_RULE, DUST_FLOOR_DEPOSIT_WEI, DEFAULT_TRUST_AMOUNT, VAULT_DEPOSIT_FEES_MAX_BPS } from './agent-tier'
import { COUNTS_AFTER_DAYS } from './trust-age'
import { getContractMinimums, type ContractMinimums } from './intuition'
import { GATE_PEOPLE_MAX } from './trust-gate'
import { GATE_PAGE_POLL_SECONDS } from './gate-page'
import { TRUST_CONTEXTS } from './trust-contexts'
import { CATEGORY_IDS } from './item-category'
import { FIRST_HUNDRED } from './first-100'
import { DRAWN_MAX, FOLDERS_MAX, LIB_FOLDERS, WORKSPACE_FOLDERS } from './map-tools'
import { HUB_FROM } from './map-families'
import { FILES, FILES_MAX } from './repo-read'
import { WORKSPACE_SOURCES } from './map-workspaces'
import { PASTED_ASKS_REGISTRIES } from './paste-rule'
import { SERVER_CACHE_TTL } from './server-cache'
import { readFeeNow, type FeeNow } from './fee-admin-reads'
import { HOW_GROUPS, HOW_QUESTIONS, type HowGroupId, type HowNumbers } from './people-copy'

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

/** An amount the contract charges, with at most 6 decimals, rounded up (as the dialog prints a cost). */
const chargedAmount = (wei: bigint): string => {
  const unit = 10n ** 12n
  return formatEther(((wei + unit - 1n) / unit) * unit)
}

/** The contract's minimum deposit and creation costs as the answers print them; null = not read. */
export function contractWords(m: Pick<ContractMinimums, 'minDepositWei' | 'atomCostWei' | 'tripleCostWei'> | null): HowNumbers['contract'] {
  return m ? { minDeposit: formatEther(m.minDepositWei), atomCost: chargedAmount(m.atomCostWei), tripleCost: chargedAmount(m.tripleCostWei) } : null
}

/** Every number the answers print, from the constants of the rules (and the fee and the contract's settings, when read). */
export function howNumbers(fee: FeeNow | null, minimums: ContractMinimums | null = null): HowNumbers {
  return {
    // Since Etap 14l every context's name is its atom's label: one name each.
    contexts: TRUST_CONTEXTS.map((c) => c.label),
    contextCount: TRUST_CONTEXTS.length,
    dustFloor: formatEther(DUST_FLOOR_DEPOSIT_WEI),
    countsAfterDays: COUNTS_AFTER_DAYS,
    established: { people: AGENT_TIER_LADDER.trusted.minAttesters, amount: formatEther(AGENT_TIER_LADDER.trusted.minAttestedWei) },
    verified: { people: AGENT_TIER_LADDER.verified.minAttesters, amount: formatEther(AGENT_TIER_LADDER.verified.minAttestedWei) },
    disputed: { people: DISPUTED_RULE.minAgainst, amount: formatEther(DISPUTED_RULE.minAgainstWei), oneIn: DISPUTED_RULE.oneIn },
    defaultTrust: DEFAULT_TRUST_AMOUNT,
    vaultFeesMaxPct: pctOfBps(VAULT_DEPOSIT_FEES_MAX_BPS),
    contract: contractWords(minimums),
    gatePeopleMax: GATE_PEOPLE_MAX,
    pollSeconds: GATE_PAGE_POLL_SECONDS,
    fee: feeWords(fee),
    categoryCount: CATEGORY_IDS.length,
    firstHundred: FIRST_HUNDRED,
    map: { drawn: DRAWN_MAX, hubFrom: HUB_FROM, files: FILES_MAX, hours: SERVER_CACHE_TTL.mapRepo / 3600, folders: FOLDERS_MAX, fileNames: FILES, declaredIn: WORKSPACE_SOURCES, pastedAsks: PASTED_ASKS_REGISTRIES, folderNames: WORKSPACE_FOLDERS, libNames: LIB_FOLDERS },
    registry: { newDays: NEW_RELEASE_DAYS, advisoryIds: ADVISORY_IDS_MAX, configMax: CONFIG_CHECK_MAX },
  }
}

export interface HowView {
  groups: Array<{ id: HowGroupId; title: string; questions: Array<{ id: string; q: string; a: string; link?: { href: string; text: string; external?: boolean } }> }>
  /** The fee was read from the contract. */
  feeRead: boolean
  /** The contract's minimum deposit and creation costs were read. */
  contractRead: boolean
}

/** The page, as data: the groups in order, each question with its answer written out. */
export function howView(fee: FeeNow | null, minimums: ContractMinimums | null = null): HowView {
  const n = howNumbers(fee, minimums)
  return {
    groups: HOW_GROUPS.map((g) => ({
      id: g.id,
      title: g.title,
      questions: HOW_QUESTIONS.filter((q) => q.group === g.id).map((q) => ({ id: q.id, q: q.q, a: q.a(n), ...(q.link ? { link: q.link } : {}) })),
    })),
    feeRead: fee !== null,
    contractRead: minimums !== null,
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

/** The contract's minimum deposit and creation costs, read live; null on any failure or after the same wait. */
export async function readHowMinimums(pub: PublicClient, timeoutMs = HOW_FEE_TIMEOUT_MS): Promise<ContractMinimums | null> {
  try {
    return await Promise.race([
      getContractMinimums(pub),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), timeoutMs)),
    ])
  } catch {
    return null
  }
}
