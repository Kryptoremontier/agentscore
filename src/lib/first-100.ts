/**
 * "First 100" (Etap 14h): the first hundred distinct wallets whose first Trust or Against came to
 * count get a permanent mark with their number ("First 100 · #7").
 *
 * The rule, in full:
 *  - A statement is a deposit on `<agent or tool> — is skilled in — <a trust context>` (Trust) or on
 *    its counter-triple (Against), every curve together: the same statements people count for.
 *  - It "came to count" at the first moment it was both held for COUNTS_AFTER_DAYS without a full
 *    exit and past the dust floor (the tier's own two conditions, lib/trust-age.ts and
 *    lib/agent-tier.ts). What the wallet did after that moment changes nothing: the mark stays after
 *    a redeem.
 *  - A wallet's place is the moment its FIRST statement came to count; wallets are numbered in that
 *    order (a tie: the earlier block, then the earlier log, then the wallet's address). Only the
 *    first FIRST_HUNDRED wallets get a number. One wallet, one mark: more statements earn nothing.
 *  - A wallet with no mark, holding a statement that is past the floor and not yet old enough, is
 *    "on the way", with the day it would count, while fewer than FIRST_HUNDRED marks are given.
 *
 * It is a mark, not a weight. No count, tier, gate decision, order or stat reads this file
 * (first-100-never-counts.test.ts walks their imports). One wallet is one mark here; telling one
 * person with many wallets apart is Etap 15 (docs/BACKLOG.md).
 *
 * Pure: no I/O, no clock. A vault whose rows do not add up gives no mark from that vault (never guessed).
 */

import { COUNTS_AFTER_MS } from './trust-age'
import { DUST_FLOOR_WEI } from './agent-tier'

/** How many wallets get the mark. */
export const FIRST_HUNDRED = 100

/** One deposit or redemption row on a statement's vault, as the indexer gives it (strings: it is cached as JSON). */
export interface FirstRow {
  term_id: string
  receiver_id: string | null
  shares: string | null
  /** tTRUST moved, wei: a deposit's `assets_after_fees`, a redemption's `assets`. */
  assets: string | null
  created_at: string | null
  block_number: string | number | null
  log_index: string | number | null
}

export interface FirstHolder {
  wallet: string
  /** 1 … FIRST_HUNDRED. Permanent. */
  number: number
  /** When their first statement came to count, epoch ms. */
  countedAt: number
}

export interface FirstPending {
  wallet: string
  /** When the statement they hold would come to count, epoch ms. */
  countsFrom: number
}

export interface FirstHundred {
  /** In order of their number. At most FIRST_HUNDRED. */
  holders: FirstHolder[]
  /** Wallets on the way, soonest first. Empty once every mark is given. */
  pending: FirstPending[]
}

/** What one wallet has: its number, the day it would count, or nothing. */
export type FirstMark = { state: 'holder'; number: number } | { state: 'pending'; countsFrom: number } | { state: 'none' }

interface Moved { kind: 'deposit' | 'redemption'; shares: bigint; assets: bigint; at: number; block: bigint; logIndex: number }

function movedOf(kind: Moved['kind'], r: FirstRow): Moved | null {
  try {
    if (r.shares === null || r.shares === '' || r.block_number === null || r.block_number === '') return null
    const shares = BigInt(r.shares)
    const assets = BigInt(r.assets ?? '0')
    const block = BigInt(r.block_number)
    const at = r.created_at ? Date.parse(r.created_at) : NaN
    const logIndex = Number(r.log_index)
    if (!Number.isFinite(at) || !Number.isFinite(logIndex)) return null
    return { kind, shares, assets, at, block, logIndex }
  } catch {
    return null
  }
}

interface VaultResult {
  /** The first moment this (vault, wallet) counted, with the place of the event that opened that state. */
  counted: { at: number; block: bigint; logIndex: number } | null
  /** Held now, past the floor, not old enough: when it would count. */
  countsFrom: number | null
}

/** One wallet on one side of one statement: did it ever count, and is it on the way now? */
function replay(list: Moved[], now: number): VaultResult {
  list.sort((a, b) => (a.block === b.block ? a.logIndex - b.logIndex : a.block < b.block ? -1 : 1))
  let held = 0n
  let putIn = 0n
  let start: number | null = null
  let counted: VaultResult['counted'] = null
  for (let i = 0; i < list.length; i++) {
    const m = list[i]
    if (m.kind === 'deposit') {
      if (held === 0n) { start = m.at; putIn = 0n }
      held += m.shares
      putIn += m.assets
    } else {
      if (m.shares > held) return { counted: null, countsFrom: null } // the rows do not add up
      held -= m.shares
      putIn = putIn > m.assets ? putIn - m.assets : 0n
      if (held === 0n) { start = null; putIn = 0n }
    }
    // The state from this event until the next one (or until now).
    const until = i + 1 < list.length ? list[i + 1].at : now
    if (!counted && start !== null && held > 0n && putIn >= DUST_FLOOR_WEI) {
      const at = Math.max(m.at, start + COUNTS_AFTER_MS)
      const inside = i + 1 < list.length ? at < until : at <= now
      if (inside && at <= now) counted = { at, block: m.block, logIndex: m.logIndex }
    }
  }
  const waiting = !counted && start !== null && held > 0n && putIn >= DUST_FLOOR_WEI && start + COUNTS_AFTER_MS > now
  return { counted, countsFrom: waiting ? start! + COUNTS_AFTER_MS : null }
}

