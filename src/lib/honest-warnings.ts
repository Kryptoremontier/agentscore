/**
 * Two honest warnings (Etap 12, plan §9 Etap 11 point 6, built from mechanisms we already have, §5.8).
 *
 *  1. "The share price is X% below its peak: early holders have redeemed." The peak and the price
 *     now come from the indexer's price history (`share_price_changes`) of the statement's side on
 *     curve 2 (`TRUST_CURVE_ID`), never from a local model. On curve 2 the price falls only when
 *     shares are redeemed, so a price below its peak means somebody earlier has left.
 *  2. "One wallet holds X% of this side." The largest single share of a side, from
 *     `getDiversityDiagnostic` (lib/diversity-weight.ts), fed with each person's tTRUST put in and
 *     not taken out (`putInWei`, thesis §6 P3: amounts are what a person put in, never shares and
 *     never current value; shares on curve 1 and curve 2 are different units).
 *
 * Rules:
 *  - Each appears only when true. A failed read is no line, never a zero (`null` from the reader).
 *  - They are information for the person, never part of the count: nothing in the tier, the gate,
 *    the attestation reader or the stats imports this module (a test checks).
 *  - Pure: no I/O here. The read is lib/honest-warnings-data.ts.
 */

import { getDiversityDiagnostic } from './diversity-weight'
import type { AttestedEntry } from './attestation-reader'

export type WarningSide = 'trust' | 'against'

/** One warning about one side of one statement (an item in one trust context). */
export interface HonestWarning {
  kind: 'below-peak' | 'one-wallet'
  /** The trust context's label (the canonical bucket). */
  area: string
  side: WarningSide
  /** Whole percent, as printed. */
  percent: number
}

/** The warnings about one item, and when they were read. */
export interface HonestWarnings {
  warnings: HonestWarning[]
  readAt: string
}

/**
 * The smallest drop below the peak that is said: 1 whole percent. Anything smaller rounds to
 * "0% below", which is not a sentence worth a person's attention, and is often one fee's rounding.
 */
export const BELOW_PEAK_MIN_PERCENT = 1

/**
 * The largest single share that is said: more than half of a side, and only on a side with at
 * least two people. Half is the diagnostic's own whale line (`getDiversityWeight`: > 50% → 0.5x).
 * With one person on a side, "one wallet holds 100%" is already what the people line says.
 */
export const ONE_WALLET_MIN_FRACTION = 0.5
export const ONE_WALLET_MIN_PEOPLE = 2

/** The price history of one side of one statement on curve 2. null fields = no history on that curve. */
export interface SidePriceHistory {
  area: string
  side: WarningSide
  /** The highest share price the indexer recorded, wei per share (18 decimals). */
  peak: bigint | null
  /** The latest share price the indexer recorded (highest block, then log index). */
  last: bigint | null
}

/** "X% below its peak", whole percent rounded down; null when it is not below by at least BELOW_PEAK_MIN_PERCENT. */
export function belowPeakPercent(peak: bigint | null, last: bigint | null): number | null {
  if (peak === null || last === null || peak <= 0n || last < 0n || last >= peak) return null
  const percent = Number(((peak - last) * 100n) / peak)
  return percent >= BELOW_PEAK_MIN_PERCENT ? percent : null
}

/** The price warnings, one per side whose price is below its peak. */
export function belowPeakWarnings(history: readonly SidePriceHistory[]): HonestWarning[] {
  const out: HonestWarning[] = []
  for (const h of history) {
    const percent = belowPeakPercent(h.peak, h.last)
    if (percent !== null) out.push({ kind: 'below-peak', area: h.area, side: h.side, percent })
  }
  return out
}

/** The largest-share warnings, one per side where one wallet holds more than half (with at least two people there). */
export function oneWalletWarnings(entries: readonly Pick<AttestedEntry, 'domain' | 'attesterStakes' | 'againstStakes'>[]): HonestWarning[] {
  const out: HonestWarning[] = []
  const asPositions = (rows: AttestedEntry['attesterStakes']) =>
    rows.filter((r) => r.putInWei > 0n).map((r) => ({ account_id: r.wallet, shares: r.putInWei.toString() }))
  for (const e of entries) {
    const trust = asPositions(e.attesterStakes)
    const against = asPositions(e.againstStakes)
    const d = getDiversityDiagnostic(trust, against)
    const sides: Array<[WarningSide, number, number]> = [['trust', trust.length, d.topSupportFraction], ['against', against.length, d.topOpposeFraction]]
    for (const [side, n, top] of sides) {
      if (n >= ONE_WALLET_MIN_PEOPLE && top > ONE_WALLET_MIN_FRACTION) {
        out.push({ kind: 'one-wallet', area: e.domain.label, side, percent: Math.round(top * 100) })
      }
    }
  }
  return out
}

/** The warnings for one side and one trust context (the person's dialog, before signing). */
export function warningsFor(all: readonly HonestWarning[], area: string, side: WarningSide): HonestWarning[] {
  return all.filter((w) => w.area === area && w.side === side)
}
