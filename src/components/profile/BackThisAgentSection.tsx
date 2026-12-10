/**
 * The profile's backing block (Etap 12, plan §8): backing is capital on the agent's own atom vault,
 * shown as plain lines, never a market. Buy / Sell, the curve and PnL are gone from agent surfaces;
 * the /agents modal draws "Backing: X tTRUST by N wallets" and, for a wallet with a backing
 * position, Redeem backing (components/agents/BackingLines.tsx). The profile links there ("See
 * backing", `?back=1`). Backing is not vouching: it never changes the tier and is never called trust.
 */

import type { ReactNode } from 'react'
import { BACKING_LABEL, BACKING_EXPLAINER } from '@/lib/people-copy'

interface BackThisAgentSectionProps {
  children: ReactNode
  className?: string
}

export function BackThisAgentSection({ children, className }: BackThisAgentSectionProps) {
  return (
    <div className={`bg-[#0F1113] border border-[#C8963C]/12 rounded-2xl p-5 ${className ?? ''}`} data-testid="back-this-agent">
      <p className="text-[#B5BDC6] text-xs font-semibold">{BACKING_LABEL}</p>
      <p className="text-[#7A838D] text-xs mt-2 mb-3">{BACKING_EXPLAINER}</p>
      {children}
    </div>
  )
}
