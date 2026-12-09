/**
 * Being early, in the person's own trust dialog (Etap 10a, thesis P7) — and nowhere else: never on
 * a card, a badge or the builder's block.
 *
 * Before the first wallet window the dialog shows two amounts, both read from the contract
 * (lib/early-trust.ts): what comes back "If you redeem right away" and "If everyone before you
 * redeems first". While they are being read, or when the read failed, no number is shown and the
 * Trust cannot be signed (`canSignTrust`).
 */

import { Loader2 } from 'lucide-react'
import { formatTTrust } from '@/lib/format'
import {
  youdBeNth, EARLY_RULE, EARLY_RIGHT_AWAY, EARLY_AFTER_OTHERS, EARLY_READING, EARLY_FAILED, EARLY_RETRY,
  youdBeNthAgainst, EARLY_RULE_AGAINST,
} from '@/lib/people-copy'

export type EarlyState =
  | { status: 'reading' }
  | { status: 'ok'; redeemRightAwayWei: bigint; redeemAfterOthersWei: bigint }
  | { status: 'failed' }

/** A Trust can be signed only with the cost read (the fee) and both amounts read (being early). */
export function canSignTrust(hasCost: boolean, early: EarlyState | null, wrongNetwork: boolean): boolean {
  return hasCost && !!early && early.status === 'ok' && !wrongNetwork
}

/** The person's place if they sign: the live people already there for this context, plus them. null = not read, or already one of them. */
export function nthPerson(livePeople: readonly string[] | null, wallet: string | undefined): number | null {
  if (!livePeople || !wallet) return null
  const lower = wallet.toLowerCase()
  if (livePeople.some((w) => w.toLowerCase() === lower)) return null
  return livePeople.length + 1
}

const amount = (wei: bigint) => formatTTrust(wei, { decimals: 4 })

export interface EarlyTrustLinesProps {
  early: EarlyState | null
  /** "You’d be the 4th person." — only when the people here were read. */
  nth: number | null
  /** Etap 11: which side the deposit is on. The rule is the same curve's; the words name the side. */
  side?: 'trust' | 'against'
  onRetry?: () => void
}

export function EarlyTrustLines({ early, nth, side = 'trust', onRetry }: EarlyTrustLinesProps) {
  if (!early) return null
  return (
    <div className="rounded-lg px-3 py-2.5 space-y-1.5" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }} data-testid="early-trust" data-state={early.status} data-side={side}>
      <p className="text-[11px] leading-snug" style={{ color: 'rgba(255,255,255,0.7)' }} data-testid="early-rule">
        {nth !== null && <span data-testid="early-nth">{(side === 'against' ? youdBeNthAgainst : youdBeNth)(nth)} </span>}
        {side === 'against' ? EARLY_RULE_AGAINST : EARLY_RULE}
      </p>
      {early.status === 'ok' && (
        <>
          <Line label={EARLY_RIGHT_AWAY} value={amount(early.redeemRightAwayWei)} testId="early-right-away" />
          <Line label={EARLY_AFTER_OTHERS} value={amount(early.redeemAfterOthersWei)} testId="early-after-others" />
        </>
      )}
      {early.status === 'reading' && (
        <p className="text-[11px] flex items-center gap-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>
          <Loader2 className="w-3 h-3 animate-spin" /> {EARLY_READING}
        </p>
      )}
      {early.status === 'failed' && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px]" style={{ color: '#FCA5A5' }}>{EARLY_FAILED}</p>
          <button type="button" onClick={onRetry} className="btn-secondary h-9 px-3 text-xs flex-shrink-0" data-testid="early-retry">{EARLY_RETRY}</button>
        </div>
      )}
    </div>
  )
}

function Line({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div className="flex justify-between gap-3 text-[11px]" data-testid={testId}>
      <span style={{ color: 'rgba(255,255,255,0.55)' }}>{label}</span>
      <span className="font-mono text-white">{value}</span>
    </div>
  )
}
