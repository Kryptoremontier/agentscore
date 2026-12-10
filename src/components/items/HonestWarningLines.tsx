/**
 * The two honest warnings (Etap 12, lib/honest-warnings.ts): "The share price is X% below its peak:
 * early holders have redeemed." and "One wallet holds X% of this side." Each line appears only when
 * true; no warnings (or a failed read, `null`) draws nothing at all, never a zero. On the card each
 * line names its side and trust context; in the dialog, only the side and context being signed are
 * passed in, so the place is left out.
 */

import type { HonestWarning } from '@/lib/honest-warnings'
import { belowPeakLine, oneWalletLine, warningWhere, WARNINGS_NOTE } from '@/lib/people-copy'

export function HonestWarningLines({ warnings, showWhere = false, className = '' }: {
  warnings: readonly HonestWarning[] | null | undefined
  showWhere?: boolean
  className?: string
}) {
  if (!warnings || warnings.length === 0) return null
  return (
    <div className={`rounded-lg px-3 py-2.5 space-y-1 ${className}`} style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.25)' }} data-testid="honest-warnings" data-count={warnings.length}>
      {warnings.map((w, i) => (
        <p key={`${w.kind}-${w.side}-${w.area}-${i}`} className="text-xs leading-snug" style={{ color: '#F59E0B' }} data-testid="honest-warning" data-kind={w.kind} data-side={w.side} data-area={w.area}>
          {showWhere && <span className="text-[#B5BDC6]">{warningWhere(w.side, w.area)}: </span>}
          {w.kind === 'below-peak' ? belowPeakLine(w.percent) : oneWalletLine(w.percent)}
        </p>
      ))}
      <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.4)' }}>{WARNINGS_NOTE}</p>
    </div>
  )
}