/**
 * The marks, from every deposit and redemption on the trust contexts' statements. `exclude`: wallets
 * that are not people (the FeeProxy), lowercase.
 */
export function firstHundredOf(deposits: readonly FirstRow[], redemptions: readonly FirstRow[], now: number, exclude: ReadonlySet<string> = new Set()): FirstHundred {
  const byKey = new Map<string, { wallet: string; moved: Moved[]; broken: boolean }>()
  const add = (kind: Moved['kind'], r: FirstRow) => {
    if (!r?.term_id || !r.receiver_id) return
    const lower = r.receiver_id.toLowerCase()
    if (exclude.has(lower)) return
    const key = `${r.term_id.toLowerCase()}:${lower}`
    const slot = byKey.get(key) ?? { wallet: r.receiver_id, moved: [], broken: false }
    const m = movedOf(kind, r)
    if (!m) slot.broken = true
    else if (m.shares > 0n) slot.moved.push(m) // a creation row with no shares changes nothing
    byKey.set(key, slot)
  }
  for (const r of deposits ?? []) add('deposit', r)
  for (const r of redemptions ?? []) add('redemption', r)

  const byWallet = new Map<string, { wallet: string; counted: VaultResult['counted']; countsFrom: number | null }>()
  for (const slot of byKey.values()) {
    if (slot.broken) continue
    const res = replay(slot.moved, now)
    const lower = slot.wallet.toLowerCase()
    const w = byWallet.get(lower) ?? { wallet: slot.wallet, counted: null, countsFrom: null }
    if (res.counted && (!w.counted || before(res.counted, w.counted))) w.counted = res.counted
    if (res.countsFrom !== null && (w.countsFrom === null || res.countsFrom < w.countsFrom)) w.countsFrom = res.countsFrom
    byWallet.set(lower, w)
  }

  const inOrder = [...byWallet.values()].filter((w) => w.counted)
    .sort((a, b) => (before(a.counted!, b.counted!) ? -1 : before(b.counted!, a.counted!) ? 1 : a.wallet.toLowerCase() < b.wallet.toLowerCase() ? -1 : 1))
  const holders = inOrder.slice(0, FIRST_HUNDRED).map((w, i) => ({ wallet: w.wallet, number: i + 1, countedAt: w.counted!.at }))
  const pending = holders.length >= FIRST_HUNDRED ? [] : [...byWallet.values()]
    .filter((w) => !w.counted && w.countsFrom !== null)
    .map((w) => ({ wallet: w.wallet, countsFrom: w.countsFrom! }))
    .sort((a, b) => a.countsFrom - b.countsFrom || (a.wallet.toLowerCase() < b.wallet.toLowerCase() ? -1 : 1))
  return { holders, pending }
}

function before(a: { at: number; block: bigint; logIndex: number }, b: { at: number; block: bigint; logIndex: number }): boolean {
  if (a.at !== b.at) return a.at < b.at
  if (a.block !== b.block) return a.block < b.block
  return a.logIndex < b.logIndex
}

/** One wallet's mark. */
export function firstMarkOf(first: FirstHundred, wallet: string | null | undefined): FirstMark {
  const lower = (wallet ?? '').toLowerCase()
  if (!lower) return { state: 'none' }
  const holder = first.holders.find((h) => h.wallet.toLowerCase() === lower)
  if (holder) return { state: 'holder', number: holder.number }
  const waiting = first.pending.find((p) => p.wallet.toLowerCase() === lower)
  return waiting ? { state: 'pending', countsFrom: waiting.countsFrom } : { state: 'none' }
}

/**
 * The API's one field (`first100` on a people entry and on a wallet's profile): the wallet's number,
 * `false` when it has no mark, `null` when the marks could not be read (never `false` for a failed read).
 */
export type First100Field = number | false | null
export function first100Field(first: FirstHundred | null, wallet: string | null | undefined): First100Field {
  if (!first) return null
  const mark = firstMarkOf(first, wallet)
  return mark.state === 'holder' ? mark.number : false
}

/** What the browser is sent (GET /api/people/first-100): numbers by wallet, and who is on the way. */
export interface FirstHundredWire {
  holders: Array<{ wallet: string; number: number }>
  pending: Array<{ wallet: string; countsFrom: number }>
  readAt: string
}
