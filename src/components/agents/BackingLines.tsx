'use client'

/**
 * Backing in two plain lines (Etap 12, plan §8): no Buy, no Sell, no PnL, no curve, no chart.
 *   "Backing: X tTRUST by N wallets" for everyone (lib/backing-lines.ts backingTotalsOf);
 *   for a wallet with a backing position, its amount and "Redeem backing", the amount being the
 *   contract's `previewRedeem` read live (again every 15 s while open). A preview that was not read
 *   leaves the button off; a failed shares read says so and offers nothing.
 */

import { useEffect, useState } from 'react'
import { useAccount, usePublicClient } from 'wagmi'
import { backAmount } from '@/components/attest/AttestCost'
import { formatEther } from 'viem'
import {
  backingTotalsOf, canRedeem, contractBackingDeps, readWalletBacking,
  type BackingHolding, type BackingTotals,
} from '@/lib/backing-lines'
import type { VaultPosition } from '@/lib/vault-positions'
import {
  backingLine, BACKING_NONE_LINE, BACKING_UNREAD_LINE, BACKING_EXPLAINER, yourBackingLine,
  REDEEM_BACKING, REDEEM_BACKING_PREVIEW, REDEEM_BACKING_UNREAD, YOUR_BACKING_UNREAD, BACKING_BLOCK_UNREAD,
} from '@/lib/people-copy'
import { BlockBoundary } from '@/components/shared/BlockBoundary'

export const BACKING_PREVIEW_REFRESH_MS = 15_000

interface BackingLinesProps {
  atomId: string
  /** The agent's trust counter-vault; null = it has none; undefined = not known yet (nothing is read). */
  counterId: string | null | undefined
  /** The counter-vault lookup failed: the wallet's backing can't be read in full, so it is not read. */
  counterFailed?: boolean
  /** The vault's position rows (read with amounts); undefined = not answered yet; null = the read failed: the line says so, never 0. */
  positions: readonly VaultPosition[] | null | undefined
  onRedeem: (holding: BackingHolding) => void
  className?: string
}

export function BackingLines(props: BackingLinesProps) {
  // Etap 12e: an error while this block draws stays in this block (the modal around it renders).
  return (
    <BlockBoundary name="backing" line={BACKING_BLOCK_UNREAD} resetKey={props.atomId} className={props.className}>
      <BackingLinesBlock {...props} />
    </BlockBoundary>
  )
}

function BackingLinesBlock({ atomId, counterId, counterFailed, positions, onRedeem, className }: BackingLinesProps) {
  const { address, isConnected } = useAccount()
  const publicClient = usePublicClient()
  // undefined = not read yet; null = the read failed.
  const [holdings, setHoldings] = useState<BackingHolding[] | null | undefined>(undefined)

  useEffect(() => {
    setHoldings(undefined)
    if (!isConnected || !address || !publicClient || counterId === undefined) return
    let cancelled = false
    const read = () => {
      readWalletBacking(contractBackingDeps(publicClient), address, atomId, counterId)
        .then((h) => { if (!cancelled) setHoldings(h) })
        .catch(() => { if (!cancelled) setHoldings(null) })
    }
    read()
    const timer = setInterval(read, BACKING_PREVIEW_REFRESH_MS)
    return () => { cancelled = true; clearInterval(timer) }
  }, [isConnected, address, publicClient, atomId, counterId])

  const totals: BackingTotals | null = positions ? backingTotalsOf(positions, atomId) : null
  const first = totals == null || totals.putInWei == null
    ? BACKING_UNREAD_LINE
    : totals.wallets === 0
      ? BACKING_NONE_LINE
      : backingLine(backAmount(totals.putInWei), totals.wallets)

  return (
    <div className={`bg-[#0F1113] border border-[#C8963C]/12 rounded-2xl p-4 ${className ?? ''}`} data-testid="backing-lines">
      {positions === undefined
        ? <div className="h-7 w-56 rounded bg-white/[0.06] animate-pulse" aria-hidden data-testid="backing-line-loading" />
        : <p className="text-sm text-white" data-testid="backing-line">{first}</p>}
      <p className="text-[11px] text-[#7A838D] mt-1">{BACKING_EXPLAINER}</p>
      {(holdings === null || (counterFailed && isConnected)) && (
        <p className="text-xs text-[#B5BDC6] mt-3" data-testid="your-backing-unread">{YOUR_BACKING_UNREAD}</p>
      )}
      {holdings && holdings.map((h) => {
        const ok = canRedeem(h)
        return (
          <div key={`${h.termId}-${h.curveId}`} className="mt-3 pt-3 border-t border-white/[0.06]" data-testid="your-backing">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-white" title={h.valueWei != null ? `${formatEther(h.valueWei)} tTRUST` : undefined}>
                {h.valueWei != null ? yourBackingLine(backAmount(h.valueWei), h.side) : yourBackingLine('—', h.side)}
              </p>
              <button
                type="button"
                disabled={!ok}
                onClick={(e) => { e.stopPropagation(); if (ok) onRedeem(h) }}
                className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#C8963C]/30 text-[#C8963C] hover:bg-[#C8963C]/10 disabled:opacity-40 disabled:cursor-not-allowed"
                data-testid="redeem-backing"
              >
                {REDEEM_BACKING}
              </button>
            </div>
            <p className="text-[10px] text-[#7A838D] mt-1">{ok ? REDEEM_BACKING_PREVIEW : REDEEM_BACKING_UNREAD}</p>
          </div>
        )
      })}
    </div>
  )
}
