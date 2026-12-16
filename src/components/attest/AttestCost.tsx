/**
 * The trust dialog's cost, before the first wallet window (Etap 9b): one line — "0.04 tTRUST
 * behind it · fee X tTRUST · total Y tTRUST, plus gas" — with the fee read live from the FeeProxy
 * (lib/attest-service.ts previewAttestCost). When the fee can't be read the dialog says so and
 * offers a retry; it never shows, or signs, a guessed fee.
 */

import { formatEther } from 'viem'
import type { AttestCostPreview } from '@/lib/attest-service'
import { FEE_UNREAD, FEE_RETRY, trustCostLine } from '@/lib/people-copy'

/** Fixed fee + percentage fee, over every transaction of the plan. Creation costs are not a fee. */
export const feeOf = (p: Pick<AttestCostPreview, 'fixedFeeWei' | 'percentageFeeWei'>) => p.fixedFeeWei + p.percentageFeeWei

/**
 * A charged amount with at most 6 decimals, rounded up: the line never says less than the wallet is
 * asked for. Creating an atom or a triple costs a few wei past a round number (…000000001), which
 * printed in full is fifteen digits nobody can read; the exact amount stays in the line's title.
 */
export function costAmount(wei: bigint): string {
  const unit = 10n ** 12n
  return formatEther(((wei + unit - 1n) / unit) * unit)
}

/** An amount that comes back, with at most 6 decimals, rounded down: the line never promises more than the contract pays. */
export function backAmount(wei: bigint): string {
  const unit = 10n ** 12n
  return formatEther((wei / unit) * unit)
}

/**
 * Is creating what does not exist yet (the statement, and a new tool's own entry) more than half of
 * what is gone from the wallet in the end? Then the dialog says, once, that it is paid once (Etap 14g).
 */
export function creationIsMost(p: Pick<AttestCostPreview, 'creationCostWei' | 'totalWei'> & { netWei?: bigint }): boolean {
  const end = p.netWei ?? p.totalWei
  return p.creationCostWei > 0n && p.creationCostWei * 2n > end
}

export function AttestCostLine({ preview }: { preview: AttestCostPreview }) {
  const fee = feeOf(preview)
  return (
    <p
      className="text-xs font-medium text-white"
      data-testid="trust-cost-line"
      title={trustCostLine(formatEther(preview.stakeWei), formatEther(fee), formatEther(preview.totalWei))}
    >
      {trustCostLine(formatEther(preview.stakeWei), costAmount(fee), costAmount(preview.totalWei))}
    </p>
  )
}

export function FeeUnread({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-lg px-3 py-2.5 flex items-center justify-between gap-3" style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)' }} data-testid="fee-unread">
      <p className="text-xs" style={{ color: '#FCA5A5' }}>{FEE_UNREAD}</p>
      <button type="button" onClick={onRetry} className="btn-secondary h-9 px-3 text-xs flex-shrink-0">{FEE_RETRY}</button>
    </div>
  )
}
