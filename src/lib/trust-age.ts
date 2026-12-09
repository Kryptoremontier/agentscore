/**
 * Since when a person trusts — "a position counts after 7 days" (Etap 10a, thesis P7, plan §5.5 rule 5).
 *
 * From Etap 10a new Trust sits on curve 2, where coming early and leaving can pay. So a person
 * counts toward the tier, the gate and the North Star only once their position is 7 full days old.
 * They are on the page from the first minute, with "counts from <date>".
 *
 * The start of a position is the first deposit after the wallet's last full exit from that side of
 * the triple, on every curve together. It is replayed from the indexer's `deposits` and
 * `redemptions` rows (lib/vault-history.ts), not read from the position row's `created_at`: that
 * date survives a full exit, so a wallet could leave, come back and count at once.
 *
 * Pure: no I/O, no clock. The 7 days are the backing score's own stability constant.
 */
import { STABLE_AFTER_DAYS } from './composite-trust'

/** A person counts once their position is this many full days old. */
export const COUNTS_AFTER_DAYS = STABLE_AFTER_DAYS
export const COUNTS_AFTER_MS = COUNTS_AFTER_DAYS * 24 * 60 * 60 * 1000

/** One deposit or redemption on a vault, as the replay reads it. */
export interface VaultEvent {
  kind: 'deposit' | 'redemption'
  termId: string
  curveId: string
  /** The wallet whose shares changed (the indexer's `receiver_id` on both tables). */
  wallet: string
  shares: bigint
  /** When, epoch ms. */
  at: number
  block: bigint
  logIndex: number
}

export interface PositionStart {
  /**
   * Epoch ms of the first deposit after the wallet's last full exit; null when the wallet holds
   * nothing at the end of the replay, or the rows do not add up (a redemption without its deposit).
   */
  since: number | null
  /** Shares at the end of the replay, summed over curves. The reader compares it with the position rows. */
  shares: bigint
  /**
   * The rows add up and end in a full exit: the wallet deposited, and its last redemption took out
   * everything it held, on every curve. The reader then treats a position row that still shows
   * shares as left over (Etap 11): the indexer keeps some curve-2 rows after a full redeem.
   */
  exited: boolean
}

export const positionKey = (termId: string, wallet: string) => `${termId.toLowerCase()}:${wallet.toLowerCase()}`

/**
 * Replay deposits and redemptions per (vault side, wallet), every curve together. The key is
 * `positionKey(termId, wallet)`.
 */
export function positionStarts(events: readonly VaultEvent[]): Map<string, PositionStart> {
  const byKey = new Map<string, VaultEvent[]>()
  for (const e of events ?? []) {
    if (!e?.termId || !e.wallet) continue
    const k = positionKey(e.termId, e.wallet)
    const arr = byKey.get(k)
    if (arr) arr.push(e)
    else byKey.set(k, [e])
  }
  const out = new Map<string, PositionStart>()
  for (const [k, list] of byKey) {
    list.sort((a, b) => (a.block === b.block ? a.logIndex - b.logIndex : a.block < b.block ? -1 : 1))
    const perCurve = new Map<string, bigint>()
    let total = 0n
    let since: number | null = null
    let broken = false
    for (const e of list) {
      if (e.shares <= 0n) continue // a creation row with no shares changes nothing
      const before = perCurve.get(e.curveId) ?? 0n
      if (e.kind === 'deposit') {
        if (total === 0n) since = e.at // the first deposit after a full exit (or the first ever)
        perCurve.set(e.curveId, before + e.shares)
        total += e.shares
      } else {
        if (e.shares > before) broken = true // took out more than the rows say it held on that curve
        perCurve.set(e.curveId, before - e.shares)
        total -= e.shares
        if (total <= 0n) since = null // a full exit, from every curve
      }
    }
    const moved = list.filter((e) => e.shares > 0n)
    const exited = !broken && total === 0n && moved.length > 0 && moved[moved.length - 1].kind === 'redemption'
    out.set(k, { since: broken || total <= 0n ? null : since, shares: total, exited })
  }
  return out
}

/** When a position that started at `since` begins to count; null when the start is not known. */
export function countsFromOf(since: number | null | undefined): number | null {
  return typeof since === 'number' && Number.isFinite(since) ? since + COUNTS_AFTER_MS : null
}

/** Does a position that started at `since` count at `now`? An unknown start never counts (fail closed). */
export function countsAt(since: number | null | undefined, now: number): boolean {
  const from = countsFromOf(since)
  return from !== null && from <= now
}
