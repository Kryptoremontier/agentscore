/**
 * The profile's backing block (Etap 12, plan §8): backing is capital on the agent's own atom vault,
 * shown as plain lines, never a market. Buy / Sell, the curve and PnL are gone from agent surfaces;
 * the /agents modal draws "Backing: X tTRUST by N wallets" and, for a wallet with a backing
 * position, Redeem backing (components/agents/BackingLines.tsx). The profile links there ("See
 * backing", `?back=1`). Backing is not vouching: it never changes the tier and is never called trust.
 */

import type { ReactNode } from 'react'
import { BACKING_EXPLAINER } from '@/lib/people-copy'

interface BackThisAgentSectionProps {
  children: ReactNode
  className?: string
}

export function BackThisAgentSection({ children, className }: BackThisAgentSectionProps) {
  return (
    <div className={className} data-testid="back-this-agent">
      <p className="text-[#7A838D] text-xs mt-2 mb-3">{BACKING_EXPLAINER}</p>
      {children}
    </div>
  )
}
